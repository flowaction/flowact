// Reference adapters over the contract fixtures: every time field reads every record,
// rewriting a read value leaves the record identical, and an edit changes only that field and its paired fields.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wallTime } from '@flowact/recurrence';
import type { TimeField, TimeValue, WallTime } from '@flowact/time';
import { asanaCustomDate, asanaTaskFields, asanaTaskUpdate, changedPaths, clickupTaskFields, clickupTaskOrder, jiraIssueFields, jiraSprintFields, mondayColumn, mondayTracked, type AsanaTask, type ClickUpTask, type JiraIssue, type MondayItem } from '@flowact/reference';
import { readFixture } from '@flowact/reference/node';

const DAY = 86_400_000;

/** The fixed-offset IANA zone of an ISO string's offset: `Z` and `+0000` are UTC, `+0100` is Etc/GMT-1 (sign flipped). */
function fixedZone(iso: string): string {
  const m = /(Z|([+-])(\d\d):?(\d\d))$/.exec(iso);
  if (!m) throw new Error(`no offset in ${iso}`);
  if (m[1] === 'Z' || (m[3] === '00' && m[4] === '00')) return 'UTC';
  if (m[4] !== '00') throw new Error(`not a whole-hour offset: ${iso}`);
  return `Etc/GMT${m[2] === '+' ? '-' : '+'}${Number(m[3])}`;
}

// Jira
const config = readFixture('jira', 'config.json').timetrackingOptions;
const f = jiraIssueFields({ startField: 'customfield_10300', hoursPerDay: config.workingHoursPerDay, daysPerWeek: config.workingDaysPerWeek });
const issues: JiraIssue[] = readFixture('jira', 'issues.json').issues;
const ZONE = 'Africa/Lagos';

test('jira: every time field reads every issue without an unreadable value', () => {
  for (const r of issues) for (const [k, field] of Object.entries(f)) assert.notEqual(field.read(r, ZONE), undefined, `${r.key} ${k}`);
});

test('jira: rewriting each read value in its own offset leaves every issue identical', () => {
  const raw: Record<string, string> = { created: 'created', updated: 'updated', resolved: 'resolutiondate' };
  for (const r of issues) for (const [k, field] of Object.entries(f)) {
    if ('basis' in field) {
      const m = field.read(r);
      if (m != null) assert.deepEqual(field.write(r, m), r, `${r.key} ${k}`);
      continue;
    }
    const at = raw[k];
    const zone = at !== undefined && typeof r.fields[at] === 'string' ? fixedZone(r.fields[at] as string) : ZONE;
    const v = field.read(r, zone);
    if (v) assert.deepEqual(field.write(r, v, zone), r, `${r.key} ${k}`);
  }
});

test('jira: moving the due date changes only fields.duedate, as a date', () => {
  const r = issues[1]!;
  const v = f.due.read(r, ZONE)!;
  const w = f.due.write(r, { ...v, wall: (v.wall + DAY) as WallTime }, ZONE);
  assert.deepEqual(changedPaths(r, w), ['fields.duedate']);
  assert.equal(w.fields.duedate, '2026-11-28');
});

test('jira: editing the estimate changes the string and the seconds together', () => {
  const r = issues[1]!;
  const w = f.estimate.write(r, 4 * 480);
  assert.deepEqual(changedPaths(r, w).sort(), ['fields.timetracking.originalEstimate', 'fields.timetracking.originalEstimateSeconds']);
  assert.equal((w.fields.timetracking as { originalEstimate: string }).originalEstimate, '4d');
});

test('jira: an edited created time keeps the colon-free offset in another zone', () => {
  const r = issues[0]!;
  const w = f.created.write(r, f.created.read(r, 'Asia/Seoul')!, 'Asia/Seoul');
  assert.match(w.fields.created as string, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}\+0900$/);
});

