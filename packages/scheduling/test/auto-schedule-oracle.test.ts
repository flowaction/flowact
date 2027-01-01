import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Change, type Draft, type Id, type Store } from '@flowact/data';
import {
  autoSchedule,
  ScheduleRefusal,
  taskCalendars,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type DatedConstraintType,
  type DayHours,
  type LinkType,
  type Predecessor,
  type Preview,
  type Segment,
  type TaskFieldMap,
} from '@flowact/scheduling';
import { bruteForce } from './brute-force.ts';
import { DAY, int, pick, randomProject, rng, spanOf, type Input, type Minute } from './projects.ts';
import { calendarKey, reference, type Plan, type Rec } from './reference.ts';

/**
 * The reference's verdict on an edit of `store`: undefined when it reads no mapped field and changes no task's resolved
 * calendar. A conflict is a bound on a task's start, the earliest or the latest, that the task's place breaks, by some
 * number of real minutes. With `refuse` the edit is refused when, by the brute-force scheduler run on the store before
 * and after it, some task breaks a bound by more than it did (by more than zero when it did not break it).
 */
function expected(store: Store<Rec>, fields: TaskFieldMap<Rec>, options: AutoScheduleOptions, get: (id: Id) => Rec | undefined, changes: readonly Change<Rec>[]): Plan | undefined {
  const cals = taskCalendars(options.calendar, options.calendars, options.resources);
  const watched = (Object.values(fields) as (keyof Rec)[]).filter((f) => f !== 'calendar' && f !== 'assignments');
  // A new segment list with the same segments is no edit.
  const differ = (f: keyof Rec, a: Rec, b: Rec) => (f === 'segs' ? JSON.stringify(a.segs) !== JSON.stringify(b.segs) : a[f] !== b[f]);
  const recalendared = (c: Change<Rec>) => {
    const a = calendarKey(cals, c.before!);
    const b = calendarKey(cals, c.after!);
    return a.key !== b.key || a.empty !== b.empty;
  };
  if (!changes.some((c) => c.before === undefined || c.after === undefined || watched.some((f) => differ(f, c.before!, c.after!)) || recalendared(c))) return undefined;
  const p = reference(fields, options, store.ids(), get, changes);
  if (!p.ok || options.onConflict === 'accept') return p;
  const now = reference(fields, options, store.ids(), store.get, []);
  const before = now.ok ? bruteForce(now.input as Input).violations : new Map<string, never>();
  const after = bruteForce(p.input as Input).violations;
  assert.deepEqual(new Set(p.conflicts.map((c) => c.task)), new Set(after.keys()), 'the engine and the brute-force scheduler find the same conflicted tasks');
  const grown = new Set([...after].filter(([id, v]) => v.early > (before.get(id)?.early ?? 0) || v.late > (before.get(id)?.late ?? 0)).map(([id]) => id));
  const added = p.conflicts.filter((c) => grown.has(c.task as string));
  return added.length === 0 ? p : { ok: false, refusal: { kind: 'conflict', conflicts: added } };
}

/** Runs `write` against a copy of the store and returns the draft and its changes, the way a transaction collects them. */
function stage(store: Store<Rec>, write: (d: Draft<Rec>) => void) {
  const overlay = new Map<Id, Rec | undefined>();
  const get = (id: Id) => (overlay.has(id) ? overlay.get(id) : store.get(id));
  write({
    get,
    add: (r) => (overlay.set(r.id, r), r.id),
    update: (id, patch) => void overlay.set(id, { ...get(id)!, ...(patch as Partial<Rec>) }),
    remove: (id) => void overlay.set(id, undefined),
  });
  const changes = [...overlay].filter(([id, after]) => after !== store.get(id)).map(([id, after]): Change<Rec> => ({ id, ...(store.get(id) && { before: store.get(id)! }), ...(after && { after }) }));
  return { get, changes };
}

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const OFF = new WorkCalendar({ week: [[], [], [], [], [], [], [[0, 120]]] });
const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

