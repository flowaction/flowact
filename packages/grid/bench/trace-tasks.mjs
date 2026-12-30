// Summarizes a Chrome trace written by scroll.mjs --trace: the renderer main thread's tasks over
// `--min` ms (default 30), each with its time in script, style recalc, layout, pre-paint, paint,
// layerize, and commit, plus the totals over every task in the trace. Times are throttled (4x) wall time.
// Usage: node packages/grid/bench/trace-tasks.mjs [--min 30] trace.json ...
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const at = args.indexOf('--min');
const min = at < 0 ? 30 : Number(args.splice(at, 2)[1]);
const KINDS = {
  FunctionCall: 'script', EventDispatch: 'script', TimerFire: 'script', FireAnimationFrame: 'script', V8Execute: 'script',
  UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', PaintImage: 'paint',
  Layerize: 'layerize', Commit: 'commit', HitTest: 'hittest', UpdateLayer: 'layer',
};

for (const file of args) {
  const events = JSON.parse(readFileSync(file, 'utf8')).traceEvents;
  const main = events.find((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && events.some((x) => x.pid === e.pid && x.tid === e.tid && x.name === 'FunctionCall'));
  const own = events.filter((e) => e.pid === main.pid && e.tid === main.tid && e.ph === 'X').sort((a, b) => a.ts - b.ts);
  const tasks = own.filter((e) => e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask');
  const total = {};
  const rows = [];
  for (const t of tasks) {
    const end = t.ts + t.dur;
    const by = {};
    // Outermost event of each kind only, so nested ones are not counted twice.
    const open = {};
    for (const e of own) {
      if (e.ts < t.ts || e.ts >= end || e === t) continue;
      const k = KINDS[e.name];
      if (!k) continue;
      if (open[k] !== undefined && e.ts < open[k]) continue;
      open[k] = e.ts + (e.dur ?? 0);
      by[k] = (by[k] ?? 0) + (e.dur ?? 0) / 1000;
    }
    for (const [k, v] of Object.entries(by)) total[k] = (total[k] ?? 0) + v;
    if (t.dur / 1000 >= min) rows.push({ at: ((t.ts - tasks[0].ts) / 1000).toFixed(0), ms: +(t.dur / 1000).toFixed(1), ...Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +v.toFixed(1)])) });
  }
  console.log(`${file}: ${tasks.length} tasks, ${rows.length} over ${min} ms`);
  for (const r of rows) console.log(JSON.stringify(r));
  console.log('totals', JSON.stringify(Object.fromEntries(Object.entries(total).map(([k, v]) => [k, +v.toFixed(0)]))));
}