test('jira: sprint dates rewrite to identical colon offsets', () => {
  for (const s of readFixture('jira', 'sprints.json').values) for (const field of Object.values(jiraSprintFields) as TimeField<typeof s>[]) {
    const raw = [s.startDate, s.endDate, s.completeDate].find((x) => typeof x === 'string');
    const zone = raw ? fixedZone(raw) : ZONE;
    const v: TimeValue | null | undefined = field.read(s, zone);
    assert.notEqual(v, undefined);
    if (v) assert.deepEqual(field.write(s, v, zone), s);
  }
});

// ClickUp
const userZone: string = readFixture('clickup', 'user.json').user.timezone;
const c = clickupTaskFields({ userZone });
const tasks: ClickUpTask[] = readFixture('clickup', 'tasks.json').tasks;

test('clickup: reads every task; epoch strings stay strings on rewrite', () => {
  for (const t of tasks) for (const [k, field] of Object.entries(c)) assert.notEqual(field.read(t, userZone), undefined, `${t.id} ${k}`);
  for (const t of tasks) for (const k of ['created', 'updated', 'closed', 'done'] as const) {
    const v = c[k].read(t, userZone);
    if (v) assert.deepEqual(c[k].write(t, v, userZone), t, `${t.id} ${k}`);
  }
});

