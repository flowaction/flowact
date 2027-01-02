import type { ColumnDef } from '@flowact/grid';
import type { Id, RowSource, Scalar } from '@flowact/data';
import { assignmentField, loadItems, overAllocated, resourceLoad, type Assignment, type Capacity, type LoadItem, type Minute, type ResourceSource, type WorkCalendar } from '@flowact/scheduling';
import { indexIntervals, type IntervalIndex } from '@flowact/virtual';
import { readInactive, type GanttFields, type TaskReader, type TaskSpan } from './tasks.ts';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';

/** The resources a Gantt shows load for and the assignment column offers. */
export interface GanttResources<U> extends ResourceSource<U> {
  /** Shown in the load panel and the assignment column. Default: the id as text. */
  name?(resource: U): string;
}

/** One resource row of the load panel. */
export interface LoadRow {
  readonly id: Id;
  readonly name: string;
  /** Where its available minutes come from: its own calendar, or the default one. `Gantt.setCalendars` replaces it. */
  calendar: WorkCalendar;
  readonly capacity: Capacity;
  items: readonly LoadItem[];
  /** The task of each of `items`. */
  tasks: readonly Id[];
  index: IntervalIndex<number>;
}

/** What a resource has to do in one period, and the tasks that ask for it (`GanttOptions.loadSelection`). */
export interface LoadSelection {
  readonly resource: Id;
  readonly start: Minute;
  /** Exclusive. */
  readonly end: Minute;
  /** Booked work minutes, units included. */
  readonly load: number;
  /** Capacity times the resource's working minutes. */
  readonly available: number;
  /** `load` exceeds `available`. */
  readonly over: boolean;
  /** The tasks that book the resource in the period, in store order, those in a collapsed branch too. */
  readonly ids: readonly Id[];
}

const EMPTY = indexIntervals<number>([]);

/** The rows of `resources`, read once, in their order. Load items are filled in by `fillLoad`. */
export function loadRows<U>(resources: GanttResources<U>, calendar: WorkCalendar, calendars: ReadonlyMap<string, WorkCalendar> | undefined): LoadRow[] {
  const out: LoadRow[] = [];
  for (const id of resources.records.ids()) {
    const r = resources.records.get(id);
    if (r === undefined) continue;
    const key = resources.calendar?.(r);
    out.push({
      id,
      name: resources.name?.(r) ?? String(id),
      calendar: (key === undefined ? undefined : calendars?.get(key)) ?? calendar,
      capacity: resources.capacity?.(r) ?? 1,
      items: [],
      tasks: [],
      index: EMPTY,
    });
  }
  return out;
}

/**
 * Sets each row's load items from the bars as drawn: every task with dates, over each assignment's interval
 * (`loadItems`) on the task's resolved calendar. Summaries, milestones, inactive tasks (`inactive`), and records
 * without dates carry no load. Nothing is written.
 */
export function fillLoad<R>(rows: readonly LoadRow[], source: RowSource<R>, reader: TaskReader<R>, spans: ReadonlyMap<Id, TaskSpan>, inactive = readInactive(source, reader)): void {
  const at = new Map(rows.map((row, i) => [row.id, i]));
  const items: LoadItem[][] = rows.map(() => []);
  const tasks: Id[][] = rows.map(() => []);
  for (const [id, span] of spans) {
    if (span.kind !== 'task' || span.end <= span.start || inactive.has(id)) continue;
    const r = source.get(id);
    const list = r === undefined ? [] : reader.assignments(r);
    if (!list.length) continue;
    const calendar = reader.calendarOf(r!);
    for (const a of list) {
      const i = at.get(a.resource);
      if (i === undefined) continue;
      for (const item of loadItems(span, a, calendar)) {
        items[i]!.push(item);
        tasks[i]!.push(id);
      }
    }
  }
  rows.forEach((row, i) => {
    row.items = items[i]!;
    row.tasks = tasks[i]!;
    row.index = indexIntervals(row.items.map((it, k) => ({ id: k, lo: it.start, hi: it.end })));
  });
}

/** `row`'s load in each period, from only the items that overlap them. `periods` are in order and do not overlap. */
export function loadIn(row: LoadRow, periods: readonly { readonly start: Minute; readonly end: Minute }[]): readonly { readonly load: number; readonly available: number }[] {
  const first = periods[0];
  const last = periods.at(-1);
  const items = first && last ? row.index.query({ start: first.start, end: last.end }).map((k) => row.items[k]!) : [];
  return resourceLoad(items, periods, row.calendar, row.capacity);
}

