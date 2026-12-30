import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minuteFromCivil, schedule, ScheduleError, WorkCalendar, type DayHours, type LagUnit, type LinkType, type ScheduleResult, type WorkSegment } from '@flowact/scheduling';
import { Engine } from '../src/schedule.ts';
import { DAY, fromEnd, int, office, randomProject, rng, structure, toEnd, type Input, type Link, type Minute, type PlainTask, type Task } from './projects.ts';

const at = (month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month, day, hour, minute });
const D = 480;
type Ok = Extract<ScheduleResult<string, string>, { ok: true }>;
function ok(input: Input): Ok {
  const result = schedule(input);
  assert.ok(result.ok, `unexpected cycle: ${JSON.stringify(!result.ok && result.cycles)}`);
  return result;
}

// Office calendar (Monday to Friday, 8:00-12:00 and 13:00-17:00) with
// Wednesday 2026-11-11 off. Worked example in the package README.
const holiday = new WorkCalendar({ week: office.week, exceptions: [[at(11, 11) / DAY, []]] });
const house: Input = {
  project: { start: at(11, 2, 8) },
  calendar: holiday,
  tasks: [
    { id: 'A', kind: 'task', duration: D },
    { id: 'B', kind: 'task', duration: 3 * D },
    { id: 'C', kind: 'task', duration: D },
    { id: 'S', kind: 'summary' },
    { id: 'D', kind: 'task', duration: 2 * D, parent: 'S' },
    { id: 'E', kind: 'task', duration: 4 * D, parent: 'S' },
    { id: 'F', kind: 'task', duration: D, parent: 'S' },
    { id: 'G', kind: 'task', duration: D, parent: 'S' },
    { id: 'H', kind: 'milestone' },
    { id: 'I', kind: 'task', duration: 3 * D, constraint: { type: 'FNLT', date: at(11, 19, 17) } },
    { id: 'J', kind: 'task', duration: D },
  ],
  links: [
    { id: 'AB', source: 'A', target: 'B', type: 'FS' },
    { id: 'AC', source: 'A', target: 'C', type: 'FS', lag: D },
    { id: 'BD', source: 'B', target: 'D', type: 'FS' },
    { id: 'CD', source: 'C', target: 'D', type: 'FS' },
    { id: 'DE', source: 'D', target: 'E', type: 'FS' },
    { id: 'EF', source: 'E', target: 'F', type: 'SS', lag: 2 * D },
    { id: 'EG', source: 'E', target: 'G', type: 'SS', lag: D },
    { id: 'SH', source: 'S', target: 'H', type: 'FS' },
    { id: 'HI', source: 'H', target: 'I', type: 'FS' },
    { id: 'AJ', source: 'A', target: 'J', type: 'SS' },
    { id: 'AD', source: 'A', target: 'D', type: 'FS' },
  ],
};

test('hand-checked fixture: dates, slack and the critical path of an 11-task project', () => {
  const r = ok(house);
  const expect: Record<string, [start: Minute, end: Minute, total: number, free: number]> = {
    A: [at(11, 2, 8), at(11, 2, 17), 0, 0],
    B: [at(11, 3, 8), at(11, 5, 17), 0, 0],
    C: [at(11, 4, 8), at(11, 4, 17), D, D],
    S: [at(11, 6, 8), at(11, 16, 17), 0, 0],
    D: [at(11, 6, 8), at(11, 9, 17), 0, 0],
    E: [at(11, 10, 8), at(11, 16, 17), 0, 0],
    F: [at(11, 13, 8), at(11, 13, 17), D, D],
    G: [at(11, 12, 8), at(11, 12, 17), 2 * D, 2 * D],
    H: [at(11, 16, 17), at(11, 16, 17), 0, 0],
    I: [at(11, 17, 8), at(11, 19, 17), 0, 0],
    J: [at(11, 2, 8), at(11, 2, 17), 12 * D, 12 * D],
  };
  for (const [id, [start, end, total, free]] of Object.entries(expect)) {
    const t = r.tasks.get(id)!;
    assert.deepEqual([t.start, t.end, t.totalSlack, t.freeSlack], [start, end, total, free], id);
    assert.equal(t.critical, total <= 0, `${id} critical`);
  }
  assert.deepEqual([...r.criticalLinks].sort(), ['AB', 'BD', 'DE', 'HI', 'SH']);
  assert.deepEqual([r.start, r.finish], [at(11, 2, 8), at(11, 19, 17)]);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.tasks.get('D')!.cause, { kind: 'link', link: 'BD' });
  assert.deepEqual(r.tasks.get('A')!.cause, { kind: 'project' });
  assert.deepEqual(r.tasks.get('S')!.cause, { kind: 'children' });
  assert.equal(r.changed.length, 11, 'tasks without current dates count as changed');
});

test('hand-checked fixture: early and late dates, the slack window of every task', () => {
  const r = ok(house);
  // Every task is placed at its earliest, so the early dates are the scheduled ones. The late dates are those shifted
  // by the total slack on the holiday calendar: C by a day to Thu 11/5, F and G onto Mon 11/16 (Wed 11/11 is off),
  // J by twelve work days onto Thu 11/19. A summary takes its children's window.
  const expect: Record<string, [lateStart: Minute, lateEnd: Minute]> = {
    A: [at(11, 2, 8), at(11, 2, 17)],
    B: [at(11, 3, 8), at(11, 5, 17)],
    C: [at(11, 5, 8), at(11, 5, 17)],
    S: [at(11, 6, 8), at(11, 16, 17)],
    D: [at(11, 6, 8), at(11, 9, 17)],
    E: [at(11, 10, 8), at(11, 16, 17)],
    F: [at(11, 16, 8), at(11, 16, 17)],
    G: [at(11, 16, 8), at(11, 16, 17)],
    H: [at(11, 16, 17), at(11, 16, 17)],
    I: [at(11, 17, 8), at(11, 19, 17)],
    J: [at(11, 19, 8), at(11, 19, 17)],
  };
  for (const [id, [lateStart, lateEnd]] of Object.entries(expect)) {
    const t = r.tasks.get(id)!;
    assert.deepEqual([t.earlyStart, t.earlyEnd], [t.start, t.end], `${id} early dates are the scheduled dates`);
    assert.deepEqual([t.lateStart, t.lateEnd], [lateStart, lateEnd], `${id} late dates`);
    assert.equal(holiday.workBetween(t.earlyStart!, t.lateStart!), t.totalSlack, `${id} late start is the early start plus the total slack`);
  }
});

test('a milestone late date reads the side its early date reads', () => {
  const r = ok({
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [
      { id: 'A', kind: 'task', duration: D },
      { id: 'M', kind: 'milestone' },
      { id: 'B', kind: 'task', duration: D },
      { id: 'C', kind: 'task', duration: 5 * D },
    ],
    links: [
      { id: 'AM', source: 'A', target: 'M', type: 'SS' },
      { id: 'MB', source: 'M', target: 'B', type: 'FS' },
    ],
  });
  const m = r.tasks.get('M')!;
  assert.deepEqual([m.start, m.earlyStart], [at(11, 2, 8), at(11, 2, 8)], 'an SS link puts the milestone at the start of the work there');
  assert.equal(m.totalSlack, 4 * D, 'the five-day task holds the finish four days past it');
  assert.deepEqual([m.lateStart, m.lateEnd], [at(11, 6, 8), at(11, 6, 8)], 'so its late date is a start too, not the end of the day before');
});

test('criticalPath: false leaves out the early and late dates', () => {
  const r = schedule({ ...house, criticalPath: false });
  assert.ok(r.ok);
  for (const [id, t] of r.tasks) {
    assert.deepEqual([t.earlyStart, t.earlyEnd, t.lateStart, t.lateEnd], [undefined, undefined, undefined, undefined], id);
  }
});

test('hand-checked fixture planned backward lands every task on its late dates', () => {
  const r = ok({ ...house, project: { end: at(11, 19, 17) } });
  const forward = ok(house);
  assert.equal(r.finish, at(11, 19, 17));
  assert.equal(r.start, at(11, 2, 8));
  for (const [id, t] of forward.tasks) {
    if (id === 'S' || id === 'H') continue;
    assert.equal(holiday.workBetween(t.start, r.tasks.get(id)!.start), t.totalSlack, id);
  }
  assert.deepEqual([r.tasks.get('J')!.start, r.tasks.get('J')!.end], [at(11, 19, 8), at(11, 19, 17)]);
  assert.equal(r.tasks.get('H')!.start, at(11, 16, 17), 'a backward milestone snaps to the end of work');
});

test('changes report only moved tasks, each with the bound that moved it', () => {
  const now = ok(house);
  const tasks = house.tasks as PlainTask[];
  const current = tasks.map((t) => ({ ...t, start: now.tasks.get(t.id)!.start, end: now.tasks.get(t.id)!.end }));
  assert.deepEqual(ok({ ...house, tasks: current }).changed, []);
  const longer = current.map((t) => (t.id === 'B' ? { ...t, duration: 4 * D } : t));
  const r = ok({ ...house, tasks: longer });
  assert.deepEqual(r.changed, ['B', 'S', 'D', 'E', 'F', 'G', 'H', 'I']);
  assert.deepEqual(r.tasks.get('D')!.cause, { kind: 'link', link: 'BD' });
  assert.deepEqual(r.tasks.get('F')!.cause, { kind: 'link', link: 'EF' });
  assert.deepEqual(r.conflicts, [{ task: 'I', violated: { kind: 'constraint' }, by: { kind: 'link', link: 'HI' } }]);
  assert.equal(r.tasks.get('I')!.totalSlack, -D, 'a missed finish-no-later-than shows as negative slack');
  // Negative slack: the late window ends on the constraint, a work day before the schedule can finish the task.
  assert.deepEqual([r.tasks.get('I')!.earlyStart, r.tasks.get('I')!.earlyEnd], [at(11, 18, 8), at(11, 20, 17)]);
  assert.deepEqual([r.tasks.get('I')!.lateStart, r.tasks.get('I')!.lateEnd], [at(11, 17, 8), at(11, 19, 17)]);
  const strict = ok({ ...house, tasks: longer, conflicts: 'strict' });
  assert.equal(strict.tasks.get('I')!.end, at(11, 19, 17), 'strict mode keeps the constraint');
  assert.deepEqual(strict.conflicts, [{ task: 'I', violated: { kind: 'link', link: 'HI' }, by: { kind: 'constraint' } }]);
});

