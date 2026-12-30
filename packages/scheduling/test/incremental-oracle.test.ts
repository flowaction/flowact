import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedule, type Constraint, type DatedConstraintType, type LinkType, type ScheduleResult } from '@flowact/scheduling';
import { Engine } from '../src/schedule.ts';
import { asMinute, DAY, int, pick, randomActual, randomProject, randomSegments, rng, type Input, type Link, type Task } from './projects.ts';

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];

/** The project as the engine holds it: each task's incoming links, listed in task order. */
interface Project {
  tasks: Task[];
  links: Map<string, Link[]>;
}

const inputOf = (base: Input, p: Project): Input => ({ ...base, tasks: p.tasks, links: p.tasks.flatMap((t) => p.links.get(t.id) ?? []), criticalPath: false });

/** A task without the fields that give its length. */
const unsized = ({ duration: _d, segments: _s, ...rest }: Task & { duration?: number | undefined; segments?: unknown }) => rest;

/**
 * One random edit: a few tasks replaced and a few link lists replaced. Some move a task in the summary tree, and some
 * pin a task to the dates it has now, as a commit does when it writes the schedule back. With `split`, some turn a task
 * into a split task or back, or move the segments of a split task inside the same span.
 */
function randomEdit(random: () => number, base: Input, p: Project, now: ScheduleResult<string, string>, next: () => string, seen: Record<string, number>, split = false, units = false, actuals = false, hub = false, elapsed = false) {
  const tasks = new Map<string, Task>();
  const links = new Map<string, Link[]>();
  const t0 = 'start' in base.project ? base.project.start : base.project.end - 20 * DAY;
  const someDate = () => asMinute(t0 + int(random, -2 * DAY, 12 * DAY));
  const summaries = p.tasks.filter((t) => t.kind === 'summary').map((t) => t.id);
  // With `hub`, most edits land on a summary's child, where a sibling's move changes which child a start limit binds.
  const children = p.tasks.filter((t) => t.parent !== undefined && t.kind !== 'summary');
  for (let k = int(random, 1, 3); k > 0; k--) {
    const id = pick(random, hub && children.length > 0 && random() < 0.8 ? children : p.tasks).id;
    const t = tasks.get(id) ?? p.tasks.find((x) => x.id === id)!;
    const roll = random();
    let kind: string;
    let changed: Task;
    if (roll < 0.12 && now.ok && now.tasks.has(id)) {
      kind = 'pin';
      changed = { ...t, start: now.tasks.get(id)!.start, end: now.tasks.get(id)!.end };
    } else if (roll < 0.3) {
      kind = 'start';
      const { start: _s, end: _e, ...rest } = t;
      changed = random() < 0.85 ? { ...rest, start: someDate() } : rest;
    } else if (roll < 0.42) {
      kind = 'duration';
      const duration = int(random, 0, 4) * pick(random, [1, 30, 60, 240, 480]);
      changed = t.kind === 'task' ? { ...unsized(t), kind: 'task', duration } : t.kind === 'summary' ? { ...t, duration } : { ...t };
    } else if (roll < 0.54) {
      kind = 'constraint';
      const { constraint: _c, ...rest } = t;
      const c: Constraint | undefined = random() < 0.3 ? undefined : random() < 0.4 ? { type: pick(random, ['ASAP', 'ALAP'] as const) } : { type: pick(random, DATED), date: someDate() };
      changed = c ? { ...rest, constraint: c } : rest;
    } else if (roll < 0.6) {
      kind = 'fixed';
      const { fixedStart: _f, ...rest } = t;
      changed = t.fixedStart === undefined ? { ...rest, fixedStart: someDate() } : rest;
    } else if (roll < 0.65 && base.calendars) {
      kind = 'calendar';
      const { calendar: _c, ...rest } = t;
      changed = random() < 0.3 ? rest : { ...rest, calendar: pick(random, [...base.calendars.keys()]) };
    } else if (roll < 0.7 && t.kind !== 'summary') {
      kind = 'kind';
      const rest = unsized(t);
      changed = t.kind === 'milestone' ? { ...rest, kind: 'task', duration: int(random, 1, 4) * 60 } : { ...rest, kind: 'milestone' };
    } else if (roll < 0.74 && t.kind !== 'summary') {
      kind = 'parent';
      const { parent: _p, ...rest } = t;
      changed = summaries.length > 0 && random() < 0.7 ? { ...rest, parent: pick(random, summaries) } : rest;
    } else if (actuals && roll < 0.86 && t.kind !== 'summary') {
      kind = 'actual';
      const { actual: _a, ...rest } = t;
      changed = random() < 0.25 ? rest : { ...rest, actual: randomActual(random, someDate) ?? { start: someDate() } };

    } else if (roll < 0.76) {
      kind = 'unscheduled';
      const { unscheduled: _u, ...rest } = t;
      changed = t.unscheduled ? rest : { ...rest, unscheduled: true };
    } else if (elapsed && roll < 0.86 && t.kind === 'task') {
      // Flipping the unit gives the task another calendar, and re-resolves every percent lag out of it.
      kind = 'unit';
      const { durationUnit: _u, ...rest } = t;
      changed = t.durationUnit === 'elapsed' ? { ...rest, kind: 'task' } : { ...rest, kind: 'task', durationUnit: 'elapsed' };
    } else if (split && roll < 0.86 && t.kind === 'task') {
      const last = t.segments?.at(-1);
      const span = last ? last.offset + last.duration : 0;
      if (span >= 3 && random() < 0.5) {
        kind = 'reshape';
        const a = int(random, 1, span - 2);
        const b = int(random, a + 1, span - 1);
        changed = { ...unsized(t), kind: 'task', segments: [{ offset: 0, duration: a }, { offset: b, duration: span - b }] };
      } else {
        kind = 'segments';
        changed = { ...unsized(t), kind: 'task', ...(t.segments && random() < 0.4 ? { duration: span } : { segments: randomSegments(random) }) };
      }
    } else {
      kind = 'links';
      const list = [...(links.get(t.id) ?? p.links.get(t.id) ?? [])];
      const r = random();
      if (r < 0.45 || list.length === 0) {
        const lag = random() < 0.5 ? 0 : int(random, -8, 16) * pick(random, [1, 30, 60]);
        list.splice(int(random, 0, list.length), 0, { id: next(), source: pick(random, p.tasks).id, target: t.id, type: pick(random, LINK_TYPES), ...(lag !== 0 && { lag }), ...(units && random() < 0.6 && { lagUnit: pick(random, ['elapsed', 'percent'] as const) }) });
      } else if (r < 0.75) {
        list.splice(int(random, 0, list.length - 1), 1);
      } else {
        const j = int(random, 0, list.length - 1);
        list[j] = { ...list[j]!, type: pick(random, LINK_TYPES), lag: int(random, -4, 8) * 60 };
      }
      links.set(t.id, list);
      seen[kind] = (seen[kind] ?? 0) + 1;
      continue;
    }
    seen[kind] = (seen[kind] ?? 0) + 1;
    tasks.set(t.id, changed);
  }
  return { tasks, links };
}

