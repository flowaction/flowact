import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id, type Store } from '@flowact/data';
import {
  asMinute,
  autoSchedule,
  minuteFromCivil,
  placeSegments,
  ScheduleRefusal,
  taskCalendars,
  WorkCalendar,
  workSegments,
  type Assignment,
  type AutoScheduleOptions,
  type AutoScheduler,
  type CalendarChange,
  type Constraint,
  type DayHours,
  type FixedValue,
  type Predecessor,
  type ResourceSource,
  type ScheduleCalendars,
  type Segment,
  type TaskFieldMap,
  type TaskKind,
} from '@flowact/scheduling';
import { DAY, pick, randomCalendar, randomProject } from './projects.ts';
import { int, rng } from './rng.ts';

interface Job {
  readonly id: string;
  readonly name?: string;
  readonly kind?: TaskKind;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly parent?: string;
  readonly calendar?: string;
  readonly constraint?: Constraint;
  readonly preds?: readonly Predecessor[];
  readonly assignments?: readonly Assignment[];
  readonly segs?: readonly Segment[];
  readonly actualStart?: number;
  readonly actualEnd?: number;
  readonly remaining?: number;
  readonly work?: number;
  readonly fixed?: FixedValue;
  readonly manual?: boolean;
  readonly active?: boolean;
}

type Person = { readonly calendar: string | undefined };

/** The fields every map here reads but the dates, which a calendar change is the one thing allowed to write. */
const common = {
  kind: 'kind',
  parent: 'parent',
  calendar: 'calendar',
  constraint: 'constraint',
  predecessors: 'preds',
  segments: 'segs',
  actualStart: 'actualStart',
  actualEnd: 'actualEnd',
  remaining: 'remaining',
  manual: 'manual',
  active: 'active',
} as const;

const withDuration: TaskFieldMap<Job> = { start: 'start', end: 'end', duration: 'duration', ...common };
/** No duration field: every length comes from the dates, the case a new calendar used to halve. */
const datesOnly: TaskFieldMap<Job> = { start: 'start', end: 'end', ...common };

const H: DayHours = [[540, 720], [780, 1080]];
const SHORT: DayHours = [[540, 780]];
const week = (hours: DayHours): readonly DayHours[] => [[], hours, hours, hours, hours, hours, []];
/** Mon-Fri 09:00-12:00 and 13:00-18:00: 480 working minutes a day. */
const full = new WorkCalendar({ week: week(H) });
/** The same days at 09:00-13:00: 240 working minutes a day. */
const short = new WorkCalendar({ week: week(SHORT) });
/** December 2026, whose 7th is a Monday. */
const at = (day: number, hour = 0, minute = 0) => minuteFromCivil({ year: 2026, month: 12, day, hour, minute });

const project = { start: at(7, 9) };

/** A store of `records`, whose dates are the schedule already, with nothing in its undo history. */
function scheduled<U>(records: readonly Job[], fields: TaskFieldMap<Job>, options: AutoScheduleOptions<U>): { store: Store<Job>; auto: AutoScheduler<Job> } {
  const store = createStore<Job>({ getId: (r) => r.id, records });
  return { store, auto: autoSchedule(store, fields, options) };
}

