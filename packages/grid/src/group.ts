/**
 * Grouping by columns as plain data: the levels `ColumnState.group` asks for, as `deriveRows` takes them and as a
 * server does, and the text of a calendar cell, which the pivot's date levels show too.
 */
import { bucketStart, type BucketOptions, type BucketUnit, type GroupItem, type GroupLevel, type Scalar } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { dateText, type DateFields, type DateTextOptions } from '@flowact/time';
import { optionText, timeOf, timeText, type Column, type ColumnGroup } from './columns.ts';
import type { GridMessages } from './messages.ts';

/** The calendar of the date cells, the one the labels show (`calendarSystem` or the locale's); undefined for Gregorian. */
export const pivotCalendar = (text: DateTextOptions): string | undefined => {
  const calendar = dateText(text, { year: 'numeric' }).resolvedOptions().calendar;
  return calendar === 'gregory' || calendar === 'iso8601' ? undefined : calendar;
};

/** The text of a calendar cell by its start, in the grid's locale and calendar. */
export function unitText(options: DateTextOptions, msgs: Pick<GridMessages, 'pivotWeek' | 'pivotQuarter'>): Readonly<Record<BucketUnit, (from: number) => string>> {
  const calendarSystem = pivotCalendar(options);
  const format = (fields: DateFields): ((t: number) => string) => {
    const f = dateText(options, fields);
    return (t) => f.format(t);
  };
  const day = format({ year: 'numeric', month: 'short', day: 'numeric' });
  const year = format({ year: 'numeric' });
  const monthPart = dateText({ locale: 'en-US', ...(calendarSystem && { calendarSystem }) }, { month: 'numeric', numberingSystem: 'latn' });
  const quarter = (t: number): number => Math.floor((Number(monthPart.formatToParts(t).find((p) => p.type === 'month')?.value) - 1) / 3) + 1;
  return {
    day,
    week: (t) => msgs.pivotWeek(day(t)),
    month: format({ year: 'numeric', month: 'short' }),
    quarter: (t) => msgs.pivotQuarter(quarter(t), year(t)),
    year,
  };
}

export interface GroupText {
  readonly msgs: Pick<GridMessages, 'empty' | 'pivotWeek' | 'pivotQuarter'>;
  readonly text: DateTextOptions;
  readonly weekStart?: number | undefined;
}

/** The weeks and the calendar a filter that moves with the day counts in: those of the groups. */
export const datesOf = ({ text, weekStart }: Omit<GroupText, 'msgs'>): BucketOptions => {
  const calendarSystem = pivotCalendar(text);
  return { ...(weekStart !== undefined && { weekStart }), ...(calendarSystem && { calendarSystem }) };
};

/** What `bucketStart` needs besides the unit, only where it is not the default. */
const cellsOf = (unit: BucketUnit, { text, weekStart }: Omit<GroupText, 'msgs'>): BucketOptions => {
  if (unit === 'week') return weekStart === undefined || weekStart === 1 ? {} : { weekStart };
  const calendarSystem = unit === 'day' ? undefined : pivotCalendar(text);
  return calendarSystem ? { calendarSystem } : {};
};

/** The levels as a server reads them. */
export const groupItems = (group: readonly ColumnGroup[], text: Omit<GroupText, 'msgs'>): readonly GroupItem[] => group.map((g) => (g.unit ? { ...g, ...cellsOf(g.unit, text) } : g));

/**
 * The levels as `deriveRows` reads them, over resolved columns; one of a column that is not here is left out. A date
 * level's value is the first day of its cell, `YYYY-MM-DD`. A value that is no date groups by itself, and empty text
 * is one group with null.
 */
export function groupLevels<R>(cols: readonly Column<R>[], group: readonly ColumnGroup[], text: GroupText): readonly GroupLevel<R>[] {
  const read = (c: Column<R>, r: R): Scalar => {
    const v = c.value(r);
    return v === '' ? null : v;
  };
  return group.flatMap(({ col, unit }): GroupLevel<R>[] => {
    const c = cols.find((x) => x.id === col);
    if (!c) return [];
    if (!unit) return [{ value: (r) => read(c, r), ...(c.compare && { compare: c.compare }), label: (v) => (v === null ? text.msgs.empty : c.screen ? c.screen(v) : optionText(c, v)) }];
    const cells = cellsOf(unit, text);
    /** By day, since a calendar cell depends on the day only and some calendars are slow to read. */
    const starts = new Map<number, string | null>();
    const startOf = (wall: number): string | null => {
      const day = Math.floor(wall / 86_400_000);
      let s = starts.get(day);
      if (s === undefined) {
        try {
          s = timeText({ wall: bucketStart(unit, wall as WallTime, cells), dateOnly: true });
        } catch {
          s = null; // outside the years a cell can start in, or a quarter in a calendar without quarters
        }
        starts.set(day, s);
      }
      return s;
    };
    let units: ReturnType<typeof unitText> | undefined;
    return [
      {
        value(r) {
          const v = read(c, r);
          const t = typeof v === 'string' ? timeOf(v) : undefined;
          return (t && startOf(t.wall)) ?? v;
        },
        label(v) {
          if (v === null) return text.msgs.empty;
          const t = typeof v === 'string' ? timeOf(v) : undefined;
          return t ? (units ??= unitText(text.text, text.msgs))[unit](t.wall) : optionText(c, v);
        },
      },
    ];
  });
}
