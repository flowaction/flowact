import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedule, type ScheduledTask } from '@flowact/scheduling';
import { bruteForce } from './brute-force.ts';
import { asMinute, fromEnd, isElapsed, office, randomProject, rng, structure, type Input, type Minute } from './projects.ts';

const fmt = (t: number) => new Date(t * 60000).toISOString().slice(0, 16);

function compare(input: Input, label: string) {
  const result = schedule(input);
  assert.ok(result.ok, `${label}: no cycle`);
  const want = bruteForce(input);
  for (const [id, [start, end]] of want.dates) {
    const got: ScheduledTask<string> = result.tasks.get(id)!;
    assert.equal(fmt(got.start), fmt(start), `${label} ${id} start`);
    assert.equal(fmt(got.end), fmt(end), `${label} ${id} end`);
    assert.equal(got.totalSlack, want.total.get(id), `${label} ${id} total slack`);
    assert.equal(got.freeSlack, want.free.get(id), `${label} ${id} free slack`);
    assert.equal(got.critical, want.total.get(id)! <= 0, `${label} ${id} critical`);
  }
  assert.deepEqual(new Set(result.conflicts.map((c) => c.task)), new Set(want.violations.keys()), `${label} conflicting tasks`);
  const s = structure(input);
  for (const t of s.tasks) {
    const got: ScheduledTask<string> = result.tasks.get(t.id)!;
    if (t.kind === 'task' && t.actual) {
      // What a task did and has left are its parts: in order, with work between them, spanning its dates.
      const c = s.calOf(t.id);
      const parts = got.segments;
      if (!parts) continue;
      assert.deepEqual([parts[0]!.start, parts.at(-1)!.end], [got.start, got.end], `${label} ${t.id} spans its parts`);
      parts.forEach((g, k) => {
        assert.ok(g.end > g.start, `${label} ${t.id} part ${k} has length`);
        if (k > 0) assert.ok(c.workBetween(parts[k - 1]!.end, g.start) > 0, `${label} ${t.id} part ${k} has work before it`);
      });
      continue;
    }
    if (t.kind !== 'task' || !t.segments) {
      assert.equal(got.segments, undefined, `${label} ${t.id} has no segments`);
      continue;
    }
    // Each segment starts on a working minute and ends after one, at its offset and with its work from the task start.
    const c = s.calOf(t.id);
    const work = (a: Minute, b: Minute) => c.workBetween(a, b);
    assert.equal(got.segments!.length, t.segments.length, `${label} ${t.id} segment count`);
    got.segments!.forEach((g, k) => {
      const w = t.segments![k]!;
      assert.ok(c.isWorking(g.start) && c.isWorking((g.end - 1) as Minute), `${label} ${t.id} segment ${k} snapped to work`);
      assert.deepEqual([work(got.start, g.start), work(g.start, g.end)], [w.offset, w.duration], `${label} ${t.id} segment ${k}`);
    });
    assert.deepEqual([got.segments![0]!.start, got.segments!.at(-1)!.end], [got.start, got.end], `${label} ${t.id} spans its segments`);
  }
  return { result, want };
}