test('constraints, fixed starts and unscheduled tasks', () => {
  const base = { project: { start: at(11, 2, 8) }, calendar: office } as const;
  const one = (task: Task, links: Link[] = [], extra: Task[] = []) => ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, ...extra, task], links }).tasks.get(task.id)!;
  const fs: Link[] = [{ id: 'PX', source: 'P', target: 'X', type: 'FS' }];
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'SNET', date: at(11, 7, 12) } }).start, at(11, 9, 8), 'SNET on a Saturday starts Monday');
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'MSO', date: at(11, 4, 12, 30) } }).start, at(11, 4, 13), 'MSO in the lunch break snaps to work');
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'MFO', date: at(11, 7) } }).end, at(11, 6, 17), 'MFO on a weekend snaps back to Friday');
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'ALAP' } }, [], [{ id: 'L', kind: 'task', duration: 5 * D }]).end, at(11, 6, 17), 'ALAP without successors ends at the project finish');
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'FNET', date: at(11, 5, 12) } }, fs).end, at(11, 5, 12));
  assert.equal(one({ id: 'X', kind: 'task', duration: D, constraint: { type: 'SNLT', date: at(11, 3, 8) } }, fs).start, at(11, 4, 8), 'flexible: the link wins');
  const fixed = ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, { id: 'X', kind: 'task', duration: D, fixedStart: at(11, 3, 8) }], links: fs });
  assert.equal(fixed.tasks.get('X')!.start, at(11, 3, 8));
  assert.deepEqual(fixed.conflicts, [{ task: 'X', violated: { kind: 'link', link: 'PX' }, by: { kind: 'fixed' } }]);
  const skip = ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D, unscheduled: true }, { id: 'X', kind: 'task', duration: D }], links: fs });
  assert.equal(skip.tasks.has('P'), false);
  assert.equal(skip.tasks.get('X')!.start, at(11, 2, 8), 'links to unscheduled tasks are ignored');
  const empty = ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, { id: 'X', kind: 'summary', start: at(11, 2, 8) }], links: fs });
  assert.deepEqual([empty.tasks.get('X')!.start, empty.tasks.get('X')!.end], [at(11, 3, 17), at(11, 3, 17)], 'a summary without children is a milestone');
  const undated = ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, { id: 'X', kind: 'summary' }, { id: 'B', kind: 'task', duration: D }], links: [...fs, { id: 'XB', source: 'X', target: 'B', type: 'FS' }] });
  assert.equal(undated.tasks.has('X'), false, 'without a start it is unscheduled, as a milestone with none');
  assert.equal(undated.tasks.get('B')!.start, at(11, 2, 8), 'and links through it are ignored');
  const out = ok({ ...base, gaps: 'compress', tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, { id: 'X', kind: 'summary' }, { id: 'U', kind: 'task', duration: D, parent: 'X', unscheduled: true }, { id: 'B', kind: 'task', duration: D }], links: [...fs, { id: 'XB', source: 'X', target: 'B', type: 'FS' }] });
  assert.equal(out.tasks.has('X'), false, 'a summary whose children are all unscheduled is unscheduled');
  assert.equal(out.tasks.get('B')!.start, at(11, 2, 8), 'and links through it are ignored');
  const lead = ok({ ...base, tasks: [{ id: 'P', kind: 'task', duration: 2 * D }, { id: 'X', kind: 'task', duration: D }], links: [{ ...fs[0]!, lag: -D / 2 }] });
  assert.equal(lead.tasks.get('X')!.start, at(11, 3, 13), 'a negative lag is a lead');
  for (const project of [{ start: at(11, 2, 8) }, { end: at(11, 2, 8) }]) {
    const none = ok({ ...base, project, tasks: [], links: [] });
    assert.deepEqual([none.start, none.finish, none.tasks.size], [at(11, 2, 8), at(11, 2, 8), 0], 'an empty project starts and ends at its anchor');
  }
});

test('a childless summary with a start spans its stored dates like a task, and its links bind from that span', () => {
  const base = { project: { start: at(11, 2, 8) }, calendar: office } as const;
  const chain = (e: Task, a = D): Input => ({
    ...base,
    tasks: [{ id: 'A', kind: 'task', duration: a, start: at(11, 2, 8) }, e, { id: 'X', kind: 'task', duration: D, start: at(11, 3, 8) }],
    links: [
      { id: 'AE', source: 'A', target: 'E', type: 'FS' },
      { id: 'EX', source: 'E', target: 'X', type: 'FS' },
    ],
  });
  const dates = (r: Ok) => ['A', 'E', 'X'].map((id) => [id, r.tasks.get(id)!.start, r.tasks.get(id)!.end]);
  const stored: Task = { id: 'E', kind: 'summary', start: at(11, 3, 8), end: at(11, 5, 17) };
  const want = [['A', at(11, 2, 8), at(11, 2, 17)], ['E', at(11, 3, 8), at(11, 5, 17)], ['X', at(11, 6, 8), at(11, 6, 17)]];
  assert.deepEqual(dates(ok(chain(stored))), want, 'Tue 8:00 to Thu 17:00 stays, and X follows its end');
  assert.deepEqual(dates(ok(chain({ id: 'E', kind: 'summary', start: at(11, 3, 8), duration: 3 * D }))), want, 'with no end, its duration from its start');
  assert.deepEqual(dates(ok(chain({ ...stored, duration: D }))), want, 'its end wins over its duration, as a bar draws it');
  assert.deepEqual(dates(ok(chain({ ...stored, constraint: { type: 'MSO', date: at(11, 9, 8) } }))), want, 'its constraint is ignored, as on any summary');
  assert.deepEqual(
    dates(ok(chain(stored, 3 * D))),
    [['A', at(11, 2, 8), at(11, 4, 17)], ['E', at(11, 5, 8), at(11, 9, 17)], ['X', at(11, 10, 8), at(11, 10, 17)]],
    'a longer predecessor moves it whole, its three days kept',
  );
  const engine = new Engine(chain(stored), true);
  engine.update([{ ...stored, end: at(11, 4, 17) }]);
  assert.deepEqual(engine.result(false), schedule({ ...chain({ ...stored, end: at(11, 4, 17) }), criticalPath: false }), 'an edit of its end places it again as a full pass does');
  assert.equal(ok(chain({ id: 'E', kind: 'summary', start: at(11, 3, 8) })).tasks.get('X')!.start, at(11, 3, 8), 'a start alone is a milestone');
});

test('SS and SF out of a summary leave from the earliest child start, which is the start the summary shows', () => {
  const input: Input = {
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [
      { id: 'A', kind: 'task', duration: D },
      { id: 'P', kind: 'summary' },
      { id: 'early', kind: 'task', duration: D, parent: 'P' },
      { id: 'late', kind: 'task', duration: D, parent: 'P', constraint: { type: 'SNET', date: at(11, 5, 8) } },
      { id: 'ss', kind: 'task', duration: D },
      { id: 'sf', kind: 'task', duration: D },
      { id: 'fs', kind: 'task', duration: D },
    ],
    links: [
      { id: 'AE', source: 'A', target: 'early', type: 'FS' },
      { id: 'PSS', source: 'P', target: 'ss', type: 'SS' },
      { id: 'PSF', source: 'P', target: 'sf', type: 'SF' },
      { id: 'PFS', source: 'P', target: 'fs', type: 'FS' },
    ],
  };
  const r = ok(input);
  assert.deepEqual([r.tasks.get('P')!.start, r.tasks.get('P')!.end], [at(11, 3, 8), at(11, 5, 17)], 'the summary spans its children');
  assert.equal(r.tasks.get('ss')!.start, at(11, 3, 8), 'SS starts with the summary, not with its last child on 11-05');
  assert.equal(r.tasks.get('sf')!.end, at(11, 2, 17), 'SF ends at the last work before the summary starts');
  assert.equal(r.tasks.get('fs')!.start, at(11, 6, 8), 'FS still follows the latest child end, which is the end the summary shows');
  const lagged = ok({ ...input, links: [{ id: 'AE', source: 'A', target: 'early', type: 'FS' }, { id: 'PSS', source: 'P', target: 'ss', type: 'SS', lag: D }] });
  assert.equal(lagged.tasks.get('ss')!.start, at(11, 4, 8), 'a lag counts from that same start');
});

test('an edit that changes which child a summary start limit binds places the others again', () => {
  // P holds a, dated, and b, ALAP after X. The SS out of P limits the child that starts earliest, so moving a across
  // b's start hands that limit over, or takes it away, without changing the limit itself.
  const tasks = (day: number): Task[] => [
    { id: 'P', kind: 'summary' },
    { id: 'a', kind: 'task', duration: D, parent: 'P', constraint: { type: 'SNET', date: at(11, day, 8) } },
    { id: 'b', kind: 'task', duration: D, parent: 'P', constraint: { type: 'ALAP' } },
    { id: 'T', kind: 'task', duration: D, constraint: { type: 'SNET', date: at(11, 9, 8) } },
    { id: 'X', kind: 'task', duration: D },
    { id: 'F', kind: 'task', duration: 12 * D },
  ];
  const input = (day: number): Input => ({
    project: { start: at(11, 2, 8) },
    calendar: office,
    gaps: 'compress',
    tasks: tasks(day),
    links: [{ id: 'XB', source: 'X', target: 'b', type: 'FS' }, { id: 'PT', source: 'P', target: 'T', type: 'SS' }],
    criticalPath: false,
  });
  assert.equal(ok(input(4)).tasks.get('b')!.start, at(11, 9, 8), 'a starts after b, so the limit on P holds b back');
  assert.equal(ok(input(2)).tasks.get('b')!.start, at(11, 17, 8), 'a starts first, so b takes the limit no longer and goes late');
  for (const [from, to] of [[4, 2], [2, 4]]) {
    const engine = new Engine(input(from!), true);
    engine.begin();
    engine.update([tasks(to!)[1]!], new Map());
    assert.deepEqual(engine.result(false), schedule(input(to!)), `moving a from 11-0${from} to 11-0${to} places b again`);
  }
});

