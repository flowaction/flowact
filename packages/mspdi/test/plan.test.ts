// A whole plan out through mspdiTasks and back: assignments, task calendars, split parts and baselines.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { mspdiCalendars, mspdiFields, mspdiTasks, mspdiText, readMspdi, writeMspdi, type MspdiRecord, type MspdiTask, type MspdiTaskFields } from '@flowact/mspdi';
import { asMinute, taskTimes, WorkCalendar, type Assignment, type Capacity } from '@flowact/scheduling';

const at = (text: string) => asMinute(Date.parse(`${text}Z`) / 60_000);
const day = [[480, 720], [780, 1020]] as const;
const week = new WorkCalendar({ week: [[], day, day, day, day, day, []] });
const four = new WorkCalendar({ week: [[], day, day, day, day, [], []], exceptions: [[Date.UTC(2027, 2, 3) / 86_400_000, []]] });
const text = (r: { children: MspdiTask['children'] }, ...names: string[]) => names.map((n) => mspdiText(r as MspdiTask, n));

interface T {
  id: string;
  up?: string;
  start: number;
  end: number;
  cal?: string;
  who?: Assignment[];
  parts?: { start: number; end: number }[];
  from?: number;
  to?: number;
  saved?: { key: string; start: number; end: number }[];
}
const fields = { start: 'start', end: 'end', parent: 'up', calendar: 'cal', assignments: 'who', segments: 'parts', baselineStart: 'from', baselineEnd: 'to', baselines: 'saved' } as unknown as MspdiTaskFields<T>;
interface Person {
  id: string;
  name: string;
  cal?: string;
  units?: number;
}
const people = createStore<Person>({
  getId: (r) => r.id,
  records: [{ id: 'kim', name: 'Kim', cal: 'four', units: 2 }, { id: 'lee', name: 'standard' }],
});
const resources = {
  records: people,
  name: (r: Person) => r.name,
  calendar: (r: Person) => r.cal,
  capacity: (r: Person): Capacity => r.units ?? [{ end: at('2027-03-05T00:00'), units: 1 }, { start: at('2027-03-05T00:00'), units: 0.5 }],
};
const tasks: T[] = [
  { id: 'phase', start: at('2027-03-01T08:00'), end: at('2027-03-09T17:00'), cal: 'four' },
  {
    id: 'split',
    up: 'phase',
    start: at('2027-03-01T08:00'),
    end: at('2027-03-09T17:00'),
    who: [{ resource: 'kim' }, { resource: 'lee', units: 0.5 }, { resource: 'nobody' }],
    parts: [{ start: at('2027-03-01T08:00'), end: at('2027-03-02T17:00') }, { start: at('2027-03-08T08:00'), end: at('2027-03-09T17:00') }],
    from: at('2027-03-01T08:00'),
    to: at('2027-03-04T17:00'),
    saved: [{ key: 'bid', start: at('2027-02-22T08:00'), end: at('2027-02-25T17:00') }, { key: 'other', start: at('2027-01-04T08:00'), end: at('2027-01-05T17:00') }],
  },
  { id: 'late', start: at('2027-03-08T08:00'), end: at('2027-03-09T17:00'), who: [{ resource: 'lee', delay: 480 }] },
];
const options = { id: (t: T) => t.id, zone: 'UTC', calendar: week, calendars: new Map([['four', four], ['same', week]]) };

test('assignments, task calendars, split parts and baselines read back as the records hold them', () => {
  const file = readMspdi(writeMspdi(mspdiTasks(tasks, fields, { ...options, resources, baselines: [{}, { key: 'bid' }] })));
  const f = mspdiFields(file, { zone: 'UTC' });
  const cals = mspdiCalendars(file);
  const [, phase, split, late] = ['0', '1', '2', '3'].map((id) => file.tasks.find((t) => t.id === id)!) as unknown as [MspdiTask, MspdiTask, MspdiTask, MspdiTask];
  assert.equal(file.calendars.filter((c) => mspdiText(c, 'IsBaseCalendar') === '1').length, 2, 'the calendar that is the default one is not written twice');
  const own = cals.calendars.get(f.calendar.read(phase)!)!;
  assert.deepEqual([own.week, own.exceptionDays], [four.week, four.exceptionDays]);
  assert.equal(f.calendar.read(split), undefined, 'a parent calendar is the child own only when asked for');

  assert.deepEqual(f.assignments.read(split), [{ resource: '1', units: 1 }, { resource: '2', units: 0.5 }]);
  // Kim's four days: two before the gap and two after, all in the task's two parts.
  assert.deepEqual(split.assignments.map((a) => text(a, 'Start', 'Finish', 'Work')), [
    ['2027-03-01T08:00:00', '2027-03-09T17:00:00', 'PT32H0M0S'],
    ['2027-03-01T08:00:00', '2027-03-09T17:00:00', 'PT16H0M0S'],
  ]);
  assert.equal(mspdiText(split, 'Work'), 'PT48H0M0S');
  assert.deepEqual(text(late.assignments[0]!, 'Start', 'Work'), ['2027-03-08T17:00:00', 'PT8H0M0S'], 'a delay is in the dates and the work');

  const back = taskTimes(f, 'UTC', () => week);
  assert.deepEqual(back.segments(split)?.kept, tasks[1]!.parts);
  assert.deepEqual(f.baselines.read(split), [{ key: '0', start: tasks[1]!.from, end: tasks[1]!.to }, { key: '1', start: at('2027-02-22T08:00'), end: at('2027-02-25T17:00') }]);
  assert.deepEqual(f.baselines.read(late), []);

  const [kim, lee] = file.resources as [MspdiRecord, MspdiRecord];
  assert.deepEqual([text(kim, 'Name', 'Type', 'MaxUnits'), mspdiText(lee, 'Name')], [['Kim', '1', '2'], 'standard']);
  const theirs = cals.calendars.get(cals.resources.calendar!(kim)!)!;
  assert.deepEqual([theirs.week, theirs.exceptionDays], [four.week, four.exceptionDays], 'the calendar of a resource reads as the one it is on');
  assert.deepEqual(cals.resources.capacity!(lee), resources.capacity(people.get('lee')!));
});