test('a shorter working day keeps the work of every task and moves the dates, and one undo takes both back', () => {
  const seen: ScheduleCalendars[] = [];
  const { store, auto } = scheduled(
    [
      { id: 'A', start: at(7, 9), end: at(8, 18) },
      { id: 'B', start: at(9, 9), end: at(9, 18), preds: [{ source: 'A' }] },
    ],
    datesOnly,
    { project, calendar: full, onCalendarsChange: (c) => void seen.push(c) },
  );
  assert.deepEqual([store.get('A')!.end, store.get('B')!.start, store.get('B')!.end], [at(8, 18), at(9, 9), at(9, 18)], 'a two-day task A and the one-day task B after it');

  const result = auto.setCalendars({ calendar: short });
  assert.ok(result.ok);
  assert.deepEqual([...result.moved].sort(), ['A', 'B']);
  assert.deepEqual(result.conflicts, []);
  assert.equal(seen.length, 1, 'onCalendarsChange runs once');
  assert.equal(seen[0]!.calendar, short);
  // 960 and 480 working minutes at 240 a day, Saturday and Sunday off.
  assert.deepEqual([store.get('A')!.start, store.get('A')!.end], [at(7, 9), at(10, 13)], 'A keeps 960 working minutes');
  assert.deepEqual([store.get('B')!.start, store.get('B')!.end], [at(11, 9), at(14, 13)], 'B keeps 480 working minutes');

  store.undo();
  assert.deepEqual([store.get('A')!.end, store.get('B')!.end], [at(8, 18), at(9, 18)], 'one undo takes the dates back');
  assert.equal(store.canUndo, false, 'the dates and the calendar were one step');
  assert.equal(seen.length, 2);
  assert.equal(seen[1]!.calendar, full, 'the undo reports the calendar it put back');
  assert.equal(auto.calendarOf(store.get('A')!), full);

  store.redo();
  assert.deepEqual([store.get('A')!.end, store.get('B')!.end], [at(10, 13), at(14, 13)], 'redo writes the new dates again');
  assert.equal(seen.at(-1)!.calendar, short);
  assert.equal(auto.calendarOf(store.get('A')!), short);
});

test('a split task keeps the work of each segment and the work in the gap between them', () => {
  const { store, auto } = scheduled(
    [{ id: 'S', start: at(7, 9), end: at(9, 18), segs: [{ start: at(7, 9), end: at(7, 18) }, { start: at(9, 9), end: at(9, 18) }] }],
    datesOnly,
    { project, calendar: full },
  );
  assert.ok(auto.setCalendars({ calendar: short }).ok);
  assert.deepEqual(store.get('S')!.segs, [{ start: at(7, 9), end: at(8, 13) }, { start: at(11, 9), end: at(14, 13) }], 'each segment keeps 480 minutes and the gap keeps 480');
  assert.deepEqual([store.get('S')!.start, store.get('S')!.end], [at(7, 9), at(14, 13)]);
});

test('segments that had no working time are read again when the new calendars give them work back', () => {
  const day = (d: number) => Math.floor(at(d) / DAY);
  // The week the segments sit in is all holiday, so the task is scheduled by its duration field and not as a split one.
  const shut = new WorkCalendar({ week: week(H), exceptions: [7, 8, 9, 10, 11].map((d) => [day(d), []] as const) });
  const { store, auto } = scheduled(
    [{ id: 'S', start: at(14, 9), end: at(14, 18), duration: 480, segs: [{ start: at(7, 9), end: at(7, 18) }, { start: at(9, 9), end: at(9, 18) }] }],
    withDuration,
    { project, calendar: shut },
  );
  assert.ok(auto.setCalendars({ calendar: full }).ok);
  assert.deepEqual(store.get('S'), {
    id: 'S',
    start: at(7, 9),
    end: at(9, 18),
    duration: 960,
    segs: [{ start: at(7, 9), end: at(7, 18) }, { start: at(9, 9), end: at(9, 18) }],
  }, 'the task is split again, by the work its segments now hold');
});

test('a finished task keeps its dates and a started one keeps what it has done and what it has left', () => {
  const { store, auto } = scheduled(
    [
      { id: 'done', start: at(7, 9), end: at(7, 18), duration: 480, actualStart: at(7, 9), actualEnd: at(7, 18) },
      { id: 'doing', start: at(8, 9), end: at(9, 18), duration: 960, actualStart: at(8, 9), remaining: 480, preds: [{ source: 'done' }] },
    ],
    withDuration,
    { project, calendar: full },
  );
  const was = store.ids().map((id) => store.get(id)!);
  assert.ok(auto.setCalendars({ calendar: short }).ok);
  assert.deepEqual(store.get('done'), was[0], 'the finished task does not move');
  assert.deepEqual([store.get('doing')!.duration, store.get('doing')!.remaining, store.get('doing')!.actualStart], [960, 480, at(8, 9)], 'the work, what is left and the actual start stay');
  // 960 working minutes from 12-08 09:00 at 240 a day: 12-08, 12-09, 12-10, 12-11.
  assert.deepEqual([store.get('doing')!.start, store.get('doing')!.end], [at(8, 9), at(11, 13)]);
});