function run(ctx: { diagnostic: (message: string) => void }, seed: number, projects: number, split: boolean, units = false, actuals = false, hub = false, elapsed = false) {
  const random = rng(seed);
  const seen = { projects: 0, edits: 0, incremental: 0, rollbacks: 0, cycles: 0, conflicts: 0, moved: 0, backward: 0, preserve: 0, datedChildless: 0, hubStartLimits: 0 };
  const kinds: Record<string, number> = {};
  let ids = 0;
  const next = () => `n${ids++}`;
  for (let g = 0; g < projects; g++) {
    // The limit that binds one child is read planning forward only, so this run plans forward.
    const backward = !hub && random() < 0.35;
    const { input: base } = randomProject(random, {
      tasks: hub ? [4, 14] : [2, 14],
      links: hub ? int(random, 6, 20) : Math.floor(random() * 16),
      calendars: random() < 0.6,
      constraints: hub || random() < 0.7,
      summaries: hub || random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward,
      strict: random() < 0.3,
      starts: random() < 0.6,
      gaps: random() < 0.7 ? 'preserve' : 'compress',
      split,
      datedSummaries: true,
      units,
      hubPercent: units,
      alap: hub,
      hubLinks: hub,
      actuals,
      statusDate: actuals,
      elapsed,
    });
    let project: Project = { tasks: [...base.tasks], links: new Map() };
    for (const l of base.links) project.links.set(l.target, [...(project.links.get(l.target) ?? []), l]);
    const engine = new Engine(inputOf(base, project), true);
    assert.deepEqual(engine.result(false), schedule(inputOf(base, project)), `seed ${seed} graph ${g}: initial`);
    seen.projects++;
    seen.backward += backward ? 1 : 0;
    seen.preserve += base.gaps !== 'compress' ? 1 : 0;
    // A summary with two or more children and a start-reading link out of it: the shape where the limit reaches one child.
    seen.hubStartLimits += [...base.links].some((l) => (l.type === 'SS' || l.type === 'SF') && [...base.tasks].filter((t) => t.parent === l.source).length > 1) ? 1 : 0;
    for (let e = 0; e < 12; e++) {
      const label = `seed ${seed} graph ${g} edit ${e}`;
      const edit = randomEdit(random, base, project, engine.result(false), next, kinds, split, units, actuals, hub, elapsed);
      const before = engine.result(false);
      const edited = apply(project, edit);
      engine.begin();
      engine.update(edit.tasks.values(), edit.links);
      const touched = engine.touched();
      if (touched) seen.incremental++;
      const got = engine.result(false);
      const want = schedule(inputOf(base, edited));
      assert.deepEqual(got, want, label);
      if (touched && before.ok && want.ok) {
        const moved = [...want.tasks].filter(([id, t]) => before.tasks.get(id)?.start !== t.start || before.tasks.get(id)?.end !== t.end).map(([id]) => id);
        assert.deepEqual([...touched].map((i) => engine.idOf(i)).sort(), moved.sort(), `${label}: touched is what moved`);
      }
      seen.edits++;
      seen.datedChildless += edited.tasks.filter((t) => t.kind === 'summary' && t.start !== undefined && !edited.tasks.some((c) => c.parent === t.id)).length;
      if (!want.ok) seen.cycles++;
      else {
        seen.conflicts += want.conflicts.length;
        seen.moved += [...want.tasks].filter(([id, t]) => before.ok && (before.tasks.get(id)?.start !== t.start || before.tasks.get(id)?.end !== t.end)).length;
      }
      if (random() < (want.ok ? 0.25 : 0.7)) {
        engine.rollback();
        assert.deepEqual(engine.result(false), before, `${label}: rollback`);
        seen.rollbacks++;
      } else {
        engine.commit();
        project = edited;
      }
    }
  }
  ctx.diagnostic(`incremental coverage: ${JSON.stringify({ ...seen, ...kinds })}`);
  return { seen, kinds };
}

