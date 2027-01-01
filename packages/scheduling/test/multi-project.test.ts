import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { asMinute, autoSchedule, minuteFromCivil, schedule, type ScheduleResult, type TaskFieldMap } from '@flowact/scheduling';
import { DAY, office, type Input, type Link, type Task } from './projects.ts';

const at = (month: number, day: number, hour = 8, minute = 0) => minuteFromCivil({ year: 2026, month, day, hour, minute });
const D = 480;
type Ok = Extract<ScheduleResult<string, string>, { ok: true }>;

function ok(input: Input): Ok {
  const result = schedule(input);
  assert.ok(result.ok, `unexpected cycle: ${JSON.stringify(!result.ok && result.cycles)}`);
  return result;
}

const slack = (r: Ok, id: string): number => r.tasks.get(id)!.totalSlack / D;
const criticals = (r: Ok): string[] => [...r.tasks].filter(([, t]) => t.critical).map(([id]) => id).sort();

/**
 * Two projects in one input. `a` runs two days from the 2nd, `b` eight days from the 2nd, so without project keys
 * `b`'s finish is the only finish and `a` looks like it has six days to spare.
 */
const two = (keys: boolean): Input => ({
  project: { start: at(11, 2) },
  calendar: office,
  tasks: [
    { id: 'a1', kind: 'task', duration: D, start: at(11, 2), ...(keys && { projectKey: 'a' }) },
    { id: 'a2', kind: 'task', duration: D, start: at(11, 3), ...(keys && { projectKey: 'a' }) },
    { id: 'b1', kind: 'task', duration: 4 * D, start: at(11, 2), ...(keys && { projectKey: 'b' }) },
    { id: 'b2', kind: 'task', duration: 4 * D, start: at(11, 6), ...(keys && { projectKey: 'b' }) },
  ],
  links: [
    { id: 'a1a2', source: 'a1', target: 'a2', type: 'FS' },
    { id: 'b1b2', source: 'b1', target: 'b2', type: 'FS' },
  ],
});

test('without project keys the whole input is one project, as before', () => {
  const r = ok(two(false));
  assert.deepEqual(criticals(r), ['b1', 'b2']);
  assert.deepEqual([slack(r, 'a1'), slack(r, 'a2')], [6, 6]);
});

test('each project keeps its own critical path and slack', () => {
  const r = ok(two(true));
  assert.deepEqual(criticals(r), ['a1', 'a2', 'b1', 'b2']);
  assert.deepEqual([slack(r, 'a1'), slack(r, 'a2'), slack(r, 'b1'), slack(r, 'b2')], [0, 0, 0, 0]);
});

test('a project in a shared input gets what it gets alone, started on its own first task', () => {
  const all = two(true);
  const tasks = [...all.tasks];
  const alone = (prefix: string): Ok => {
    const mine = tasks.filter((t) => t.id.startsWith(prefix));
    return ok({ ...all, tasks: mine, links: [...all.links].filter((l) => l.id.startsWith(prefix)), project: { start: asMinute(Math.min(...mine.map((t) => t.start!))) } });
  };
  const r = ok(all);
  for (const prefix of ['a', 'b']) {
    const one = alone(prefix);
    for (const [id, t] of one.tasks) {
      const shared = r.tasks.get(id)!;
      assert.deepEqual([shared.start, shared.end, shared.totalSlack, shared.freeSlack, shared.critical], [t.start, t.end, t.totalSlack, t.freeSlack, t.critical], id);
    }
  }
});

test('a project that starts later than the input anchor has no slack of its own', () => {
  const r = ok({
    project: { start: at(11, 2) },
    calendar: office,
    tasks: [
      { id: 'a1', kind: 'task', duration: D, start: at(11, 2), projectKey: 'a' },
      { id: 'a2', kind: 'task', duration: 7 * D, start: at(11, 3), projectKey: 'a' },
      { id: 'b1', kind: 'task', duration: D, start: at(11, 9), projectKey: 'b' },
      { id: 'b2', kind: 'task', duration: D, start: at(11, 10), projectKey: 'b' },
    ],
    links: [
      { id: 'a1a2', source: 'a1', target: 'a2', type: 'FS' },
      { id: 'b1b2', source: 'b1', target: 'b2', type: 'FS' },
    ],
  });
  assert.deepEqual(criticals(r), ['a1', 'a2', 'b1', 'b2']);
});