test('what the options do not name is not written', () => {
  const file = mspdiTasks(tasks, fields, { id: (t) => t.id, zone: 'UTC' });
  assert.deepEqual([file.resources.length, file.calendars.length, file.tasks.flatMap((t) => t.assignments).length], [0, 1, 0]);
  const split = file.tasks.find((t) => t.id === '2')!;
  assert.equal(mspdiText(split, 'CalendarUID'), undefined);
  assert.equal(mspdiFields(file).baselines.read(split)?.length, 1, 'the pair the fields name');
  assert.throws(() => mspdiTasks(tasks, fields, { id: (t) => t.id, baselines: Array.from({ length: 12 }, (_, key) => ({ key })) }), RangeError);
});

test('an inherited calendar is written on the child, and a third part is not', () => {
  const three = ['2027-03-01', '2027-03-04', '2027-03-09'].map((d) => ({ start: at(`${d}T08:00`), end: at(`${d}T17:00`) }));
  const file = mspdiTasks([tasks[0]!, { ...tasks[1]!, parts: three }], fields, { ...options, inheritCalendar: true });
  const f = mspdiFields(file, { zone: 'UTC' });
  const split = file.tasks.find((t) => t.id === '2')!;
  assert.equal(f.calendar.read(split), '2');
  assert.deepEqual(taskTimes(f, 'UTC', () => four).segments(split)?.kept, [three[0], { start: three[1]!.start, end: three[2]!.end }]);
});

for (const name of ['assignments', 'split', 'baselines', 'calendar', 'workweeks']) {
  test(`${name}.xml read into records and exported again reads the same`, () => {
    const from = readMspdi(readFileSync(new URL(`../../../fixtures/contracts/mspdi/${name}.xml`, import.meta.url)));
    const given = mspdiFields(from, { zone: 'UTC' });
    const cals = mspdiCalendars(from);
    const store = createStore({ getId: (r: MspdiRecord) => r.id, records: from.resources.filter((r) => (mspdiText(r, 'Type') ?? '1') === '1') });
    const list = from.tasks.filter((t) => t.id !== '0');
    const keys = [...new Set(list.flatMap((t) => given.baselines.read(t) ?? []).map((b) => b.key))];
    const exported = mspdiTasks(list, given, {
      id: (t) => t.id,
      zone: 'UTC',
      calendar: cals.calendar,
      calendars: cals.calendars,
      resources: { records: store, name: (r) => mspdiText(r, 'Name')!, ...cals.resources },
      baselines: keys.map((key) => ({ key })),
    });
    const to = readMspdi(writeMspdi(exported));
    const f = mspdiFields(to, { zone: 'UTC' });
    const after = mspdiCalendars(to);
    const people = new Map(store.ids().map((id, i) => [id as string, String(i + 1)]));
    assert.ok(list.length > 0);
    for (const [i, was] of list.entries()) {
      const now = to.tasks.find((t) => t.id === String(i + 1))!;
      const calendarOf = (c: typeof cals, key: string | undefined) => (key === undefined ? undefined : c.calendars.get(key)?.spec);
      assert.deepEqual(calendarOf(after, f.calendar.read(now)), calendarOf(cals, given.calendar.read(was)), `${was.id} calendar`);
      const times = (g: typeof f, t: MspdiTask, c: typeof cals) => {
        const r = taskTimes(g, 'UTC', () => c.calendar);
        return [r.start(t), r.end(t), r.duration(t), r.segments(t)?.kept];
      };
      assert.deepEqual(times(f, now, after), times(given, was, cals), `${was.id} dates and parts`);
      assert.deepEqual(f.assignments.read(now), (given.assignments.read(was) ?? []).map((a) => ({ units: 1, ...a, resource: people.get(a.resource as string)! })), `${was.id} assignments`);
      const saved = (given.baselines.read(was) ?? []).map((b) => ({ ...b, key: String(keys.indexOf(b.key)) }));
      assert.deepEqual([...f.baselines.read(now)!].sort((a, b) => +a.key - +b.key), saved.sort((a, b) => +a.key - +b.key), `${was.id} baselines`);
      if (name === 'assignments') {
        const work = (t: MspdiTask) => t.assignments.filter((a) => people.has(mspdiText(a, 'ResourceUID')!) || t === now).map((a) => text(a, 'Start', 'Finish', 'Work'));
        assert.deepEqual(work(now), work(was), `${was.id} work`);
      }
    }
    for (const [id, n] of people) {
      const capacity = (c: typeof cals, file: typeof to, uid: string) => c.resources.capacity?.(file.resources.find((r) => r.id === uid)!);
      assert.deepEqual(capacity(after, to, n), capacity(cals, from, id), `resource ${id}`);
    }
  });
}
