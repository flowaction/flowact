// Mutation check for the oracle tests: applies each mutant to a source file, runs that file's tests,
// and restores the file. Every mutant must make a test fail. An argument keeps the mutants whose file, test file or
// source text contains it.
//   node bench/mutate.mjs [filter]
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const dir = new URL('..', import.meta.url).pathname;

const mutants = [
  ['src/edit.ts', 'test/edit.test.ts', 'rest = { count: end.count - before }', 'rest = { count: end.count - before + 1 }'],
  ['src/edit.ts', 'test/edit.test.ts', 'u.at + DAY - SECOND + delta', 'u.at + DAY - SECOND'],
  ['src/edit.ts', 'test/edit.test.ts', ': u.at + delta;', ': u.at;'],
  ['src/edit.ts', 'test/edit.test.ts', "return [...removeExceptions(s, -Infinity), { op: 'update'", "return [{ op: 'update'"],
  ['src/edit.ts', 'test/edit.test.ts', 's.exdate.filter((x) => x >= from).map((x) => (x + delta) as WallTime)', 's.exdate.filter((x) => x >= from)'],
  ['src/edit.ts', 'test/edit.test.ts', '(at - SECOND) as WallTime', 'at as WallTime'],
  ['src/edit.ts', 'test/edit.test.ts', 'filter(([, at]) => at === inst.start)', 'filter(() => false)'],
  ['src/edit.ts', 'test/edit.test.ts', "removeExceptions(s, inst.start), cut(", "cut("],
  ['src/edit.ts', 'test/edit.test.ts', 'return sameSequence(original,', 'return true || sameSequence(original,'],
  ['src/edit.ts', 'test/edit.test.ts', 'WEEKDAYS.indexOf(d) + days', 'WEEKDAYS.indexOf(d)'],
  ['src/edit.ts', 'test/edit.test.ts', 'moveSigned(e.nth, days / 7, 53)', 'e.nth'],
  ['src/edit.ts', 'test/edit.test.ts', 'r.byMonthDay.map((v) => moveSigned(v, days, 31))', 'r.byMonthDay'],
  ['src/edit.ts', 'test/edit.test.ts', 'sortedUnique(times.map((t) => Math.floor(t / HOUR)))', 'r.byHour'],
  ['src/edit.ts', 'test/edit.test.ts', '(calendar ? CYCLE : WEEK)', 'WEEK'],
  ['src/edit.ts', 'test/edit.test.ts', 'const CYCLE = 146_097 * DAY;', 'const CYCLE = 18_262 * DAY;'],
  ['src/edit.ts', 'test/edit.test.ts', 'Math.floor(from / DAY) === Math.floor((from + delta) / DAY) && ', ''],
  ['src/edit.ts', 'test/edit.test.ts', '&& !r.byHour && !r.byMinute', ''],
  ['src/edit.ts', 'test/edit.test.ts', 'const to = utcUntil ? Infinity :', 'const to ='],
  ['src/edit.ts', 'test/edit.test.ts', 's.rdate.map((x) => (x + delta) as WallTime)', 's.rdate'],
  ['src/edit.ts', 'test/edit.test.ts', "repeat?.rrule === null ? [] : ", ''],
  ['src/edit.ts', 'test/edit.test.ts', '...(rdate.length > 0 && { rdate }),', ''],
  ['src/edit.ts', 'test/edit.test.ts', 'const repeats = !!rule || rdate.length > 0;', 'const repeats = !!rule;'],
  ['src/edit.ts', 'test/edit.test.ts', 'if (!text && !rdate.length) return undefined;', 'if (!text) return undefined;'],
  ['src/edit.ts', 'test/edit.test.ts', "if (!whole && s.rdate.length) return { refused: 'rdate' };", "if (s.rdate.length) return { refused: 'rdate' };"],
  ['src/edit.ts', 'test/edit.test.ts', "if (!whole && s.rdate.length) return { refused: 'rdate' };", ''],
  ['src/edit.ts', 'test/edit.test.ts', "  if (s.rdate.length) return { refused: 'rdate' };\n  return [...removeExceptions(s, inst.start)", '  return [...removeExceptions(s, inst.start)'],
  ['src/edit.ts', '../../apps/demo/test/icalendar.test.mjs', 'source.fields.instanceEnd?.(record, start, s.zone) ?? ', ''],
  ['src/edit.ts', '../../apps/demo/test/icalendar.test.mjs', 't.end - t.start === end - inst.start ? undefined : seriesLength(t, s.original)', 'seriesLength(t, s.original)'],
  ['src/edit.ts', 'test/edit.test.ts', 'instanceEnd(source, s, start, s.times.write(s.record, { start }, writer))', 'instanceEnd(source, s, start)'],
  ['src/events.ts', 'test/events.test.ts', '      if (skip?.has(s)) continue;\n', ''],
  ['src/events.ts', 'test/events.test.ts', 'from: (window.from - reach - pad) as WallTime', 'from: (window.from - pad) as WallTime'],
  ['src/events.ts', 'test/edit.test.ts', 'for (const x of rdate ?? []) reach = Math.max(reach, (own(x) ?? x) - x);', ''],
  ['src/events.ts', '../../apps/demo/test/icalendar.test.mjs', 'const e = own(s);', 'const e = undefined;'],
  ['src/events.ts', 'test/edit.test.ts', 'if (text || (!rid && f.rdate?.(r, own)?.length))', 'if (text)'],
  ['src/events.ts', 'test/edit.test.ts', '...(rdate && { rdate }) };', '};'],
  ['src/times.ts', 'test/times.test.ts', 'const endWall = x && readBound(x, inclusive);', 'const endWall = x && x.wall;'],
  ['src/times.ts', 'test/times.test.ts', 'const inclusive = f.endInclusive !== false;', 'const inclusive = true;'],
  ['src/times.ts', 'test/times.test.ts', 'writeBound(e?.from, s, false, start.dateOnly)', 'writeBound(undefined, s, false, start.dateOnly)'],
  ['src/times.ts', 'test/times.test.ts', 'writeBound(now, x, inclusive, end.dateOnly)', 'writeBound(now, x, false, end.dateOnly)'],
  ['src/times.ts', 'test/times.test.ts', 'const allDay = isField(start) ? (s ?? x)?.dateOnly === true :', 'const allDay = false ? (s ?? x)?.dateOnly === true :'],
  ['src/times.ts', 'test/times.test.ts', "Object.values(others).some((v) => v !== undefined) ?", 'true ?'],
  ['src/editor.ts', 'test/editor.test.ts', "f.endInclusive === false ?", 'false ?'],
  ['src/editor.ts', 'test/editor.test.ts', 'end: readBound(end, true)', 'end: end.wall'],
  ['src/editor.ts', 'test/editor.test.ts', ': changedValue(entered.end, was.end);', ': entered.end;'],
  ['src/editor.ts', 'test/editor.test.ts', 'const end = start ? entered.end :', 'const end ='],
  ['src/times.ts', 'test/times.test.ts', 'const now = out === r ? e?.to : (end.read(out, zone) ?? undefined);', 'const now = e?.to;'],
  ['src/view.ts', '../../apps/demo/test/scheduler-time-editor.test.mjs', 'repeat ? SCOPES.slice(1) : SCOPES', 'SCOPES'],
  ['src/view.ts', '../../apps/demo/test/scheduler-time-editor.test.mjs', 'return all.length > 1 ? mergeCalendars(all) : all[0];', 'return undefined;'],
  ['src/editor.ts', '../../apps/demo/test/scheduler-time-editor.test.mjs', "floating: typeof t === 'function' || isFloating(t, record) ? ('date-time' as const) : undefined,", 'floating: undefined,'],
  ['src/edit.ts', 'test/edit.test.ts', 'const next: Series<R> = repeat ?', 'const next: Series<R> = false ?'],
  ['src/edit.ts', 'test/edit.test.ts', 'cut(source, writer, s, inst.start, given)', 'cut(source, writer, s, inst.start)'],
  ['src/edit.ts', 'test/edit.test.ts', ': !repeats && { rrule: null })', ': false)'],
  ['src/edit.ts', 'test/edit.test.ts', "if (repeat && scope === 'this') throw", 'if (false) throw'],
  ['src/layout.ts', 'test/layout.test.ts', 'clusterEnd = Math.max(clusterEnd, p.visualEnd);', 'clusterEnd = p.visualEnd;'],
  ['src/layout.ts', 'test/layout.test.ts', 'colEnd.findIndex((end) => end <= p.start)', 'colEnd.findIndex((end) => end < p.start)'],
  ['src/layout.ts', 'test/layout.test.ts', 'visualEnd: Math.max(end, start + min)', 'visualEnd: end'],
  ['src/layout.ts', 'test/layout.test.ts', 'laneEnd.findIndex((end) => end < s.first)', 'laneEnd.findIndex((end) => end <= s.first)'],
  ['src/layout.ts', 'test/layout.test.ts', 'Math.max(first, Math.ceil(o.end / DAY) - 1)', 'Math.max(first, Math.floor(o.end / DAY))'],
  ['src/layout.ts', 'test/layout.test.ts', 'if (s.lane >= maxLanes)', 'if (s.lane > maxLanes)'],
  ['src/layout.ts', 'test/layout.test.ts', 'else if (item.column < max - 1)', 'else if (item.column < max)'],
  ['src/layout.ts', 'test/layout.test.ts', 'end = Math.max(end, visualEnd);', 'end = Math.max(end, item.end);'],
  ['src/layout.ts', 'test/layout.test.ts', 'if (n <= max) out.push', 'if (n < max) out.push'],
  ['src/layout.ts', 'test/layout.test.ts', 'const isTimed = (o: Occurrence) => !o.allDay && o.end - o.start < DAY;', 'const isTimed = (o: Occurrence) => !o.allDay;'],
  ['src/nav.ts', 'test/nav.test.ts', 'Math.min(f.day, length)', 'f.day'],
  ['src/nav.ts', 'test/nav.test.ts', '(last - from) / DAY + 7', '(last - from) / DAY'],
  ...[
    ['left:${(item.column * 100) / item.columns}%', 'left:0%'],
    ['line ? 1 : shownIn(first + s.day * DAY, s.span)', '1'],
    ['s.day <= d && d < s.day + s.span', 's.day === d'],
    ['start = Math.floor(at / snap) * snap;', 'start = at;'],
    ['const result = ops(scope);', "const result = ops(scope === 'following' ? 'all' : scope);"],
    ['store.transact((d) => applyPatch(d, ops));\n      announce(done);', 'for (const op of ops) store.transact((d) => applyPatch(d, [op]));\n      announce(done);'],
    ["else if (g.surface === 'time') by(dir * step);", "else if (g.surface === 'time') by(2 * dir * step);"],
    ["e.key === 'Escape' && (gesture.kind", "e.key === 'Esc' && (gesture.kind"],
    ['(options.scrollHour ?? 7) * hh', '0'],
    ['start = midnight(target.occ.start) / MINUTE;', 'start = target.occ.start / MINUTE;'],
    ['Math.floor(width / (minEventWidth + 2))', 'Math.floor(width / minEventWidth)'],
    [': { start: at, end: anchor + min }', ': { start: anchor, end: anchor + min }'],
    ['if (n.key !== here.key && (', 'if (('],
    ['nav.sort((x, y) => x.pos - y.pos);', ''],
    ['if (x !== t) x.tabIndex = -1;', ''],
    ["    b.tabIndex = -1;\n    const shown = el('span');", "    const shown = el('span');"],
    ['Math.floor((here.pos * 60) / snap) * snap * MINUTE', '0'],
    ["if (!g.occ) create(r.start, r.end, g.surface === 'days', g.lane?.to);\n          else if", 'if'],
    ['        else pickUp(o, timeline ? laneSurface(o) : surface, row);\n', ''],
    ['anchor.isConnected ? anchor : drawnAs(keyOf(o))', 'anchor'],
    ['    gesture = kept;\n    const occ = heldOcc(kept);', '    const occ = heldOcc(kept);'],
    ['|| same || moved || q(', '|| q('],
    ['if ((occ && !drawn) || rowsMoved) cancelGesture(true);', 'if (rowsMoved) cancelGesture(true);'],
    ['(start < range.from && start < g.start) || (start >= range.to && start > g.start)', 'false'],
    ['if ((width !== undefined && fitIn(width) !== fit) ||', 'if (false ||'],
  ].map(([from, to]) => ['src/view.ts', '../../apps/demo/test/scheduler.test.mjs', from, to]),
  ...[
    ["res?.records.subscribe?.(() => (isTimeline(view) || view === 'units') && render())", 'res?.records.subscribe?.(() => undefined)'],
    ['if ((occ && !drawn) || rowsMoved) cancelGesture(true);', 'if (occ && !drawn) cancelGesture(true);'],
  ].map(([from, to]) => ['src/view.ts', '../../apps/demo/test/scheduler-resources.test.mjs', from, to]),
];

