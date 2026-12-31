// Random plans with second constraints, project keys, and a status date for each project: the incremental engine against
// a fresh one after every edit, each project against the same project alone, and the two measures of critical work.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { schedule, type Constraint, type DatedConstraintType } from '@flowact/scheduling';
import { Engine } from '../src/schedule.ts';
import { asMinute, DAY, int, pick, randomProject, rng, type Input, type Link, type Task } from './projects.ts';

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const KEYS = ['p', 'q', 'r'];

/** `t` with a new second constraint, a new project key, or a new first constraint, any of them possibly none. */
function edited(random: () => number, t: Task, date: () => ReturnType<typeof asMinute>): Task {
  const dated = (): Constraint => ({ type: pick(random, DATED), date: date() });
  const { secondConstraint, projectKey, constraint, ...rest } = t;
  const c = random() < 0.25 ? (random() < 0.4 ? undefined : dated()) : constraint;
  const second = random() < 0.4 ? (random() < 0.2 ? undefined : random() < 0.1 ? { type: 'ALAP' as const } : dated()) : secondConstraint;
  const key = random() < 0.4 ? (random() < 0.3 ? undefined : pick(random, KEYS)) : projectKey;
  return { ...rest, ...(c && { constraint: c }), ...(second && { secondConstraint: second }), ...(key !== undefined && { projectKey: key }) } as Task;
}

test('oracle: the incremental engine keeps up with second constraints, project keys, and their status dates', () => {
  const random = rng(20261231);
  let incremental = 0;
  for (let g = 0; g < 1500; g++) {
    const { input: base } = randomProject(random, { tasks: [2, 12], links: int(random, 0, 14), calendars: random() < 0.5, constraints: true, summaries: random() < 0.7, fixed: random() < 0.2, unscheduled: random() < 0.2, backward: random() < 0.35, strict: random() < 0.3, starts: random() < 0.6, gaps: random() < 0.7 ? 'preserve' : 'compress', actuals: random() < 0.4, statusDate: random() < 0.5, datedSummaries: true });
    const t0 = 'start' in base.project ? base.project.start : base.project.end - 20 * DAY;
    const date = () => asMinute(t0 + int(random, -2 * DAY, 12 * DAY));
    const input: Input = { ...base, critical: random() < 0.5 ? 'longest-path' : { slack: int(random, 0, 480) }, ...(random() < 0.8 && { statusDates: new Map(KEYS.slice(0, 2).map((k) => [k, date()])) }) };
    let tasks = [...base.tasks].map((t) => edited(random, t, date));
    const links = tasks.flatMap((t) => [...base.links].filter((l) => l.target === t.id));
    const engine = new Engine<string, string>({ ...input, tasks, links }, true);
    for (let e = 0; e < 8; e++) {
      const next = new Map(Array.from({ length: int(random, 1, 3) }, () => pick(random, tasks)).map((t) => [t.id, edited(random, t, date)]));
      const before = engine.result(true);
      engine.begin();
      engine.update(next.values());
      if (engine.touched()) incremental++;
      const after = tasks.map((t) => next.get(t.id) ?? t);
      assert.deepEqual(engine.result(true), schedule({ ...input, tasks: after, links }), `graph ${g} edit ${e}`);
      if (random() < 0.3) {
        engine.rollback();
        assert.deepEqual(engine.result(true), before, `graph ${g} edit ${e}: rollback`);
      } else {
        engine.commit();
        tasks = after;
      }
    }
  }
  assert.ok(incremental > 5000, String(incremental));
});

test('oracle: a project among others gets the dates, slack, and critical work it gets alone', () => {
  const random = rng(20261232);
  for (let g = 0; g < 800; g++) {
    const backward = random() < 0.4;
    const critical = random() < 0.5 ? ('longest-path' as const) : { slack: 0 };
    const parts = KEYS.map((key) => {
      const { input } = randomProject(random, { tasks: [1, 6], links: int(random, 0, 7), constraints: true, alap: random() < 0.6, backward, summaries: true, starts: true, actuals: random() < 0.4 });
      const t0 = 'start' in input.project ? input.project.start : input.project.end - 20 * DAY;
      const date = () => asMinute(t0 + int(random, -2 * DAY, 12 * DAY));
      const own = (id: string) => `${key}${id}`;
      const tasks = [...input.tasks].map((t) => ({ ...edited(random, t, date), id: own(t.id), ...(t.parent !== undefined && { parent: own(t.parent) }), projectKey: key }) as Task);
      const links: Link[] = [...input.links].map((l) => ({ ...l, id: own(l.id), source: own(l.source), target: own(l.target) }));
      return { key, t0, input, tasks, links, status: random() < 0.6 ? date() : undefined };
    });
    const project = backward ? { end: asMinute(Math.max(...parts.map((p) => p.t0)) + 20 * DAY) } : { start: asMinute(Math.min(...parts.map((p) => p.t0))) };
    const calendar = parts[0]!.input.calendar;
    const all = schedule({ project, calendar, critical, tasks: parts.flatMap((p) => p.tasks), links: parts.flatMap((p) => p.links), statusDates: new Map(parts.flatMap((p) => (p.status === undefined ? [] : [[p.key, p.status] as const]))) });
    assert.ok(all.ok);
    for (const p of parts) {
      const one = schedule({ project, calendar, critical, tasks: p.tasks, links: p.links, ...(p.status !== undefined && { statusDate: p.status }) });
      assert.ok(one.ok);
      for (const [id, t] of one.tasks) assert.deepEqual(all.tasks.get(id), t, `plan ${g} ${id}`);
      for (const l of p.links) assert.equal(all.criticalLinks.has(l.id), one.criticalLinks.has(l.id), `plan ${g} ${l.id}`);
    }
  }
});

test('oracle: with no late limit and one calendar, the longest path is the work with no slack', () => {
  const random = rng(20261233);
  for (let g = 0; g < 1500; g++) {
    const { input } = randomProject(random, { tasks: [2, 12], links: int(random, 0, 14), summaries: true });
    const start = (input.project as { start: number }).start;
    const tasks = [...input.tasks].map((t) => (random() < 0.3 && t.kind !== 'summary' ? { ...t, constraint: { type: 'SNET', date: asMinute(start + int(random, 0, 6 * DAY)) } } : t) as Task);
    const by = (critical: Input['critical'] & {}) => {
      const r = schedule({ project: { start: asMinute(start) }, calendar: input.calendar, links: input.links, tasks, critical });
      assert.ok(r.ok);
      return [...r.tasks].filter(([id, t]) => t.critical && tasks.find((x) => x.id === id)?.kind !== 'summary').map(([id]) => id);
    };
    assert.deepEqual(by('longest-path'), by({ slack: 0 }), `plan ${g}`);
  }
});
