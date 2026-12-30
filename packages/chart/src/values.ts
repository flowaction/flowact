import type { TimeField, TimeValue } from '@flowact/time';

/** Values that records hold at their times, one line a series, such as the cells of a Grid selection. */
export interface ValueData<R> {
  readonly kind: 'values';
  /** In any order. Records at the same time keep this order on their lines. */
  readonly records: readonly R[];
  /**
   * Each record's time, its point's x. Only `read` is called, with the chart's `zone`. A record whose time is empty or
   * unreadable is left out.
   */
  readonly time: Pick<TimeField<R>, 'read'>;
  /** One line each, in legend and color slot order. */
  readonly series: readonly ValueSeries<R>[];
}

export interface ValueSeries<R> {
  /** The line's name in the legend, the table, and what the keyboard announces. */
  readonly label: string;
  /** The record's value on this line. Null or anything but a finite number leaves the record off this line only. */
  value(record: R): number | null;
}

/** A record with a time and a value on at least one line: its time, then its value on each line or null. */
export interface ValueRow {
  readonly time: TimeValue;
  readonly values: readonly (number | null)[];
  /** The record the row was read from, which a press on its point reports. */
  readonly record: unknown;
}

/** The rows of `d` in time order, each read once with `zone`. */
export function readValues<R>(d: ValueData<R>, zone: string): ValueRow[] {
  const rows: ValueRow[] = [];
  for (const r of d.records) {
    const time = d.time.read(r, zone);
    if (!time) continue;
    const values = d.series.map((s) => {
      const v = s.value(r);
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    });
    if (values.some((v) => v !== null)) rows.push({ time, values, record: r });
  }
  // A stable sort, so records at the same time stay in record order.
  return rows.sort((a, b) => a.time.wall - b.time.wall);
}
