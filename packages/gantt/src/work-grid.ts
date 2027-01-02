/**
 * The planned hours of every assignment over time, as rows and columns for a Grid: tasks with their people, and a column
 * for each day, week or month. It reads the bookings the Gantt's load panel reads and writes the same assignments, so a
 * number here, a bar there and the schedule are one thing. It is a source and columns, no view of its own.
 */
import type { Draft, Id, RowQuery, Scalar, Store } from '@flowact/data';
import type { ColumnDef, GridDraft, GridSource } from '@flowact/grid';
import { overAllocated, OverlapRefusal, readField, ScheduleRefusal, type Minute, type ScheduleCalendars, type WorkCalendar } from '@flowact/scheduling';
import { parseDuration } from '@flowact/time-editor';
import { addUnits, unitStart } from '@flowact/timeline';
import type { GanttPreviewer } from './gantt.ts';
import { fillLoad, loadIn, loadRows, type GanttResources, type LoadRow } from './load.ts';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';
import type { WorkDay } from './predecessors.ts';
import { readInactive, readSpans, taskReader, type GanttFields } from './tasks.ts';
import { bookable, bookedWork, fixedOf, spreadWork, typeWork, writeWork, type TaskWork } from './work.ts';

export interface WorkGridOptions<R, U> {
  readonly store: Store<R>;
  /** The Gantt's `fields`, with `assignments`. */
  readonly fields: GanttFields<R>;
  /** The Gantt's and the scheduler's `calendar`, `calendars` and `inheritCalendar`. `setCalendars` replaces the calendars. */
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  readonly inheritCalendar?: boolean;
  /** The Gantt's `resources`, read once. Their names, and the capacity an over-allocation is measured by. */
  readonly resources: GanttResources<U>;
  /** The zone time fields are read and written in. Default: the runtime's. */
  readonly zone?: string;
  /** BCP 47 locale of the column titles and the numbers. Default: the runtime's. Copied text stays plain. */
  readonly locale?: string;
  /** The `Intl` calendar whose months a month column is. Default: Gregorian. */
  readonly calendarSystem?: string;
  /** First day of a week column: 0 Sunday to 6 Saturday. Default 1, Monday. */
  readonly weekStart?: number;
  /** The day and week a typed `1d` or `1w` counts as. Default 8 hours, 5 days. */
  readonly workDay?: WorkDay;
  /** As in the Gantt: `true` locks every cell, a function the cells of the tasks it answers true for. */
  readonly readOnly?: boolean | ((record: R) => boolean);
  /** The `autoSchedule` result. With a `readOnly` function, an edit that would move a locked successor is then refused. */
  readonly scheduler?: GanttPreviewer<R>;
  readonly messages?: Partial<GanttMessages>;
}

/** A row of the grid: a task, or one of its assignments under it. */
export interface WorkRow {
  /** The task's own id on its row, so a selection is the Gantt's; an assignment's row has an id of its own. */
  readonly id: Id;
  readonly task: Id;
  /** The resource of an assignment's row; undefined on a task's. */
  readonly resource?: Id;
  readonly name: string;
  readonly parent?: Id;
}

/** The columns to show: one for each `unit` from the one `from` is in to the one before `to`. */
export interface WorkPeriods {
  readonly unit: 'day' | 'week' | 'month';
  readonly from: Minute;
  /** Exclusive. */
  readonly to: Minute;
}

export interface WorkGrid {
  /** The Grid's `source`: reads the store, and writes each edit, paste or fill to it as one transaction. */
  readonly source: GridSource<WorkRow>;
  /** The Grid's `query`: people under their task, and tasks under their summary. */
  readonly query: RowQuery<WorkRow>;
  /** The Grid's `columns`: the name, the total work, and one column a period. Cell values are hours. */
  columns(periods: WorkPeriods): ColumnDef<WorkRow>[];
  /** Puts other calendars in force and draws again, as `Gantt.setCalendars`. Writes nothing. */
  setCalendars(next: ScheduleCalendars): void;
}

interface Period {
  readonly start: Minute;
  readonly end: Minute;
}

/** A row with what its cells are worked out from. */
interface Held extends WorkRow {
  /** Undefined for a summary and for a task that books no work: a milestone, an inactive one, one without dates or people. */
  readonly work?: TaskWork;
  /** The places in `work.list` this row stands for: all of a task's, or one. */
  readonly at: readonly number[];
  readonly cal: WorkCalendar;
  readonly grow: boolean;
  readonly children: Held[];
}