test('a milestone and an upper bound at the previous work end meet at the same work position', () => {
  const input: Input = {
    project: { start: at(11, 2, 8) },
    calendar: holiday,
    tasks: [
      { id: 'A', kind: 'task', duration: 2 * D },
      { id: 'M', kind: 'milestone', constraint: { type: 'FNLT', date: at(11, 3, 17) } },
      { id: 'B', kind: 'task', duration: 3 * D },
    ],
    links: [
      { id: 'AM', source: 'A', target: 'M', type: 'FS' },
      { id: 'AB', source: 'A', target: 'B', type: 'FS' },
    ],
  };
  for (const conflicts of ['flexible', 'strict'] as const) {
    const r = ok({ ...input, conflicts });
    assert.deepEqual(r.conflicts, [], conflicts);
    const m = r.tasks.get('M')!;
    assert.deepEqual([m.start, m.end], [at(11, 3, 17), at(11, 3, 17)], `${conflicts}: a forward milestone sits at the finish it follows`);
    assert.deepEqual([r.tasks.get('A')!.totalSlack, m.totalSlack], [0, 0], conflicts);
    assert.ok(r.tasks.get('A')!.critical && m.critical, conflicts);
  }
  const late = ok({ ...input, tasks: (input.tasks as PlainTask[]).map((t) => (t.id === 'A' ? { ...t, duration: 2 * D + 1 } : t)) });
  assert.deepEqual(late.conflicts, [{ task: 'M', violated: { kind: 'constraint' }, by: { kind: 'link', link: 'AM' } }], 'one work minute later is late');
  assert.equal(late.tasks.get('M')!.totalSlack, -1);
});

test('a milestone after work that ends a day is shown at that end, and no successor of it moves', () => {
  const saturday = new WorkCalendar({ week: [[], ...office.week.slice(1, 6), office.week[1]!] as DayHours[] });
  const input: Input = {
    project: { start: at(11, 2, 8) },
    calendar: office,
    calendars: new Map([['sat', saturday]]),
    tasks: [
      { id: 'A', kind: 'task', duration: 5 * D },
      { id: 'M', kind: 'milestone' },
      { id: 'B', kind: 'task', duration: D },
      { id: 'C', kind: 'task', duration: D, calendar: 'sat' },
      { id: 'E', kind: 'task', duration: D },
    ],
    links: [
      { id: 'AM', source: 'A', target: 'M', type: 'FS' },
      { id: 'MB', source: 'M', target: 'B', type: 'FS' },
      { id: 'MC', source: 'M', target: 'C', type: 'FS' },
      { id: 'ME', source: 'M', target: 'E', type: 'FS', lag: DAY, lagUnit: 'elapsed' },
    ],
  };
  const r = ok(input);
  assert.equal(r.tasks.get('A')!.end, at(11, 6, 17), 'Friday 17:00');
  assert.deepEqual([r.tasks.get('M')!.start, r.tasks.get('M')!.end], [at(11, 6, 17), at(11, 6, 17)], 'the milestone is shown at the finish it follows');
  assert.equal(r.tasks.get('B')!.start, at(11, 9, 8), 'a successor on the same calendar stays');
  assert.equal(r.tasks.get('C')!.start, at(11, 9, 8), 'a successor that works Saturdays stays, so it never starts before the milestone');
  assert.equal(r.tasks.get('E')!.start, at(11, 10, 8), 'an elapsed lag counts from the same instant as before');
  assert.deepEqual([r.tasks.get('M')!.totalSlack, r.tasks.get('M')!.critical], [0, true]);
  const milestoneFirst = ok({ ...input, tasks: [...(input.tasks as Task[])].reverse() });
  assert.equal(milestoneFirst.tasks.get('M')!.start, at(11, 6, 17), 'input order does not decide the instant shown');
});

test('a milestone whose own bound is a work start is shown there, as before', () => {
  const r = ok({
    project: { start: at(11, 9, 8) },
    calendar: office,
    tasks: [
      { id: 'A', kind: 'task', duration: 5 * D, start: at(11, 2, 8) },
      { id: 'none', kind: 'milestone' },
      { id: 'snet', kind: 'milestone', constraint: { type: 'SNET', date: at(11, 16, 8) } },
      { id: 'mso', kind: 'milestone', constraint: { type: 'MSO', date: at(11, 16, 8) } },
      { id: 'ss', kind: 'milestone' },
      { id: 'pin', kind: 'milestone', fixedStart: at(11, 16, 8) },
      { id: 'kept', kind: 'milestone', start: at(11, 17, 8) },
    ],
    links: [
      { id: 'ASS', source: 'A', target: 'ss', type: 'SS' },
      { id: 'AK', source: 'A', target: 'kept', type: 'FS' },
    ],
  });
  const starts = Object.fromEntries(['none', 'snet', 'mso', 'ss', 'pin', 'kept'].map((id) => [id, r.tasks.get(id)!.start]));
  assert.deepEqual(starts, {
    none: at(11, 9, 8), // the project start
    snet: at(11, 16, 8),
    mso: at(11, 16, 8),
    ss: at(11, 9, 8), // the start of the predecessor it follows
    pin: at(11, 16, 8),
    kept: at(11, 17, 8), // its own stored start, later than the link
  });
  assert.deepEqual(r.changed, ['A', 'none', 'snet', 'mso', 'ss', 'pin'], 'the stored milestone is not rewritten');
});

test('a milestone held by a constraint dated at the end of a day is shown on that date', () => {
  const r = ok({
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [
      { id: 'mfo', kind: 'milestone', constraint: { type: 'MFO', date: at(11, 6, 17) } },
      { id: 'fnet', kind: 'milestone', constraint: { type: 'FNET', date: at(11, 6, 17) } },
      { id: 'A', kind: 'task', duration: 2 * D },
      { id: 'fnlt', kind: 'milestone', constraint: { type: 'FNLT', date: at(11, 3, 17) } },
    ],
    links: [{ id: 'AF', source: 'A', target: 'fnlt', type: 'FS' }],
  });
  assert.equal(r.tasks.get('mfo')!.start, at(11, 6, 17));
  assert.equal(r.tasks.get('fnet')!.start, at(11, 6, 17));
  assert.equal(r.tasks.get('fnlt')!.start, at(11, 3, 17), 'the FNLT date it just meets');
  assert.deepEqual(r.conflicts, []);
});

test('a stored milestone at the next work start is written back at the previous work end when it is placed again', () => {
  const stored: Input = {
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [
      { id: 'A', kind: 'task', duration: 5 * D, start: at(11, 2, 8), end: at(11, 6, 17) },
      { id: 'M', kind: 'milestone', start: at(11, 9, 8), end: at(11, 9, 8) },
    ],
    links: [{ id: 'AM', source: 'A', target: 'M', type: 'FS' }],
  };
  const r = ok(stored);
  assert.equal(r.tasks.get('M')!.start, at(11, 6, 17));
  assert.deepEqual(r.changed, ['M'], 'the first pass over a plan saved by the old rule moves it');
  const withM = (start: Minute): Input => ({ ...stored, tasks: [(stored.tasks as Task[])[0]!, { id: 'M', kind: 'milestone', start, end: start }] });
  const again = ok(withM(at(11, 6, 17)));
  assert.equal(again.tasks.get('M')!.start, at(11, 6, 17));
  assert.deepEqual(again.changed, [], 'and what it writes it reads back unchanged');
  const dragged = ok(withM(at(11, 16, 8)));
  assert.equal(dragged.tasks.get('M')!.start, at(11, 16, 8), 'a milestone dropped past its link keeps the work start it was dropped on');
  // A date with no time is its midnight, and a milestone may be stored on a Saturday: neither is the finish before it.
  for (const start of [at(11, 16, 0), at(11, 14, 0), at(11, 14, 12)]) assert.equal(ok(withM(start)).tasks.get('M')!.start, at(11, 16, 8), 'nor does one stored outside work time go back to the work before it');
});

test('a milestone after the last task can slip to the project finish, and an ALAP one goes there', () => {
  const input: Input = {
    project: { start: at(11, 2, 8) },
    calendar: holiday,
    tasks: [
      { id: 'A', kind: 'task', duration: D },
      { id: 'M', kind: 'milestone' },
      { id: 'B', kind: 'task', duration: 3 * D },
    ],
    links: [
      { id: 'AM', source: 'A', target: 'M', type: 'FS' },
      { id: 'AB', source: 'A', target: 'B', type: 'FS' },
    ],
  };
  const r = ok(input);
  assert.equal(r.finish, at(11, 5, 17));
  assert.deepEqual([r.tasks.get('M')!.totalSlack, r.tasks.get('M')!.freeSlack], [3 * D, 3 * D], 'Tue 8:00 to Thu 17:00 is three work days');
  const alap = ok({ ...input, tasks: (input.tasks as Task[]).map((t) => (t.id === 'M' ? { ...t, constraint: { type: 'ALAP' } } : t)) });
  assert.deepEqual([alap.tasks.get('M')!.start, alap.tasks.get('M')!.end], [at(11, 5, 17), at(11, 5, 17)], 'the project finish it is pushed to');
});

test('a backward milestone at the previous work end meets a lower bound at the next work start', () => {
  const input: Input = {
    project: { end: at(11, 6, 17) },
    calendar: holiday,
    tasks: [
      { id: 'M', kind: 'milestone', constraint: { type: 'SNET', date: at(11, 4, 8) } },
      { id: 'B', kind: 'task', duration: 3 * D },
    ],
    links: [{ id: 'MB', source: 'M', target: 'B', type: 'FS' }],
  };
  for (const conflicts of ['flexible', 'strict'] as const) {
    const r = ok({ ...input, conflicts });
    assert.deepEqual(r.conflicts, [], conflicts);
    assert.deepEqual([r.tasks.get('M')!.start, r.tasks.get('M')!.totalSlack], [at(11, 3, 17), 0], conflicts);
  }
  const pinned = ok({ ...input, tasks: [{ id: 'M', kind: 'milestone', fixedStart: at(11, 4, 8) }, (input.tasks as Task[])[1]!] });
  assert.deepEqual([pinned.tasks.get('M')!.start, pinned.conflicts], [at(11, 3, 17), []], 'a pin at the next work start is the same work position');
});

test('invalid input throws ScheduleError', () => {
  const base: Input = { project: { start: at(11, 2) }, calendar: office, tasks: [{ id: 'a', kind: 'task', duration: 10 }], links: [] };
  const bad: Partial<Input>[] = [
    { tasks: [{ id: 'a', kind: 'task', duration: 10 }, { id: 'a', kind: 'milestone' }] },
    { tasks: [{ id: 'a', kind: 'task', duration: -1 }] },
    { tasks: [{ id: 'a', kind: 'task', duration: 1.5 }] },
    { tasks: [{ id: 'a', kind: 'task', duration: 1, parent: 'nope' }] },
    { tasks: [{ id: 'p', kind: 'task', duration: 1 }, { id: 'a', kind: 'task', duration: 1, parent: 'p' }] },
    { tasks: [{ id: 'p', kind: 'summary', parent: 'q' }, { id: 'q', kind: 'summary', parent: 'p' }] },
    { tasks: [{ id: 'a', kind: 'task', duration: 1, calendar: 'nope' }] },
    { links: [{ id: 'l', source: 'a', target: 'nope', type: 'FS' }] },
    { links: [{ id: 'l', source: 'a', target: 'a', type: 'FS', lag: 0.5 }] },
  ];
  for (const b of bad) assert.throws(() => schedule({ ...base, ...b }), ScheduleError, JSON.stringify(b));
});

