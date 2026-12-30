import type { ColumnDef } from '@flowact/grid';
import { readField, writeField, type TaskDurationUnit, type TaskKind } from '@flowact/scheduling';
import { formatDuration, formatElapsed, parseDuration, parseElapsed, type DurationBasis, type ElapsedText } from '@flowact/time-editor';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';
import type { WorkDay } from './predecessors.ts';
import type { GanttFields } from './tasks.ts';

export interface DurationColumnOptions {
  /** Default `messages.durationColumn`. */
  readonly header?: string;
  /** The work day a work length's `d` and `w` count with. Default 8 hours, 5 days. */
  readonly workDay?: WorkDay;
  /** The Gantt's `messages`: the header, the text for input that does not read, the unit letters (`units`) and the elapsed mark (`elapsed`). */
  readonly messages?: Partial<GanttMessages>;
}

/** A length and what it counts: work minutes on the task's calendar, or clock minutes. */
interface Length {
  readonly minutes: number | undefined;
  readonly elapsed: boolean;
}

/** A grid column that holds text and sorts by a number. `sortValue` is `Column.sortValue`, which the grid reads. */
export type DurationColumn<R> = ColumnDef<R> & { sortValue(record: R): number | null };

/**
 * A grid column that shows and edits a task's length in the unit the task keeps it in: a work length such as `1d 4h`
 * on the task's calendar, or a clock length such as `1ed` or `24eh` where `fields.durationUnit` reads `elapsed`, the
 * notation Microsoft Project writes an elapsed duration in. Typing a clock length writes `fields.durationUnit` too,
 * typing a work length writes it back; with no unit field mapped a clock length is refused with
 * `messages.notElapsed` and nothing is written, so clock minutes are never stored as working minutes.
 * The cell value is the text, so copy, paste and the CSV export all carry the unit the cell shows, and a filter reads
 * that text; sorting alone goes by the stored minutes, through `sortValue`. A milestone and a summary carry no unit,
 * so their cells read and write work lengths alone.
 */
export function durationColumn<R>(fields: GanttFields<R>, options: DurationColumnOptions = {}): DurationColumn<R> {
  const field = fields.duration;
  if (field === undefined) throw new RangeError('durationColumn needs fields.duration');
  const unitField = fields.durationUnit;
  const day = options.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  const work: DurationBasis = { basis: 'work', hoursPerDay: day.hoursPerDay, daysPerWeek: day.daysPerWeek };
  const how: ElapsedText = { units: msg.units, elapsed: msg.elapsed };
  /** Only a task has a length to measure, so only a task carries a unit (`ScheduleTask`). */
  const isTask = (r: R): boolean => (readField<R, TaskKind>(r, fields.kind) ?? 'task') === 'task';
  const text = ({ minutes, elapsed }: Length): string =>
    minutes === undefined ? '' : elapsed ? formatElapsed(minutes, how) : formatDuration(minutes, work, msg.units);

  const read = (r: R): Length => {
    const raw = typeof field === 'object' ? field.read(r) : (r[field] as number | null | undefined);
    return { minutes: raw == null ? undefined : Math.round(raw), elapsed: isTask(r) && readField<R, TaskDurationUnit>(r, unitField) === 'elapsed' };
  };
  /** The text as a length, an Error for text that is no length, null for blank. */
  const parsed = (typed: string, r: R): Length | null | Error => {
    const minutes = parseDuration(typed, work, msg.units);
    if (minutes === null) return null;
    // Work wins where both could read the text, as a lag does, so what reads today keeps its meaning.
    if (minutes !== undefined) return { minutes, elapsed: false };
    const clock = parseElapsed(typed, how);
    if (clock === undefined) return new Error(msg.notDuration(typed));
    if (unitField === undefined || !isTask(r)) return new Error(msg.notElapsed(typed));
    return { minutes: clock, elapsed: true };
  };

  return {
    id: 'duration',
    header: options.header ?? msg.durationColumn,
    width: 96,
    align: 'end',
    value: (r) => text(read(r)),
    sortValue: (r) => read(r).minutes ?? null,
    parse: (typed, r) => {
      const next = parsed(typed, r);
      return next instanceof Error ? next : text(next ?? { minutes: undefined, elapsed: false });
    },
    set(r, v) {
      const next = parsed(typeof v === 'string' ? v : '', r);
      if (next instanceof Error) throw next;
      const now = read(r);
      const minutes = next?.minutes;
      const elapsed = next?.elapsed === true;
      if (minutes === now.minutes && elapsed === now.elapsed) return r;
      const out = typeof field === 'object' ? field.write(r, minutes ?? null) : writeField<R, number>(r, field, minutes);
      return unitField !== undefined && isTask(r) && elapsed !== now.elapsed ? writeField<R, TaskDurationUnit>(out, unitField, elapsed ? 'elapsed' : 'work') : out;
    },
  };
}