test('a calendar with no working time refuses the change and leaves the store, the calendars and the history alone', () => {
  const seen: ScheduleCalendars[] = [];
  const { store, auto } = scheduled(
    [{ id: 'A', start: at(7, 9), end: at(8, 18), duration: 960 }, { id: 'later', end: at(8, 18) }],
    withDuration,
    { project, calendar: full, onCalendarsChange: (c) => void seen.push(c) },
  );
  const was = { version: store.version, records: store.ids().map((id) => store.get(id)!), canUndo: store.canUndo };
  const result = auto.setCalendars({ calendar: new WorkCalendar({ week: week([]) }) });
  assert.deepEqual(result, { ok: false, refusal: { kind: 'no-working-time', tasks: ['A'] } }, 'the task with no working time is named; the one with no dates is not');
  assert.equal(store.version, was.version);
  assert.deepEqual(store.ids().map((id) => store.get(id)!), was.records);
  assert.equal(store.canUndo, was.canUndo);
  assert.deepEqual(seen, [], 'no callback for a change that did not happen');
  assert.equal(auto.calendarOf(store.get('A')!), full, 'the calendars in force are the ones from before');
  assert.ok(auto.setCalendars({ calendar: short }).ok, 'the scheduler still works after a refusal');
  assert.equal(store.get('A')!.end, at(10, 13));
});

test('calendars that come from elsewhere write no date and take no undo step', () => {
  const seen: ScheduleCalendars[] = [];
  const { store, auto } = scheduled([{ id: 'A', start: at(7, 9), end: at(8, 18) }], datesOnly, { project, calendar: full, onCalendarsChange: (c) => void seen.push(c) });
  const version = store.version;
  const result = auto.setCalendars({ calendar: short }, { origin: 'load' });
  assert.deepEqual(result, { ok: true, moved: [], conflicts: [] });
  assert.equal(store.version, version, 'no transaction');
  assert.equal(store.canUndo, false);
  assert.equal(store.get('A')!.end, at(8, 18), 'the dates are the app to send');
  assert.equal(auto.calendarOf(store.get('A')!), short);
  assert.deepEqual(seen, [{ calendar: short }]);
});

test('a change that moves nothing is still one undo step, and its meta carries both sets', () => {
  const metas: CalendarChange[] = [];
  const { store, auto } = scheduled([{ id: 'A', start: at(7, 9), end: at(7, 18), duration: 480 }], withDuration, { project, calendar: full });
  store.subscribe((tx) => void (tx.meta !== undefined && metas.push(tx.meta as CalendarChange)));
  const other = new WorkCalendar({ week: week(H), exceptions: [[Math.floor(at(25) / DAY), []]] });
  const result = auto.setCalendars({ calendar: other });
  assert.ok(result.ok);
  assert.deepEqual(result.moved, [], 'a holiday after the task moves no date');
  assert.equal(store.canUndo, true, 'the calendar alone is a step');
  assert.deepEqual(metas, [{ from: { calendar: full }, to: { calendar: other } }]);
  store.undo();
  assert.equal(auto.calendarOf(store.get('A')!), full);
  assert.equal(metas[1], metas[0], 'the undo carries the same meta');
});

test('a bound the new calendar breaks comes back as a conflict rather than refusing the change', () => {
  // A loop body's `const` is left without a type by TS 5.9 inference, so each case runs in a function of its own.
  (['refuse', 'accept'] as const).forEach((onConflict) => {
    const { store, auto } = scheduled(
      [{ id: 'A', start: at(7, 9), end: at(8, 18), duration: 960, constraint: { type: 'FNLT', date: at(8, 18) } }],
      withDuration,
      { project, calendar: full, onConflict },
    );
    const result = auto.setCalendars({ calendar: short });
    assert.ok(result.ok, `${onConflict}: a holiday is a fact, not an edit to refuse`);
    assert.deepEqual(result.conflicts.map((c) => c.task), ['A']);
    assert.equal(store.get('A')!.end, at(10, 13));
  });
});