const apply = (p: Project, e: { tasks: Map<string, Task>; links: Map<string, Link[]> }): Project => ({
  tasks: p.tasks.map((t) => e.tasks.get(t.id) ?? t),
  links: new Map([...p.links, ...e.links]),
});

test('oracle: incremental rescheduling equals the full pass after every random edit, and rollback restores it', (ctx) => {
  const { seen, kinds } = run(ctx, 20261108, 2000, false);
  assert.ok(seen.incremental > 12000 && seen.cycles > 500 && seen.conflicts > 2000 && seen.moved > 15000 && seen.rollbacks > 3000 && kinds.parent! > 500 && kinds.unscheduled! > 300 && seen.datedChildless > 2000, JSON.stringify({ ...seen, ...kinds }));
});

test('oracle: incremental rescheduling with split tasks equals the full pass, including segment edits that keep the span', (ctx) => {
  const { seen, kinds } = run(ctx, 20261125, 600, true);
  assert.ok(seen.incremental > 3500 && kinds.segments! > 300 && kinds.reshape! > 100 && seen.moved > 4000 && seen.rollbacks > 900, JSON.stringify({ ...seen, ...kinds }));
});

test('oracle: incremental rescheduling keeps up with elapsed and percent lags, including percent lags out of a summary', (ctx) => {
  const { seen, kinds } = run(ctx, 20261223, 2000, false, true);
  assert.ok(seen.incremental > 12000 && seen.cycles > 500 && seen.conflicts > 2000 && seen.moved > 15000 && seen.rollbacks > 3000 && kinds.links! > 3000, JSON.stringify({ ...seen, ...kinds }));
});

test('oracle: incremental rescheduling keeps up with actual dates and a status date', (ctx) => {
  const { seen, kinds } = run(ctx, 20261229, 2000, false, false, true);
  assert.ok(seen.incremental > 10000 && seen.conflicts > 2000 && seen.moved > 10000 && seen.rollbacks > 3000 && kinds.actual! > 2000, JSON.stringify({ ...seen, ...kinds }));
});

// A start limit out of a summary binds the child that starts earliest, so which child it binds changes when a sibling
// moves. Random projects hold that shape too rarely to catch it: this run makes ALAP children, nested summaries and
// SS and SF links out of summaries common, and edits siblings' starts, constraints and parents on top of them.
test('oracle: incremental rescheduling keeps up where a start limit out of a summary changes which child it binds', (ctx) => {
  const { seen, kinds } = run(ctx, 20261230, 900, false, false, false, true);
  assert.ok(seen.hubStartLimits > 300 && seen.incremental > 5000 && seen.moved > 6000 && kinds.start! > 800 && kinds.parent! > 200, JSON.stringify({ ...seen, ...kinds }));
});

// A task's unit decides the calendar it is placed on and whether a percent lag out of it counts around the clock, so
// an edit of it has to reach both passes and every link leaving the task.
test('oracle: incremental rescheduling keeps up with clock-time lengths and edits of the unit', (ctx) => {
  const { seen, kinds } = run(ctx, 20261225, 2000, true, true, false, false, true);
  assert.ok(seen.incremental > 12000 && seen.conflicts > 1000 && seen.moved > 15000 && seen.rollbacks > 3000 && kinds.unit! > 1500 && kinds.links! > 2000, JSON.stringify({ ...seen, ...kinds }));
});
