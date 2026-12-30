// Full pass against incremental rescheduling on 10,000 tasks (1,000 summaries) and 15,000 links, on a 5x8 calendar
// with 100 holidays. Three edits: a drag of a task picked uniformly at random, 2 days later (the usual drag); a drag of
// a random critical task, 2 days later (it moves the finish); and the root edit, t0 moved 5 years later, which moves
// every task its links reach. Every measurement alternates with the others in each round, and each row says how many
// tasks the edit moved. Outside the timed region each round checks that the incremental result equals the full one.
//   node packages/scheduling/bench/preview.ts [rounds]
import assert from 'node:assert/strict';
import { cpus, loadavg } from 'node:os';
import { createStore, type Change, type Draft, type Id } from '@flowact/data';
import { asMinute, autoSchedule, schedule, WorkCalendar, type AutoScheduleOptions, type DayHours, type Minute, type Predecessor, type ScheduleLink, type ScheduleTask, type TaskFieldMap } from '@flowact/scheduling';
import { Engine } from '../src/schedule.ts';
import { reference, type Rec } from '../test/reference.ts';
import { int, rng } from '../test/rng.ts';

const DAY = 1440;
const rounds = Number(process.argv[2] ?? 15);
const random = rng(35);
const nineToFive: DayHours = [[540, 1020]];
const start = asMinute(Date.UTC(2026, 0, 5, 9) / 60000);
const holidays = new Map<number, DayHours>();
while (holidays.size < 100) holidays.set(Math.floor(start / DAY) + int(random, 0, 1500), []);
const calendar = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []], exceptions: holidays });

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

const fields: TaskFieldMap<Rec> = { start: 'start', end: 'end', duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'preds' };
const options: AutoScheduleOptions = { project: { start }, calendar };
const store = createStore<Rec>({ getId: (r) => r.id });
const auto = autoSchedule(store, fields, options);
store.transact((d) => records.forEach((r) => d.add(r)));

const taskOf = (r: Rec): ScheduleTask<Id> => ({ id: r.id, ...(r.parent && { parent: r.parent }), start: r.start! as Minute, end: r.end! as Minute, ...(r.kind === 'summary' ? { kind: 'summary' } : { kind: 'task', duration: r.duration! }) });
const linksOf = (r: Rec): ScheduleLink<Id, string>[] => (r.preds ?? []).map((p, i) => ({ id: `${r.id}:${i}`, source: p.source, target: r.id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag }) }));
const input = { project: { start }, calendar, tasks: store.ids().map((id) => taskOf(store.get(id)!)), links: store.ids().flatMap((id) => linksOf(store.get(id)!)), criticalPath: false };
const engine = new Engine(input, true);

const time = (run: () => void): number => {
  const t0 = performance.now();
  run();
  return performance.now() - t0;
};
const rows = [
  'engine, full pass (dates only)',
  'engine, full pass with critical path',
  'engine, incremental drag',
  'engine, incremental critical drag',
  'engine, incremental root edit',
  'autoSchedule preview of a drag, full replan',
  'autoSchedule preview of a drag, incremental',
  'autoSchedule preview of a critical drag, full replan',
  'autoSchedule preview of a critical drag, incremental',
  'autoSchedule preview of the root edit, full replan',
  'autoSchedule preview of the root edit, incremental',
  'autoSchedule commit of a drag, incremental',
  'autoSchedule commit of a critical drag, incremental',
] as const;
const samples = new Map<string, number[]>(rows.map((r) => [r, []]));
const moved = new Map<string, number[]>(rows.map((r) => [r, []]));
const add = (row: (typeof rows)[number], ms: number, n?: number) => {
  samples.get(row)!.push(ms);
  if (n !== undefined) moved.get(row)!.push(n);
};

