import type { WorkCalendar } from '@flowact/scheduling';
import { cellsIn, spanX, type TickCell, type TimeScale, type UnitStep } from './scale.ts';

/**
 * Runs of cells of `cell` (default: the scale's bottom row) with no working minute, merged, inside
 * the pixel window `[left, right)`. Shading by cell keeps a day zoom from striping every night:
 * a whole timeline cell is marked non-working.
 */
export function nonWorkingRuns(scale: TimeScale, calendar: WorkCalendar, left: number, right: number, cell: UnitStep = scale.rows.at(-1) ?? { unit: 'day' }): readonly TickCell[] {
  const cells = cellsIn(scale, cell, left, right);
  const first = cells[0];
  const last = cells.at(-1);
  if (!first || !last) return [];
  const work = calendar.workingIntervals(first.start, last.end);
  const out: TickCell[] = [];
  let w = 0;
  for (const c of cells) {
    while (w < work.length && work[w]![1] <= c.start) w++;
    const working = w < work.length && work[w]![0] < c.end;
    if (working) continue;
    const prev = out.at(-1);
    if (prev && prev.end === c.start) out[out.length - 1] = { start: prev.start, end: c.end, ...spanX(scale, prev.start, c.end) };
    else out.push(c);
  }
  return out;
}