/** Every bound in the invariant tests is checked on instants through the public calendar API. */
/** Whether a dated bound holds. A zero-duration task meets a lower bound at the next work start and an upper bound at the previous work end. */
function meets(c: WorkCalendar, d: number, start: Minute, end: Minute, type: 'SNET' | 'SNLT' | 'FNET' | 'FNLT', date: Minute): boolean {
  const low = (x: Minute) => (d === 0 ? c.next(x) : x);
  const high = (x: Minute) => (d === 0 ? c.previous(x) : x);
  return { SNET: low(start) >= date, SNLT: high(start) <= date, FNET: low(end) >= date, FNLT: high(end) <= date }[type];
}

/**
 * Where a link out of task `id` leaves from. A milestone is shown at the end of the work at its position when
 * planning forward, but a link out of it leaves from the start of the next work, as it always has.
 */
function departure(s: ReturnType<typeof structure>, forward: boolean, at: Minute, id: string): Minute {
  return s.durOf(id) === 0 && forward ? s.calOf(id).next(at) : at;
}

/**
 * The leaf a link out of task `id` leaves from. A summary has one departure point, the side it shows: the leaf that
 * starts earliest or ends latest.
 */
function fromLeaf(s: ReturnType<typeof structure>, r: Ok, forward: boolean, id: string, end: boolean): string {
  const at = (l: string) => departure(s, forward, end ? r.tasks.get(l)!.end : r.tasks.get(l)!.start, l);
  return s.leavesOf(id).reduce((best, l) => ((end ? at(l) > at(best) : at(l) < at(best)) ? l : best));
}

/** Where a link out of task `id` leaves from. */
function departsAt(s: ReturnType<typeof structure>, r: Ok, forward: boolean, id: string, end: boolean): Minute {
  const l = fromLeaf(s, r, forward, id, end);
  return departure(s, forward, end ? r.tasks.get(l)!.end : r.tasks.get(l)!.start, l);
}

function checkInvariants(input: Input, r: Ok, label: string) {
  const s = structure(input);
  const forward = 'start' in input.project;
  const date = (id: string) => r.tasks.get(id)!;
  const sideOf = (id: string, end: boolean) => departure(s, forward, end ? date(id).end : date(id).start, id);
  const conflictOn = (id: string, violated: string) => r.conflicts.some((c) => c.task === id && (c.violated.kind === 'link' ? c.violated.link : c.violated.kind) === violated);
  const pinned = (id: string) => r.conflicts.some((c) => c.task === id && (c.by.kind === 'constraint' || c.by.kind === 'fixed'));
  for (const { link, a, b } of s.pairs) {
    const slackOnLink = s.calOf(b).workBetween(departsAt(s, r, forward, link.source, fromEnd(link.type)), sideOf(b, toEnd(link.type))) - (link.lag ?? 0);
    // Planning backward it is the source side that was placed, and for a summary the leaf the link leaves from.
    const held = forward ? b : fromLeaf(s, r, forward, link.source, fromEnd(link.type));
    assert.ok(slackOnLink >= 0 || pinned(held), `${label} link ${link.id} ${a}->${b} short by ${-slackOnLink} work minutes`);
  }
  for (const t of s.tasks) {
    if (s.isHub(t.id)) {
      const under = s.children.get(t.id)!.map(date);
      assert.equal(date(t.id).start, Math.min(...under.map((x) => x.start)), `${label} ${t.id} summary start`);
      assert.equal(date(t.id).end, Math.max(...under.map((x) => x.end)), `${label} ${t.id} summary end`);
      continue;
    }
    const k = t.constraint;
    if (k && 'date' in k && t.fixedStart === undefined) {
      const c = s.calOf(t.id);
      const { start, end } = date(t.id);
      const held =
        k.type === 'MSO'
          ? start === c.next(k.date) || (s.durOf(t.id) === 0 && start === c.previous(k.date))
          : k.type === 'MFO'
            ? end === c.previous(k.date) || (s.durOf(t.id) === 0 && end === c.next(k.date))
            : meets(c, s.durOf(t.id), start, end, k.type, k.date);
      assert.ok(held || conflictOn(t.id, 'constraint'), `${label} ${t.id} ${k.type} ${k.date} with ${start}-${end}`);
    }
  }
}

/** In forward planning an ASAP task one work minute earlier breaks a link into it, its constraint, or the project start. */
function checkNotLate(input: Input & { project: { start: Minute } }, r: Ok, label: string) {
  const s = structure(input);
  for (const t of s.tasks) {
    if (s.isHub(t.id) || t.fixedStart !== undefined || (t.constraint && t.constraint.type !== 'ASAP' && t.constraint.type !== 'SNET' && t.constraint.type !== 'FNET')) continue;
    const c = s.calOf(t.id);
    const d = s.durOf(t.id);
    const start = c.add(r.tasks.get(t.id)!.start, -1);
    const end = d > 0 ? c.add(start, d) : start;
    const k = t.constraint;
    const side = (a: string, atEnd: boolean) => departsAt(s, r, true, a, atEnd);
    const blocked =
      start < input.project.start ||
      (k?.type === 'SNET' && start < k.date) ||
      (k?.type === 'FNET' && end < k.date) ||
      s.pairs.some(({ link, b }) => b === t.id && c.workBetween(side(link.source, fromEnd(link.type)), toEnd(link.type) ? end : start) < (link.lag ?? 0));
    assert.ok(blocked, `${label} ${t.id} could start one work minute earlier`);
  }
}

test('invariants on random projects: links and constraints hold, ASAP tasks are not late, summaries span children', (ctx) => {
  const random = rng(31);
  let checked = 0;
  for (let g = 0; g < 400; g++) {
    const backward = random() < 0.3;
    const { input } = randomProject(random, { tasks: [20, 120], links: int(random, 10, 180), calendars: true, constraints: true, summaries: true, fixed: random() < 0.3, unscheduled: true, backward, strict: random() < 0.4 });
    const r = ok(input);
    checkInvariants(input, r, `seed 31 graph ${g}`);
    if ('start' in input.project) checkNotLate(input as Input & { project: { start: Minute } }, r, `seed 31 graph ${g}`);
    checked += [...input.tasks].length;
  }
  ctx.diagnostic(`${checked} tasks checked`);
});

test('preserve keeps a dragged gap and snaps back only when a bound is broken', () => {
  const base = { project: { start: at(11, 2, 8) }, calendar: office } as const;
  const tasks = (bStart: Minute, extra: Partial<Task> = {}): Task[] => [
    { id: 'A', kind: 'task', duration: 2 * D, start: at(11, 2, 8) },
    { id: 'B', kind: 'task', duration: D, start: bStart, ...extra } as Task,
  ];
  const links: Link[] = [{ id: 'AB', source: 'A', target: 'B', type: 'FS' }];
  const later = ok({ ...base, tasks: tasks(at(11, 6, 8)), links });
  assert.equal(later.tasks.get('B')!.start, at(11, 6, 8), 'a task dragged later stays');
  assert.deepEqual(later.tasks.get('B')!.cause, { kind: 'current' });
  assert.deepEqual(later.changed, [], 'nothing moved');
  const early = ok({ ...base, tasks: tasks(at(11, 3, 8)), links });
  assert.equal(early.tasks.get('B')!.start, at(11, 4, 8), 'a task dragged before its predecessor ends snaps to the link');
  assert.deepEqual(early.tasks.get('B')!.cause, { kind: 'link', link: 'AB' });
  const lunch = ok({ ...base, tasks: tasks(at(11, 6, 12, 30)), links });
  assert.equal(lunch.tasks.get('B')!.start, at(11, 6, 13), 'a start in a break snaps to the next work minute');
  const snlt = ok({ ...base, tasks: tasks(at(11, 9, 8), { constraint: { type: 'SNLT', date: at(11, 5, 8) } }), links });
  assert.equal(snlt.tasks.get('B')!.start, at(11, 5, 8), 'a start past its start-no-later-than comes back to it');
  const compress = ok({ ...base, tasks: tasks(at(11, 6, 8)), links, gaps: 'compress' });
  assert.equal(compress.tasks.get('B')!.start, at(11, 4, 8), 'compress closes the gap');
  const backward = ok({ project: { end: at(11, 13, 17) }, calendar: office, tasks: tasks(at(11, 3, 13)), links });
  assert.equal(backward.tasks.get('B')!.start, at(11, 3, 13), 'planning backward, B keeps its start before the end');
  assert.equal(backward.tasks.get('A')!.end, at(11, 3, 12), 'and A, which would end after B starts, moves earlier to it');
});

/**
 * With the default gap behavior, a task either keeps its current start (snapped to work time) or sits on a bound:
 * one work minute toward its current start breaks a link, its constraint, or the project anchor.
 */
function checkKeptOrBound(input: Input, r: Ok, label: string) {
  const s = structure(input);
  const forward = 'start' in input.project;
  const counts = { kept: 0, bound: 0 };
  for (const t of s.tasks) {
    const want = t.start;
    const secondary = t.constraint?.type === (forward ? 'ALAP' : 'ASAP');
    if (s.isHub(t.id) || want === undefined || t.fixedStart !== undefined || secondary || r.conflicts.some((x) => x.task === t.id)) continue;
    const c = s.calOf(t.id);
    const d = s.durOf(t.id);
    const snap = (x: Minute) => (d === 0 && !forward ? c.previous(x) : c.next(x));
    const got = r.tasks.get(t.id)!;
    if (departure(s, forward, got.start, t.id) === snap(want)) {
      counts.kept++;
      continue;
    }
    const start = snap(c.add(got.start, got.start < want ? 1 : -1));
    const end = d > 0 ? c.add(start, d) : start;
    const side = (id: string, atEnd: boolean) => (id === t.id ? (atEnd ? end : start) : departure(s, forward, atEnd ? r.tasks.get(id)!.end : r.tasks.get(id)!.start, id));
    const k = t.constraint;
    const broken =
      (forward ? start < input.project.start : end > (input.project as { end: Minute }).end) ||
      (k !== undefined && 'date' in k && (k.type === 'MSO' || k.type === 'MFO' || !meets(c, d, start, end, k.type, k.date))) ||
      s.pairs.some(({ link, a, b }) => (a === t.id || b === t.id) && s.calOf(b).workBetween(side(a, fromEnd(link.type)), side(b, toEnd(link.type))) < (link.lag ?? 0));
    assert.ok(broken, `${label} ${t.id} left its start ${want} for ${got.start} with no bound in the way`);
    counts.bound++;
  }
  return counts;
}