test('a store that is all cycle changes its calendars and no date', () => {
  const { store, auto } = scheduled(
    [{ id: 'A', start: at(7, 9), end: at(7, 18), duration: 480, preds: [{ source: 'B' }] }, { id: 'B', start: at(7, 9), end: at(7, 18), duration: 480, preds: [{ source: 'A' }] }],
    withDuration,
    { project, calendar: full },
  );
  const was = store.ids().map((id) => store.get(id)!);
  const result = auto.setCalendars({ calendar: short });
  assert.deepEqual(result, { ok: true, moved: [], conflicts: [] });
  assert.deepEqual(store.ids().map((id) => store.get(id)!), was);
  assert.equal(auto.calendarOf(store.get('A')!), short);
  store.undo();
  assert.equal(auto.calendarOf(store.get('A')!), full);
});

test('an undo whose transaction a load rebased still takes the calendars back', () => {
  const { store, auto } = scheduled(
    [{ id: 'A', start: at(7, 9), end: at(8, 18), duration: 960 }, { id: 'B', start: at(9, 9), end: at(9, 18), duration: 480, preds: [{ source: 'A' }] }],
    withDuration,
    { project, calendar: full },
  );
  assert.ok(auto.setCalendars({ calendar: short }).ok);
  assert.equal(store.get('B')!.start, at(11, 9));
  // Someone else moved B while the change sat in history: that undo step now ends at what came in.
  store.transact((d) => d.update('B', { start: at(16, 9), end: at(17, 13) }), { origin: 'load' });
  store.undo();
  assert.equal(auto.calendarOf(store.get('A')!), full, 'the calendars come back with the dates the step still holds');
  assert.equal(store.get('A')!.end, at(8, 18));
  assert.equal(store.get('B')!.start, at(9, 9), 'the rebased step takes B from what came in back to where the user had it');
  // The calendars in force are the old ones again, so the next edit counts on them.
  store.transact((d) => d.update('A', { end: at(9, 18) }));
  assert.equal(store.get('A')!.duration, 1440, 'three days of 480 minutes');
  store.redo();
  assert.equal(auto.calendarOf(store.get('A')!), full, 'the edit dropped the redo of the calendar change');
});

test('an inherited calendar, a resource calendar and an inactive task follow the change', () => {
  const night = new WorkCalendar({ week: week([[0, 240]]) });
  const people = new Map<Id, Person>([['ann', { calendar: 'night' }]]);
  const resources: ResourceSource<Person> = { records: { ids: () => [...people.keys()], get: (id) => people.get(id) }, calendar: (p) => p.calendar };
  const { store, auto } = scheduled(
    [
      { id: 'top', kind: 'summary', calendar: 'wide' },
      { id: 'kid', parent: 'top', start: at(7, 9), end: at(7, 18), duration: 480 },
      { id: 'owl', start: at(7, 1), end: at(7, 4), duration: 180, assignments: [{ resource: 'ann' }] },
      { id: 'off', start: at(7, 9), end: at(7, 18), duration: 480, active: false },
    ],
    { ...withDuration, assignments: 'assignments' },
    { project, calendar: full, calendars: new Map([['wide', full], ['night', night]]), resources, inheritCalendar: true },
  );
  const parked = store.get('off')!;
  const wider = new WorkCalendar({ week: week([[480, 1200]]) });
  assert.ok(auto.setCalendars({ calendar: short, calendars: new Map([['wide', wider], ['night', night]]) }).ok);
  assert.equal(auto.calendarOf(store.get('kid')!), wider, 'the child reads the new calendar of the summary it inherits from');
  assert.deepEqual([store.get('kid')!.start, store.get('kid')!.end], [at(7, 9), at(7, 17)], '480 minutes from the project start, now that the day runs to 20:00');
  assert.equal(auto.calendarOf(store.get('owl')!), night, 'the resource calendar is the one that did not change');
  assert.deepEqual(store.get('owl'), { id: 'owl', start: at(7, 1), end: at(7, 4), duration: 180, assignments: [{ resource: 'ann' }] });
  assert.deepEqual(store.get('off'), parked, 'an inactive task keeps its dates');
});

