import { createGrid, type ColumnDef, type ColumnState, type Grid, type GridSource } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import type { TimeField, TimeValue } from '@flowact/time';
import type { TimeEditorMessages, TimeEditorOptions } from '@flowact/time-editor';
import type { EventWriter } from './edit.ts';
import type { EventFields } from './events.ts';
import type { SchedulerMessages } from './messages.ts';
import { gridViews } from './state.ts';

const DAY = 86_400_000;

const shift = (v: TimeValue | null | undefined, days: number): TimeValue | null => (v?.dateOnly ? { wall: (v.wall + days * DAY) as WallTime, dateOnly: true } : (v ?? null));

/**
 * The grid cell field of a scheduler time. A `TimeField` reads and writes as it is, so a cell edit keeps the record's
 * notation; an exclusive date-only end (`endInclusive: false`) shows its last day, as the event editor does. A function
 * time goes through the writer, as a drag writes it, and an all-day end shows its last day.
 */
function cellTime<R>(fields: EventFields<R>, end: boolean, writer: EventWriter<R>): TimeField<R> {
  const t = end ? fields.end : fields.start;
  if (typeof t !== 'function') {
    if (!end || fields.endInclusive !== false) return t;
    return {
      ...(t.dateOnly !== undefined && { dateOnly: t.dateOnly }),
      read: (r, zone) => shift(t.read(r, zone), -1),
      write: (r, v, zone) => t.write(r, shift(v, 1), zone),
      ...(t.zone && { zone: t.zone.bind(t) }),
      ...(t.floating && { floating: t.floating.bind(t) }),
    };
  }
  const allDay = (r: R): boolean => fields.allDay?.(r) ?? false;
  return {
    read: (r) => ({ wall: (end && allDay(r) ? t(r) - DAY : t(r)) as WallTime, dateOnly: allDay(r) }),
    write(r, v) {
      if (!v) throw new RangeError('a function time cannot be emptied');
      return writer.write(r, { [end ? 'end' : 'start']: (end && v.dateOnly ? v.wall + DAY : v.wall) as WallTime });
    },
    floating: () => true,
  };
}

/** The grid view's columns: title, start, end, then the app's. */
export function gridViewColumns<R>(fields: EventFields<R>, title: (r: R) => string, writer: EventWriter<R>, msgs: Pick<SchedulerMessages, 'titleField' | 'startField' | 'endField'>, extra: readonly ColumnDef<R>[] = []): ColumnDef<R>[] {
  return [
    { id: 'title', header: msgs.titleField, width: 240, value: title, set: (r, v) => writer.write(r, { title: String(v ?? '') }) },
    { id: 'start', header: msgs.startField, width: 200, time: cellTime(fields, false, writer) },
    { id: 'end', header: msgs.endField, width: 200, time: cellTime(fields, true, writer) },
    ...extra,
  ];
}

/**
 * What the scheduler hands its grid view: the box to draw in, and a source that lists the shown month's records in their
 * unsorted order and refuses the writes the scheduler refuses.
 */
export interface SchedulerGridViewContext<R> {
  readonly container: HTMLElement;
  readonly source: GridSource<R>;
  readonly fields: EventFields<R>;
  readonly title: (r: R) => string;
  readonly writer: EventWriter<R>;
  readonly messages: SchedulerMessages;
  readonly zone: string;
  readonly label: string;
  /** The sort, filters and column settings of the previous month's grid. */
  readonly columnState: ColumnState | undefined;
  readonly timeEditorMessages: Partial<TimeEditorMessages> | undefined;
  /** The scheduler's `dateGrid`, `segmentedInput`, `locale`, `hourCycle` and `calendarSystem`, for the date cells and their editors. */
  readonly dateGrid: TimeEditorOptions['dateGrid'];
  readonly segmentedInput: TimeEditorOptions['segmentedInput'];
  readonly locale: string | undefined;
  readonly hourCycle: TimeEditorOptions['hourCycle'];
  readonly calendarSystem: string | undefined;
  /** The scheduler's `weekStart` as 0 Sunday to 6 Saturday, where the editors' date grid rows start. */
  readonly weekStart: number;
}

/** Draws the scheduler's grid view (`gridView` option); `schedulerGridView` makes the suite's. */
export type SchedulerGridView<R> = (context: SchedulerGridViewContext<R>) => Grid<R>;

/**
 * The `gridView` option: a `@flowact/grid` with Title, Start and End, then `columns`, whose ids must differ from
 * `title`, `start` and `end`. A separate export, so a scheduler without it does not bundle the grid. `schedulerScene`
 * draws the grid view of this grid only.
 */
export function schedulerGridView<R>(columns: readonly ColumnDef<R>[] = []): SchedulerGridView<R> {
  return (c) => {
    const grid = createGrid<R>(c.container, {
      source: c.source,
      columns: gridViewColumns(c.fields, c.title, c.writer, c.messages, columns),
      zone: c.zone,
      label: c.label,
      ...(c.columnState && { columnState: c.columnState }),
      ...(c.timeEditorMessages !== undefined && { timeEditorMessages: c.timeEditorMessages }),
      ...(c.dateGrid && { dateGrid: c.dateGrid }),
      ...(c.segmentedInput && { segmentedInput: c.segmentedInput }),
      ...(c.locale !== undefined && { locale: c.locale }),
      ...(c.hourCycle !== undefined && { hourCycle: c.hourCycle }),
      ...(c.calendarSystem !== undefined && { calendarSystem: c.calendarSystem }),
      weekStart: c.weekStart,
    });
    gridViews.set(c.container, grid as Grid<unknown>);
    return grid;
  };
}