test('invariants with current starts: every task keeps its start or sits on a binding bound', (ctx) => {
  const random = rng(36);
  const total = { kept: 0, bound: 0 };
  for (let g = 0; g < 300; g++) {
    const { input } = randomProject(random, { tasks: [20, 80], links: int(random, 10, 120), calendars: true, constraints: true, summaries: true, fixed: random() < 0.3, unscheduled: true, backward: random() < 0.3, strict: random() < 0.4, starts: true });
    const r = ok(input);
    checkInvariants(input, r, `seed 36 graph ${g}`);
    const counts = checkKeptOrBound(input, r, `seed 36 graph ${g}`);
    total.kept += counts.kept;
    total.bound += counts.bound;
  }
  ctx.diagnostic(`kept ${total.kept}, on a bound ${total.bound}`);
  assert.ok(total.kept > 2000 && total.bound > 2000, JSON.stringify(total));
});

test('critical path on random single-calendar projects: zero slack chains from the start to the finish', () => {
  const random = rng(32);
  let backwardChecked = 0;
  for (let g = 0; g < 1400; g++) {
    const label = `seed 32 graph ${g}`;
    const milestones = random() < 0.5;
    const { input } = randomProject(random, { tasks: [5, 80], links: int(random, 0, 120), summaries: true, unscheduled: true, milestones });
    const r = ok(input);
    const s = structure(input);
    const leaves = s.tasks.map((t) => t.id).filter((id) => !s.isHub(id));
    const c = input.calendar;
    for (const id of leaves) {
      const t = r.tasks.get(id)!;
      assert.ok(t.totalSlack >= 0 && t.freeSlack >= 0 && t.freeSlack <= t.totalSlack, `${label} ${id} slack ${t.totalSlack}/${t.freeSlack}`);
    }
    const out = (a: string, atEnd: boolean) => departsAt(s, r, true, a, atEnd);
    const tight = (a: string, b: string, link: Link) => c.workBetween(out(link.source, fromEnd(link.type)), toEnd(link.type) ? r.tasks.get(b)!.end : r.tasks.get(b)!.start) === (link.lag ?? 0);
    let cur = leaves.find((id) => out(id, true) === r.finish && r.tasks.get(id)!.critical);
    assert.ok(cur, `${label} a critical task ends at the finish`);
    const chain = [cur];
    for (let steps = 0; r.tasks.get(cur)!.start !== c.next((input.project as { start: Minute }).start); steps++) {
      assert.ok(steps < leaves.length, `${label} chain terminates`);
      const back = s.pairs.find(({ link, a, b }) => b === cur && r.criticalLinks.has(link.id) && r.tasks.get(a)!.critical && tight(a, b, link));
      assert.ok(back, `${label} critical task ${cur} has a critical driving link (chain ${chain.join(' <- ')})`);
      cur = back.a;
      chain.push(cur);
    }
    for (const id of chain) assert.equal(r.tasks.get(id)!.totalSlack, 0, `${label} ${id} on the chain`);
    for (const id of r.criticalLinks) {
      const drives = s.pairs.some(({ link, a, b }) => link.id === id && r.tasks.get(a)!.critical && r.tasks.get(b)!.critical && tight(a, b, link));
      assert.ok(drives, `${label} critical link ${id} drives a critical task`);
    }

    // A milestone shows the end of work planning forward and planning backward. An SS or SF link out of a summary
    // leaves from its earliest leaf, and planning backward cannot tell which leaf that is before placing them, so it
    // holds every leaf to the limit. Only projects without either plan backward onto exactly the forward late dates.
    if (leaves.some((id) => s.durOf(id) === 0) || s.links.some((l) => !fromEnd(l.type) && s.isHub(l.source))) continue;
    backwardChecked++;
    const bwd = ok({ ...input, project: { end: r.finish } });
    assert.equal(bwd.finish, r.finish, `${label} backward plan finishes on the project end`);
    for (const id of leaves) {
      assert.equal(c.workBetween(r.tasks.get(id)!.start, bwd.tasks.get(id)!.start), r.tasks.get(id)!.totalSlack, `${label} ${id} backward start is the late start`);
      const t = r.tasks.get(id)!;
      assert.deepEqual([t.earlyStart, t.earlyEnd], [t.start, t.end], `${label} ${id} early dates`);
      assert.deepEqual([t.lateStart, t.lateEnd], [bwd.tasks.get(id)!.start, bwd.tasks.get(id)!.end], `${label} ${id} late dates are the backward plan`);
    }
  }
  assert.ok(backwardChecked > 100, `${backwardChecked} projects planned backward onto their late dates`);
});

test('backward plans end on the project end', () => {
  const random = rng(33);
  for (let g = 0; g < 200; g++) {
    const label = `seed 33 graph ${g}`;
    const { input } = randomProject(random, { tasks: [3, 60], links: int(random, 0, 80), summaries: true, calendars: true, backward: true });
    const r = ok(input);
    const end = (input.project as { end: Minute }).end;
    const s = structure(input);
    const leaves = s.tasks.filter((t) => !s.isHub(t.id));
    for (const t of leaves) assert.ok(r.tasks.get(t.id)!.end <= end, `${label} ${t.id} ends by the project end`);
    const anchored = leaves.filter((t) => r.tasks.get(t.id)!.cause.kind === 'project');
    assert.ok(anchored.length > 0, `${label} some task sits on the project end`);
    for (const t of anchored) assert.equal(r.tasks.get(t.id)!.end, s.calOf(t.id).previous(end), `${label} ${t.id} ends at the last work before the project end`);
  }
});

test('cycle detection: every reported cycle exists, and planted cycles are always found', () => {
  const random = rng(34);
  let cycles = 0;
  for (let g = 0; g < 600; g++) {
    const label = `seed 34 graph ${g}`;
    const { input } = randomProject(random, { tasks: [3, 40], links: int(random, 0, 50), summaries: true });
    const tasks = [...input.tasks];
    const links = [...input.links];
    const kind = int(random, 0, 2);
    const scheduled = structure(input);
    const ids = scheduled.tasks.map((t) => t.id);
    if (kind === 1) {
      const ring = Array.from({ length: int(random, 1, 4) }, () => ids[int(random, 0, ids.length - 1)]!);
      ring.forEach((a, i) => links.push({ id: `p${i}`, source: a, target: ring[(i + 1) % ring.length]!, type: 'FS' }));
    } else if (kind === 2) {
      const summaries = ids.filter(scheduled.isHub);
      if (summaries.length === 0) continue;
      const sum = summaries[int(random, 0, summaries.length - 1)]!;
      const child = scheduled.children.get(sum)![0]!;
      links.push(random() < 0.5 ? { id: 'p0', source: sum, target: child, type: 'SS' } : { id: 'p0', source: child, target: sum, type: 'FF' });
    }
    const planted = { ...input, tasks, links };
    const r = schedule(planted);
    if (kind === 0) {
      assert.ok(r.ok, `${label} acyclic input schedules`);
      continue;
    }
    assert.ok(!r.ok, `${label} planted cycle found`);
    const s = structure(planted);
    const ancestors = (id: string): string[] => {
      const p = s.parentOf(s.byId.get(id)!);
      return p === undefined ? [id] : [id, ...ancestors(p)];
    };
    for (const cycle of r.cycles) {
      cycles++;
      const viaLink = cycle.tasks
        .map((a, i) => [a, cycle.tasks[(i + 1) % cycle.tasks.length]!] as const)
        .filter(([a, b]) => !(s.isHub(b) && s.parentOf(s.byId.get(a)!) === b));
      assert.equal(cycle.links.length, viaLink.length, `${label} one link per non-parent step of ${cycle.tasks.join(' -> ')}`);
      viaLink.forEach(([a, b], k) => {
        const link = s.links.find((l) => l.id === cycle.links[k]);
        assert.ok(link && link.source === a && !s.isHub(b) && ancestors(b).includes(link.target), `${label} ${a} -> ${b} runs over link ${cycle.links[k]}`);
      });
    }
  }
  assert.ok(cycles > 200, `${cycles} cycles checked`);
});

test('criticalPath: false gives the same dates, causes, changed list and conflicts, with no slack or critical marks', () => {
  const random = rng(41);
  let compared = 0;
  for (let g = 0; g < 200; g++) {
    const { input } = randomProject(random, { tasks: [5, 60], links: int(random, 0, 80), calendars: true, constraints: true, summaries: true, fixed: random() < 0.3, unscheduled: true, backward: random() < 0.3, strict: random() < 0.4, starts: random() < 0.5 });
    const full = schedule(input);
    const dates = schedule({ ...input, criticalPath: false });
    if (!full.ok || !dates.ok) {
      assert.equal(dates.ok, full.ok, `graph ${g}`);
      continue;
    }
    assert.deepEqual([...dates.tasks].map(([id, t]) => [id, t.start, t.end, t.cause]), [...full.tasks].map(([id, t]) => [id, t.start, t.end, t.cause]), `graph ${g} dates`);
    assert.deepEqual([dates.changed, dates.conflicts, dates.start, dates.finish], [full.changed, full.conflicts, full.start, full.finish], `graph ${g}`);
    assert.ok([...dates.tasks.values()].every((t) => Number.isNaN(t.totalSlack) && Number.isNaN(t.freeSlack) && !t.critical), `graph ${g} slack`);
    assert.equal(dates.criticalLinks.size, 0);
    compared++;
  }
  assert.ok(compared > 150, `${compared} scheduled graphs compared`);
});

test('performance: 10,000 tasks and 15,000 links on a 5x8 calendar with holidays', (ctx) => {
  const random = rng(35);
  const nineToFive: DayHours = [[540, 1020]];
  const start = at(1, 5, 9);
  const holidays = new Map<number, DayHours>();
  while (holidays.size < 100) holidays.set(Math.floor(start / DAY) + int(random, 0, 1500), []);
  const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []], exceptions: holidays });
  const tasks: Task[] = [];
  for (let p = 0; p < 1000; p++) {
    tasks.push({ id: `s${p}`, kind: 'summary' });
    for (let k = 0; k < 9; k++) tasks.push({ id: `t${p * 9 + k}`, kind: 'task', duration: int(random, 1, 10) * 120, parent: `s${p}` });
  }
  const types = ['FS', 'FS', 'FS', 'SS', 'FF', 'SF'] as const;
  const links: Link[] = [];
  while (links.length < 15000) {
    const a = int(random, 0, 8998);
    const b = Math.min(8999, a + int(random, 1, 30));
    links.push({ id: `l${links.length}`, source: `t${a}`, target: `t${b}`, type: types[int(random, 0, 5)]!, lag: random() < 0.7 ? 0 : int(random, -240, 960) });
  }
  for (let p = 1; p < 1000; p += 7) links[p] = { id: `l${p}`, source: `s${p - 1}`, target: `s${p}`, type: 'FS' };
  const input: Input = { project: { start }, calendar, tasks, links };
  const runs: number[] = [];
  let r = schedule(input);
  for (let i = 0; i < 7; i++) {
    const t0 = performance.now();
    r = schedule(input);
    runs.push(performance.now() - t0);
  }
  assert.ok(r.ok);
  runs.sort((a, b) => a - b);
  ctx.diagnostic(`full pass (schedule + critical path) median ${runs[3]!.toFixed(1)} ms, min ${runs[0]!.toFixed(1)}, max ${runs[6]!.toFixed(1)} over 7 runs; ${r.tasks.size} tasks, finish ${new Date(r.finish * 60000).toISOString().slice(0, 10)}, ${[...r.tasks.values()].filter((t) => t.critical).length} critical`);
});