test('a task solved for its length keeps its work and its units through a calendar change', () => {
  const staff = new Map<Id, { readonly id: string }>([['ann', { id: 'ann' }]]);
  const resources: ResourceSource<{ readonly id: string }> = { records: { ids: () => [...staff.keys()], get: (id) => staff.get(id) } };
  (['work', 'duration', 'units'] as const).forEach((fixed) => {
    const { store, auto } = scheduled(
      // Phases count their duration in working minutes of the task calendar, so they ride the change like the length.
      [{ id: 'A', start: at(7, 9), end: at(8, 18), duration: 960, work: 480, fixed, assignments: [{ resource: 'ann', units: 0.5, phases: [{ duration: 240, units: 1 }] }] }],
      { ...withDuration, assignments: 'assignments', work: 'work', fixed: 'fixed' },
      { project, calendar: full, resources },
    );
    const was = store.get('A')!;
    assert.ok(auto.setCalendars({ calendar: short }).ok);
    const now = store.get('A')!;
    assert.deepEqual([now.work, now.duration, now.assignments], [was.work, was.duration, was.assignments], `${fixed}: the work, the length and the units all stay`);
    assert.deepEqual([now.start, now.end], [at(7, 9), at(10, 13)], `${fixed}: only the dates move`);
  });
});

/** Every field but the dates a calendar change may write. */
const keptOf = (r: Job) => {
  const { start: _s, end: _e, segs: _g, duration: _d, ...rest } = r;
  return rest;
};

/** Where each record schedules, as the test reads the calendars: its own key and its resources', then what it inherits. */
function calendarsOf(set: ScheduleCalendars, resources: ResourceSource<Person> | undefined, inherit: boolean, get: (id: string) => Job | undefined) {
  const cals = taskCalendars(set.calendar, set.calendars, resources);
  return (r: Job): WorkCalendar => {
    const key = cals.key(r.calendar, r.assignments ?? []);
    const empty = key !== r.calendar && key !== undefined && cals.calendars.has(key) && !cals.hasWork(key);
    let found = empty ? r.calendar : key;
    for (let up = inherit && found === undefined ? get(r.parent!) : undefined; up !== undefined && found === undefined; up = get(up.parent!)) found = up.calendar;
    return (found === undefined ? undefined : cals.calendars.get(found)) ?? set.calendar;
  };
}

/** The span `r`'s segments leave on `cal`, which is what it is scheduled as; undefined where none of them has work. */
const spanOf = (cal: WorkCalendar, r: Job) => (r.segs?.length ? workSegments(cal, r.segs) : undefined);
/** The working minutes `r` holds on `cal`: its segments where they leave a span, else its dates. */
const lengthOf = (cal: WorkCalendar, r: Job): number => spanOf(cal, r)?.duration ?? cal.workBetween(asMinute(r.start!), asMinute(r.end!));

