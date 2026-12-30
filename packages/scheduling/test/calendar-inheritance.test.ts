import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Draft, type Id, type Store } from '@flowact/data';
import {
  asMinute,
  autoSchedule,
  minuteFromCivil,
  schedule,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type AutoScheduler,
  type Predecessor,
  type Preview,
  type ResourceSource,
  type Segment,
  type TaskFieldMap,
  type TaskKind,
} from '@flowact/scheduling';
import { int, office, pick, randomProject, rng, type Input, type Task } from './projects.ts';

interface Rec {
  readonly id: string;
  readonly kind?: TaskKind;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly parent?: string | undefined;
  readonly calendar?: string | undefined;
  readonly preds?: readonly Predecessor[];
  readonly segments?: readonly Segment[];
  readonly assignments?: readonly Assignment[];
  /** Not scheduled. Makes every edit a transaction, so both stores keep the same undo steps. */
  readonly step?: number;
}

const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', calendar: 'calendar', predecessors: 'preds', segments: 'segments' };
const at = (month: number, day: number, hour = 0) => minuteFromCivil({ year: 2026, month, day, hour, minute: 0 });
const make = (records: Rec[]) => createStore<Rec>({ getId: (r) => r.id, records });
const every = (days: readonly number[]) => new WorkCalendar({ week: Array.from({ length: 7 }, (_, d) => (days.includes(d) ? [[480, 1020]] : [])) });
const calendars = new Map([['global', office], ['full', every([0, 1, 2, 3, 4, 5, 6])], ['sat', every([6])]]);
const dates = (s: Store<Rec>, ...ids: string[]) => ids.map((id) => [id, s.get(id)!.start, s.get(id)!.end]);

/**
 * From Friday 2026-11-06 08:00: G (`full`) over P (none) over a (none) and b (`global`); Q (none) over
 * c (none); S (`sat`) with no task. a, b and c take 1440 work minutes.
 */
function tree(options: Partial<AutoScheduleOptions> = {}) {
  const store = make([]);
  const auto = autoSchedule(store, fields, { project: { start: at(11, 6, 8) }, calendar: office, calendars, inheritCalendar: true, ...options });
  const task = (id: string, parent: string, more: Partial<Rec> = {}): Rec => ({ id, parent, start: at(11, 6, 8), end: at(11, 6, 8), duration: 1440, ...more });
  const tx = store.transact((d) => {
    d.add({ id: 'G', kind: 'summary', calendar: 'full' });
    d.add({ id: 'P', kind: 'summary', parent: 'G' });
    d.add(task('a', 'P'));
    d.add(task('b', 'P', { calendar: 'global' }));
    d.add({ id: 'Q', kind: 'summary' });
    d.add(task('c', 'Q'));
    d.add({ id: 'S', kind: 'summary', calendar: 'sat' });
  });
  return { store, auto, tx: tx! };
}

const onFull = [at(11, 6, 8), at(11, 8, 14)];
const onOffice = [at(11, 6, 8), at(11, 10, 17)];
const onSat = [at(11, 7, 8), at(11, 21, 14)];

test('a task with no calendar of its own schedules on its nearest ancestor calendar, else on the default', () => {
  const { store, tx } = tree();
  assert.deepEqual(dates(store, 'a', 'b', 'c'), [['a', ...onFull], ['b', ...onOffice], ['c', ...onOffice]], 'a skips P for G, b keeps its own, c has no ancestor calendar');
  assert.deepEqual(dates(store, 'P', 'G'), [['P', at(11, 6, 8), at(11, 10, 17)], ['G', at(11, 6, 8), at(11, 10, 17)]], 'summaries roll up');
  for (const c of tx.changes) assert.equal(c.after!.calendar, c.id === 'b' ? 'global' : c.id === 'G' ? 'full' : c.id === 'S' ? 'sat' : undefined, `${c.id}: no calendar written`);
});

test('without inheritCalendar a task with no calendar schedules on the default calendar', () => {
  const { store } = tree({ inheritCalendar: false });
  assert.deepEqual(dates(store, 'a', 'b', 'c'), [['a', ...onOffice], ['b', ...onOffice], ['c', ...onOffice]]);
});