test('a link across projects binds its source, which its own project finish does not', () => {
  const tasks: Task[] = [
    { id: 'a1', kind: 'task', duration: D, start: at(11, 2), projectKey: 'a' },
    { id: 'a2', kind: 'task', duration: 5 * D, start: at(11, 2), projectKey: 'a' },
    { id: 'b1', kind: 'task', duration: D, start: at(11, 4), projectKey: 'b' },
  ];
  const links: Link[] = [{ id: 'a1b1', source: 'a1', target: 'b1', type: 'FS' }];
  const r = ok({ project: { start: at(11, 2) }, calendar: office, tasks, links });
  // Project a runs to the 6th, which leaves a1 four days, but b1 starts on the 4th and takes three of them.
  assert.deepEqual([slack(r, 'a1'), slack(r, 'b1')], [1, 0]);
  assert.equal(slack(r, 'a2'), 0, 'a2 still ends project a');
});

test('a task with no project key joins the other tasks without one', () => {
  const r = ok({
    project: { start: at(11, 2) },
    calendar: office,
    tasks: [
      { id: 'a1', kind: 'task', duration: 4 * D, start: at(11, 2), projectKey: 'a' },
      { id: 'x1', kind: 'task', duration: D, start: at(11, 2) },
      { id: 'x2', kind: 'task', duration: 2 * D, start: at(11, 2) },
    ],
    links: [],
  });
  assert.deepEqual(criticals(r), ['a1', 'x2'], 'the longest of the tasks with no project is critical among them');
  assert.equal(slack(r, 'x1'), 1);
});

test('a task takes its summary parent key, and a summary slack is the least of its descendants', () => {
  const r = ok({
    project: { start: at(11, 2) },
    calendar: office,
    tasks: [
      { id: 'a', kind: 'summary', projectKey: 'a' },
      { id: 'a1', kind: 'task', duration: 2 * D, start: at(11, 2), parent: 'a' },
      { id: 'a2', kind: 'task', duration: D, start: at(11, 2), parent: 'a' },
      { id: 'b', kind: 'summary', projectKey: 'b' },
      { id: 'b1', kind: 'task', duration: 8 * D, start: at(11, 2), parent: 'b' },
    ],
    links: [],
  });
  assert.deepEqual(criticals(r), ['a', 'a1', 'b', 'b1']);
  assert.deepEqual([slack(r, 'a1'), slack(r, 'a2'), slack(r, 'a')], [0, 1, 0]);
});

/** A chain of a, b, c over 4 days; a branch of one day with 1 day to spare; and a branch past its must-finish date. */
const measured = (critical?: Input['critical']): Ok =>
  ok({
    project: { start: at(11, 2) },
    calendar: office,
    ...(critical && { critical }),
    tasks: [
      { id: 'sum', kind: 'summary' },
      { id: 'a', kind: 'task', duration: D, parent: 'sum' },
      { id: 'b', kind: 'task', duration: 2 * D },
      { id: 'c', kind: 'task', duration: D },
      { id: 'near', kind: 'task', duration: D },
      { id: 'late', kind: 'task', duration: D, constraint: { type: 'FNLT', date: at(11, 2, 17) } },
    ],
    links: [
      { id: 'sum-b', source: 'sum', target: 'b', type: 'FS' },
      { id: 'b-c', source: 'b', target: 'c', type: 'FS' },
      { id: 'a-near', source: 'a', target: 'near', type: 'FS' },
      { id: 'near-c', source: 'near', target: 'c', type: 'FS' },
      { id: 'a-late', source: 'a', target: 'late', type: 'FS' },
    ],
  });