test('sequences of calendar changes, edits, undo and redo on random projects keep every task its work', (ctx) => {
  const seed = 20261224;
  const random = rng(seed);
  const seen: Record<string, number> = {};
  const count = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);
  for (let g = 0; g < 160; g++) {
    const split = random() < 0.4;
    const effort = random() < 0.4;
    const dates = random() < 0.4;
    const inherit = random() < 0.3;
    const { input } = randomProject(random, {
      tasks: [4, 16],
      links: int(random, 0, 14),
      calendars: true,
      constraints: random() < 0.6,
      summaries: random() < 0.6,
      starts: true,
      split,
      actuals: random() < 0.5,
    });
    const keys = [...(input.calendars ?? new Map<string, WorkCalendar>()).keys()];
    const people = new Map<Id, Person>(random() < 0.6 ? ['r0', 'r1'].map((id) => [id, { calendar: pick(random, [...keys, undefined]) }] as const) : []);
    const resources: ResourceSource<Person> | undefined =
      people.size > 0 ? { records: { ids: () => [...people.keys()], get: (id) => people.get(id) }, calendar: (p) => p.calendar } : undefined;
    const t0 = 'start' in input.project ? input.project.start : input.project.end - 20 * DAY;
    const someDate = () => asMinute(t0 + int(random, -2 * DAY, 12 * DAY));
    const preds = new Map<string, Predecessor[]>();
    for (const l of input.links) preds.set(l.target, [...(preds.get(l.target) ?? []), { source: l.source, ...(l.type !== undefined && { type: l.type }), ...(l.lag !== undefined && { lag: l.lag }) }]);
    const own = (key: string | undefined) => (key === undefined ? undefined : input.calendars?.get(key)) ?? input.calendar;
    const records: Job[] = [...input.tasks].map((t) => {
      const start = someDate();
      const span = t.kind === 'task' ? t.segments : undefined;
      return {
        id: t.id,
        ...(t.kind !== undefined && { kind: t.kind }),
        ...(t.parent !== undefined && { parent: t.parent }),
        ...(t.calendar !== undefined && { calendar: t.calendar }),
        ...(t.constraint !== undefined && { constraint: t.constraint }),
        ...(preds.has(t.id) && { preds: preds.get(t.id)! }),
        start,
        end: own(t.calendar).add(start, t.kind === 'task' ? (t.duration ?? 0) : 0),
        ...(!dates && t.kind === 'task' && t.duration !== undefined && { duration: t.duration }),
        ...(span && { segs: placeSegments(own(t.calendar), start, span) }),
        ...(t.actual && { actualStart: t.actual.start, ...(t.actual.end !== undefined && { actualEnd: t.actual.end }), ...(t.actual.remaining !== undefined && { remaining: t.actual.remaining }) }),
        ...(people.size > 0 && random() < 0.6 && { assignments: [{ resource: pick(random, [...people.keys()]), units: int(random, 1, 4) / 2 }] }),
        ...(effort && t.kind === 'task' && random() < 0.6 && { fixed: pick(random, ['duration', 'work', 'units'] as const), work: 480 }),
        ...(random() < 0.1 && { manual: true }),
        ...(random() < 0.1 && { active: false }),
      };
    });
    const plain: TaskFieldMap<Job> = {
      ...(dates ? datesOnly : withDuration),
      ...(split && { segments: 'segs' as const }),
      ...(resources && { assignments: 'assignments' as const }),
    } as TaskFieldMap<Job>;
    const fields: TaskFieldMap<Job> = effort ? ({ ...plain, work: 'work', fixed: 'fixed' } as TaskFieldMap<Job>) : plain;
    const options: AutoScheduleOptions<Person> = {
      project: input.project,
      calendar: input.calendar,
      ...(input.calendars && { calendars: input.calendars }),
      ...(resources && { resources }),
      ...(inherit && { inheritCalendar: true }),
      onConflict: 'accept',
    };
    const reported: ScheduleCalendars[] = [];
    const store = createStore<Job>({ getId: (r) => r.id });
    const auto = autoSchedule(store, fields, { ...options, onCalendarsChange: (c) => void reported.push(c) });
    // One transaction from empty writes every record its schedule, so the store and the schedule agree from here on.
    try {
      store.transact((d) => records.forEach((r) => d.add(r)));
    } catch (error) {
      assert.ok(error instanceof ScheduleRefusal, `seed ${seed} project ${g}: ${String(error)}`);
      count('project refused at load');
      continue;
    }
    count('projects');
    let now: ScheduleCalendars = { calendar: input.calendar, ...(input.calendars && { calendars: input.calendars }) };
    /** The store and the calendars in force before each user transaction, which undo must put back. */
    const history: { records: Job[]; calendars: ScheduleCalendars }[] = [];
    const redos: typeof history = [];
    const snapshot = () => ({ records: store.ids().map((id) => store.get(id)!), calendars: now });
    const ids = store.ids() as string[];
    const alive = (r: Job): boolean => r.active !== false && (r.parent === undefined || alive(store.get(r.parent) ?? { id: '' }));
    for (let e = 0; e < 10; e++) {
      const label = `seed ${seed} project ${g} step ${e}`;
      const roll = random();
      if (roll < 0.2 && history.length > 0 && !(redos.length > 0 && roll < 0.1)) {
        count('undo');
        const back = history.pop()!;
        redos.push(snapshot());
        store.undo();
        now = back.calendars;
        assert.deepEqual(store.ids().map((id) => store.get(id)!), back.records, `${label}: undo puts the records back`);
        assert.equal(auto.calendarOf({ id: 'probe' }), now.calendar, `${label}: undo puts the calendars back`);
        continue;
      }
      if (roll < 0.3 && redos.length > 0) {
        count('redo');
        const forward = redos.pop()!;
        history.push(snapshot());
        store.redo();
        now = forward.calendars;
        assert.deepEqual(store.ids().map((id) => store.get(id)!), forward.records, `${label}: redo writes it again`);
        assert.equal(auto.calendarOf({ id: 'probe' }), now.calendar, `${label}: redo puts the calendars back`);
        continue;
      }
      if (roll < 0.55) {
        const id = pick(random, ids);
        const r = store.get(id)!;
        // The start of a task that has started is refused on its own (`actual`), which says nothing about calendars.
        const patch: Partial<Job> =
          r.actualStart === undefined && random() < 0.5 ? { start: someDate() } : r.kind === 'summary' || r.end === undefined ? { name: `n${e}` } : { end: asMinute(r.start! + int(random, 60, 3 * DAY)) };
        const before = snapshot();
        let tx;
        try {
          tx = store.transact((d) => d.update(id, patch));
        } catch (error) {
          assert.ok(error instanceof ScheduleRefusal, `${label}: ${String(error)}`);
          count('edit refused');
          continue;
        }
        if (tx === null) continue;
        count('edit');
        history.push(before);
        redos.length = 0;
        continue;
      }
      count('setCalendars');
      const day0 = Math.floor(t0 / DAY);
      const next: ScheduleCalendars = {
        calendar: random() < 0.5 ? randomCalendar(random, day0) : now.calendar,
        ...(input.calendars && { calendars: new Map(keys.map((k) => [k, random() < 0.6 ? randomCalendar(random, day0) : now.calendars!.get(k)!])) }),
      };
      const was = snapshot();
      const oldOf = calendarsOf(now, resources, inherit, (id) => was.records.find((r) => r.id === id));
      const [version, calls] = [store.version, reported.length];
      const result = auto.setCalendars(next);
      assert.ok(result.ok, `${label}: every random calendar has working time`);
      if (next.calendar === now.calendar && keys.every((k) => next.calendars?.get(k) === now.calendars?.get(k))) {
        count('same calendars');
        assert.deepEqual([store.version, reported.length], [version, calls], `${label}: the same calendars change nothing`);
        continue;
      }
      now = next;
      history.push(was);
      redos.length = 0;
      assert.equal(reported.at(-1), next, `${label}: one callback carrying what was set`);
      assert.equal(auto.calendarOf({ id: 'probe' }), next.calendar, `${label}: the new calendars are in force`);
      const newOf = calendarsOf(next, resources, inherit, (id) => store.get(id));
      const moved = new Set(result.moved);
      for (const id of store.ids()) {
        const before = was.records.find((r) => r.id === id)!;
        const after = store.get(id)!;
        assert.deepEqual(keptOf(after), keptOf(before), `${label}: ${String(id)} keeps everything but its dates`);
        if (!moved.has(id)) assert.deepEqual(after, before, `${label}: ${String(id)} is not in moved and did not move`);
        if (after.kind === 'summary' || before.start === undefined || before.end === undefined) continue;
        assert.equal(after.duration, before.duration, `${label}: ${String(id)} keeps the length it stores`);
        if (before.actualStart !== undefined || !alive(before)) continue;
        // A list whose segments all lose their work, or win it back, is read as another kind of task altogether.
        if ((spanOf(oldOf(before), before) === undefined) !== (spanOf(newOf(after), after) === undefined)) {
          count('segments changed hands');
          continue;
        }
        count('length checked');
        assert.equal(lengthOf(newOf(after), after), lengthOf(oldOf(before), before), `${label}: ${String(id)} keeps its working minutes`);
      }
      // What the store now holds is what a scheduler that never saw the old calendars writes.
      const fresh = createStore<Job>({ getId: (r) => r.id });
      const other = autoSchedule(fresh, plain, { ...options, calendar: next.calendar, ...(next.calendars && { calendars: next.calendars }) });
      try {
        fresh.transact((d) => store.ids().forEach((id) => d.add(store.get(id)!)));
        count('full schedule compared');
        // Only the dates: a full reschedule also recounts a finished task's length on the new calendar, which is the
        // loss this call avoids.
        const datesOf = (get: (id: Id) => Job | undefined) => store.ids().map((id) => { const r = get(id)!; return { id, start: r.start, end: r.end, segs: r.segs }; });
        assert.deepEqual(datesOf(fresh.get), datesOf(store.get), `${label}: a full schedule on the new calendars writes the same dates`);
      } catch (error) {
        assert.ok(error instanceof ScheduleRefusal, `${label}: ${String(error)}`);
      } finally {
        other.dispose();
      }
    }
    auto.dispose();
  }
  ctx.diagnostic(Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(', '));
  assert.ok((seen['setCalendars'] ?? 0) > 300, `calendar changes: ${seen['setCalendars']}`);
  assert.ok((seen['undo'] ?? 0) > 80, `undos: ${seen['undo']}`);
  assert.ok((seen['length checked'] ?? 0) > 1500, `lengths checked: ${seen['length checked']}`);
  assert.ok((seen['full schedule compared'] ?? 0) > 300, `full schedules compared: ${seen['full schedule compared']}`);
});

