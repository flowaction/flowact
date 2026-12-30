/**
 * The chart performance page's change list: 40 records made open the day before 1900-01-01, then on each of the next
 * 99,999 days, at 12:00 UTC, one record, picked by a fixed pseudo-random sequence, moves between open and done. Over
 * the 100,000 day buckets from 1900-01-01 both series rise and fall from day to day.
 */
import type { FieldChange } from '@flowact/data';
import type { Instant, WallTime } from '@flowact/recurrence';

const DAY = 86_400_000;
export const DAYS = 100_000;
const RECORDS = 40;
const START = Date.UTC(1900, 0, 1);

/** The bucket range, on the wall clock. */
export const RANGE = { from: START as WallTime, to: (START + DAYS * DAY) as WallTime };

/** The changes, and `open[i]`: how many records are open at the `i`-th day edge from 1900-01-01, the line's points. */
export function perfChanges(): { changes: FieldChange[]; open: number[] } {
  const state = Array<string>(RECORDS).fill('open');
  const changes: FieldChange[] = state.map((after, id) => ({ id, field: 'state', at: (START - DAY) as Instant, after }));
  const open = [RECORDS, RECORDS];
  let seed = 1;
  for (let d = 1; d < DAYS; d++) {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    const id = seed % RECORDS;
    const before = state[id]!;
    state[id] = before === 'open' ? 'done' : 'open';
    changes.push({ id, field: 'state', at: (START + d * DAY + DAY / 2) as Instant, before, after: state[id] });
    open.push(open.at(-1)! + (before === 'open' ? -1 : 1));
  }
  return { changes, open };
}
