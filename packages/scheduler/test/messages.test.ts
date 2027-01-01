import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MESSAGES, type SchedulerMessages, type SchedulerOptions } from '../src/index.ts';

test('a partial table type-checks as the messages option; a member of the wrong type does not', () => {
  const options: Pick<SchedulerOptions<unknown>, 'messages'> = { messages: { today: 'Heute', saved: (title) => `${title} gespeichert` } };
  // @ts-expect-error a function member takes no string
  const wrong: Partial<SchedulerMessages> = { saved: 'gespeichert' };
  assert.equal(options.messages?.today, 'Heute');
  assert.equal(typeof wrong.saved, 'string');
});

test('a repeat rule reads from its parts', () => {
  const rule = { freq: 'MONTHLY', interval: 2, days: [{ name: 'Tuesday', nth: 2 }], monthDays: [], count: 5 } as const;
  assert.equal(DEFAULT_MESSAGES.repeats(rule), 'repeats every 2 months on the 2nd Tuesday, 5 times');
  assert.equal(DEFAULT_MESSAGES.repeats({ freq: 'WEEKLY', interval: 1, days: [{ name: 'Monday' }, { name: 'Friday', nth: -1 }], monthDays: [], until: 'May 1, 2026' }), 'repeats weekly on Monday, the last Friday, until May 1, 2026');
  assert.equal(DEFAULT_MESSAGES.repeats(null), 'repeats');
});

test('a repeat count of one reads once, not 1 times', () => {
  assert.equal(DEFAULT_MESSAGES.repeats({ freq: 'DAILY', interval: 1, days: [], monthDays: [], count: 1 }), 'repeats daily, once');
  assert.equal(DEFAULT_MESSAGES.repeats({ freq: 'DAILY', interval: 1, days: [], monthDays: [], count: 2 }), 'repeats daily, 2 times');
});

test('the week agenda steps by a week', () => {
  assert.equal(DEFAULT_MESSAGES.view('week-agenda'), 'Week agenda');
  assert.equal(DEFAULT_MESSAGES.next('week-agenda', 12), 'Next week');
  assert.equal(DEFAULT_MESSAGES.previous('resource-week', 12), 'Previous week');
  assert.equal(DEFAULT_MESSAGES.previous('resource-two-weeks', 12), 'Previous 2 weeks');
  assert.equal(DEFAULT_MESSAGES.next('resource-month', 12), 'Next month');
  assert.equal(DEFAULT_MESSAGES.next('resource-period', 12), 'Next period');
});

test('the day timeline steps by a week, moves by keys in time and by day, and names the part of a day an event continues from or to', () => {
  assert.equal(DEFAULT_MESSAGES.view('day-timeline'), 'Day timeline');
  assert.equal(DEFAULT_MESSAGES.next('day-timeline', 12), 'Next week');
  const keys = { layout: 'time', lane: false, snap: 15, resize: true, rows: false, units: false, days: true } as const;
  assert.equal(DEFAULT_MESSAGES.keys(keys), 'Left and right arrows move by 15 minutes, with Shift they change the end, up and down arrows move by a day');
  assert.equal(DEFAULT_MESSAGES.keys({ ...keys, layout: 'days', resize: false }), 'Arrow keys move by a day');
  assert.equal(DEFAULT_MESSAGES.continues('Wednesday, March 18', true, true), 'Wednesday, March 18 part, continues from the previous day and to the next day');
  assert.equal(DEFAULT_MESSAGES.continues('Tuesday, March 17', false, true), 'Tuesday, March 17 part, continues to the next day');
});

test('the columns of days and resources: the view, its period, and the keys that step through them', () => {
  assert.equal(DEFAULT_MESSAGES.view('units-period'), 'Resource columns');
  assert.equal(DEFAULT_MESSAGES.next('units-period', 12), 'Next period');
  assert.match(DEFAULT_MESSAGES.keys({ layout: 'time', lane: false, snap: 15, resize: true, rows: true, units: true, days: false, columns: true }), /left and right arrows move to the next column, with Control or Command to the same column of the next day or resource$/);
});

test('the English overflow texts take the singular for one event and the plural otherwise', () => {
  assert.equal(DEFAULT_MESSAGES.moreEvents(1, 'Monday, March 9, 9:00 AM'), '+1 more event, Monday, March 9, 9:00 AM');
  assert.equal(DEFAULT_MESSAGES.moreEvents(2, 'Monday, March 9, 9:00 AM'), '+2 more events, Monday, March 9, 9:00 AM');
  assert.equal(DEFAULT_MESSAGES.moreOnDay(1, 'Monday, March 9'), '1 more event on Monday, March 9');
  assert.equal(DEFAULT_MESSAGES.moreOnDay(2, 'Monday, March 9'), '2 more events on Monday, March 9');
  assert.equal(DEFAULT_MESSAGES.yearDay('Monday, March 9', 0), 'Monday, March 9, 0 events');
});

test('the month view of weeks has the number of weeks in its texts', () => {
  assert.deepEqual((['view', 'previous', 'next'] as const).map((p) => DEFAULT_MESSAGES.weeks(2, p)), ['2 weeks', 'Previous 2 weeks', 'Next 2 weeks']);
  assert.deepEqual((['view', 'previous', 'next'] as const).map((p) => DEFAULT_MESSAGES.weeks(1, p)), ['1 week', 'Previous week', 'Next week']);
  assert.equal(DEFAULT_MESSAGES.weeksEdge('end', 6, 'Trip', 'Monday'), 'End of the 6 weeks. Trip, Monday');
});