test('an edit a subscriber makes when it hears of the change is scheduled like any other', () => {
  const later: WorkCalendar = new WorkCalendar({ week: week(H), exceptions: [[Math.floor(at(28) / DAY), []]] });
  for (const next of [short, later]) {
    const { store, auto }: { store: Store<Job>; auto: AutoScheduler<Job> } = scheduled([{ id: 'A', start: at(7, 9), end: at(8, 18), duration: 960 }], withDuration, { project, calendar: full });
    let edited = false;
    store.subscribe((tx) => {
      if (tx.meta === undefined || edited) return;
      edited = true;
      store.transact((d) => d.update('A', (r) => ({ ...r, duration: 240 })));
    });
    assert.ok(auto.setCalendars({ calendar: next }).ok);
    assert.equal(store.get('A')!.end, next === short ? at(7, 13) : at(7, 14), '240 working minutes from the start');
  }
});

test('a set with the same contents takes no undo step and calls nothing', () => {
  const seen: ScheduleCalendars[] = [];
  const people = (hours: DayHours) => new Map([['night', new WorkCalendar({ week: week(hours) })]]);
  const { store, auto } = scheduled([{ id: 'A', start: at(7, 9), end: at(8, 18) }], datesOnly, { project, calendar: full, calendars: people(H), onCalendarsChange: (c) => void seen.push(c) });
  const version = store.version;
  assert.deepEqual(auto.setCalendars({ calendar: new WorkCalendar(full.spec), calendars: people(H) }), { ok: true, moved: [], conflicts: [] });
  assert.deepEqual([store.version, store.canUndo, seen.length], [version, false, 0]);
  assert.ok(auto.setCalendars({ calendar: full, calendars: people(SHORT) }).ok);
  assert.deepEqual([store.canUndo, seen.length], [true, 1], 'another calendar under a key is a change');
  assert.ok(auto.setCalendars({ calendar: full }).ok);
  assert.equal(seen.length, 2, 'a key taken away is a change');
});