test('oracle: autoSchedule previews and commits what a full reschedule gives, through random edit sequences', (ctx) => {
  const seed = 20261109;
  const random = rng(seed);
  const seen: Record<string, number> = { projects: 0, previews: 0, commits: 0, refusals: 0, moved: 0 };
  const count = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);
  for (let g = 0; g < 600; g++) {
    const { input } = randomProject(random, { tasks: [3, 18], links: int(random, 0, 20), calendars: random() < 0.5, constraints: random() < 0.6, summaries: random() < 0.6, backward: random() < 0.3, strict: random() < 0.3 });
    const endOnly = random() < 0.25;
    const split = random() < 0.4;
    const mapped = { start: 'start', end: 'end', kind: 'kind', parent: 'parent', calendar: 'calendar', constraint: 'constraint', predecessors: 'preds', assignments: 'assignments', ...(split && { segments: 'segs' as const }) } as const;
    const fields: TaskFieldMap<Rec> = endOnly ? mapped : { ...mapped, duration: 'duration' };
    // Resources on the project's calendars, on none, and on `off`, whose two hours a week most task calendars miss.
    const resourceCalendars = input.calendars && random() < 0.7 ? [...input.calendars.keys(), 'off', undefined] : undefined;
    const people = new Map<Id, { readonly calendar: string | undefined }>(resourceCalendars ? ['r0', 'r1', 'r2', 'r3'].map((id) => [id, { calendar: pick(random, resourceCalendars) }]) : []);
    const staff = [...people.keys(), 'ghost'];
    const someAssignments = (): Assignment[] => Array.from({ length: int(random, 0, 2) }, () => ({ resource: pick(random, staff), ...(random() < 0.3 && { units: int(random, 0, 4) / 2 }) }));
    const options: AutoScheduleOptions<{ readonly calendar: string | undefined }> = {
      project: input.project,
      calendar: input.calendar,
      ...(input.calendars && { calendars: resourceCalendars ? new Map([...input.calendars, ['off', OFF]]) : input.calendars }),
      ...(resourceCalendars && { resources: { records: { ids: () => [...people.keys()], get: (id) => people.get(id) }, calendar: (p) => p.calendar } }),
      ...(input.conflicts && { conflicts: input.conflicts }),
      ...(random() < 0.3 && { gaps: 'compress' as const }),
      onConflict: random() < 0.5 ? 'refuse' : 'accept',
    };
    const t0 = 'start' in input.project ? input.project.start : input.project.end - 20 * DAY;
    const someDate = () => t0 + int(random, -2 * DAY, 12 * DAY);
    /** Sorted by start, at times in or out of work, some overlapping, touching or without work. */
    const someSegments = (): Segment[] => {
      let t = someDate();
      const list = Array.from({ length: int(random, 1, 4) }, () => {
        const start = t + int(random, -120, 2 * DAY);
        t = start + pick(random, [0, 60, 240, 480, DAY + 240]);
        return { start: start as Minute, end: t as Minute };
      });
      return list.sort((a, b) => a.start - b.start);
    };
    const preds = new Map<string, Predecessor[]>();
    for (const l of input.links) preds.set(l.target, [...(preds.get(l.target) ?? []), { source: l.source, type: l.type, ...(l.lag !== undefined && { lag: l.lag }) }]);
    const records: Rec[] = [...input.tasks].map((t) => {
      const start = someDate();
      return {
        id: t.id,
        kind: t.kind,
        ...(t.kind === 'task' && { duration: t.duration }),
        // Without a draw, so the edits that follow stay the same: a summary duration the pass must set to its span.
        ...(t.kind === 'summary' && !endOnly && { duration: 240 }),
        ...(t.parent !== undefined && { parent: t.parent }),
        ...(t.calendar !== undefined && { calendar: t.calendar }),
        ...(t.constraint !== undefined && { constraint: t.constraint }),
        ...(preds.has(t.id) && { preds: preds.get(t.id)! }),
        ...((endOnly || random() < 0.8) && { start, end: start + spanOf(t) + int(random, 0, DAY) }),
        ...(people.size > 0 && random() < 0.6 && { assignments: someAssignments() }),
        ...(split && t.kind === 'task' && random() < 0.4 && { segs: someSegments() }),
      };
    });
    const store = createStore<Rec>({ getId: (r) => r.id, records });
    const auto = autoSchedule(store, fields, options);
    seen.projects!++;
    const cals = taskCalendars(options.calendar, options.calendars, options.resources);
    for (const r of records) if (calendarKey(cals, r).empty) count('loaded with no working time');
    let made = 0;
    for (let e = 0; e < 20; e++) {
      const label = `seed ${seed} graph ${g} edit ${e}`;
      const ids = store.ids() as string[];
      const leaves = ids.filter((id) => store.get(id)!.kind !== 'summary');
      const summaries = ids.filter((id) => store.get(id)!.kind === 'summary');
      const roll = random();
      if (roll < 0.05 && store.canUndo) {
        count('undo');
        store.undo();
        continue;
      }
      if (roll < 0.08 && store.canRedo) {
        count('redo');
        store.redo();
        continue;
      }
      if (roll < 0.12 && leaves.length > 0) {
        count('load');
        const id = pick(random, leaves);
        store.transact((d) => d.update(id, { start: someDate() }), { origin: 'load' });
        continue;
      }
      const one = (id: string): Partial<Rec> => {
        const r = store.get(id)!;
        const k = random();
        if (split && r.kind === 'task' && random() < 0.2) {
          const list = r.segs ?? [];
          const j = int(random, 0, list.length - 1);
          if (list.length === 0 || random() < 0.4) return count('segments'), { segs: someSegments() };
          if (random() < 0.15) return count('segments cleared'), { segs: undefined };
          count('segment moved');
          const by = int(random, -DAY, DAY);
          // Kept in start order: the reference writes placed segments in that order, where the store keeps the raw order.
          return { segs: list.map((x, i) => (i === j ? { start: (x.start + by) as Minute, end: (x.end + by) as Minute } : x)).sort((a, b) => a.start - b.start) };
        }
        if (k < 0.4) return { start: someDate(), ...(endOnly && r.end !== undefined && random() < 0.7 && { end: r.end + int(random, -DAY, 2 * DAY) }) };
        if (k < 0.5) return r.kind !== 'milestone' && r.start !== undefined ? { end: r.start + int(random, -60, 3 * DAY) } : { name: 'x' };
        if (k < 0.58) return endOnly || r.kind !== 'task' ? { name: `n${e}` } : { duration: random() < 0.4 ? undefined : int(random, 0, 4) * 120 };
        if (k < 0.66) return { constraint: random() < 0.3 ? undefined : random() < 0.3 ? { type: pick(random, ['ASAP', 'ALAP'] as const) } : { type: pick(random, DATED), date: someDate() as Minute } };
        if (k < 0.8) {
          const list = [...(r.preds ?? [])];
          if (list.length === 0 || random() < 0.5) list.splice(int(random, 0, list.length), 0, { source: pick(random, ids), type: pick(random, LINK_TYPES), ...(random() < 0.4 && { lag: int(random, -4, 8) * 60 }) });
          else list.splice(int(random, 0, list.length - 1), 1);
          return { preds: list };
        }
        if (k < 0.85 && r.kind !== 'summary') return r.kind === 'milestone' ? { kind: 'task', duration: 60 } : { kind: 'milestone' };
        if (k < 0.88 && r.kind !== 'summary') return { parent: summaries.length > 0 && random() < 0.7 ? pick(random, summaries) : undefined };
        if (k < 0.92 && input.calendars) return { calendar: random() < 0.3 ? undefined : pick(random, [...input.calendars.keys()]) };
        if (k < 0.97 && people.size > 0) {
          const list = r.assignments ?? [];
          if (list.length > 0 && random() < 0.3) {
            count('units');
            return { assignments: list.map((a) => ({ ...a, units: int(random, 0, 4) / 2 })) };
          }
          count('reassign');
          return { assignments: someAssignments() };
        }
        if (k >= 0.975 && r.kind !== 'summary') {
          count(k < 0.9875 ? 'start only' : 'end only');
          return k < 0.9875 ? { end: undefined, duration: undefined } : { start: undefined };
        }
        return { name: `n${e}` };
      };
      let write: (d: Draft<Rec>) => void;
      let previewable = true;
      const s = random();
      if (s < 0.05) {
        count('add');
        previewable = false;
        const start = someDate();
        const rec: Rec = { id: `new${g}-${made++}`, duration: 120, start, end: start + 120, ...(random() < 0.5 && { preds: [{ source: pick(random, ids) }] }) };
        write = (d) => d.add(rec);
      } else if (s < 0.08 && leaves.length > 1) {
        count('remove');
        previewable = false;
        const id = pick(random, leaves);
        write = (d) => d.remove(id);
      } else {
        const edits = new Map<string, Partial<Rec>>();
        for (let k = random() < 0.2 ? 2 : 1; k > 0; k--) {
          const id = pick(random, leaves.length > 0 && random() < 0.85 ? leaves : ids);
          edits.set(id, { ...edits.get(id), ...one(id) });
        }
        write = (d) => edits.forEach((patch, id) => d.update(id, patch));
      }
      const staged = stage(store, write);
      let want: Plan | undefined;
      try {
        want = expected(store, fields, options, staged.get, staged.changes);
      } catch (error) {
        count('invalid');
        if (previewable) assert.throws(() => auto.preview(write as Parameters<typeof auto.preview>[0]), (err) => (assert.deepEqual(err, error, label), true), label);
        assert.throws(() => store.transact(write), (err) => (assert.deepEqual(err, error, label), true), label);
        continue;
      }
      if (previewable) {
        const got = auto.preview(write as Parameters<typeof auto.preview>[0]);
        seen.previews!++;
        const wanted: Preview = !want
          ? { ok: true, tasks: new Map() }
          : !want.ok
            ? { ok: false, refusal: want.refusal }
            : { ok: true, tasks: new Map([...new Set([...staged.changes.map((c) => c.id), ...want.patches.keys()])].filter((id) => want.dates.has(id)).map((id) => [id, want.dates.get(id)!])) };
        if (got.ok) {
          // The reference computes dates, not conflicts. What it does say is that `refuse` would have refused any
          // added conflict, so a preview it lets through must report none.
          if (options.onConflict !== 'accept') assert.deepEqual(got.conflicts, [], `${label}: a preview the engine does not refuse adds no conflict`);
          else assert.ok(Array.isArray(got.conflicts), `${label}: preview conflicts`);
        }
        assert.deepEqual(got.ok ? { ok: true, tasks: got.tasks } : got, wanted, `${label}: preview`);
      }
      const before = store.ids().map((id) => store.get(id));
      if (want && !want.ok) {
        assert.throws(() => store.transact(write), (err) => err instanceof ScheduleRefusal && (assert.deepEqual(err.refusal, want.refusal, label), true), label);
        assert.deepEqual(store.ids().map((id) => store.get(id)), before, `${label}: refused edit leaves the store`);
        seen.refusals!++;
        count(want.refusal.kind);
        if (want.refusal.kind === 'end-before-start' && want.refusal.tasks.some((id) => store.get(id)?.kind === 'summary')) count('childless summary inverted');
        continue;
      }
      store.transact(write);
      seen.commits!++;
      const committed = new Map(store.ids().map((id) => [id, store.get(id)]));
      const ids2 = store.ids();
      assert.deepEqual(ids2, [...ids.filter((id) => staged.get(id) !== undefined), ...staged.changes.filter((c) => !c.before).map((c) => c.id)], `${label}: ids`);
      for (const id of ids2) {
        const draft = staged.get(id)!;
        const patch: Partial<Rec> | undefined = want?.patches.get(id);
        assert.deepEqual(committed.get(id), patch ? { ...draft, ...patch } : draft, `${label}: ${id}`);
        if (patch) seen.moved!++;
        if (patch && draft.kind === 'task' && draft.start !== undefined && draft.end === undefined) count('moved task without end');
        if (patch && fields.duration !== undefined && draft.kind === 'task' && draft.end !== undefined && draft.duration === undefined) count('moved task without duration');
        if (patch?.segs) count('segments written');
        if (patch && draft.kind === 'summary' && !ids2.some((c) => committed.get(c)!.parent === id)) count(patch.duration === undefined ? 'childless summary moved' : 'childless summary duration');
        const was = staged.changes.find((c) => c.id === id)?.before;
        if (patch?.segs && was?.segs && was.segs === draft.segs && (['start', 'end', 'duration'] as const).some((f) => was[f] !== draft[f])) count('cell edits');
      }
    }
    auto.dispose();
  }
  ctx.diagnostic(`autoSchedule coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.commits! > 6000 && seen.refusals! > 500 && seen.moved! > 9000 && seen.undo! > 200 && seen.load! > 200 && seen.add! > 200, JSON.stringify(seen));
  assert.ok(seen['start only']! > 100 && seen['end only']! > 100 && seen['moved task without end']! > 100 && seen['moved task without duration']! > 100, JSON.stringify(seen));
  assert.ok(seen.segments! > 400 && seen['segment moved']! > 150 && seen['segments cleared']! > 15 && seen['segments written']! > 700 && seen['cell edits']! > 100, JSON.stringify(seen));
  assert.ok(seen['childless summary moved']! > 20 && seen['childless summary duration']! > 20 && seen['childless summary inverted']! >= 5, JSON.stringify(seen));
  assert.ok(seen.reassign! > 100 && seen.units! > 15 && seen['no-working-time']! >= 10 && seen['loaded with no working time']! > 50, JSON.stringify(seen));
});

test('oracle case: a split task whose segments all lose their work is a plain task of its duration field, not of the work between its dates', () => {
  // A random edit (graph 393 of a run on another seed): t0 works only Saturday 0:00-2:00, the hours its own calendar
  // shares with its resource's. No segment of the edit has work there, so the task reads its stored fields again.
  const cal = (week: DayHours[]) => new WorkCalendar({ week });
  const day: DayHours = [[480, 720], [780, 1020]];
  const options: AutoScheduleOptions<{ readonly calendar: string }> = {
    project: { end: 29418018 as Minute },
    calendar: cal([[], day, day, day, day, day, []]),
    calendars: new Map([
      ['c2', cal([[[270, 1335]], [[360, 420], [960, 1320]], [[15, 257], [265, 960]], [[552, 912]], [[420, 660], [840, 1200]], [], [[0, 360], [1080, 1140]]])],
      ['off', OFF],
    ]),
    resources: { records: { ids: () => ['r1'], get: () => ({ calendar: 'off' }) }, calendar: (p) => p.calendar },
    conflicts: 'strict',
    gaps: 'compress',
  };
  const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', calendar: 'calendar', predecessors: 'preds', assignments: 'assignments', segments: 'segs' };
  const t0: Rec = { id: 't0', duration: 120, calendar: 'c2', start: 29386483, end: 29387886, assignments: [{ resource: 'r1' }], segs: [{ start: 29394830 as Minute, end: 29396510 as Minute }] };
  const segs = [[29394591, 29394591], [29396809, 29396869], [29398554, 29398554]].map(([start, end]) => ({ start: start as Minute, end: end as Minute }));
  const store = createStore<Rec>({ getId: (r) => r.id, records: [t0, { id: 't2', duration: 1440, start: 29413920, end: 29417100, preds: [{ source: 't0', type: 'SF' }] }] });
  const auto = autoSchedule(store, fields, options);
  const write = (d: Pick<Draft<Rec>, 'update'>) => d.update('t0', { segs });
  const staged = stage(store, write);
  const want = reference(fields, options, store.ids(), staged.get, staged.changes);
  assert.ok(want.ok);
  const dates = { start: 29416320, end: 29416440 };
  assert.deepEqual(want.dates.get('t0'), dates, 'the reference places 120 work minutes, the last Saturday 0:00-2:00 before the project end');
  assert.deepEqual(auto.preview(write), { ok: true, tasks: new Map([['t0', dates]]), conflicts: [] });
  store.transact(write);
  assert.deepEqual(store.get('t0'), { ...t0, segs, ...dates }, 'the commit writes those dates and keeps the duration field');
});