test('critical counts slack up to a chosen number of work minutes', () => {
  assert.deepEqual(criticals(measured()), ['a', 'b', 'c', 'late', 'sum']);
  assert.deepEqual(criticals(measured({ slack: 0 })), criticals(measured()));
  assert.equal(slack(measured(), 'near'), 1);
  assert.deepEqual(criticals(measured({ slack: D })), ['a', 'b', 'c', 'late', 'near', 'sum']);
  assert.deepEqual(criticals(measured({ slack: D - 1 })), ['a', 'b', 'c', 'late', 'sum']);
});

test('the longest path leaves out a branch late against its constraint', () => {
  const r = measured('longest-path');
  assert.ok(slack(r, 'late') < 0);
  assert.deepEqual(criticals(r), ['a', 'b', 'c', 'sum']);
  assert.deepEqual([...(r.criticalLinks as Set<string>)].sort(), ['b-c', 'sum-b']);
});

test('each project takes its own status date, and a project left out takes the common one', () => {
  const project = { start: at(11, 2) };
  const tasks: Task[] = ['a', 'b', 'c'].flatMap((key): Task[] => [
    { id: key, kind: 'summary', projectKey: key },
    { id: `${key}1`, kind: 'task', duration: 2 * D, parent: key },
    { id: `${key}2`, kind: 'task', duration: D, parent: key },
  ]);
  const links = ['a', 'b', 'c'].map((k): Link => ({ id: k, source: `${k}1`, target: `${k}2`, type: 'FS' }));
  const dates = new Map([['a', at(11, 4)], ['b', at(11, 10)]]);
  const all = ok({ project, calendar: office, tasks, links, statusDate: at(11, 3), statusDates: dates });
  for (const [key, statusDate] of [...dates, ['c', at(11, 3)] as const]) {
    const one = ok({ project, calendar: office, tasks: tasks.filter((t) => t.id.startsWith(key)), links: links.filter((l) => l.id === key), statusDate });
    for (const [id, t] of one.tasks) assert.deepEqual(all.tasks.get(id), t, id);
  }
});

test('autoSchedule plans each project from its own status date', () => {
  interface Row { id: string; project: string; start: number; duration: number }
  const store = createStore<Row>({ getId: (r) => r.id, records: ['a', 'b'].map((project) => ({ id: project, project, start: at(11, 2), duration: D })) });
  const scheduler = autoSchedule(store, { start: 'start', duration: 'duration', projectKey: 'project' } as TaskFieldMap<Row>, { project: { start: at(11, 2) }, calendar: office, statusDates: new Map([['a', at(11, 4)]]) });
  const lengthen = () => store.transact((d) => ['a', 'b'].forEach((id) => d.update(id, (r) => ({ ...r, duration: r.duration + 60 }))));
  lengthen();
  assert.deepEqual(['a', 'b'].map((id) => store.get(id)!.start), [at(11, 4), at(11, 2)]);
  scheduler.setStatusDate(at(11, 5), 'b');
  lengthen();
  assert.deepEqual(['a', 'b'].map((id) => store.get(id)!.start), [at(11, 4), at(11, 5)]);
  store.transact((d) => d.update('a', (r) => ({ ...r, project: 'b' })));
  assert.equal(store.get('a')!.start, at(11, 5));
});

test('autoSchedule takes an ALAP task to the end of its own project, also after a change of project', () => {
  interface Row { id: string; project: string; start: number; duration: number; constraint?: { type: 'ALAP' } }
  const row = (id: string, project: string, days: number, alap = false): Row => ({ id, project, start: at(11, 2), duration: days * D, ...(alap && { constraint: { type: 'ALAP' } }) });
  const store = createStore<Row>({ getId: (r) => r.id, records: [row('a', 'a', 2), row('late', 'a', 1, true), row('b', 'b', 4)] });
  autoSchedule(store, { start: 'start', duration: 'duration', constraint: 'constraint', projectKey: 'project' } as TaskFieldMap<Row>, { project: { start: at(11, 2) }, calendar: office });
  store.transact((d) => d.update('a', (r) => ({ ...r, duration: 3 * D })));
  assert.equal(store.get('late')!.start, at(11, 4));
  store.transact((d) => d.update('late', (r) => ({ ...r, project: 'b' })));
  assert.equal(store.get('late')!.start, at(11, 5));
  store.undo();
  assert.equal(store.get('late')!.start, at(11, 4));
});