test('an ancestor calendar edit reschedules the tasks that inherit it in the same transaction, and one undo restores them', () => {
  const { store } = tree();
  const b = store.get('b');
  const version = store.version;
  const tx = store.transact((d) => d.update('G', { calendar: 'sat' }))!;
  assert.equal(store.version, version + 1, 'one transaction');
  assert.deepEqual(dates(store, 'a'), [['a', ...onSat]], 'a keeps its 1440 minutes on sat');
  assert.equal(store.get('b'), b, 'b keeps its own calendar and record');
  assert.deepEqual(dates(store, 'P'), [['P', at(11, 6, 8), at(11, 21, 14)]], 'P rolls up');
  assert.deepEqual(tx.changes.find((c) => c.id === 'a')!.after, { ...tx.changes.find((c) => c.id === 'a')!.before, start: onSat[0], end: onSat[1] }, 'only the dates of a are written');
  store.undo();
  assert.deepEqual(dates(store, 'a'), [['a', ...onFull]]);
  store.transact((d) => d.update('G', ({ calendar: _, ...rest }) => rest));
  assert.deepEqual(dates(store, 'a'), [['a', ...onOffice]], 'no ancestor calendar left: the default');
});

test('moving a task under another summary schedules it on that summary calendar, keeping its duration', () => {
  const { store } = tree();
  const tx = store.transact((d) => d.update('a', { parent: 'S' }))!;
  assert.deepEqual(dates(store, 'a'), [['a', ...onSat]]);
  assert.equal(store.get('a')!.duration, 1440);
  assert.equal(tx.changes.find((c) => c.id === 'a')!.after!.calendar, undefined, 'no calendar written');
  store.transact((d) => d.update('a', { parent: 'Q' }));
  assert.deepEqual(dates(store, 'a'), [['a', at(11, 9, 8), at(11, 11, 17)]], 'from its Saturday start to the next office day');
});

test('a summary with a duration and no calendar of its own measures its moved dates on the inherited calendar', () => {
  for (const inheritCalendar of [true, false]) {
    const store = make([]);
    autoSchedule(store, fields, { project: { start: at(11, 6, 8) }, calendar: office, calendars, inheritCalendar });
    store.transact((d) => {
      d.add({ id: 'G', kind: 'summary', calendar: 'full' });
      d.add({ id: 'P', kind: 'summary', parent: 'G', duration: 1 });
      d.add({ id: 'a', parent: 'P', start: at(11, 6, 8), end: at(11, 6, 8), duration: 1440, calendar: 'global' });
    });
    const p = store.get('P')!;
    assert.equal(p.duration, (inheritCalendar ? calendars.get('full')! : office).workBetween(asMinute(p.start!), asMinute(p.end!)), `inheritCalendar ${inheritCalendar}`);
  }
});

test('an ancestor calendar edit starts an inheriting task at the later of its link bound and its own start, on the new calendar', () => {
  const store = make([]);
  autoSchedule(store, fields, { project: { start: at(11, 6, 8) }, calendar: office, calendars, inheritCalendar: true });
  store.transact((d) => {
    d.add({ id: 'G', kind: 'summary', calendar: 'full' });
    d.add({ id: 'x', parent: 'G', start: at(11, 6, 8), end: at(11, 6, 8), duration: 1440 });
    d.add({ id: 'a', parent: 'G', start: at(11, 6, 8), end: at(11, 6, 8), duration: 1440, preds: [{ source: 'x' }] });
    d.add({ id: 'b', parent: 'G', start: at(11, 26, 8), end: at(11, 26, 8), duration: 1440, preds: [{ source: 'x' }] });
  });
  assert.deepEqual(dates(store, 'x', 'a', 'b'), [['x', ...onFull], ['a', at(11, 8, 14), at(11, 11, 11)], ['b', at(11, 26, 8), at(11, 28, 14)]], 'a at its bound, b later');
  store.transact((d) => d.update('G', { calendar: 'sat' }));
  assert.deepEqual(dates(store, 'x'), [['x', ...onSat]], 'x moves on sat in the same transaction');
  assert.deepEqual(dates(store, 'a', 'b'), [['a', at(11, 21, 14), at(12, 12, 11)], ['b', at(11, 28, 8), at(12, 12, 14)]], 'a at the end of x, past the next Saturday after its start; b at the next Saturday after its start');
});

test('preview of an ancestor calendar edit gives the dates the commit writes', () => {
  const { store, auto } = tree();
  const write = (d: Pick<Draft<Rec>, 'update'>) => d.update('G', { calendar: 'sat' });
  const preview = auto.preview(write);
  assert.ok(preview.ok);
  assert.deepEqual(preview.tasks.get('a'), { start: onSat[0], end: onSat[1] });
  store.transact(write);
  assert.deepEqual(dates(store, 'a'), [['a', ...onSat]]);
});

