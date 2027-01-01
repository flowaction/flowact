// The points of the progress line, by hand: one day is 48 px.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, WorkCalendar, type DayHours, type Minute } from '@flowact/scheduling';
import { timeScale } from '@flowact/timeline';
import { progressLine, type ProgressPoint } from '../src/tasks.ts';

const at = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour });
const all: DayHours = [[0, 1440]];
const calendar = new WorkCalendar({ week: Array<DayHours>(7).fill(all) });
const zoom = { name: 'day', rows: [{ unit: 'day' as const }], pxPerDay: 48 };
const reached = (point: Partial<ProgressPoint>, direction?: 'rtl') => {
  const scale = timeScale({ start: at(1), end: at(11), zoom, ...(direction && { direction }) });
  const [, , mid] = progressLine(scale, at(5) as Minute, 0, 1, 30, () => ({ point: { kind: 'task', start: at(3), end: at(7), ...point }, calendar }));
  return mid && mid[0] / 48 + 1;
};

test('the line goes back for work behind the status date and on for work ahead', () => {
  assert.equal(reached({ progress: 0.25 }), 4, 'behind: one of four days');
  assert.equal(reached({ progress: 0.75 }), 6, 'ahead: three of four days');
  assert.equal(reached({ progress: 0.25 }, 'rtl'), 8, 'mirrored right to left');
  assert.equal(reached({ progress: 0 }), 3, 'due to start and not started');
  assert.equal(reached({ actualStart: at(3), remaining: 3 * 1440 }), 4, 'from the work left');
  assert.equal(reached({ progress: 0.75, parts: [{ start: at(3), end: at(4) }, { start: at(6), end: at(7) }] }), 6.5, 'by the work of a split task');
  assert.equal(reached({ progress: 1 }), 7, 'finished before it was due');
});

test('the line stays on the status date where nothing is behind or ahead', () => {
  assert.equal(reached({ progress: 0.5 }), undefined);
  assert.equal(reached({ progress: 1, end: at(4) }), undefined);
  assert.equal(reached({ start: at(6), progress: 0 }), undefined);
  assert.equal(reached({ kind: 'summary', progress: 0.1 }), undefined);
  assert.equal(reached({ inactive: true, progress: 0.1 }), undefined);
});
