/**
 * The scheduler's shown occurrences as a `@flowact/export` sheet for `toXlsx`, one row per occurrence in the range the
 * scheduler shows. Name cells (headers, rule text) carry the text the scheduler shows; value cells carry the times.
 */
import type { Scalar } from '@flowact/data';
import { dateSerial, type Cell, type CellStyle, type CellValue, type Sheet } from '@flowact/export';
import type { SheetColumn, SheetOptions } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import { eventOccurrences } from './events.ts';
import { schedulerState } from './state.ts';
import { isoText } from './times.ts';
import type { Scheduler } from './view.ts';

const DAY = 86_400_000;

const styled = (cell: Cell, style: CellStyle): Cell =>
  cell !== null && typeof cell === 'object' && 'value' in cell ? { value: cell.value, style: { ...cell.style, ...style } } : { value: cell as CellValue, style };

/** A wall time as an Excel date cell, or a date-time cell when `allDay` is false; ISO text outside Excel's years. */
function timeCell(t: WallTime, allDay: boolean): Cell {
  const at = new Date(t);
  const day = { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
  const serial = dateSerial(day);
  if (serial === null) return isoText(t, allDay);
  return allDay ? day : { value: serial + (t - Math.floor(t / DAY) * DAY) / DAY, style: { format: 'datetime' } };
}

/** The sheet's columns by id, in their default order, with their default width in characters. */
const COLUMNS = { title: 32, start: 18, end: 18, zone: 20, rrule: 40 } as const;
type ColumnId = keyof typeof COLUMNS;

/**
 * Every occurrence the scheduler shows in its range, start ascending: the occurrences of `eventOccurrences` over
 * `scheduler.getRange()` less those of hidden groups, of other `member` keys, of records `filter` hides, and on hidden
 * weekdays only. Columns are title,
 * start and end in the display zone, the zone, and the repeat rule as the scheduler words it (ids `title`, `start`,
 * `end`, `zone`, `rrule`). Timed start and end are date-time cells; an all-day event's are date cells of its first and
 * last day, and its zone cell is empty. `options` picks, orders, renames, and formats those columns and styles the
 * occurrence cells as the grid's `gridSheet` options do: the style callback gets the occurrence's record (`R`, the record
 * type given to `createScheduler`) and the cell's value before any format (the start or end as display-zone ISO 8601
 * text, the zone name, the series' RRULE).
 */
export function schedulerSheet<R>(scheduler: Scheduler<R>, options: Omit<SheetOptions<R>, 'format' | 'autoFilter' | 'lists' | 'currency'> = {}): Sheet {
  const state = schedulerState.get(scheduler)?.();
  if (!state) throw new TypeError('schedulerSheet needs a scheduler made by createScheduler');
  const [opts, source, shows, , fmt, msgs, , , , , shown] = state;
  const { store } = opts;
  const zone = source.zone as string;
  const { from, to } = scheduler.getRange();
  const headers: Record<ColumnId, string> = { title: msgs.titleField, start: msgs.startField, end: msgs.endField, zone: msgs.zoneField, rrule: msgs.recurrenceField };
  const out = (options.columns ?? (Object.keys(COLUMNS) as ColumnId[]).map((id) => ({ id }))).map((c: SheetColumn) => {
    if (!Object.hasOwn(COLUMNS, c.id)) throw new RangeError(`schedulerSheet: no column ${JSON.stringify(c.id)}`);
    return c as SheetColumn & { readonly id: ColumnId };
  });
  const { style } = options;
  const rows: Cell[][] = [out.map((c) => ({ value: c.header ?? headers[c.id], style: { bold: true } }))];
  for (const o of eventOccurrences(source, scheduler.getRange())) {
    if (!shows(o)) continue;
    const record = store.get(o.id);
    let drawn = false;
    for (let d = Math.max(from, Math.floor(o.start / DAY) * DAY); d < to && !drawn; d += DAY) drawn = o.start < d + DAY && (o.end > d || o.start >= d) && shown(d);
    if (!drawn) continue;
    const rule = o.instance && opts.fields.rrule?.(store.get(o.instance.series));
    const last = o.allDay ? (Math.max(o.start, o.end - DAY) as WallTime) : o.end;
    const title = opts.title(record);
    const cells: Record<ColumnId, Cell> = { title: title || null, start: timeCell(o.start, o.allDay), end: timeCell(last, o.allDay), zone: o.allDay ? null : zone, rrule: rule ? fmt.rule(rule) : null };
    const values: Record<ColumnId, Scalar> | undefined = style && { title, start: isoText(o.start, o.allDay), end: isoText(last, o.allDay), zone: o.allDay ? null : zone, rrule: rule || null };
    rows.push(
      out.map((c) => {
        const s = { ...(c.format && { format: c.format }), ...(c.formatCode && { formatCode: c.formatCode }), ...(values && style?.({ record: record as R, column: c.id, value: values[c.id] })) };
        return Object.keys(s).length ? styled(cells[c.id], s) : cells[c.id];
      }),
    );
  }
  return { name: fmt.title(scheduler.getView(), scheduler.getRange()), rows, columns: out.map((c) => ({ width: COLUMNS[c.id] })), freeze: { rows: 1 } };
}