test('segments under an ancestor whose calendar changes are read on the new calendar, as with the key on the task', () => {
  const run = (own: boolean, next: string) => {
    const store = make([]);
    autoSchedule(store, fields, { project: { start: at(11, 6, 8) }, calendar: office, calendars, inheritCalendar: true });
    const segments = [{ start: at(11, 6, 8), end: at(11, 6, 12) }, { start: at(11, 7, 8), end: at(11, 7, 12) }, { start: at(11, 9, 8), end: at(11, 9, 12) }];
    store.transact((d) => {
      d.add({ id: 'G', kind: 'summary', calendar: 'full' });
      d.add({ id: 'a', parent: 'G', start: at(11, 6, 8), end: at(11, 9, 12), segments, ...(own && { calendar: 'full' }) });
    });
    store.transact((d) => d.update(own ? 'a' : 'G', { calendar: next }));
    return [store.get('a')!.start, store.get('a')!.end];
  };
  for (const next of ['global', 'sat']) assert.deepEqual(run(false, next), run(true, next), next);
});

test('resources without a calendar, or loaded with no working time together, leave the task the inherited calendar', () => {
  const staff = new Map<Id, { calendar?: string }>([['free', {}], ['early', { calendar: 'early' }], ['night', { calendar: 'night' }]]);
  const resources: ResourceSource<{ calendar?: string }> = { records: { ids: () => [...staff.keys()], get: (id) => staff.get(id) }, calendar: (p) => p.calendar };
  const shifts = new Map([...calendars, ['early', new WorkCalendar({ week: Array(7).fill([[360, 840]]) })], ['night', new WorkCalendar({ week: Array(7).fill([[1200, 1440]]) })]]);
  const loaded: Rec = { id: 'y', parent: 'G', start: at(11, 6, 8), end: at(11, 6, 9), duration: 1440, assignments: [{ resource: 'early' }, { resource: 'night' }] };
  const store = make([{ id: 'G', kind: 'summary', calendar: 'full' }, loaded]);
  const auto = autoSchedule(store, { ...fields, assignments: 'assignments' }, { project: { start: at(11, 6, 8) }, calendar: office, calendars: shifts, resources, inheritCalendar: true });
  store.transact((d) => d.add({ id: 'x', parent: 'G', start: at(11, 6, 8), end: at(11, 6, 8), duration: 1440, assignments: [{ resource: 'free' }] }));
  assert.deepEqual(dates(store, 'x'), [['x', ...onFull]]);
  assert.equal(auto.calendarOf(store.get('x')!), shifts.get('full'), 'calendarOf: inherited');
  assert.equal(auto.calendarOf(loaded), shifts.get('full'), 'calendarOf: an empty intersection falls back like the engine');
  store.transact((d) => d.add({ id: 'z', parent: 'G', start: at(11, 6, 8), end: at(11, 6, 8), duration: 600, calendar: 'global', assignments: [{ resource: 'early' }, { resource: 'free', delay: 60 }] }));
  const z = store.get('z')!;
  assert.equal(auto.calendarOf(z).workBetween(asMinute(z.start!), asMinute(z.end!)), 600, 'calendarOf: the merged calendar the engine placed z on');
  assert.equal(auto.calendarOf(z).workBetween(at(11, 9, 0), at(11, 10, 0)), 300, 'office and early meet 08:00-12:00, 13:00-14:00 on a Monday');
  assert.equal(store.get('y'), loaded, 'y is not rewritten');
  store.transact((d) => d.update('y', { duration: 1439 }));
  assert.deepEqual(dates(store, 'y'), [['y', onFull[0], onFull[1]! - 1]], 'no own calendar, so the inherited one');
});

/** Each task's calendar key with inheritance: its own, else its nearest ancestor's own. */
function resolved(get: (id: Id) => Rec | undefined, id: Id): string | undefined {
  for (let r = get(id); r; r = r.parent === undefined ? undefined : get(r.parent)) if (r.calendar !== undefined) return r.calendar;
  return undefined;
}

/** Records of `input` dated by `schedule` on the calendars inheritance resolves, links as predecessor lists. */
function recordsOf(input: Input): Rec[] {
  const tasks = [...input.tasks];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const calendarOf = (t: Task) => resolved((id) => byId.get(id as string) as Rec | undefined, t.id);
  const r = schedule({ ...input, tasks: tasks.map((t): Task => (calendarOf(t) === undefined ? t : { ...t, calendar: calendarOf(t)! })) });
  assert.ok(r.ok);
  const preds = new Map<string, Predecessor[]>();
  for (const l of input.links) preds.set(l.target, [...(preds.get(l.target) ?? []), { source: l.source, type: l.type, ...(l.lag !== undefined && { lag: l.lag }) }]);
  return tasks.map((t) => ({
    ...(r.tasks.has(t.id) && { start: r.tasks.get(t.id)!.start, end: r.tasks.get(t.id)!.end }),
    id: t.id,
    kind: t.kind,
    ...(t.kind === 'task' && t.duration !== undefined && { duration: t.duration }),
    ...(t.parent !== undefined && { parent: t.parent }),
    ...(t.calendar !== undefined && { calendar: t.calendar }),
    ...(preds.has(t.id) && { preds: preds.get(t.id)! }),
  }));
}

