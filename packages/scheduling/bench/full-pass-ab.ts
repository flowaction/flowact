// schedule() full pass of this checkout against other checkouts of the scheduling sources, on the project of
// preview.ts (10,000 tasks, 1,000 summaries, 15,000 links, 5x8 calendar with 100 holidays). All sides run in one
// process. Each round, every side in rotated order first previews, commits and undoes the edits of main-ab.ts
// through its own autoSchedule, as a Gantt does between critical path runs, then runs the full pass once ("after edits"); then the
// sides alternate for `reps` more runs each ("steady"). Prints the median and range of the per-round values, with and
// without the critical path, and checks every side gives the same result.
//   git archive <commit> src | tar -x -C packages/scheduling/bench/.ab/<name>   (inside the package, so imports resolve)
// Times are main-thread CPU time, or wall time with --wall.
//   node packages/scheduling/bench/full-pass-ab.ts [rounds] [reps] [--wall] <name>=<src dir> ...
import assert from 'node:assert/strict';
import { cpus, loadavg } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createStore } from '@flowact/data';
import { asMinute, autoSchedule, schedule, WorkCalendar, type DayHours, type Predecessor } from '@flowact/scheduling';
import { type Rec } from '../test/reference.ts';
import { int, rng } from '../test/rng.ts';

const args = process.argv.slice(2);
const [rounds = 9, reps = 5] = args.filter((a) => /^\d+$/.test(a)).map(Number);
type Side = { name: string; schedule: typeof schedule; autoSchedule: typeof autoSchedule; Calendar: typeof WorkCalendar };
const sides: Side[] = [{ name: 'this', schedule, autoSchedule, Calendar: WorkCalendar }];
for (const o of args.filter((a) => a.includes('='))) {
  const [name, dir] = o.split('=') as [string, string];
  const load = (file: string) => import(pathToFileURL(resolve(dir, file)).href);
  sides.push({ name, schedule: (await load('schedule.ts')).schedule, autoSchedule: (await load('auto-schedule.ts')).autoSchedule, Calendar: (await load('calendar.ts')).WorkCalendar });
}

const DAY = 1440;
const random = rng(35);
const nineToFive: DayHours = [[540, 1020]];
const start = asMinute(Date.UTC(2026, 0, 5, 9) / 60000);
const holidays = new Map<number, DayHours>();
while (holidays.size < 100) holidays.set(Math.floor(start / DAY) + int(random, 0, 1500), []);
const spec = { week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []] as DayHours[], exceptions: holidays };
const preds = new Map<string, Predecessor[]>();
const types = ['FS', 'FS', 'FS', 'SS', 'FF', 'SF'] as const;
for (let k = 0; k < 15000; k++) {
  const a = int(random, 0, 8998);
  const b = Math.min(8999, a + int(random, 1, 30));
  preds.set(`t${b}`, [...(preds.get(`t${b}`) ?? []), { source: `t${a}`, type: types[int(random, 0, 5)]!, lag: random() < 0.7 ? 0 : int(random, -240, 960) }]);
}
const records: Rec[] = [];
for (let p = 0; p < 1000; p++) {
  records.push({ id: `s${p}`, kind: 'summary', ...(p % 7 === 1 && { preds: [{ source: `s${p - 1}` }] }) });
  for (let k = 0; k < 9; k++) {
    const id = `t${p * 9 + k}`;
    records.push({ id, start, duration: int(random, 1, 10) * 120, parent: `s${p}`, ...(preds.has(id) && { preds: preds.get(id)! }) });
  }
}
const fields = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds' } as const;
const tasks = records.map((r) => (r.kind === 'summary' ? { id: r.id, kind: 'summary' as const } : { id: r.id, kind: 'task' as const, duration: r.duration!, parent: r.parent! }));
const links = records.flatMap((r) => (r.preds ?? []).map((p, i) => ({ id: `${r.id}:${i}`, source: p.source, target: r.id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag }) })));
const state = sides.map((s) => {
  const calendar = new s.Calendar(spec);
  const store = createStore<Rec>({ getId: (r) => r.id });
  const auto = s.autoSchedule(store, fields, { project: { start }, calendar: new s.Calendar(spec) });
  store.transact((d) => records.forEach((r) => d.add(r)));
  return { store, auto, input: { project: { start }, tasks, links, calendar } };
});

const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;
// Main-thread CPU time by default: on a loaded machine, wall time also counts the time the thread waited for a core.
const wall = args.includes('--wall');
const cpu = () => {
  const u = process.threadCpuUsage();
  return (u.user + u.system) / 1000;
};
const clock = wall ? () => performance.now() : cpu;
const run = (i: number, criticalPath: boolean) => {
  const t0 = clock();
  const out = sides[i]!.schedule({ ...state[i]!.input, criticalPath });
  const ms = clock() - t0;
  assert.ok(out.ok && out.tasks.size === tasks.length);
  return ms;
};
const cpm = schedule({ ...state[0]!.input, criticalPath: true });
assert.ok(cpm.ok);
const critical = [...cpm.tasks].map(([id, t]) => [String(id), t] as const).filter(([id, t]) => t.critical && id.startsWith('t')).map(([id]) => id);
// The edits of main-ab.ts: a drag of a random task, a drag of a random critical task, and t0 five years later.
const edit = (i: number) => {
  const { store, auto } = state[i]!;
  for (const [id, by] of [[`t${int(random, 0, 8999)}`, 2 * DAY], [critical[int(random, 0, critical.length - 1)]!, 2 * DAY], ['t0', 5 * 365 * DAY]] as const) {
    const write = (d: { get(id: string): Rec | undefined; update(id: string, patch: Partial<Rec>): void }) => d.update(id, { start: d.get(id)!.start! + by });
    assert.ok(auto.preview(write).ok);
    if (id === 't0') continue;
    store.transact(write);
    store.undo();
  }
};
for (const [i, s] of sides.entries()) for (const criticalPath of [false, true]) assert.deepEqual(s.schedule({ ...state[i]!.input, criticalPath }), schedule({ ...state[0]!.input, criticalPath }), `${s.name} gives the same result`);
const after = sides.map(() => [[], []] as number[][]);
const steady = sides.map(() => [[], []] as number[][]);
for (let r = 0; r < rounds; r++) {
  for (const [c, criticalPath] of [false, true].entries()) {
    const order = sides.map((_, k) => (k + r) % sides.length);
    for (const i of order) {
      edit(i);
      after[i]![c]!.push(run(i, criticalPath));
    }
    const times = sides.map(() => [] as number[]);
    for (let k = 0; k < reps; k++) for (const i of order) times[i]!.push(run(i, criticalPath));
    sides.forEach((_, i) => steady[i]![c]!.push(median(times[i]!)));
  }
}
console.log(`load average ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cores; ${rounds} rounds, ${reps} steady runs per side per round; ${wall ? 'wall' : 'main-thread CPU'} time`);
console.log('| side | full pass after edits, ms | full pass steady, ms | with critical path after edits, ms | with critical path steady, ms |');
console.log('|---|---|---|---|---|');
const cell = (xs: number[]) => `${median(xs).toFixed(2)} (${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)})`;
sides.forEach((s, i) => console.log(`| ${s.name} | ${cell(after[i]![0]!)} | ${cell(steady[i]![0]!)} | ${cell(after[i]![1]!)} | ${cell(steady[i]![1]!)} |`));