test('touched after a recompile lists exactly the tasks whose dates changed', () => {
  const tasks: Task[] = [
    { id: 'A', kind: 'task', duration: D },
    { id: 'B', kind: 'task', duration: D },
    { id: 'C', kind: 'task', duration: D },
    { id: 'E', kind: 'task', duration: 2 * D },
    { id: 'S', kind: 'summary' },
    { id: 'X', kind: 'task', duration: D, parent: 'S' },
  ];
  const links: Link[] = [
    { id: 'AB', source: 'A', target: 'B', type: 'FS' },
    { id: 'CE', source: 'C', target: 'E', type: 'FS' },
  ];
  const engine = new Engine({ tasks, links, project: { start: at(11, 2, 8) }, calendar: office }, true);
  engine.begin();
  // A parent change compiles everything again. B keeps its dates; S now spans B too.
  engine.update([{ ...tasks[1]!, parent: 'S' }]);
  const touched = engine.touched();
  assert.notEqual(touched, undefined);
  assert.deepEqual([...touched!].map((i) => engine.idOf(i)), ['S']);
});

// Shared split task data on the office calendar: X (2 days), P split into S1 11-04 (1 day), S2 11-06 (2 days) and
// S3 11-12 (1 day), Y 11-16 (1 day). P's segments as work minutes from its start.
const P_SEGMENTS = [
  { offset: 0, duration: D },
  { offset: 2 * D, duration: 2 * D },
  { offset: 6 * D, duration: D },
];
function splitProject(links: readonly (readonly [string, string])[], o: { x?: number; gaps?: 'preserve' | 'compress' } = {}): Input {
  return {
    project: { start: at(11, 2, 8) },
    calendar: office,
    gaps: o.gaps ?? 'compress',
    tasks: [
      { id: 'X', kind: 'task', duration: o.x ?? 2 * D, start: at(11, 2, 8) },
      { id: 'P', kind: 'task', segments: P_SEGMENTS, start: at(11, 4, 8) },
      { id: 'Y', kind: 'task', duration: D, start: at(11, 16, 8) },
    ],
    links: links.map(([source, target]) => ({ id: source + target, source, target, type: 'FS' })),
  };
}
const placed = (r: Ok, id: string) => r.tasks.get(id)!.segments!.map((s) => [s.start, s.end]);

test('a split task is placed with its segments, and its dates come from them, not from a stored end', () => {
  const input = splitProject([], { gaps: 'preserve' });
  const r = ok({ ...input, tasks: [...input.tasks].map((t) => (t.id === 'P' ? { ...t, end: at(11, 20, 17) } : t)) });
  const p = r.tasks.get('P')!;
  assert.deepEqual([p.start, p.end], [at(11, 4, 8), at(11, 12, 17)]);
  assert.deepEqual(placed(r, 'P'), [
    [at(11, 4, 8), at(11, 4, 17)],
    [at(11, 6, 8), at(11, 9, 17)],
    [at(11, 12, 8), at(11, 12, 17)],
  ]);
  assert.ok(r.changed.includes('P'), 'a stored end that differs from the segments is changed');
  assert.equal(r.tasks.get('X')!.segments, undefined, 'a plain task has no segments');
});

const V3: readonly (readonly [Minute, Minute])[] = [
  [at(11, 6, 8), at(11, 6, 17)],
  [at(11, 10, 8), at(11, 11, 17)],
  [at(11, 16, 8), at(11, 16, 17)],
];

test('a link into a split task moves every segment by the same work, keeping the gaps', () => {
  const r = ok(splitProject([['X', 'P']], { x: 4 * D }));
  assert.deepEqual(placed(r, 'P'), V3);
  assert.deepEqual(r.tasks.get('P')!.cause, { kind: 'link', link: 'XP' });
});

test('preserve pushes the split task as one block when its predecessor grows, also incrementally', () => {
  const engine = new Engine({ ...splitProject([['X', 'P']], { gaps: 'preserve' }), criticalPath: false }, true);
  const p = engine.indexOf('P')!;
  assert.deepEqual(engine.segments(p)?.map((s) => [s.start, s.end]), [
    [at(11, 4, 8), at(11, 4, 17)],
    [at(11, 6, 8), at(11, 9, 17)],
    [at(11, 12, 8), at(11, 12, 17)],
  ]);
  assert.equal(engine.segments(engine.indexOf('X')!), undefined);
  engine.begin();
  engine.update([{ id: 'X', kind: 'task', duration: 4 * D, start: at(11, 2, 8) }]);
  assert.deepEqual(engine.segments(p)?.map((s) => [s.start, s.end]), V3);
  assert.deepEqual(engine.dates(p), { start: at(11, 6, 8), end: at(11, 16, 17) });
  assert.deepEqual(engine.result(false), schedule({ ...splitProject([['X', 'P']], { x: 4 * D, gaps: 'preserve' }), criticalPath: false }));
});

test('compress does not close the gaps inside a split task', () => {
  const r = ok(splitProject([['P', 'Y']]));
  assert.deepEqual(placed(r, 'P'), [
    [at(11, 2, 8), at(11, 2, 17)],
    [at(11, 4, 8), at(11, 5, 17)],
    [at(11, 10, 8), at(11, 10, 17)],
  ]);
  assert.equal(r.tasks.get('Y')!.start, at(11, 11, 8));
});

test('slack and critical are one value per split task, and gaps are not slack', () => {
  const r = ok(splitProject([['X', 'P'], ['P', 'Y']]));
  const p = r.tasks.get('P')!;
  assert.deepEqual([p.start, p.end, r.tasks.get('Y')!.start], [at(11, 4, 8), at(11, 12, 17), at(11, 13, 8)]);
  for (const id of ['X', 'P', 'Y']) assert.deepEqual([r.tasks.get(id)!.totalSlack, r.tasks.get(id)!.critical], [0, true], id);
  assert.deepEqual([...r.criticalLinks].sort(), ['PY', 'XP']);
  assert.ok(p.segments!.every((s) => Object.keys(s).join() === 'start,end'), 'no slack per segment');
});

test('a segment that starts at a non-working instant starts at the next working minute', () => {
  const r = ok({
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [{ id: 'P', kind: 'task', start: at(11, 7), segments: [{ offset: 0, duration: D }, { offset: 2 * D, duration: D }] }],
    links: [],
  });
  assert.deepEqual(placed(r, 'P'), [
    [at(11, 9, 8), at(11, 9, 17)],
    [at(11, 11, 8), at(11, 11, 17)],
  ]);
});

test('constraints bind the split task ends, and a summary spans the split task, not a task in its gap', () => {
  const r = ok({
    project: { start: at(11, 2, 8) },
    calendar: office,
    tasks: [
      { id: 'S', kind: 'summary' },
      { id: 'P', kind: 'task', parent: 'S', segments: P_SEGMENTS, constraint: { type: 'FNET', date: at(11, 13, 17) } },
      { id: 'Z', kind: 'task', parent: 'S', duration: D, constraint: { type: 'SNET', date: at(11, 11, 8) } },
    ],
    links: [],
  });
  assert.deepEqual([r.tasks.get('P')!.start, r.tasks.get('P')!.end], [at(11, 5, 8), at(11, 13, 17)], 'FNET binds the last segment end');
  assert.deepEqual(placed(r, 'P')[1], [at(11, 9, 8), at(11, 10, 17)]);
  assert.deepEqual([r.tasks.get('Z')!.start, r.tasks.get('Z')!.end], [at(11, 11, 8), at(11, 11, 17)]);
  assert.deepEqual([r.tasks.get('S')!.start, r.tasks.get('S')!.end], [at(11, 5, 8), at(11, 13, 17)]);
});

test('split task input is checked: two or more segments from offset 0, positive integer lengths, work in every gap, no duration', () => {
  const bad: [string, unknown][] = [
    ['one segment', [{ offset: 0, duration: D }]],
    ['first offset not 0', [{ offset: 1, duration: D }, { offset: 2 * D, duration: D }]],
    ['fractional offset', [{ offset: 0, duration: D }, { offset: 600.5, duration: D }]],
    ['fractional duration', [{ offset: 0, duration: 0.5 }, { offset: 2 * D, duration: D }]],
    ['zero duration', [{ offset: 0, duration: D }, { offset: 2 * D, duration: 0 }]],
    ['no gap', [{ offset: 0, duration: D }, { offset: D, duration: D }]],
    ['overlap', [{ offset: 0, duration: D }, { offset: D - 1, duration: D }]],
  ];
  const run = (task: unknown) => () => schedule({ project: { start: at(11, 2, 8) }, calendar: office, tasks: [task as Task], links: [] });
  for (const [why, segments] of bad) assert.throws(run({ id: 'P', kind: 'task', segments }), ScheduleError, why);
  assert.throws(run({ id: 'P', kind: 'task', segments: P_SEGMENTS, duration: 4 * D }), ScheduleError, 'segments and duration');
});

// A starts Monday 2027-01-04 08:00 on the office calendar; B is one day long.
const y27 = (day: number, hour: number, minute = 0) => minuteFromCivil({ year: 2027, month: 1, day, hour, minute });
const SPLIT: WorkSegment[] = [{ offset: 0, duration: D }, { offset: 2 * D, duration: D }];

interface LagRow {
  readonly name: string;
  /** A alone, or a summary P over two one-day children. */
  readonly a: Task | 'summary';
  readonly type: LinkType;
  readonly lag: number;
  readonly lagUnit?: LagUnit;
  readonly b: readonly [Minute, Minute];
  readonly slack: Readonly<Record<string, number>>;
  readonly criticalLinks: readonly string[];
}