test('random edits with inherited calendars schedule like the same edits with each resolved calendar on its task', (ctx) => {
  const random = rng(43);
  const seen = { committed: 0, inherited: 0, undone: 0 };
  for (let g = 0; g < 60; g++) {
    const { input } = randomProject(random, { tasks: [8, 30], links: int(random, 2, 25), calendars: true, summaries: true, backward: random() < 0.3 });
    const tasks = [...input.tasks].map((t) => (t.kind !== 'summary' && random() < 0.6 ? { ...t, calendar: undefined } : t)) as Task[];
    const records = recordsOf({ ...input, tasks });
    const inheriting = make(records);
    const explicit = make(records.map((r): Rec => ({ ...r, calendar: resolved(inheriting.get, r.id) })));
    const options = { project: input.project, calendar: input.calendar, calendars: input.calendars!, onConflict: 'accept' as const };
    const auto: AutoScheduler<Rec> = autoSchedule(inheriting, fields, { ...options, inheritCalendar: true });
    autoSchedule(explicit, fields, options);
    let edited: string | undefined;
    const written: string[] = [];
    inheriting.subscribe((tx) => {
      for (const c of tx.changes) if (tx.origin === 'user' && c.id !== edited && c.before && c.after && c.after.calendar !== c.before.calendar) written.push(String(c.id));
    });
    const summaries = records.filter((r) => r.kind === 'summary').map((r) => r.id);
    const leaves = records.filter((r) => r.kind !== 'summary').map((r) => r.id);
    const linked = new Set(records.flatMap((r) => (r.preds?.length ? [r.id, ...r.preds.map((p) => p.source as string)] : [])));
    const free = leaves.filter((id) => !linked.has(id));
    const keys = [...input.calendars!.keys(), undefined];
    for (let e = 0; e < 15; e++) {
      const label = `seed 43 graph ${g} edit ${e}`;
      edited = undefined;
      if (random() < 0.1) {
        inheriting.undo();
        explicit.undo();
        seen.undone++;
      } else {
        const roll = random();
        const leaf = pick(random, leaves);
        const [id, patch]: [string, Partial<Rec>] =
          roll < 0.4 && summaries.length > 0
            ? [pick(random, summaries), { calendar: pick(random, keys) }]
            : roll < 0.6 && free.length > 0 && summaries.length > 0
              ? [pick(random, free), { parent: random() < 0.2 ? undefined : pick(random, summaries) }]
              : roll < 0.75
                ? [leaf, { calendar: pick(random, keys) }]
                : [leaf, { start: inheriting.get(leaf)!.start! + int(random, -1440, 1440) }];
        edited = id;
        const after = new Map(inheriting.ids().map((x) => [x, inheriting.get(x)!]));
        after.set(id, { ...after.get(id)!, ...patch });
        const recalendared = explicit.ids().filter((x) => explicit.get(x)!.calendar !== resolved((y) => after.get(y as string), x)) as string[];
        if (recalendared.some((x) => x !== id)) seen.inherited++;
        const write = (d: Pick<Draft<Rec>, 'update'>) => d.update(id, { ...patch, step: e });
        const preview: Preview = auto.preview(write);
        assert.ok(preview.ok, label);
        inheriting.transact(write);
        explicit.transact((d) => {
          d.update(id, 'calendar' in patch ? { step: e } : { ...patch, step: e });
          for (const x of recalendared) d.update(x, { calendar: resolved((y) => after.get(y as string), x) });
        });
        seen.committed++;
        for (const [x, want] of preview.tasks) assert.deepEqual([inheriting.get(x)!.start, inheriting.get(x)!.end], [want.start, want.end], `${label}: ${x} as previewed`);
      }
      assert.deepEqual(written, [], `${label}: no calendar written`);
      for (const x of inheriting.ids()) assert.deepEqual([inheriting.get(x)!.start, inheriting.get(x)!.end], [explicit.get(x)!.start, explicit.get(x)!.end], `${label}: ${x}`);
      for (const x of inheriting.ids()) {
        const key = explicit.get(x)!.calendar;
        assert.equal(auto.calendarOf(inheriting.get(x)!), key === undefined ? input.calendar : input.calendars!.get(key), `${label}: calendarOf ${x}`);
      }
    }
  }
  ctx.diagnostic(JSON.stringify(seen));
  assert.ok(seen.committed > 600 && seen.inherited > 100 && seen.undone > 50, JSON.stringify(seen));
});
