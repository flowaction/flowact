import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, type Minute } from '@flowact/scheduling';
import type { BarInfo } from '../src/gantt.ts';
import { DEFAULT_MESSAGES as msg } from '../src/messages.ts';

const at = (day: number, hour = 0): Minute => minuteFromCivil({ year: 2027, month: 1, day, hour });
const bar = (more: Partial<BarInfo>): BarInfo => ({ name: 'A', kind: 'task', start: at(11), end: at(16), duration: 2400, critical: false, late: false, selected: false, ...more } as BarInfo);

test('dates without a time are spoken as days, the end as its last day', () => {
  const b = bar({ dateOnly: true, deadline: at(21), baselineStart: at(4), baselineEnd: at(9), constraint: { type: 'FNLT', date: at(23) } });
  assert.equal(msg.saved(b, 0), 'Saved A, start 2027-01-11, end 2027-01-15');
  assert.equal(msg.bar(b), 'A, start 2027-01-11, end 2027-01-15, duration 5d, baseline 2027-01-04 to 2027-01-08, deadline 2027-01-20, finish no later than 2027-01-22');
  assert.match(msg.saved(bar({ dateOnly: true, end: at(15, 17) }), 0), /end 2027-01-15$/, 'an end the calendar moved to the close of its day');
  assert.match(msg.saved(bar({ dateOnly: true, single: 'end', start: at(16) }), 0), /end 2027-01-15$/);
});

test('a task with times keeps its minutes, a midnight included', () => {
  assert.equal(msg.saved(bar({}), 0), 'Saved A, start 2027-01-11 00:00, end 2027-01-16 00:00');
});
