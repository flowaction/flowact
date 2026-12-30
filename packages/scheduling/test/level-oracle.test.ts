import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import {
  autoSchedule,
  minuteFromCivil,
  WorkCalendar,
  type Assignment,
  type AutoScheduleOptions,
  type Constraint,
  type LevelRequest,
  type LinkType,
  type Predecessor,
  type Segment,
  type TaskFieldMap,
} from '@flowact/scheduling';
import { int, office, pick, rng, type Minute } from './projects.ts';

interface Rec {
  readonly id: string;
  readonly kind?: 'task' | 'milestone' | 'summary';
  readonly parent?: string;
  readonly start?: number;
  readonly end?: number;
  readonly duration?: number;
  readonly constraint?: Constraint;
  readonly preds?: readonly Predecessor[];
  readonly team?: readonly Assignment[];
  readonly segments?: readonly Segment[];
  readonly rank?: number;
}
interface Person {
  readonly id: string;
  readonly capacity: number;
  readonly calendar: string | undefined;
}

const D = 480;
const at = (day: number, hour = 8) => (minuteFromCivil({ year: 2026, month: 11, day: 2, hour }) + day * 1440) as Minute;
const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', constraint: 'constraint', predecessors: 'preds', assignments: 'team', segments: 'segments' };
const mornings = new WorkCalendar({ week: [[], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], []] });

/**
 * A project of `n` tasks. Tasks follow summaries chained one after another and links only run from a lower summary
 * rank and an earlier task, so no project has a cycle. Some load as stored (not scheduled), some through a transaction.
 */
function project(seed: number, n: number) {
  const random = rng(seed);
  const team: Person[] = Array.from({ length: int(random, 2, Math.max(2, Math.min(40, n >> 5))) }, (_, i) => ({
    id: `p${i}`,
    capacity: pick(random, [1, 1, 1, 2, 0.5]),
    calendar: random() < 0.2 ? 'mornings' : undefined,
  }));
  const summaries = random() < 0.6 ? int(random, 1, Math.max(1, n >> 6)) : 0;
  const records: Rec[] = Array.from({ length: summaries }, (_, s) => ({ id: `s${s}`, kind: 'summary', ...(s > 0 && { preds: [{ source: `s${s - 1}` }] }) }));
  const rank: number[] = [];
  for (let i = 0; i < n; i++) {
    const level = summaries > 0 ? int(random, 0, summaries - 1) : 0;
    rank.push(level);
    const parent = summaries > 0 && random() < 0.7 ? `s${level}` : undefined;
    const day = int(random, -2, 13);
    const length = int(random, 1, 8) * (D / 4);
    const team_ = [...new Set(Array.from({ length: int(random, 0, 2) }, () => pick(random, team).id))].map((resource) => ({ resource, ...(random() < 0.3 && { units: pick(random, [0.5, 1.5, 0.3]) }) }));
    const j = i > 0 && random() < 0.35 ? int(random, Math.max(0, i - 40), i - 1) : -1;
    const preds: Predecessor[] | undefined =
      j >= 0 && rank[j]! <= level
        ? [{ source: `t${j}`, ...(random() < 0.2 && { type: pick<LinkType>(random, ['SS', 'FF', 'SF']) }), ...(random() < 0.25 && { lag: int(random, -1, 3) * (D / 2) }) }]
        : undefined;
    const c = random();
    const constraint: Constraint | undefined =
      c < 0.7 ? undefined : c < 0.75 ? { type: pick(random, ['ASAP', 'ALAP'] as const) } : { type: pick(random, ['SNET', 'FNET', 'MSO', 'SNLT', 'FNLT', 'MFO'] as const), date: at(day + int(random, 0, 12), 8) };
    const r: Rec = {
      id: `t${i}`,
      ...(parent && { parent }),
      ...(constraint && { constraint }),
      ...(preds && { preds }),
      team: team_,
      ...(random() < 0.5 && { rank: int(random, 0, 2) }),
    };
    const shape = random();
    if (shape < 0.02) records.push({ ...r, duration: length });
    else if (shape < 0.06) records.push({ ...r, kind: 'milestone', start: at(day), end: at(day) });
    else if (shape < 0.09) records.push({ ...r, start: at(day), end: at(day + 2, 17), segments: [{ start: at(day), end: at(day, 17) }, { start: at(day + 2), end: at(day + 2, 17) }] });
    else records.push({ ...r, start: office.next(at(day)), end: office.add(office.next(at(day)), length), duration: length });
  }
  const cell = pick(random, [1, 1, 1, 7]);
  const periods = Array.from({ length: Math.ceil(int(random, 10, 60) / cell) }, (_, i) => ({ start: at(i * cell, 0), end: at((i + 1) * cell, 0) }));
  const options: Partial<AutoScheduleOptions<Person>> = random() < 0.3 ? { onConflict: 'accept' } : {};
  const request: LevelRequest<Rec> = {
    periods,
    ...(random() < 0.7 && { priority: (x: Rec) => x.rank }),
    ...(random() < 0.3 && { resources: team.filter(() => random() < 0.5).map((p) => p.id) }),
  };
  return { records, team, options, request, scheduled: random() < 0.5 };
}