test('oracle: the engine matches a fixed-point reference on random small projects', (ctx) => {
  const seed = 20261106;
  const random = rng(seed);
  const seen = { graphs: 0, backward: 0, strict: 0, conflicts: 0, links: 0, summaryLinks: 0, milestones: 0, zeroLagOffWork: 0, datedChildless: 0 };
  for (let g = 0; g < 3000; g++) {
    const backward = random() < 0.35;
    const strict = random() < 0.3;
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: Math.floor(random() * 12),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward,
      strict,
      datedSummaries: true,
    });
    const label = `seed ${seed} graph ${g}`;
    const { result, want } = compare(input, label);
    const s = structure(input);
    seen.graphs++;
    seen.backward += backward ? 1 : 0;
    seen.strict += strict && want.violations.size > 0 ? 1 : 0;
    seen.conflicts += want.violations.size;
    seen.links += s.links.length;
    seen.summaryLinks += s.links.filter((l) => s.isHub(l.source) || s.isHub(l.target)).length;
    seen.milestones += s.tasks.filter((t) => !s.isHub(t.id) && s.durOf(t.id) === 0).length;
    seen.datedChildless += s.tasks.filter((t) => t.kind === 'summary' && !s.isHub(t.id) && s.durOf(t.id) > 0).length;
    for (const { link, a, b } of s.pairs) {
      if (link.lag) continue;
      const from = result.tasks.get(a)!;
      if (!s.calOf(b).isWorking(fromEnd(link.type) ? from.end : from.start)) seen.zeroLagOffWork++;
    }
  }
  ctx.diagnostic(`oracle coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.conflicts > 100 && seen.strict > 50 && seen.summaryLinks > 300 && seen.milestones > 1000 && seen.zeroLagOffWork > 1000 && seen.datedChildless > 80, JSON.stringify(seen));
});

test('oracle: current starts are kept unless a bound moves them (preserve), and ignored (compress)', (ctx) => {
  const seed = 20261107;
  const random = rng(seed);
  const seen = { preserve: 0, compress: 0, kept: 0, movedLater: 0, movedEarlier: 0, compressDiffers: 0 };
  for (let g = 0; g < 3000; g++) {
    const gaps = random() < 0.6 ? 'preserve' : 'compress';
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: Math.floor(random() * 12),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward: random() < 0.35,
      strict: random() < 0.3,
      starts: true,
      gaps,
    });
    const { result } = compare(input, `seed ${seed} graph ${g}`);
    seen[gaps]++;
    const bare = schedule({ ...input, tasks: [...input.tasks].map(({ start: _s, end: _e, ...t }) => t), gaps: 'preserve' });
    assert.ok(bare.ok);
    let differs = false;
    for (const t of input.tasks) {
      const got = result.tasks.get(t.id);
      if (!got) continue;
      if (gaps === 'compress') assert.equal(got.start, bare.tasks.get(t.id)!.start, `seed ${seed} graph ${g} ${t.id}: compress ignores current dates`);
      else if (got.start !== bare.tasks.get(t.id)!.start) differs = true;
      if (gaps !== 'preserve' || t.start === undefined || t.kind === 'summary') continue;
      if (got.cause.kind === 'current') seen.kept++;
      else if (got.start > t.start) seen.movedLater++;
      else if (got.start < t.start) seen.movedEarlier++;
    }
    if (differs) seen.compressDiffers++;
  }
  ctx.diagnostic(`gap coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.kept > 1000 && seen.movedLater > 1000 && seen.movedEarlier > 200 && seen.compressDiffers > 500, JSON.stringify(seen));
});