interface Cell {
  /** Work minutes; null where the task does not work. */
  readonly work: number | null;
  /** Whether a typed value has somewhere to go. */
  readonly open: boolean;
  readonly over?: { readonly load: number; readonly available: number };
}

const DAY_FIELDS = { day: { weekday: 'short', month: 'short', day: 'numeric' }, week: { month: 'short', day: 'numeric' }, month: { year: 'numeric', month: 'short' } } as const;
const plain = (hours: number): string => String(Math.round(hours * 100) / 100);

/**
 * The hours each person is planned for on each task, by day, week or month, for a Grid that types, fills and pastes
 * them. See the README for how typed hours and the automatic schedule agree.
 */
export function workGrid<R, U>(options: WorkGridOptions<R, U>): WorkGrid {
  const { store, fields, resources } = options;
  if (fields.assignments === undefined) throw new RangeError('workGrid needs fields.assignments');
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  const day = options.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  const reader = taskReader(fields, options.calendar, options.calendars, options.zone, resources, options.inheritCalendar ? (id) => store.get(id) : undefined);
  const nameOf = (id: Id): string => {
    const r = store.get(id);
    return (r === undefined ? undefined : readField<R, string>(r, fields.name as never)) ?? String(id);
  };
  const locked = (r: R): boolean => (typeof options.readOnly === 'function' ? options.readOnly(r) : options.readOnly === true);
  let calendars: ScheduleCalendars = { calendar: options.calendar, ...(options.calendars && { calendars: options.calendars }) };
  const names = new Map<Id, string>();
  for (const id of resources.records.ids()) {
    const u = resources.records.get(id);
    if (u !== undefined) names.set(id, resources.name?.(u) ?? String(id));
  }

  let version = -1;
  let ids: readonly Id[] = [];
  let rows = new Map<Id, Held>();
  let load: LoadRow[] = [];
  let loadAt = new Map<Id, LoadRow>();
  let cells = new WeakMap<WorkRow, Map<readonly Period[], readonly Cell[]>>();
  /** Reads the store again where it changed. ponytail: every row at each change; keep the rows of unchanged records if plans pass tens of thousands of tasks. */
  const fresh = (): void => {
    if (store.version === version) return;
    version = store.version;
    const inactive = readInactive(store, reader);
    const spans = readSpans(store, reader, 'stored', inactive);
    load = loadRows(resources, calendars.calendar, calendars.calendars);
    fillLoad(load, store, reader, spans, inactive);
    loadAt = new Map(load.map((l) => [l.id, l]));
    rows = new Map();
    cells = new WeakMap();
    for (const id of store.ids()) {
      const r = store.get(id) as R;
      const span = spans.get(id);
      const list = reader.assignments(r);
      const cal = reader.calendarOf(r);
      const kind = reader.kind(r);
      const works = kind === 'task' && span !== undefined && span.end > span.start && !inactive.has(id) && list.length > 0;
      const grow = works && span.segments === undefined && reader.times.start(r) !== undefined && reader.times.actual(r)?.end === undefined && fixedOf(fields, r) !== 'duration';
      const parent = readField<R, Id>(r, fields.parent as never);
      const shared = { task: id, cal, grow, ...(works && { work: { span, list } }) };
      const task: Held = { ...shared, id, name: nameOf(id), ...(parent !== undefined && { parent }), at: list.map((_, i) => i), children: [] };
      rows.set(id, task);
      if (kind !== 'task') continue;
      const seen = new Map<Id, number>();
      list.forEach((a, i) => {
        const nth = seen.get(a.resource) ?? 0;
        seen.set(a.resource, nth + 1);
        const row: Held = { ...shared, id: JSON.stringify([id, a.resource, ...(nth ? [nth] : [])]), resource: a.resource, name: names.get(a.resource) ?? String(a.resource), parent: id, at: [i], children: [] };
        rows.set(row.id, row);
      });
    }
    ids = [...rows.keys()];
    for (const row of rows.values()) if (row.parent !== undefined && row.resource === undefined) rows.get(row.parent)?.children.push(row);
  };

  const cellsOf = (row: Held, periods: readonly Period[], path: ReadonlySet<Held> = new Set()): readonly Cell[] => {
    let held = cells.get(row);
    if (!held) cells.set(row, (held = new Map()));
    const known = held.get(periods);
    if (known) return known;
    const { work } = row;
    let out: readonly Cell[];
    if (work) {
      const loads = row.resource === undefined ? undefined : loadAt.get(row.resource);
      const booked = loads && loadIn(loads, periods);
      out = periods.map((p, i) => {
        const inside = row.at.some((k) => bookable(work.span, work.list[k]!, row.cal, p) > 0);
        if (!inside) return { work: null, open: row.grow && p.start >= work.span.end && row.at.some((k) => work.list[k]!.start === undefined && work.list[k]!.duration === undefined) && row.cal.workBetween(p.start, p.end) > 0 };
        const minutes = row.at.reduce((sum, k) => sum + bookedWork(work.span, work.list[k]!, row.cal, p), 0);
        const l = booked?.[i];
        return { work: minutes, open: true, ...(l && minutes > 0 && overAllocated(l.load, l.available) && { over: l }) };
      });
    } else if (row.resource === undefined && row.children.length && !path.has(row)) {
      // A summary: what the tasks under it book. A loop of parents ends here.
      const inner = new Set(path).add(row);
      const under = row.children.map((c) => cellsOf(c, periods, inner));
      out = periods.map((_, i) => ({ open: false, work: under.reduce<number | null>((sum, c) => (c[i]!.work === null ? sum : (sum ?? 0) + c[i]!.work!), null) }));
    } else out = periods.map(() => ({ work: null, open: false }));
    held.set(periods, out);
    return out;
  };
  /** All the time there is, as one period: what the total is counted over. */
  const EVER: readonly Period[] = [{ start: -Infinity as Minute, end: Infinity as Minute }];
  const totalOf = (row: Held, path: ReadonlySet<Held> = new Set()): number | null => {
    const { work } = row;
    if (work) return row.at.reduce((sum, k) => sum + bookedWork(work.span, work.list[k]!, row.cal), 0);
    if (row.resource !== undefined || path.has(row)) return null;
    const inner = new Set(path).add(row);
    return row.children.reduce<number | null>((sum, c) => ((n) => (n === null ? sum : (sum ?? 0) + n))(totalOf(c, inner)), null);
  };
  const total = (row: WorkRow): number | null => {
    let held = cells.get(row);
    if (!held) cells.set(row, (held = new Map()));
    let known = held.get(EVER);
    if (!known) held.set(EVER, (known = [{ work: totalOf(row as Held), open: false }]));
    return known[0]!.work;
  };

  const hours = (work: number | null): number | null => (work === null ? null : work / 60);
  const shown = new Intl.NumberFormat(options.locale, { maximumFractionDigits: 2 });
  const parse = (value: (row: WorkRow) => number | null) => (text: string, row: WorkRow): Scalar | Error => {
    const s = text.trim();
    if (s === '') return null;
    const now = value(row);
    // The text of the cell itself reads back as the value it stands for: 20 minutes show as 0.33.
    if (now !== null && s === plain(now)) return now;
    if (/^\d+(?:\.\d+|,\d\d?)?$/.test(s)) return Number(s.replace(',', '.'));
    const length = parseDuration(s, { basis: 'work', ...day }, msg.units);
    return typeof length === 'number' ? length / 60 : new Error(msg.notHours(text));
  };
  const typed = (v: Scalar): number => (typeof v === 'number' && v > 0 ? Math.round(v * 60) : 0);
  const column = (
    id: string,
    header: string,
    minutes: (row: WorkRow) => number | null,
    edit: { open(row: Held): boolean; set(row: Held, minutes: number): TaskWork; over?(row: Held): string | undefined },
  ): ColumnDef<WorkRow> => {
    const value = (row: WorkRow): number | null => hours(minutes(row));
    return {
      id,
      header,
      type: 'number',
      width: 128,
      // Hours of one day are no order to put a plan in, and a sort would part the people from their task.
      sortable: false,
      filterable: false,
      value,
      format: (v) => (typeof v === 'number' ? plain(v) : ''),
      render(el, v, row) {
        el.textContent = typeof v === 'number' ? shown.format(v) : '';
        const over = edit.over?.(row as Held);
        if (over === undefined) return;
        const mark = el.ownerDocument.createElement('strong');
        mark.textContent = '!';
        mark.title = over;
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', over);
        // Through the style object: a page whose CSP refuses inline styles allows it.
        mark.style.color = 'var(--fs-danger,#dc2626)';
        mark.style.marginInlineStart = '4px';
        el.append(mark);
      },
      parse: parse(value),
      editable: (row) => edit.open(row as Held),
      set: (row, v) => ({ ...row, work: edit.set(row as Held, typed(v)) }) as WorkRow,
    };
  };

  const listeners = new Set<() => void>();
  const transact = (write: (draft: GridDraft<WorkRow>) => void): unknown => {
    fresh();
    const now = new Map<Id, TaskWork>();
    write({
      // Cells of one task in one paste build on each other: a later one sees what an earlier one made of the task.
      update(id, patch) {
        const row = rows.get(id);
        if (!row?.work) return;
        const before = now.get(row.task) ?? row.work;
        const next = patch({ ...row, work: before } as WorkRow) as Held;
        if (next.work && next.work !== before) now.set(row.task, next.work);
      },
    });
    if (now.size === 0) return null;
    const put = (d: Pick<Draft<R>, 'update'>): void => {
      for (const [task, work] of now) d.update(task, (r) => writeWork(reader, r, rows.get(task)!.work!.span, work, true));
    };
    if (typeof options.readOnly === 'function' && options.scheduler) {
      const result = options.scheduler.preview(put);
      // A scheduler that answers later cannot be waited for here, as in the Gantt's own table.
      if ('ok' in result && result.ok)
        for (const id of result.tasks.keys()) {
          const r = now.has(id) ? undefined : store.get(id);
          if (r !== undefined && reader.kind(r) !== 'summary' && locked(r)) throw new Error(msg.readOnly(nameOf(id)));
        }
    }
    try {
      return store.transact(put);
    } catch (err) {
      if (err instanceof ScheduleRefusal) throw new Error(msg.refused(err.refusal, nameOf), { cause: err });
      if (err instanceof OverlapRefusal) throw new Error(msg.overlap(nameOf(err.record), names.get(err.resource) ?? String(err.resource), err.start, err.end), { cause: err });
      throw err;
    }
  };

  return {
    source: {
      ids: () => (fresh(), ids),
      get: (id) => (fresh(), rows.get(id)),
      subscribe(listener) {
        const off = store.subscribe(listener);
        listeners.add(listener);
        return () => {
          off();
          listeners.delete(listener);
        };
      },
      transact,
      undo: () => (options.readOnly === true ? undefined : store.undo()),
      redo: () => (options.readOnly === true ? undefined : store.redo()),
      editable(id) {
        fresh();
        const row = rows.get(id);
        const r = row && store.get(row.task);
        return row?.work !== undefined && r !== undefined && !locked(r);
      },
    },
    query: { parent: (row) => row.parent },
    columns({ unit, from, to }) {
      const weekStart = options.weekStart ?? 1;
      const periods: Period[] = [];
      const step = { unit };
      for (let at = unitStart(step, from, weekStart, options.calendarSystem); at < to; ) {
        const end = addUnits(step, at, 1, options.calendarSystem);
        periods.push({ start: at, end });
        at = end;
      }
      const text = new Intl.DateTimeFormat(options.locale, { ...DAY_FIELDS[unit], timeZone: 'UTC', calendar: options.calendarSystem ?? 'gregory' });
      const title = ({ start, end }: Period): string => (unit === 'week' ? text.formatRange(start * 60_000, (end - 1) * 60_000) : text.format(start * 60_000));
      return [
        { id: 'name', header: msg.taskField, value: (row) => row.name, width: 200, pin: 'start' },
        {
          ...column('total', msg.totalWork, total, {
            open: (row) => total(row) !== null,
            set(row, minutes) {
              const { span, list } = row.work!;
              const had = row.at.map((k) => bookedWork(span, list[k]!, row.cal));
              const weights = had.some((n) => n > 0) ? had : row.at.map((k) => bookable(span, list[k]!, row.cal) * (list[k]!.units || 1));
              const sum = weights.reduce((a, b) => a + b, 0);
              if (!(sum > 0)) return row.work!;
              const next = [...list];
              row.at.forEach((k, i) => (next[k] = spreadWork(span, list[k]!, row.cal, (minutes * weights[i]!) / sum)));
              return { span, list: next };
            },
          }),
          width: 128,
        },
        ...periods.map((p, i) =>
          column(String(p.start), title(p), (row) => cellsOf(row as Held, periods)[i]!.work, {
            open: (row) => cellsOf(row, periods)[i]!.open,
            set: (row, minutes) => typeWork(row.work!, row.at, row.cal, p, minutes, row.grow),
            over(row) {
              const { over } = cellsOf(row, periods)[i]!;
              return over && msg.load({ resource: row.name, start: p.start, end: p.end, ...over, over: true });
            },
          }),
        ),
      ];
    },
    setCalendars(next) {
      calendars = next;
      reader.setCalendars(next);
      version = -1;
      for (const listener of listeners) listener();
    },
  };
}