function open(p: ReturnType<typeof project>) {
  const make = (records: readonly Rec[]) => {
    const store = createStore<Rec>({ getId: (r) => r.id, records });
    const resources = { records: createStore<Person>({ getId: (x) => x.id, records: p.team }), capacity: (x: Person) => x.capacity, calendar: (x: Person) => x.calendar };
    const auto = autoSchedule(store, fields, { project: { start: at(0) }, calendar: office, calendars: new Map([['mornings', mornings]]), resources, zone: 'UTC', ...p.options });
    return { store, auto };
  };
  if (!p.scheduled) return make(p.records);
  const s = make([]);
  try {
    s.store.transact((d) => p.records.forEach((r) => d.add(r)));
    return s;
  } catch {
    return make(p.records);
  }
}

/** What `planLevel` and `level` return, in their order, as text. */
function outcome(p: ReturnType<typeof project>) {
  const plan = open(p).auto.planLevel(p.request);
  const result = open(p).auto.level(p.request);
  return JSON.stringify({
    plan: plan.ok ? { tasks: [...plan.tasks].map(([id, s]) => [id, s.start, s.end]), unresolved: plan.unresolved } : plan.refusal,
    level: result.ok ? { moved: result.moved, unresolved: result.unresolved } : result.refusal,
  });
}
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);

// Outcomes of the earlier planner (develop e2047d4), which scanned every ready task to pick the next one, plus the
// later rule that lists a task pushed out of the range as unresolved: dates and `moved` as before; 19 of the 82
// projects list 121 more unresolved tasks (2,743 to 2,864). Milestones now show the end of the work at their position,
// which moves 10 of the 80 plans: only milestone dates and the summary spans over them, with `moved` and `unresolved`
// unchanged.
const small = [
  '30eca907f05b', 'dd458a3ac17b', 'f7658b892c23', '85b711f2cb09', '3bf6631b342f', '7b6f0a9c36a7', '018d661f6d19', '65405b726f58',
  '8e99a7e921ce', '761988d932af', '97e7a3f15215', 'a1afac710e31', '25b753538222', '81502502bce8', '2630be34a93c', 'e0d17e645ab5',
  '82ee93cd18d9', '2fe0ffba69c8', '81f567ab204e', 'e5b1446f990b', 'ee04cc9f5857', '564cc01cc484', '9e41a0f16f51', 'a0c0d94a4c65',
  'd11c758e1491', '850652f7c172', '9c63631a78e5', '6c4c8641f983', 'ea1d0b3232e4', 'a756a1ab5132', '582aaa6b1dc7', '00cb5d5b3e9c',
  'bd2eb1904dc3', '15e07e8cf568', '49ce9783afbf', 'e5b1446f990b', 'f7f06dfe5bf5', 'bd236fc4c172', '45d7491f446a', 'a738efa7caca',
  '6a38ba78151b', '77d44c102ea4', 'dd0fbb389797', '9a0dd38ded0a', 'd5d2024e19ba', '65405b726f58', '65405b726f58', '5003e11ec431',
  'dd95173aedd3', '0b3d7c132a88', 'e1317cd7bc92', 'e6a983252120', 'd3e811282015', 'a5be4befb4bf', 'b99c44b9c589', '38192bdb436c',
  '15213473a49a', '2db0923e93f6', 'c81030cc16aa', 'c1ded2c5b42c', '2cbfb51e928f', 'd1484389e31a', 'fc4d7af7dd71', 'dda922a2db8b',
  '0058749dd6dd', 'c9c1ed15c34d', '62ee559f7c73', '6f5b9dc29685', '80eeacfef7af', '784022a3c0e6', '0d86abe26a1b', '8e5a792991fc',
  '9535b12838bc', '14284c16a772', 'ef2e40640bc2', '18ce62f1f2e8', 'bebf11764cda', 'a84fcda0f8fa', '0230c1f2b0c7', 'dc619db054fb',
];
const large: Record<number, string> = { 2000: 'b8fa56910445', 3000: 'cec7bec65630' };

test('oracle: leveling places, pushes and leaves unresolved what the earlier planner did, plus the out-of-range rule', () => {
  const got = Array.from({ length: 80 }, (_, i) => digest(outcome(project(20261126 + i, int(rng(i), 5, 200)))));
  assert.deepEqual(got, small);
});

for (const n of [2000, 3000]) {
  test(`oracle: the same on a ${n}-task project`, () => {
    assert.equal(digest(outcome(project(n, n))), large[n]);
  });
}