test('oracle: a split task schedules as one leaf spanning its segments, which keep their offsets', (ctx) => {
  const seed = 20261124;
  const random = rng(seed);
  const seen = { graphs: 0, split: 0, linkedInto: 0, linkedFrom: 0, critical: 0, constrained: 0, conflicts: 0, preserve: 0, backward: 0 };
  for (let g = 0; g < 2000; g++) {
    const backward = random() < 0.35;
    const gaps = random() < 0.6 ? 'preserve' : 'compress';
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: Math.floor(random() * 12),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward,
      strict: random() < 0.3,
      starts: random() < 0.7,
      gaps,
      split: true,
      datedSummaries: true,
    });
    const { result, want } = compare(input, `seed ${seed} graph ${g}`);
    const s = structure(input);
    const split = new Set(s.tasks.filter((t) => t.kind === 'task' && t.segments).map((t) => t.id));
    seen.graphs++;
    seen.backward += backward ? 1 : 0;
    seen.preserve += gaps === 'preserve' ? 1 : 0;
    seen.split += split.size;
    seen.linkedInto += s.pairs.filter((p) => split.has(p.b)).length;
    seen.linkedFrom += s.pairs.filter((p) => split.has(p.a)).length;
    seen.critical += [...split].filter((id) => result.tasks.get(id)!.critical).length;
    seen.constrained += [...split].filter((id) => s.byId.get(id)!.constraint).length;
    seen.conflicts += [...want.violations.keys()].filter((id) => split.has(id)).length;
  }
  ctx.diagnostic(`split coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.split > 1500 && seen.linkedInto > 1000 && seen.linkedFrom > 1000 && seen.critical > 300 && seen.constrained > 500 && seen.conflicts > 50, JSON.stringify(seen));
});

/** Links carrying each lag unit, for the coverage counts. */
function lagUnits(s: ReturnType<typeof structure>) {
  const of = (unit: string) => s.links.filter((l) => l.lagUnit === unit && l.lag);
  const percent = of('percent');
  return { elapsed: of('elapsed').length, percent: percent.length, summaryPercent: percent.filter((l) => s.isHub(l.source)).length };
}

test('oracle: elapsed and percent lags match the reference, planning forward and backward', (ctx) => {
  const seed = 20261223;
  const random = rng(seed);
  const seen = { graphs: 0, backward: 0, elapsed: 0, percent: 0, summaryPercent: 0, conflicts: 0 };
  for (let g = 0; g < 4000; g++) {
    const backward = random() < 0.35;
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: 1 + Math.floor(random() * 11),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward,
      strict: random() < 0.3,
      starts: random() < 0.5,
      gaps: random() < 0.5 ? 'preserve' : 'compress',
      split: random() < 0.4,
      datedSummaries: true,
      units: true,
      hubPercent: true,
    });
    const { want } = compare(input, `seed ${seed} graph ${g}`);
    const units = lagUnits(structure(input));
    seen.graphs++;
    seen.backward += backward ? 1 : 0;
    seen.elapsed += units.elapsed;
    seen.percent += units.percent;
    seen.summaryPercent += units.summaryPercent;
    seen.conflicts += want.violations.size;
  }
  ctx.diagnostic(`lag unit coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.elapsed > 5000 && seen.percent > 4000 && seen.summaryPercent > 150 && seen.backward > 1000 && seen.conflicts > 500, JSON.stringify(seen));
});

test('oracle: a summary source takes the percent of the span the first forward pass gives it, with ALAP children moving after', (ctx) => {
  const seed = 20261226;
  const random = rng(seed);
  const seen = { graphs: 0, elapsed: 0, percent: 0, summaryPercent: 0, conflicts: 0 };
  for (let g = 0; g < 3000; g++) {
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: 9,
      calendars: random() < 0.6,
      constraints: true,
      summaries: true,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      strict: random() < 0.3,
      starts: random() < 0.5,
      gaps: random() < 0.5 ? 'preserve' : 'compress',
      split: random() < 0.4,
      datedSummaries: true,
      units: true,
      alap: true,
      hubPercent: true,
    });
    const { want } = compare(input, `seed ${seed} graph ${g}`);
    const units = lagUnits(structure(input));
    seen.graphs++;
    seen.elapsed += units.elapsed;
    seen.percent += units.percent;
    seen.summaryPercent += units.summaryPercent;
    seen.conflicts += want.violations.size;
  }
  ctx.diagnostic(`summary percent coverage: ${JSON.stringify(seen)}`);
  assert.ok(seen.summaryPercent > 400 && seen.percent > 6000 && seen.elapsed > 7000, JSON.stringify(seen));
});