const lagRows: readonly LagRow[] = [
  { name: 'FS +1d of work', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FS', lag: D, b: [y27(12, 8), y27(12, 17)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  { name: 'FS +24 elapsed hours, absorbed by the weekend', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FS', lag: 24 * 60, lagUnit: 'elapsed', b: [y27(11, 8), y27(11, 17)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  { name: 'FS +72 elapsed hours', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FS', lag: 72 * 60, lagUnit: 'elapsed', b: [y27(12, 8), y27(12, 17)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  // A ends Friday 12:00, and the 24 hours run out over the weekend, so A may slip 240 minutes without moving B.
  { name: 'FS +24 elapsed hours from a source that ends mid-day', a: { id: 'A', kind: 'task', duration: 4 * D + 240 }, type: 'FS', lag: 24 * 60, lagUnit: 'elapsed', b: [y27(11, 8), y27(11, 17)], slack: { A: 240, B: 0 }, criticalLinks: [] },
  { name: 'FS -24 elapsed hours is a lead', a: { id: 'A', kind: 'task', duration: 6 * D }, type: 'FS', lag: -24 * 60, lagUnit: 'elapsed', b: [y27(11, 8), y27(11, 17)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  { name: 'FF +24 elapsed hours ends on the next working minute', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FF', lag: 24 * 60, lagUnit: 'elapsed', b: [y27(8, 8, 1), y27(11, 8, 1)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  { name: 'FS +50% of the source duration', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FS', lag: 50, lagUnit: 'percent', b: [y27(13, 13), y27(14, 12)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  // The lead puts B's end 120 minutes before A's, so the link is not on the critical path even though A is on it.
  { name: 'FS -25% of the source duration', a: { id: 'A', kind: 'task', duration: 5 * D }, type: 'FS', lag: -25, lagUnit: 'percent', b: [y27(7, 15), y27(8, 15)], slack: { A: 0, B: 120 }, criticalLinks: [] },
  { name: 'FS +50% of a split source counts its segments, not the gap', a: { id: 'A', kind: 'task', segments: SPLIT }, type: 'FS', lag: 50, lagUnit: 'percent', b: [y27(8, 8), y27(8, 17)], slack: { A: 0, B: 0 }, criticalLinks: ['L'] },
  { name: 'FS +50% of a summary counts the work across its span', a: 'summary', type: 'FS', lag: 50, lagUnit: 'percent', b: [y27(7, 8), y27(7, 17)], slack: { B: 0 }, criticalLinks: ['AC', 'L'] },
];

test('elapsed and percent lag place the target where the design table says, with its slack and critical links', () => {
  for (const row of lagRows) {
    const source = row.a === 'summary' ? 'P' : 'A';
    const tasks: Task[] =
      row.a === 'summary'
        ? [{ id: 'P', kind: 'summary' }, { id: 'A', kind: 'task', duration: D, parent: 'P' }, { id: 'C', kind: 'task', duration: D, parent: 'P' }]
        : [row.a];
    const links: Link[] = [
      ...(row.a === 'summary' ? [{ id: 'AC', source: 'A', target: 'C', type: 'FS' as const }] : []),
      { id: 'L', source, target: 'B', type: row.type, lag: row.lag, ...(row.lagUnit && { lagUnit: row.lagUnit }) },
    ];
    const r = ok({ project: { start: y27(4, 8) }, calendar: office, tasks: [...tasks, { id: 'B', kind: 'task', duration: D }], links });
    const b = r.tasks.get('B')!;
    assert.deepEqual([b.start, b.end], row.b, row.name);
    for (const [id, slack] of Object.entries(row.slack)) {
      assert.equal(r.tasks.get(id)!.totalSlack, slack, `${row.name}: ${id} total slack`);
      assert.equal(r.tasks.get(id)!.critical, slack <= 0, `${row.name}: ${id} critical`);
    }
    assert.deepEqual([...r.criticalLinks], [...row.criticalLinks], `${row.name}: critical links`);
  }
});

test('a lag unit the engine does not know, and a lag the unit cannot hold, throw ScheduleError', () => {
  const base: Input = {
    project: { start: y27(4, 8) },
    calendar: office,
    tasks: [{ id: 'a', kind: 'task', duration: D }, { id: 'b', kind: 'task', duration: D }],
    links: [],
  };
  const link = (lag: number, lagUnit: string): Link[] => [{ id: 'l', source: 'a', target: 'b', type: 'FS', lag, lagUnit: lagUnit as LagUnit }];
  for (const [why, links] of [
    ['unknown unit', link(60, 'days')],
    ['empty unit', link(60, '')],
    ['fractional work minutes', link(0.5, 'work')],
    ['fractional clock minutes', link(0.5, 'elapsed')],
    ['infinite percent', link(Infinity, 'percent')],
    ['NaN percent', link(NaN, 'percent')],
  ] as const) {
    assert.throws(() => schedule({ ...base, links }), ScheduleError, why);
  }
  // A percent lag is the one unit that takes a fraction, and an unknown unit is caught even where the lag is zero.
  assert.ok(ok({ ...base, links: link(12.5, 'percent') }));
  assert.throws(() => schedule({ ...base, links: link(0, 'days') }), ScheduleError, 'unknown unit with a zero lag');
});

// Actual dates and the status date. December 2026 starts the office week on Monday the 7th.
const dec = (day: number, hour: number, minute = 0) => minuteFromCivil({ year: 2026, month: 12, day, hour, minute });

test('a finished task stays where it happened when its predecessor grows', () => {
  const tasks: Task[] = [
    { id: 'A', kind: 'task', duration: D },
    { id: 'B', kind: 'task', duration: D, actual: { start: dec(8, 8), end: dec(8, 17) } },
    { id: 'C', kind: 'task', duration: D },
  ];
  const links: Link[] = [
    { id: 'AB', source: 'A', target: 'B', type: 'FS' },
    { id: 'BC', source: 'B', target: 'C', type: 'FS' },
  ];
  // A grew from one day to three, so its end moved from 12-07 to 12-09.
  const grown: Task[] = [{ id: 'A', kind: 'task', duration: 3 * D }, ...tasks.slice(1)];
  const r = ok({ project: { start: dec(7, 8) }, calendar: office, tasks: grown, links });
  assert.deepEqual([r.tasks.get('B')!.start, r.tasks.get('B')!.end], [dec(8, 8), dec(8, 17)], 'B stays on its actual dates');
  assert.deepEqual([r.tasks.get('C')!.start, r.tasks.get('C')!.end], [dec(9, 8), dec(9, 17)], 'C follows the actual end');
  // Without the actual dates the same edit pushes both.
  const bare = ok({ project: { start: dec(7, 8) }, calendar: office, tasks: grown.map(({ actual: _a, ...t }) => t as Task), links });

  assert.deepEqual([bare.tasks.get('B')!.start, bare.tasks.get('C')!.start], [dec(10, 8), dec(11, 8)]);
});

interface ActualRow {
  readonly name: string;
  readonly tasks: readonly Task[];
  readonly links?: readonly Link[];
  readonly input?: Partial<Input>;
  /** Start and end of each task the row names. */
  readonly dates: Readonly<Record<string, readonly [Minute, Minute]>>;
  readonly cause?: Readonly<Record<string, string>>;
  readonly slack?: Readonly<Record<string, number>>;
  readonly conflicts?: readonly [task: string, violated: string, by: string][];
}

/** A four-day A ending 12-10, a two-day B started 12-08 with one day left, and C after B. */
const outOfOrderTasks: Task[] = [
  { id: 'A', kind: 'task', duration: 4 * D },
  { id: 'B', kind: 'task', duration: 2 * D, actual: { start: dec(8, 8), remaining: D } },
  { id: 'C', kind: 'task', duration: D },
];
const outOfOrderLinks: Link[] = [
  { id: 'AB', source: 'A', target: 'B', type: 'FS' },
  { id: 'BC', source: 'B', target: 'C', type: 'FS' },
];

const actualRows: readonly ActualRow[] = [
  {
    name: 'retain keeps the link of an unfinished predecessor on the work left',
    tasks: outOfOrderTasks,
    links: outOfOrderLinks,
    dates: { B: [dec(8, 8), dec(11, 17)], C: [dec(14, 8), dec(14, 17)] },
    conflicts: [['B', 'link', 'actual']],
  },
  {
    name: 'override ignores the links into a started task',
    tasks: outOfOrderTasks,
    links: outOfOrderLinks,
    input: { outOfSequence: 'override' },
    dates: { B: [dec(8, 8), dec(9, 17)], C: [dec(10, 8), dec(10, 17)] },
    conflicts: [['B', 'link', 'actual']],
  },
  {
    name: 'the status date holds a task that has not started back',
    tasks: [{ id: 'B', kind: 'task', duration: D }],
    input: { project: { start: dec(8, 8) }, statusDate: dec(10, 8) },
    dates: { B: [dec(10, 8), dec(10, 17)] },
    cause: { B: 'statusDate' },
  },
  {
    name: 'the work left starts at the status date when the plan is behind it',
    tasks: [{ id: 'B', kind: 'task', duration: 2 * D, actual: { start: dec(8, 8), remaining: 240 } }],
    input: { statusDate: dec(10, 8) },
    dates: { B: [dec(8, 8), dec(10, 12)] },
    cause: { B: 'statusDate' },
  },
  {
    name: 'a started task without a count of the work left stretches to the status date',
    tasks: [{ id: 'B', kind: 'task', duration: D, actual: { start: dec(8, 13) } }],
    input: { statusDate: dec(10, 8) },
    dates: { B: [dec(8, 13), dec(9, 17)] },
  },
  {
    name: 'preserve leaves the work left where the plan puts it, after the status date',
    tasks: [{ id: 'B', kind: 'task', duration: 5 * D, actual: { start: dec(7, 8), remaining: D } }],
    input: { statusDate: dec(9, 8) },
    dates: { B: [dec(7, 8), dec(11, 17)] },
    cause: { B: 'actual' },
  },
  {
    name: 'compress pulls the work left forward to the status date',
    tasks: [{ id: 'B', kind: 'task', duration: 5 * D, actual: { start: dec(7, 8), remaining: D } }],
    input: { statusDate: dec(9, 8), gaps: 'compress' },
    dates: { B: [dec(7, 8), dec(9, 17)] },
    cause: { B: 'statusDate' },
  },
  {
    name: 'work done outside working time stays where it happened',
    tasks: [{ id: 'B', kind: 'task', duration: D, actual: { start: dec(12, 10), end: dec(12, 15) } }],
    dates: { B: [dec(12, 10), dec(12, 15)] },
    cause: { B: 'actual' },
    slack: { B: NaN },
  },
  {
    name: 'a finish constraint the work left already misses is reported, not obeyed',
    tasks: [{ id: 'B', kind: 'task', duration: 2 * D, actual: { start: dec(8, 8), remaining: D }, constraint: { type: 'FNLT', date: dec(8, 17) } }],
    input: { statusDate: dec(9, 8) },
    dates: { B: [dec(8, 8), dec(9, 17)] },
    slack: { B: -D },
    conflicts: [['B', 'constraint', 'actual']],
  },
];

test('actual dates and the status date place tasks where the design table says', () => {
  for (const row of actualRows) {
    const r = ok({ project: { start: dec(7, 8) }, calendar: office, tasks: [...row.tasks], links: [...(row.links ?? [])], ...row.input });
    for (const [id, dates] of Object.entries(row.dates)) {
      assert.deepEqual([r.tasks.get(id)!.start, r.tasks.get(id)!.end], dates, `${row.name}: ${id}`);
    }
    for (const [id, kind] of Object.entries(row.cause ?? {})) assert.equal(r.tasks.get(id)!.cause.kind, kind, `${row.name}: ${id} cause`);
    for (const [id, slack] of Object.entries(row.slack ?? {})) {
      assert.deepEqual([r.tasks.get(id)!.totalSlack, r.tasks.get(id)!.critical], [slack, slack <= 0], `${row.name}: ${id} slack`);
    }
    assert.deepEqual(
      r.conflicts.map((c) => [c.task, c.violated.kind, c.by.kind]),
      row.conflicts ?? [],
      `${row.name}: conflicts`,
    );
  }
});

test('the work a started task has left is a part of its own, after the part it did', () => {
  // Three days of work, 540 minutes of them done, and the rest from the status date on.
  const r = ok({
    project: { start: dec(7, 8) },
    calendar: office,
    tasks: [{ id: 'B', kind: 'task', duration: 3 * D, actual: { start: dec(7, 8), remaining: 3 * D - 540 } }],
    links: [],
    statusDate: dec(9, 8),
  });
  assert.deepEqual(r.tasks.get('B')!.segments, [
    { start: dec(7, 8), end: dec(8, 9) },
    { start: dec(9, 8), end: dec(10, 16) },
  ]);
  assert.deepEqual([r.tasks.get('B')!.start, r.tasks.get('B')!.end], [dec(7, 8), dec(10, 16)]);
});

test('work left that is not a whole count of work minutes throws ScheduleError', () => {
  const run = (remaining: number) => () =>
    schedule({ project: { start: dec(7, 8) }, calendar: office, tasks: [{ id: 'B', kind: 'task', duration: D, actual: { start: dec(8, 8), remaining } }], links: [] });
  assert.throws(run(-1), ScheduleError, 'negative');
  assert.throws(run(0.5), ScheduleError, 'fractional');
  // More work left than the task is long is all of it, longer: nothing done, and the end that far out.
  const r = ok({ project: { start: dec(7, 8) }, calendar: office, tasks: [{ id: 'B', kind: 'task', duration: D, actual: { start: dec(8, 8), remaining: 2 * D } }], links: [] });
  assert.deepEqual([r.tasks.get('B')!.start, r.tasks.get('B')!.end, r.tasks.get('B')!.segments], [dec(8, 8), dec(9, 17), undefined]);
});

// 2026-12-01 is a Tuesday and 2026-12-04 a Friday, so a weekend sits between the two starts below.
// A clock-time length is the one rule these cover: the task is placed around the clock in place of its calendar.
const cure = (extra: Partial<Task> = {}): Task => ({ id: 'cure', kind: 'task', duration: 24 * 60, durationUnit: 'elapsed', ...extra }) as Task;

test('a clock-time length keeps its real minutes wherever the task is placed', () => {
  for (const [day, from, to] of [[1, dec(1, 8), dec(2, 8)], [4, dec(4, 8), dec(5, 8)]] as const) {
    const r = ok({ project: { start: dec(day, 8) }, calendar: office, tasks: [cure()], links: [] });
    assert.deepEqual([r.tasks.get('cure')!.start, r.tasks.get('cure')!.end], [from, to], `from the ${day}th`);
  }
  // The same task in work minutes stretches over the weekend instead, which is what the option is for.
  const work = ok({ project: { start: dec(4, 8) }, calendar: office, tasks: [{ id: 'cure', kind: 'task', duration: 24 * 60 }], links: [] });
  assert.deepEqual([work.tasks.get('cure')!.start, work.tasks.get('cure')!.end], [dec(4, 8), dec(8, 17)]);
});

test('a clock-time task starts and ends at a non-working moment, and its successor waits for work time', () => {
  const r = ok({
    project: { start: dec(4, 8) },
    calendar: office,
    tasks: [{ id: 'pour', kind: 'task', duration: D }, cure(), { id: 'strip', kind: 'task', duration: 240 }],
    links: [{ id: 'l1', source: 'pour', target: 'cure', type: 'FS' }, { id: 'l2', source: 'cure', target: 'strip', type: 'FS' }],
  });
  const dates = (id: string) => [r.tasks.get(id)!.start, r.tasks.get(id)!.end];
  assert.deepEqual(dates('pour'), [dec(4, 8), dec(4, 17)]);
  assert.deepEqual(dates('cure'), [dec(4, 17), dec(5, 17)], 'the cure begins the moment the pour ends, Friday evening, and runs into Saturday');
  assert.deepEqual(dates('strip'), [dec(7, 8), dec(7, 12)], 'the next working task waits for Monday');
  // The cure can slip the whole weekend without moving the stripping, so it is not on the critical path.
  assert.equal(r.tasks.get('cure')!.critical, false);
  assert.equal(r.tasks.get('cure')!.freeSlack, dec(7, 8) - dec(5, 17), 'slack of a clock-time task is clock minutes');
  assert.equal(r.tasks.get('strip')!.critical, true);
});

test('a clock-time task takes its constraint date and its project end as written, working time or not', () => {
  const snet = ok({ project: { start: dec(1, 8) }, calendar: office, tasks: [cure({ constraint: { type: 'SNET', date: dec(5, 3) } })], links: [] });
  assert.deepEqual([snet.tasks.get('cure')!.start, snet.tasks.get('cure')!.end], [dec(5, 3), dec(6, 3)], 'Saturday 03:00 is a start');
  const mfo = ok({ project: { start: dec(1, 8) }, calendar: office, tasks: [cure({ constraint: { type: 'MFO', date: dec(6, 9) } })], links: [] });
  assert.deepEqual([mfo.tasks.get('cure')!.start, mfo.tasks.get('cure')!.end], [dec(5, 9), dec(6, 9)], 'Sunday 09:00 is an end');
  // Planning backward, an ALAP task ends at the anchor itself rather than at the last working minute before it.
  const alap = ok({ project: { end: dec(6, 9) }, calendar: office, tasks: [cure()], links: [] });
  assert.deepEqual([alap.tasks.get('cure')!.start, alap.tasks.get('cure')!.end], [dec(5, 9), dec(6, 9)]);
});

test('a clock-time length overrides the task calendar, and a milestone and a summary ignore the unit', () => {
  const night = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 240]] as DayHours) });
  const r = ok({
    project: { start: dec(1, 8) },
    calendar: office,
    calendars: new Map([['night', night]]),
    tasks: [
      { id: 'S', kind: 'summary' },
      cure({ parent: 'S', calendar: 'night' }),
      { id: 'm', kind: 'milestone', parent: 'S' },
    ],
    links: [{ id: 'l1', source: 'cure', target: 'm', type: 'FS' }],
  });
  assert.deepEqual([r.tasks.get('cure')!.start, r.tasks.get('cure')!.end], [dec(1, 8), dec(2, 8)], 'the named calendar does not apply');
  // The cure ends at 08:00 Wednesday, which is a work position with no work before it that day. A milestone there
  // shows the end of the work before it, Tuesday 17:00, as it does after any task on another calendar: the two
  // instants are the same place in work time. An SS or SF link, which reads a start, would show 08:00 instead.
  assert.deepEqual([r.tasks.get('m')!.start, r.tasks.get('m')!.end], [dec(1, 17), dec(1, 17)], 'the milestone shows the day end at its work position');
  assert.deepEqual([r.tasks.get('S')!.start, r.tasks.get('S')!.end], [dec(1, 8), dec(2, 8)], 'the summary spans its children');
});

test('a percent lag out of a clock-time task counts in clock minutes, not work minutes', () => {
  const run = (durationUnit: 'work' | 'elapsed') =>
    ok({
      project: { start: dec(4, 8) },
      calendar: office,
      tasks: [{ id: 'cure', kind: 'task', duration: 24 * 60, durationUnit } as Task, { id: 'test', kind: 'milestone' }],
      links: [{ id: 'l1', source: 'cure', target: 'test', type: 'SS', lag: 200, lagUnit: 'percent' }],
    });
  // Twice a 24-hour cure that starts Friday 08:00 is Sunday 08:00, not twelve working days.
  assert.equal(run('elapsed').tasks.get('cure')!.end, dec(5, 8));
  assert.equal(run('elapsed').tasks.get('test')!.start, dec(7, 8), 'Sunday 08:00, so the milestone shows the Monday the work starts');
  assert.equal(run('work').tasks.get('test')!.start, dec(14, 8), '2880 work minutes is six working days');
});

test('a split clock-time task counts its segments and their gaps in clock minutes', () => {
  const r = ok({
    project: { start: dec(4, 8) },
    calendar: office,
    tasks: [{ id: 'dry', kind: 'task', durationUnit: 'elapsed', segments: [{ offset: 0, duration: 600 }, { offset: 1200, duration: 600 }] } as Task],
    links: [],
  });
  assert.deepEqual(r.tasks.get('dry')!.segments, [{ start: dec(4, 8), end: dec(4, 18) }, { start: dec(5, 4), end: dec(5, 14) }]);
  assert.deepEqual([r.tasks.get('dry')!.start, r.tasks.get('dry')!.end], [dec(4, 8), dec(5, 14)]);
});

test('the work a clock-time task has left is clock minutes from where it stands', () => {
  const r = ok({
    project: { start: dec(4, 8) },
    calendar: office,
    tasks: [cure({ actual: { start: dec(4, 8), remaining: 600 } })],
    links: [],
    statusDate: dec(5, 6),
  });
  // 840 of the 1440 minutes are done by Saturday 06:00, and the 600 left run on from there.
  assert.deepEqual([r.tasks.get('cure')!.start, r.tasks.get('cure')!.end], [dec(4, 8), dec(5, 16)]);
});