const only = process.argv[2];
const chosen = mutants.filter(([file, testFile, from]) => !only || [file, testFile, from].some((x) => x.includes(only)));
const failed = /^\s*not ok /m;
// The first failing test decides; the rest of a browser test file would take minutes. The process group goes with it,
// so its Chrome and server do too.
const passes = (testFile) =>
  new Promise((resolve) => {
    const run = spawn(process.execPath, ['--test', '--test-reporter=tap', testFile], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    run.stdout.on('data', (chunk) => {
      out += chunk;
      if (!run.killed && failed.test(out)) run.killed = process.kill(-run.pid, 'SIGKILL');
    });
    run.on('close', (code) => resolve(code === 0 && !failed.test(out)));
  });
// Checked before any run, so a stale or ambiguous anchor stops the bench at once rather than partway.
for (const [file, , from] of chosen) {
  const count = readFileSync(dir + file, 'utf8').split(from).length - 1;
  if (count !== 1) throw new Error(`mutant source found ${count} times in ${file}, needs exactly 1: ${from}`);
}
// A test file that already fails would count every mutant against it as killed.
for (const testFile of new Set(chosen.map(([, t]) => t))) {
  if (!(await passes(testFile))) throw new Error(`${testFile} fails without a mutant`);
}
let survived = 0;
for (const [file, testFile, from, to] of chosen) {
  const path = dir + file;
  const original = readFileSync(path, 'utf8');
  writeFileSync(path, original.replace(from, to));
  try {
    const killed = !(await passes(testFile));
    if (!killed) survived++;
    console.log(`${killed ? 'killed  ' : 'SURVIVED'} ${file} by ${testFile}: ${from}`);
  } finally {
    writeFileSync(path, original);
  }
}
console.log(`${chosen.length - survived}/${chosen.length} killed`);
process.exitCode = survived ? 1 : 0;