test('oracle: actual dates and a status date match the reference, planning forward and backward', (ctx) => {
  const seed = 20261228;
  const random = rng(seed);
  const seen = { graphs: 0, backward: 0, statused: 0, override: 0, finished: 0, held: 0, counted: 0, conflicts: 0, outOfOrder: 0, pushed: 0, parts: 0, nanSlack: 0 };
  for (let g = 0; g < 4000; g++) {
    const backward = random() < 0.35;
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: 1 + Math.floor(random() * 11),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.5,
      fixed: random() < 0.2,
      unscheduled: random() < 0.2,
      backward,
      strict: random() < 0.3,
      starts: random() < 0.5,
      gaps: random() < 0.6 ? 'preserve' : 'compress',
      split: random() < 0.3,
      datedSummaries: true,
      units: random() < 0.5,
      actuals: true,
      statusDate: true,
    });
    const { result, want } = compare(input, `seed ${seed} graph ${g}`);
    const s = structure(input);
    seen.graphs++;
    seen.backward += backward ? 1 : 0;
    seen.statused += input.statusDate === undefined ? 0 : 1;
    seen.override += input.outOfSequence === 'override' ? 1 : 0;
    seen.conflicts += want.violations.size;
    seen.outOfOrder += result.conflicts.filter((c) => c.by.kind === 'actual' && c.violated.kind === 'link').length;
    seen.pushed += [...result.tasks.values()].filter((t) => t.cause.kind === 'statusDate').length;
    for (const t of s.tasks) {
      const a = t.kind === 'task' ? t.actual : undefined;
      if (!a) continue;
      seen[a.end !== undefined || a.remaining === 0 ? 'finished' : a.remaining === undefined ? 'held' : 'counted']++;
      const got = result.tasks.get(t.id)!;
      // A task holds its actual start whatever the links say, and a finished one its actual end.
      assert.equal(got.start, a.start, `seed ${seed} graph ${g} ${t.id} holds its actual start`);
      if (a.end !== undefined) assert.equal(got.end, Math.max(a.start, a.end), `seed ${seed} graph ${g} ${t.id} holds its actual end`);
      if (Number.isNaN(got.totalSlack)) seen.nanSlack++;
      seen.parts += got.segments ? 1 : 0;
    }
  }
  ctx.diagnostic(`actual coverage: ${JSON.stringify(seen)}`);
  assert.ok(
    seen.finished > 2000 && seen.held > 1000 && seen.counted > 2000 && seen.statused > 2000 && seen.override > 1000 && seen.backward > 1000 && seen.conflicts > 2000 && seen.outOfOrder > 500 && seen.pushed > 500 && seen.parts > 500 && seen.nanSlack > 2000,
    JSON.stringify(seen),
  );
});

test('oracle: a clock-time length is the same real minutes wherever it lands, and matches the reference', (ctx) => {
  const seed = 20261225;
  const random = rng(seed);
  const seen = { graphs: 0, backward: 0, elapsed: 0, spans: 0, offWork: 0, split: 0, constrained: 0, linkedInto: 0, percentOut: 0, conflicts: 0 };
  for (let g = 0; g < 4000; g++) {
    const backward = random() < 0.35;
    const { input } = randomProject(random, {
      tasks: [2, 9],
      links: 1 + Math.floor(random() * 11),
      calendars: random() < 0.6,
      constraints: random() < 0.7,
      summaries: random() < 0.6,
      fixed: random() < 0.3,
      unscheduled: random() < 0.2,
      backward,
      strict: random() < 0.3,
      starts: random() < 0.5,
      gaps: random() < 0.5 ? 'preserve' : 'compress',
      split: random() < 0.4,
      datedSummaries: true,
      units: true,
      hubPercent: true,
      elapsed: true,
    });
    const { result, want } = compare(input, `seed ${seed} graph ${g}`);
    const s = structure(input);
    seen.graphs++;
    seen.backward += backward ? 1 : 0;
    seen.conflicts += want.violations.size;
    for (const t of s.tasks) {
      if (!isElapsed(t)) continue;
      seen.elapsed++;
      seen.split += t.kind === 'task' && t.segments ? 1 : 0;
      seen.constrained += t.constraint ? 1 : 0;
      seen.linkedInto += s.pairs.filter((p) => p.b === t.id).length;
      seen.percentOut += s.links.filter((l) => l.source === t.id && l.lagUnit === 'percent' && l.lag).length;
      const got = result.tasks.get(t.id)!;
      const length = t.kind === 'task' ? t.duration : undefined;
      // The point of the feature: a length in clock minutes spans exactly that many real minutes, weekend or not.
      if (length !== undefined && length > 0) {
        assert.equal(got.end - got.start, length, `seed ${seed} graph ${g} ${t.id} spans its clock length`);
        seen.spans++;
      }
      if (!office.isWorking(got.start) || !office.isWorking(asMinute(got.end - 1))) seen.offWork++;
    }
  }
  ctx.diagnostic(`elapsed coverage: ${JSON.stringify(seen)}`);
  assert.ok(
    seen.elapsed > 4000 && seen.spans > 2000 && seen.offWork > 1000 && seen.split > 400 && seen.constrained > 1000 && seen.linkedInto > 2000 && seen.percentOut > 200 && seen.backward > 1000 && seen.conflicts > 500,
    JSON.stringify(seen),
  );
});