/** `row`'s load in the one period, with the tasks that book work in it. */
export function loadOf(row: LoadRow, period: { readonly start: Minute; readonly end: Minute }): LoadSelection {
  const { start, end } = period;
  const { load, available } = loadIn(row, [{ start, end }])[0]!;
  const asked = row.index.query({ start, end }).filter((k) => resourceLoad([row.items[k]!], [{ start, end }], row.calendar, row.capacity)[0]!.load > 0);
  return { resource: row.id, start, end, load, available, over: overAllocated(load, available), ids: [...new Set(asked.sort((a, b) => a - b).map((k) => row.tasks[k]!))] };
}

export interface AssignmentListColumnOptions {
  /** Default `messages.resourceColumn`. */
  readonly header?: string;
  /** The Gantt's `messages`: the header, and the texts for an item that does not read. */
  readonly messages?: Partial<GanttMessages>;
}

/** One item of assignment text: a resource and the units it reads, 1 where the text gives none. */
interface Item {
  readonly name: string;
  readonly units: number;
}

/** Why an item of assignment text does not read, with the text that did not: no resource has that name, or its units are not a number. */
type ItemError = { readonly kind: 'resource' | 'units'; readonly text: string };

export const UNITS = (u: number): string => (u === 1 ? '' : ` ${Math.round(u * 1e6) / 1e4}%`);

/**
 * One item read: a resource name, then optionally `*` (a mark the format writes, not a value), then optionally units
 * as a percentage. The units are the last space-separated word when it ends in `%`.
 */
function readItem(s: string): Item | ItemError {
  let rest = s.trim();
  let units = 1;
  if (rest.endsWith('%')) {
    const cut = rest.lastIndexOf(' ');
    const token = rest.slice(cut + 1, -1);
    const n = Number(token);
    if (cut >= 0) {
      if (token === '' || !Number.isFinite(n) || n < 0) return { kind: 'units', text: rest.slice(cut + 1) };
      units = n / 100;
      rest = rest.slice(0, cut).trim();
    }
  }
  if (rest.endsWith('*')) rest = rest.slice(0, -1).trim();
  return { name: rest, units };
}

/**
 * A grid column showing every resource on a task as text such as `Ann 50%, Bob` and editing it in the text editor.
 * Items split on `,`; each is a resource name, `*` where the assignment has phases, and its units as a percentage
 * unless they are 1. A name is written as itself only where it is that resource's alone, holds no comma, and reads
 * back as itself with units 1, so `Team 50%` and `Star*` are written as their ids; no two resources share a text.
 *
 * A commit writes the `assignments` field alone. An item naming a resource already on the task keeps that object and
 * its other keys (`delay`, `phases`, a span), changing its units only where they write different text; a new one is
 * `{ resource }` with `units` unless they are 1; assignments to resources not in `resources` are not shown and kept. Text that reads as the
 * list already there writes nothing. Text naming no resource, or with units that are not a number, returns an Error
 * from `parse`, which the grid shows while the editor stays open.
 *
 * `fields.assignments` must be a key or an `AssignmentField` that writes; `AssignmentField.max` is not enforced here,
 * so a field that holds one assignment wants `assignmentColumn` instead.
 */
