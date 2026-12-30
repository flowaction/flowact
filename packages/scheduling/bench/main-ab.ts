// This branch against another checkout of the scheduling sources (main, say) on the project of preview.ts: the full
// pass, and autoSchedule preview, commit and undo of three edits, in steady state (each undo is followed by an untimed
// preview, so neither side pays catch-up work in the next timed call). Both sides run in one process and alternate.
// Each round checks that both sides preview and commit the same dates.
//   git worktree add /tmp/flow-main origin/main
//   node packages/scheduling/bench/main-ab.ts /tmp/flow-main/packages/scheduling/src [rounds]
import assert from 'node:assert/strict';
import { cpus, loadavg } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createStore, type Draft } from '@flowact/data';
import { asMinute, autoSchedule, schedule, WorkCalendar, type DayHours, type Predecessor } from '@flowact/scheduling';
import { type Rec } from '../test/reference.ts';
import { int, rng } from '../test/rng.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: main-ab.ts <scheduling src directory of the other checkout> [rounds]');
const other = (file: string) => import(pathToFileURL(resolve(dir, file)).href);
const { autoSchedule: oldAutoSchedule }: { autoSchedule: typeof autoSchedule } = await other('auto-schedule.ts');
const { WorkCalendar: OldWorkCalendar } = await other('calendar.ts');
const { schedule: oldSchedule } = await other('schedule.ts');

const DAY = 1440;
const rounds = Number(process.argv[3] ?? 15);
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
const sides = {
  old: (() => {
    const store = createStore<Rec>({ getId: (r) => r.id });
    const auto = oldAutoSchedule(store, fields, { project: { start }, calendar: new OldWorkCalendar(spec) });
    store.transact((d) => records.forEach((r) => d.add(r)));
    return { store, auto };
  })(),
  new: (() => {
    const store = createStore<Rec>({ getId: (r) => r.id });
    const auto = autoSchedule(store, fields, { project: { start }, calendar: new WorkCalendar(spec) });
    store.transact((d) => records.forEach((r) => d.add(r)));
    return { store, auto };
  })(),
};
const engineInput = {
  project: { start },
  tasks: records.map((r) => (r.kind === 'summary' ? { id: r.id, kind: 'summary' as const } : { id: r.id, kind: 'task' as const, duration: r.duration!, parent: r.parent! })),
  links: records.flatMap((r) => (r.preds ?? []).map((p, i) => ({ id: `${r.id}:${i}`, source: p.source, target: r.id, type: p.type ?? 'FS', ...(p.lag !== undefined && { lag: p.lag }) }))),
};
const calendars = { old: new OldWorkCalendar(spec), new: new WorkCalendar(spec) };
const schedules = { old: oldSchedule as typeof schedule, new: schedule };
const cpm = schedule({ ...engineInput, calendar: calendars.new });
assert.ok(cpm.ok);
const critical = [...cpm.tasks].filter(([id, t]) => t.critical && String(id).startsWith('t')).map(([id]) => id);

const samples = new Map<string, number[]>();
const moved = new Map<string, number[]>();
const add = (k: string, ms: number, n: number) => {
  samples.set(k, [...(samples.get(k) ?? []), ms]);
  moved.set(k, [...(moved.get(k) ?? []), n]);
};
const time = (run: () => void) => {
  const t0 = performance.now();
  run();
  return performance.now() - t0;
};
const edits = (i: number) => [
  ['drag', `t${int(random, 0, 8999)}`, 2 * DAY],
  ['critical drag', critical[int(random, 0, critical.length - 1)]!, 2 * DAY],
  ['root edit', 't0', 5 * 365 * DAY],
] as const;
for (let i = 0; i < 2; i++) for (const s of Object.values(sides)) s.auto.preview((d) => d.update('t5', { start: d.get('t5')!.start! + DAY }));
for (let i = 0; i < rounds; i++) {
  const order = i % 2 === 0 ? (['old', 'new'] as const) : (['new', 'old'] as const);
  for (const criticalPath of [false, true]) {
    const results: Record<string, unknown> = {};
    for (const side of order) add(`engine full pass${criticalPath ? ' with critical path' : ''}, ${side}`, time(() => (results[side] = schedules[side]({ ...engineInput, calendar: calendars[side], criticalPath }))), 10000);
    assert.deepEqual(results.new, results.old, 'the full pass gives the same result');
  }
  for (const [kind, id, by] of edits(i)) {
    const write = (d: Pick<Draft<Rec>, 'get' | 'update'>) => d.update(id, { start: d.get(id)!.start! + by });
    const got: Record<string, unknown> = {};
    for (const side of order) {
      let p: ReturnType<typeof sides.new.auto.preview> | undefined;
      add(`${kind} preview, ${side}`, time(() => (p = sides[side].auto.preview(write))), p!.ok ? p!.tasks.size : -1);
      got[side] = p;
    }
    assert.deepEqual(got.new, got.old, `${kind} ${id}: new preview equals main`);
    if (kind === 'root edit') continue;
    for (const side of order) {
      const { store } = sides[side];
      let tx: ReturnType<typeof store.transact> = null;
      add(`${kind} commit, ${side}`, time(() => (tx = store.transact(write))), tx!.changes.length);
      got[side] = store.ids().map((x) => store.get(x));
      add(`${kind} undo, ${side}`, time(() => store.undo()), tx!.changes.length);
      sides[side].auto.preview((d) => d.update('t5', { start: d.get('t5')!.start! + DAY }));
    }
    assert.deepEqual(got.new, got.old, `${kind} ${id}: new commit equals main`);
  }
}
const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;
console.log(`load average ${loadavg().map((x) => x.toFixed(1)).join(' ')} on ${cpus().length} cores; ${rounds} rounds, old and new alternating`);
console.log('| measurement | main median ms (range) | branch median ms (range) | tasks moved, median (range) |');
console.log('|---|---|---|---|');
for (const k of [...samples.keys()].filter((k) => k.endsWith(', old'))) {
  const base = k.slice(0, -', old'.length);
  const cell = (xs: number[]) => `${median(xs).toFixed(2)} (${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)})`;
  const ns = moved.get(k)!;
  console.log(`| ${base} | ${cell(samples.get(k)!)} | ${cell(samples.get(`${base}, new`)!)} | ${median(ns)} (${Math.min(...ns)} to ${Math.max(...ns)}) |`);
}