const ROOT = 5 * 365 * DAY;
const later = (id: string, by: number) => ({ ...store.get(id)!, start: store.get(id)!.start! + by });
const engineEdit = (id: string, by: number, row: (typeof rows)[number]) => {
  const ms = time(() => {
    engine.begin();
    engine.update([taskOf(later(id, by))]);
  });
  const n = engine.touched()!.size;
  assert.deepEqual(engine.result(false), schedule({ ...input, tasks: input.tasks.map((t) => (t.id === id ? taskOf(later(id, by)) : t)) }), `${row}: incremental equals full`);
  engine.rollback();
  add(row, ms, n);
};
const previews = (id: string, by: number, full: (typeof rows)[number], incremental: (typeof rows)[number]) => {
  const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update(id, { start: d.get(id)!.start! + by });
  const changes: Change<Rec>[] = [{ id, before: store.get(id)!, after: later(id, by) }];
  const get = (x: Id) => (x === id ? changes[0]!.after : store.get(x));
  let plan: ReturnType<typeof reference> | undefined;
  add(full, time(() => (plan = reference(fields, options, store.ids(), get, changes))));
  let got: ReturnType<typeof auto.preview> | undefined;
  add(incremental, time(() => (got = auto.preview(write))));
  assert.ok(plan?.ok && got?.ok, 'both sides schedule the edit');
  assert.deepEqual(got.tasks, new Map([...new Set([id, ...plan.patches.keys()])].map((x) => [x, plan!.ok && plan!.dates.get(x)!])), `${incremental}: preview equals the full replan`);
  moved.get(full)!.push(got.tasks.size);
  moved.get(incremental)!.push(got.tasks.size);
};

const cpm = schedule({ ...input, criticalPath: true });
assert.ok(cpm.ok);
const critical = [...cpm.tasks].filter(([id, t]) => t.critical && store.get(id)!.kind !== 'summary').map(([id]) => id as string);
const commit = (id: string, row: (typeof rows)[number]) => {
  const version = store.version;
  const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update(id, { start: d.get(id)!.start! + 2 * DAY });
  let tx: ReturnType<typeof store.transact> = null;
  add(row, time(() => (tx = store.transact(write))), tx!.changes.length);
  assert.equal(store.version, version + 1, 'the drag committed');
  store.undo();
};

for (let i = 0; i < 3; i++) schedule(input);
for (let i = 0; i < rounds; i++) {
  const id = `t${int(random, 0, 8999)}`;
  const hot = critical[int(random, 0, critical.length - 1)]!;
  add('engine, full pass (dates only)', time(() => assert.ok(schedule(input).ok)));
  add('engine, full pass with critical path', time(() => assert.ok(schedule({ ...input, criticalPath: true }).ok)));
  engineEdit(id, 2 * DAY, 'engine, incremental drag');
  engineEdit(hot, 2 * DAY, 'engine, incremental critical drag');
  engineEdit('t0', ROOT, 'engine, incremental root edit');
  previews(id, 2 * DAY, 'autoSchedule preview of a drag, full replan', 'autoSchedule preview of a drag, incremental');
  previews(hot, 2 * DAY, 'autoSchedule preview of a critical drag, full replan', 'autoSchedule preview of a critical drag, incremental');
  previews('t0', ROOT, 'autoSchedule preview of the root edit, full replan', 'autoSchedule preview of the root edit, incremental');
  commit(id, 'autoSchedule commit of a drag, incremental');
  commit(hot, 'autoSchedule commit of a critical drag, incremental');
}

const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;
console.log(`load average ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cores; ${rounds} rounds, interleaved`);
console.log('| measurement | median ms | range ms | tasks moved, median (range) |');
console.log('|---|---|---|---|');
for (const row of rows) {
  const xs = samples.get(row)!;
  const ns = moved.get(row)!;
  const sorted = [...xs].sort((a, b) => a - b);
  const n = ns.length > 0 ? `${median(ns)} (${Math.min(...ns)} to ${Math.max(...ns)})` : 'all';
  console.log(`| ${row} | ${median(xs).toFixed(2)} | ${sorted[0]!.toFixed(2)} to ${sorted.at(-1)!.toFixed(2)} | ${n} |`);
}
