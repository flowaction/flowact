// Differential of the conflict refusal of this checkout's autoSchedule against another checkout (main), on random
// projects and random single-task edits in `refuse` mode. Every edit runs on both sides; where they disagree, the
// brute-force scheduler of the tests states the rule independently: an edit is refused when some task breaks a bound on
// its start by more work minutes than before. Each disagreement is classed by the edit and by what changed in the
// conflict: whether it grew (by the brute force), and whether the other side's key for it ([task, violated, by] with a
// link known by source, target and type) changed. Any disagreement the rule does not explain is printed as UNEXPLAINED
// and fails the run.
//   git archive origin/main src | tar -x -C packages/scheduling/bench/.ab/main   (inside the package, so imports resolve)
//   node packages/scheduling/bench/refusal-diff.ts [projects] [seed] main=packages/scheduling/bench/.ab/main
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createStore, type Change, type Id } from '@flowact/data';
import { autoSchedule, ScheduleRefusal, type Cause, type Conflict, type DatedConstraintType, type LinkType, type Predecessor, type ScheduleInput, type TaskFieldMap } from '@flowact/scheduling';
import { bruteForce } from '../test/brute-force.ts';
import { DAY, int, pick, randomProject, rng, type Input, type Minute } from '../test/projects.ts';
import { reference, type Rec } from '../test/reference.ts';

const args = process.argv.slice(2);
const [projects = 4000, seed = 1] = args.filter((a) => /^\d+$/.test(a)).map(Number);
const dir = args.find((a) => a.startsWith('main='))?.slice(5);
if (!dir) throw new Error('usage: refusal-diff.ts [projects] [seed] main=<src dir>');
const load = (file: string) => import(pathToFileURL(resolve(dir, file)).href);
const other: { autoSchedule: typeof autoSchedule; schedule: (input: ScheduleInput<Id, string>) => { ok: boolean; conflicts?: readonly Conflict<Id, string>[] } } = {
  autoSchedule: (await load('auto-schedule.ts')).autoSchedule,
  schedule: (await load('schedule.ts')).schedule,
};
const OtherCalendar = (await load('calendar.ts')).WorkCalendar;

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const LINK_TYPES: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];
const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', constraint: 'constraint', predecessors: 'preds' };
const random = rng(seed);
const stats = { projects: 0, edits: 0, bothCommit: 0, bothRefuse: 0, storesDiffer: 0, refusalsDiffer: 0, onlyThisRefuses: 0, onlyOtherRefuses: 0, unexplained: 0 };
const classes = new Map<string, { count: number; example: unknown }>();
const tally = (key: string, example: unknown) => {
  const c = classes.get(key);
  if (c) c.count++;
  else classes.set(key, { count: 1, example });
};

/** What an edit of one task's record did, by field. */
function editKind(before: Rec, patch: Partial<Rec>): string {
  if (patch.preds === undefined) return Object.keys(patch)[0]!;
  const a = before.preds ?? [];
  const b = patch.preds;
  const same = (x: Predecessor, y: Predecessor) => x.source === y.source && (x.type ?? 'FS') === (y.type ?? 'FS') && (x.lag ?? 0) === (y.lag ?? 0);
  if (b.length > a.length) return 'link added';
  if (b.length < a.length) return 'link deleted';
  const i = a.findIndex((x, k) => !same(x, b[k]!));
  if (i < 0) return 'links unchanged';
  const sorted = (l: readonly Predecessor[]) => JSON.stringify(l.map((x) => [x.source, x.type ?? 'FS', x.lag ?? 0]).sort());
  if (sorted(a) === sorted(b)) return 'links reordered';
  if (a[i]!.source !== b[i]!.source) return 'link source changed';
  if ((a[i]!.type ?? 'FS') !== (b[i]!.type ?? 'FS')) return 'link type changed';
  return (b[i]!.lag ?? 0) < (a[i]!.lag ?? 0) ? 'link lag decreased' : 'link lag increased';
}