test('clickup: a date-only due writes 04:00 in the user zone and turns the time flag off', () => {
  const t = tasks[0]!;
  const v = c.due.read(t, userZone)!;
  // The fixture due is already 04:00 Berlin; the next day makes the date change too.
  const w = c.due.write(t, { wall: (Math.floor(v.wall / DAY) * DAY + DAY) as WallTime, dateOnly: true }, 'UTC');
  assert.deepEqual(changedPaths(t, w).sort(), ['due_date', 'due_date_time']);
  assert.equal(w.due_date_time, false);
  assert.equal(typeof w.due_date, 'string');
  assert.equal(new Intl.DateTimeFormat('en-GB', { timeZone: userZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(Number(w.due_date)), '04:00');
});

test('clickup: a timed start keeps the instant in the zone and turns the time flag on', () => {
  const t = tasks[0]!;
  const v = c.start.read(t, 'Asia/Seoul')!;
  const w = c.start.write(t, v, 'Asia/Seoul');
  assert.deepEqual(changedPaths(t, w), ['start_date_time']);
  assert.equal(w.start_date_time, true);
});

test('clickup: estimate keeps number or string as read', () => {
  assert.equal(c.estimate.basis, 'elapsed');
  assert.equal(c.estimate.write(tasks[0]!, 60).time_estimate, 3_600_000);
  assert.equal(c.estimate.write(tasks[4]!, 60).time_estimate, '3600000');
});

const { order } = clickupTaskOrder;
const value = (rank: string) => Number(rank);

test('clickup: orderindex sorts by value, not by characters', () => {
  assert.deepEqual(tasks.map((t) => clickupTaskOrder.read(t)), ['1000.0', '1001.0', '1002.0', '1003.0', '1004.0', '1005.0', '1006.0', '1007.0', '1008.0', '1009.0']);
  const mixed = ['10.00', '2', '1000.0', '1.5', '-3.25', '0.5', '999.75'];
  assert.deepEqual([...mixed].sort(order.compare), ['-3.25', '0.5', '1.5', '2', '10.00', '999.75', '1000.0']);
  assert.equal(order.compare('10.00', '10'), 0, 'trailing zeros are the same value');
  assert.deepEqual(['abc', '', '1.', '.5', '1e3', '1000.0', '-2'].map(order.valid), [false, false, false, false, false, true, true]);
});

test('clickup: a new orderindex lies strictly between its neighbors and keeps their fraction digits', () => {
  assert.deepEqual(order.between('1000.0', '1001.0', 1), ['1000.5']);
  assert.deepEqual(order.between('1000.0', '1000.5', 1), ['1000.25']);
  assert.deepEqual(order.between(null, '1000.0', 1), ['999.0'], 'top: one below the first');
  assert.deepEqual(order.between('1009.0', null, 1), ['1010.0'], 'bottom: one above the last');
  assert.deepEqual(order.between(null, '0.5', 1), ['0.0']);
  assert.deepEqual(order.between(null, '0.0', 1), ['-1.0']);
  assert.deepEqual(order.between('-0.5', null, 1), ['0.0']);
  assert.deepEqual(order.between('1', '2', 1), ['1.5']);
  assert.deepEqual(order.between('1.5', '10.00', 3), ['3.625', '5.75', '7.875']);
  let [lo, hi] = ['1000.0', '1001.0'];
  for (let i = 0; i < 200; i++) {
    const [mid] = order.between(lo, hi, 1) as [string];
    assert.ok(order.valid(mid) && order.compare(lo, mid) < 0 && order.compare(mid, hi) < 0, `${lo} < ${mid} < ${hi}`);
    assert.ok(value(lo) <= value(mid) && value(mid) <= value(hi));
    [lo, hi] = i % 2 ? [mid, hi] : [lo, mid];
  }
  assert.deepEqual(order.even(3), ['1.0', '2.0', '3.0']);
});

test('clickup: writing orderindex changes only orderindex', () => {
  const t = tasks[3]!;
  const w = clickupTaskOrder.write(t, '1003.5');
  assert.deepEqual(changedPaths(t, w), ['orderindex']);
  assert.equal(clickupTaskOrder.read(w), '1003.5');
});

// monday
const items: MondayItem[] = readFixture('monday', 'board.json').data.boards[0].items_page.items;
const parts = [['due', 'date'], ['kickoff', 'date'], ['plan', 'from'], ['plan', 'to'], ['review_week', 'weekStart'], ['review_week', 'weekEnd'], ['standup', 'hour'], ['created', 'created']] as const;
const column = (it: MondayItem, id: string) => it.column_values.find((c) => c.id === id)!;

test('monday: rewriting every readable column value leaves items identical in any zone', () => {
  for (const zone of ['UTC', 'Asia/Seoul', 'America/New_York']) for (const it of items) for (const [id, part] of parts) {
    const field = mondayColumn(id, part);
    const v = field.read(it, zone);
    assert.notEqual(v, undefined, `${it.id} ${id} ${part}`);
    if (v) assert.deepEqual(field.write(it, v, zone), it, `${it.id} ${id} ${part} ${zone}`);
  }
});

test('monday: a timed date stores UTC time inside the JSON string and keeps changed_at', () => {
  const it = items[0]!;
  const f = mondayColumn('kickoff', 'date');
  const v = f.read(it, 'Asia/Seoul')!;
  assert.equal(v.wall, wallTime(2026, 12, 1, 9, 30));
  const w = f.write(it, { ...v, wall: wallTime(2026, 12, 1, 10, 0) }, 'Asia/Seoul');
  assert.deepEqual(changedPaths(it, w), ['column_values.1.value']);
  assert.deepEqual(JSON.parse(w.column_values[1]!.value!), { date: '2026-12-01', time: '01:00:00', icon: null, changed_at: '2026-11-10T02:14:40.003Z' });
});

test('monday: a date-only value keeps its time form when moved', () => {
  const f = mondayColumn('due', 'date');
  let moved = 0;
  for (const it of items) {
    const v = f.read(it, 'UTC');
    if (!v?.dateOnly) continue;
    const before = JSON.parse(column(it, 'due').value!);
    const after = JSON.parse(column(f.write(it, { ...v, wall: (v.wall + DAY) as WallTime }, 'UTC'), 'due').value!);
    assert.equal('time' in after, 'time' in before);
    assert.equal(after.time, before.time);
    assert.notEqual(after.date, before.date);
    moved++;
  }
  assert.ok(moved > 2);
});

test('monday: the hour column is a floating time that no zone moves', () => {
  const f = mondayColumn('standup', 'hour');
  assert.deepEqual(f.read(items[0]!, 'Asia/Seoul'), f.read(items[0]!, 'America/New_York'));
  assert.equal(f.read(items[0]!, 'UTC')!.wall, 9.5 * 3_600_000);
});

test('monday: a null value and a missing column read null', () => {
  assert.equal(mondayColumn('kickoff', 'date').read(items[1]!, 'UTC'), null);
  assert.equal(mondayColumn('due', 'date').read(items[4]!, 'UTC'), null);
  assert.equal(mondayColumn('plan', 'from').read(items[4]!, 'UTC'), null);
  assert.equal(mondayColumn('due', 'date').read((items[3] as unknown as { subitems: MondayItem[] }).subitems[0]!, 'UTC'), null);
});

test('monday: time tracking reads elapsed minutes and is read-only', () => {
  assert.equal(mondayTracked.basis, 'elapsed');
  assert.equal(mondayTracked.read(items[0]!), 90);
  assert.equal(mondayTracked.write(items[0]!, 10), items[0]);
});

// Asana
const a = asanaTaskFields;
const asanaTasks: AsanaTask[] = [...readFixture('asana', 'tasks.json').data, ...readFixture('asana', 'subtasks.json').data];
const byGid = (gid: string) => asanaTasks.find((t) => t.gid === gid)!;
const timeFields = { start: a.start, due: a.due, created: a.created, modified: a.modified, completed: a.completed };

test('asana: every time field reads every task; a compact dependency reads null', () => {
  for (const t of asanaTasks) for (const [k, field] of Object.entries(timeFields)) assert.notEqual(field.read(t, 'UTC'), undefined, `${t.gid} ${k}`);
  const compact: AsanaTask = readFixture('asana', 'dependencies.json').data[0];
  assert.equal(a.due.read(compact, 'UTC'), null);
  assert.equal(a.start.read(compact, 'UTC'), null);
});

test('asana: rewriting each read value leaves every task identical in any zone', () => {
  for (const zone of ['UTC', 'Asia/Seoul', 'America/New_York']) for (const t of asanaTasks) for (const [k, field] of Object.entries(timeFields)) {
    const v = field.read(t, zone);
    if (v) assert.deepEqual(field.write(t, v, zone), t, `${t.gid} ${k} ${zone}`);
  }
});

test('asana: a due_on date and a due_at time read as one value of the right kind', () => {
  assert.deepEqual(a.due.read(byGid('1208800000000101'), 'Asia/Seoul'), { wall: wallTime(2026, 12, 11), dateOnly: true });
  assert.deepEqual(a.due.read(byGid('1208800000000102'), 'Asia/Seoul'), { wall: wallTime(2026, 12, 2, 0, 0), dateOnly: false });
  assert.equal(a.due.read(byGid('1208800000000103'), 'UTC'), null);
});

test('asana: moving a date-only due changes only due_on, and the request carries only due_on', () => {
  const t = byGid('1208800000000101');
  const v = a.due.read(t, 'UTC')!;
  const w = a.due.write(t, { ...v, wall: (v.wall + 3 * DAY) as WallTime }, 'UTC');
  assert.deepEqual(changedPaths(t, w), ['due_on']);
  assert.deepEqual(asanaTaskUpdate(t, w), { data: { due_on: '2026-12-14' } });
});

test('asana: moving a timed due changes only due_at, in UTC with milliseconds', () => {
  const t = byGid('1208800000000102');
  const w = a.due.write(t, { wall: wallTime(2026, 12, 2, 1, 30), dateOnly: false }, 'Asia/Seoul');
  assert.deepEqual(changedPaths(t, w), ['due_at']);
  assert.equal(w.due_at, '2026-12-01T16:30:00.000Z');
});

test('asana: adding a time moves the value to due_at and empties due_on; dropping it moves it back', () => {
  const t = byGid('1208800000000101');
  const timed = a.due.write(t, { wall: wallTime(2026, 12, 11, 17, 0), dateOnly: false }, 'Asia/Seoul');
  assert.deepEqual(changedPaths(t, timed).sort(), ['due_at', 'due_on']);
  assert.equal(timed.due_at, '2026-12-11T08:00:00.000Z');
  assert.equal(timed.due_on, null);
  const back = a.due.write(timed, { wall: wallTime(2026, 12, 11), dateOnly: true }, 'Asia/Seoul');
  assert.deepEqual(back, t);
});

test('asana: with both keys set the time wins and a timed edit leaves due_on alone', () => {
  const t: AsanaTask = { gid: '1', due_on: '2026-12-01', due_at: '2026-12-01T15:00:00.000Z' };
  assert.equal(a.due.read(t, 'UTC')!.dateOnly, false);
  assert.deepEqual(changedPaths(t, a.due.write(t, { wall: wallTime(2026, 12, 1, 16, 0), dateOnly: false }, 'UTC')), ['due_at']);
});

test('asana: clearing empties every key of the pair that holds a value and leaves a compact task as it was', () => {
  const both = byGid('1208800000000105');
  assert.deepEqual(changedPaths(both, a.due.write(both, null, 'UTC')).sort(), ['due_at', 'due_on'], 'a timed due holds both keys');
  const day = byGid('1208800000000101');
  assert.deepEqual(changedPaths(day, a.due.write(day, null, 'UTC')), ['due_on'], 'a date-only due holds one');
  const compact: AsanaTask = readFixture('asana', 'dependencies.json').data[0];
  assert.equal(a.due.write(compact, null, 'UTC'), compact);
});

test('asana: a start edit request also carries the due key Asana requires', () => {
  const t = byGid('1208800000000101');
  const v = a.start.read(t, 'UTC')!;
  const w = a.start.write(t, { ...v, wall: (v.wall + DAY) as WallTime }, 'UTC');
  assert.deepEqual(changedPaths(t, w), ['start_on']);
  assert.deepEqual(asanaTaskUpdate(t, w), { data: { start_on: '2026-12-02', due_on: '2026-12-11' } });
  const s = byGid('1208800000000102');
  const ws = a.start.write(s, { wall: wallTime(2026, 12, 1, 17, 0), dateOnly: false }, 'Asia/Seoul');
  assert.deepEqual(asanaTaskUpdate(s, ws), { data: { start_at: '2026-12-01T08:00:00.000Z', due_at: '2026-12-01T15:00:00.000Z' } });
});

test('asana: a timed start beside a date-only due is refused, not sent without due_at', () => {
  const t = byGid('1208800000000101');
  const w = a.start.write(t, { wall: wallTime(2026, 12, 1, 9, 0), dateOnly: false }, 'UTC');
  assert.deepEqual(asanaTaskUpdate(t, w), { refused: 'start_at without due_at' });
  const s: AsanaTask = { gid: '1', start_on: null, start_at: '2026-12-01T08:00:00.000Z', due_on: '2026-12-11', due_at: null };
  const ws = a.start.write(s, { wall: wallTime(2026, 12, 1, 9, 0), dateOnly: false }, 'UTC');
  assert.deepEqual(changedPaths(s, ws), ['start_at']);
  assert.deepEqual(asanaTaskUpdate(s, ws), { refused: 'start_at without due_at' });
});

test('asana: a start edit while due is empty is refused', () => {
  const t: AsanaTask = { gid: '1', start_on: '2026-12-01', start_at: null, due_on: null, due_at: null };
  const v = a.start.read(t, 'UTC')!;
  const w = a.start.write(t, { ...v, wall: (v.wall + DAY) as WallTime }, 'UTC');
  assert.deepEqual(asanaTaskUpdate(t, w), { refused: 'start_on without due_on or due_at' });
  assert.deepEqual(asanaTaskUpdate(t, a.start.write(t, null, 'UTC')), { refused: 'start_on without due_on or due_at' });
  const s: AsanaTask = { gid: '1', start_on: null, start_at: '2026-12-01T08:00:00.000Z', due_on: null, due_at: null };
  assert.deepEqual(asanaTaskUpdate(s, a.start.write(s, null, 'UTC')), { refused: 'start_at without due_at' });
});

test('asana: a switch to timed sends the timed key alone; the value reads the same whether Asana empties the date key or not', () => {
  const t = byGid('1208800000000101');
  const timed = a.due.write(t, { wall: wallTime(2026, 12, 11, 17, 0), dateOnly: false }, 'Asia/Seoul');
  const body = asanaTaskUpdate(t, timed);
  assert.deepEqual(body, { data: { due_at: '2026-12-11T08:00:00.000Z' } });
  const kept: AsanaTask = { ...t, ...('data' in body ? body.data : {}) };
  assert.equal(kept.due_on, '2026-12-11', 'a server that keeps due_on');
  assert.deepEqual(a.due.read(kept, 'UTC'), a.due.read(timed, 'UTC'));
  const s = byGid('1208800000000102');
  const startTimed = a.start.write({ ...s, start_on: '2026-12-01', start_at: null }, { wall: wallTime(2026, 12, 1, 9, 0), dateOnly: false }, 'UTC');
  assert.deepEqual(asanaTaskUpdate({ ...s, start_on: '2026-12-01', start_at: null }, startTimed), { data: { start_at: '2026-12-01T09:00:00.000Z', due_at: '2026-12-01T15:00:00.000Z' } });
});

test('asana: a switch to date-only sends the date key alone, which wins and drops the time', () => {
  const t = byGid('1208800000000102');
  const day = a.due.write(t, { wall: wallTime(2026, 12, 2), dateOnly: true }, 'UTC');
  assert.deepEqual(changedPaths(t, day).sort(), ['due_at', 'due_on']);
  assert.deepEqual(asanaTaskUpdate(t, day), { data: { due_on: '2026-12-02' } });
});

test('asana: clearing a pair that holds both keys sends the timed key as null alone', () => {
  const t: AsanaTask = { gid: '1', start_on: null, start_at: null, due_on: '2026-12-11', due_at: '2026-12-11T08:00:00.000Z' };
  const cleared = a.due.write(t, null, 'UTC');
  assert.deepEqual(changedPaths(t, cleared).sort(), ['due_at', 'due_on']);
  assert.deepEqual(asanaTaskUpdate(t, cleared), { data: { due_at: null } });
  const dayOnly: AsanaTask = { gid: '1', due_on: '2026-12-11', due_at: null };
  assert.deepEqual(asanaTaskUpdate(dayOnly, a.due.write(dayOnly, null, 'UTC')), { data: { due_on: null } }, 'a date-only due is cleared through its own key');
});

test('asana: a date custom field reads date-only or timed from date_value', () => {
  const field = asanaCustomDate('1208800000000501');
  assert.deepEqual(field.read(byGid('1208800000000101'), 'UTC'), { wall: wallTime(2026, 12, 9), dateOnly: true });
  assert.deepEqual(field.read(byGid('1208800000000102'), 'Asia/Seoul'), { wall: wallTime(2026, 12, 1, 22, 0), dateOnly: false });
  assert.equal(field.read(byGid('1208800000000103'), 'UTC'), null);
  assert.equal(asanaCustomDate('0').read(byGid('1208800000000101'), 'UTC'), null);
});

test('asana: actual time is elapsed minutes, the sum of the entries, and read-only', () => {
  const entries: { duration_minutes: number }[] = readFixture('asana', 'time-tracking.json').data;
  const t = byGid('1208800000000101');
  assert.equal(a.actual.basis, 'elapsed');
  assert.equal(a.actual.read(t), entries.reduce((n, e) => n + e.duration_minutes, 0));
  assert.equal(a.actual.read(byGid('1208800000000103')), null);
  assert.equal(a.actual.write(t, 10), t);
});