export function assignmentListColumn<R, U>(fields: Pick<GanttFields<R>, 'assignments'>, resources: GanttResources<U>, options: AssignmentListColumnOptions = {}): ColumnDef<R> {
  if (fields.assignments === undefined) throw new RangeError('assignmentListColumn needs fields.assignments');
  const field = assignmentField(fields.assignments);
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  // A name is a resource's own only when no other resource answers to it and it carries no comma; else its id is.
  const seen = new Map<string, number>();
  const ids: Id[] = [];
  for (const id of resources.records.ids()) {
    const u = resources.records.get(id);
    if (u === undefined) continue;
    ids.push(id);
    const name = resources.name?.(u) ?? String(id);
    seen.set(name, (seen.get(name) ?? 0) + 1);
  }
  const text = new Map<Id, string>();
  for (const id of ids) {
    const name = resources.name?.(resources.records.get(id)!) ?? String(id);
    const read = readItem(name);
    // A name the format cannot write back is its own only if it reads as itself: `Team 50%` and `Star*` do not.
    const own = name !== '' && seen.get(name) === 1 && !name.includes(',') && !('kind' in read) && read.name === name && read.units === 1;
    text.set(id, own ? name : String(id));
  }
  // Two resources must never be written the same way: one that shares its text falls back to its id, which is its own.
  for (let again = true; again; ) {
    again = false;
    const count = new Map<string, number>();
    for (const t of text.values()) count.set(t, (count.get(t) ?? 0) + 1);
    for (const id of ids)
      if (count.get(text.get(id)!)! > 1 && text.get(id) !== String(id)) {
        text.set(id, String(id));
        again = true;
      }
  }
  // An id is read as its resource too, unless another resource is written that way.
  const byText = new Map([...text].map(([id, t]) => [t, id] as const));
  for (const id of ids) if (!byText.has(String(id))) byText.set(String(id), id);

  const value = (r: R): string =>
    field
      .read(r)
      .filter((a) => text.has(a.resource))
      .map((a) => `${text.get(a.resource)!}${a.phases?.length ? '*' : ''}${UNITS(a.units ?? 1)}`)
      .join(', ');

  /** `text` as a list of resources and units, or the first item that does not read. */
  const parsed = (typed: string): Item[] => {
    const out: Item[] = [];
    for (const part of typed.split(',')) {
      if (!part.trim()) continue;
      const item = readItem(part);
      if ('kind' in item) throw new Error(item.kind === 'units' ? msg.notUnits(item.text) : msg.unknownResource(item.text));
      if (!byText.has(item.name)) throw new Error(msg.unknownResource(item.name));
      out.push(item);
    }
    return out;
  };

  const set = (r: R, v: Scalar): R => {
    const typed = typeof v === 'string' ? v : '';
    if (typed === value(r)) return r;
    const items = parsed(typed);
    const old = field.read(r);
    const unused = old.filter((a) => text.has(a.resource));
    const next: Assignment[] = items.map((item) => {
      const resource = byText.get(item.name)!;
      const k = unused.findIndex((a) => a.resource === resource);
      if (k < 0) return item.units === 1 ? { resource } : { resource, units: item.units };
      const was = unused.splice(k, 1)[0]!;
      // The text rounds, so units that write the same text are the units that are there: 2/3 stays 2/3, not 0.666667.
      return UNITS(was.units ?? 1) === UNITS(item.units) ? was : { ...was, units: item.units };
    });
    next.push(...old.filter((a) => !text.has(a.resource)));
    if (next.length === old.length && next.every((a, i) => a === old[i])) return r;
    return field.write(r, next);
  };

  return {
    id: 'assignmentList',
    header: options.header ?? msg.resourceColumn,
    width: 140,
    value,
    parse: (typed, r) => {
      if (typed.trim() === value(r)) return value(r);
      try {
        // The phase mark comes from the record, not from the text, so a reformat keeps it.
        const marked = new Set(field.read(r).flatMap((a) => (a.phases?.length ? [a.resource] : [])));
        return parsed(typed)
          .map((item) => {
            const id = byText.get(item.name)!;
            return `${text.get(id)!}${marked.has(id) ? '*' : ''}${UNITS(item.units)}`;
          })
          .join(', ');
      } catch (err) {
        return err as Error;
      }
    },
    set,
  };
}

/**
 * A grid column showing a task's first resource, with ` +N` for more, and changing it with the select editor. Choosing
 * a resource replaces the first one and keeps its units; choosing none removes it. Reads and writes through
 * `fields.assignments`.
 */
export function assignmentColumn<R, U>(fields: GanttFields<R>, resources: GanttResources<U>, options: { readonly header?: string } = {}): ColumnDef<R> {
  if (typeof options !== 'object') throw new TypeError('assignmentColumn takes its header in options: { header }');
  if (fields.assignments === undefined) throw new RangeError('assignmentColumn needs fields.assignments');
  const field = assignmentField(fields.assignments);
  const names = new Map<Id, string>();
  for (const id of resources.records.ids()) {
    const r = resources.records.get(id);
    if (r !== undefined) names.set(id, resources.name?.(r) ?? String(id));
  }
  const first = (r: R): Scalar => field.read(r)[0]?.resource ?? null;
  return {
    id: 'assignments',
    header: options.header ?? DEFAULT_MESSAGES.resourceColumn,
    type: 'set',
    options: [null, ...names.keys()],
    value: first,
    format(v, r) {
      if (v === null) return '';
      const more = first(r) === v ? field.read(r).length - 1 : 0;
      return `${names.get(v as Id) ?? String(v)}${more > 0 ? ` +${more}` : ''}`;
    },
    set(r, v) {
      const [head, ...rest] = field.read(r);
      const next: Assignment[] = v === null ? rest : [{ ...head, resource: v as Id }, ...rest.filter((a) => a.resource !== v)];
      return field.write(r, next);
    },
  };
}