for (let g = 0; g < projects; g++) {
  const { input } = randomProject(random, { tasks: [3, 10], links: int(random, 2, 14), calendars: false, constraints: random() < 0.7, summaries: false, backward: random() < 0.2, strict: random() < 0.3 });
  const options = { project: input.project, calendar: input.calendar, ...(input.conflicts && { conflicts: input.conflicts }), onConflict: 'refuse' as const };
  const t0 = 'start' in input.project ? input.project.start : input.project.end - 20 * DAY;
  const someDate = () => t0 + int(random, -2 * DAY, 12 * DAY);
  const preds = new Map<string, Predecessor[]>();
  for (const l of input.links) preds.set(l.target, [...(preds.get(l.target) ?? []), { source: l.source, type: l.type, ...(l.lag !== undefined && { lag: l.lag }) }]);
  const records: Rec[] = [...input.tasks].map((t) => {
    const start = someDate();
    const duration = t.kind === 'task' ? t.duration! : 0;
    return { id: t.id, kind: t.kind, ...(t.kind === 'task' && { duration }), ...(t.constraint !== undefined && { constraint: t.constraint }), ...(preds.has(t.id) && { preds: preds.get(t.id)! }), start, end: start + duration + int(random, 0, DAY) };
  });
  const make = (auto: typeof autoSchedule, calendar: unknown) => {
    const store = createStore<Rec>({ getId: (r) => r.id, records: structuredClone(records) });
    return { store, auto: auto(store, fields, { ...options, calendar: calendar as Input['calendar'] }) };
  };
  const mine = make(autoSchedule, input.calendar);
  const theirs = make(other.autoSchedule, new OtherCalendar({ week: input.calendar.week }));
  stats.projects++;
  for (let e = 0; e < 12; e++) {
    const ids = mine.store.ids() as string[];
    if (random() < 0.2) {
      const id = pick(random, ids);
      const start = someDate();
      for (const side of [mine, theirs]) side.store.transact((d) => d.update(id, { start }), { origin: 'load' });
      continue;
    }
    const id = pick(random, ids);
    const r = mine.store.get(id)!;
    const k = random();
    const list = [...(r.preds ?? [])];
    let patch: Partial<Rec>;
    if (k < 0.25) patch = { start: someDate() };
    else if (k < 0.35) patch = r.kind === 'task' ? { duration: int(random, 0, 4) * 120 } : { name: 'x' };
    else if (k < 0.55) patch = { constraint: random() < 0.2 ? undefined : { type: pick(random, DATED), date: someDate() as Minute } };
    else if (k < 0.8) {
      if (list.length === 0 || random() < 0.6) list.splice(int(random, 0, list.length), 0, { source: pick(random, ids), type: pick(random, LINK_TYPES), ...(random() < 0.5 && { lag: int(random, -4, 8) * 60 }) });
      else list.splice(int(random, 0, list.length - 1), 1);
      patch = { preds: list };
    } else if (k < 0.9 && list.length > 0) {
      const i = int(random, 0, list.length - 1);
      list[i] = random() < 0.5 ? { ...list[i]!, type: pick(random, LINK_TYPES) } : { ...list[i]!, lag: int(random, -4, 8) * 60 };
      patch = { preds: list };
    } else if (list.length > 1) patch = { preds: list.reverse() };
    else patch = { name: 'x' };

    const before = structuredClone(ids.map((x) => mine.store.get(x)!));
    const run = (side: typeof mine) => {
      try {
        side.store.transact((d) => d.update(id, patch));
        return { committed: true as const };
      } catch (error) {
        if (error instanceof ScheduleRefusal || (error as ScheduleRefusal).code === 'refused') return { committed: false as const, reason: (error as ScheduleRefusal).refusal };
        throw error;
      }
    };
    const a = run(mine);
    const b = run(theirs);
    stats.edits++;
    if (a.committed && b.committed) {
      stats.bothCommit++;
      if (JSON.stringify(mine.store.ids().map((x) => mine.store.get(x))) !== JSON.stringify(theirs.store.ids().map((x) => theirs.store.get(x)))) stats.storesDiffer++;
      continue;
    }
    if (!a.committed && !b.committed) {
      stats.bothRefuse++;
      if (a.reason.kind !== b.reason.kind) stats.refusalsDiffer++;
      continue;
    }
    if (!a.committed && a.reason.kind !== 'conflict') {
      tally(`UNEXPLAINED: only this side refuses, ${a.reason.kind}`, { before, id, patch, project: input.project, conflicts: input.conflicts });
      stats.unexplained++;
      break;
    }
    if (!b.committed && b.reason.kind !== 'conflict') {
      tally(`UNEXPLAINED: only the other side refuses, ${b.reason.kind}`, { before, id, patch, project: input.project, conflicts: input.conflicts });
      stats.unexplained++;
      break;
    }
    const get0 = (x: Id) => before.find((rec) => rec.id === x);
    const edited = { ...get0(id)!, ...patch };
    const changes: Change<Rec>[] = [{ id, before: get0(id)!, after: edited }];
    const was = reference(fields, options, ids, get0, []);
    const now = reference(fields, options, ids, (x) => (x === id ? edited : get0(x)), changes);
    if (!now.ok) throw new Error('a conflict refusal of an edit that makes a cycle');
    const vBefore = was.ok ? bruteForce(was.input as Input).violations : new Map<string, never>();
    const vAfter = bruteForce(now.input as Input).violations;
    const grown = [...vAfter].filter(([t, v]) => v.early > (vBefore.get(t)?.early ?? 0) || v.late > (vBefore.get(t)?.late ?? 0)).map(([t]) => t);
    const shrunk = [...vAfter].some(([t, v]) => v.early + v.late < (vBefore.get(t)?.early ?? 0) + (vBefore.get(t)?.late ?? 0));
    // The other side's key for a conflict: a link by source, target and type.
    const keysOf = (input: ScheduleInput<Id, string>) => {
      const links = new Map([...input.links].map((l) => [l.id, l]));
      const key = (c: Cause<string>) => (c.kind === 'link' ? JSON.stringify([links.get(c.link)!.source, links.get(c.link)!.target, links.get(c.link)!.type]) : c.kind);
      const out = other.schedule({ ...input, calendar: new OtherCalendar({ week: (input.calendar as Input['calendar']).week }), criticalPath: false });
      return new Map((out.conflicts ?? []).map((c) => [JSON.stringify([c.task, key(c.violated), key(c.by)]), c]));
    };
    const kBefore = was.ok ? keysOf(was.input) : new Map<string, Conflict<Id, string>>();
    const kAfter = keysOf(now.input);
    const edit = editKind(get0(id)!, patch);
    const example = { before, id, patch, project: input.project, conflicts: input.conflicts };
    if (!a.committed) {
      stats.onlyThisRefuses++;
      const refused = a.reason.kind === 'conflict' ? a.reason.conflicts.map((c) => c.task as string) : [];
      const explained = refused.length > 0 && refused.every((t) => grown.includes(t)) && grown.every((t) => refused.includes(t));
      const sameKey = refused.every((t) => [...kAfter.keys()].some((k) => k.startsWith(JSON.stringify([t]).slice(0, -1)) && kBefore.has(k)));
      if (!explained) stats.unexplained++;
      tally(`${explained ? '' : 'UNEXPLAINED: '}only this side refuses: a conflict grew${sameKey ? ' under the same other-side key' : ' and its other-side key changed'}; edit ${edit}`, example);
    } else {
      stats.onlyOtherRefuses++;
      const explained = grown.length === 0;
      const added = [...kAfter].filter(([k]) => !kBefore.has(k)).map(([, c]) => c);
      const why = added
        .map((c) => {
          const was = [...kBefore.values()].find((x) => x.task === c.task);
          if (!was) return 'no conflict before';
          if (was.by.kind !== c.by.kind || was.violated.kind !== c.violated.kind) return `bound kind ${was.violated.kind}/${was.by.kind} to ${c.violated.kind}/${c.by.kind}`;
          return 'another link binds';
        })
        .sort()
        .join(', ');
      if (!explained) stats.unexplained++;
      tally(`${explained ? '' : 'UNEXPLAINED: '}only the other side refuses: no conflict grew (${shrunk ? 'one shrank' : 'same size'}), other-side key changed (${why}); edit ${edit}`, example);
    }
    break;
  }
  mine.auto.dispose();
  theirs.auto.dispose();
}
console.log(JSON.stringify(stats));
for (const [key, c] of [...classes].sort((x, y) => y[1].count - x[1].count)) console.log(`${String(c.count).padStart(6)}  ${key}`);
if (args.includes('--examples')) for (const [key, c] of classes) console.log(`${key}\n  ${JSON.stringify(c.example)}`);
process.exitCode = stats.unexplained === 0 && stats.storesDiffer === 0 && stats.refusalsDiffer === 0 ? 0 : 1;
