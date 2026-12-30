// Applies one mutation at a time to the engine and autoSchedule, runs the scheduling tests, and expects each to fail.
// The schedule mutations break a rule; the reach mutations drop one kind of reader from what an edit marks dirty,
// which only the incremental oracle can see, since a full pass marks every task; the auto mutations break how
// autoSchedule keeps its schedule in step with the store; the split mutations break how a split task is read or placed.
// Usage: node bench/mutations.mjs [name filter]   (from packages/scheduling). The sources are restored after every run.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const files = {
  schedule: new URL('../src/schedule.ts', import.meta.url),
  auto: new URL('../src/auto-schedule.ts', import.meta.url),
  segments: new URL('../src/segments.ts', import.meta.url),
  times: new URL('../src/times.ts', import.meta.url),
};
const originals = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, readFileSync(f, 'utf8')]));
const auto = [
  ['auto: an edit rewrites records it does not move', 'ordered(m.engine, byId.keys(), touched)', 'store.ids()'],
  ['auto: a structural edit rewrites records it does not move', 'old ? ids.filter((id) => byId.has(id) || moved(id)) : ids', 'ids'],
  ['auto: a commit whose patches undo the edit leaves the plan in the schedule', 'if (!planned && !watches(c)) continue;', 'if (!watches(c)) continue;'],
  ['auto: a commit does not bring the schedule to the patched records', 'else advance(p.engine, tx.changes, true);', 'else model = { ...model!, version: store.version };'],
  ['auto: undo and loads are not applied to the schedule', '    model.engine.begin();\n    advance(model.engine, tx.changes, false);', '    model = { ...model, version: store.version };'],
  ['auto: a predecessor edit does not relink', '      if (relinked(c)) links.set(c.id, linksOf(c.id, c.after!, store.has));', ''],
  ['auto: a preview keeps its edit', '      discard(p);\n      return { ok: true, tasks };', '      return { ok: true, tasks };'],
  ['auto: a conflict the store had is kept however much it grows', 'f.amount > (before.get(task)?.amount ?? 0)', '!before.has(task)'],
  ['auto: a conflict that stays the same size is refused', 'f.amount > (before.get(task)?.amount ?? 0)', 'f.amount >= (before.get(task)?.amount ?? 0)'],
];
const mutations = [
  ['start-side upper bound ignores non-working instants', "snap === S && !c.isWorking(t as Minute) ? 1 : 0", '0'],
  ['end-side lower bound ignores the snap', 'snap === E && locatePosition(c, p) !== t ? 1 : 0', '0'],
  ['start snap lands one minute late', 'asMinute(locatePosition(c, r + 1) - 1)', 'locatePosition(c, r + 1)'],
  ['lag sign flipped in the forward bound', '+ g.lag[l]! - (g.toEnd[l] ? g.dur[v]! : 0);', '- g.lag[l]! - (g.toEnd[l] ? g.dur[v]! : 0);'],
  ['lag measured on the source calendar', 'const b = posOf(c, g.fromEnd[l]', 'const b = posOf(g.cal[u]!, g.fromEnd[l]'],
  ['links from a summary use its earliest child start', 'srcStart = Math.max(srcStart, this.srcStart[ch]!);', 'srcStart = Math.max(srcStart, this.start[ch]!);'],
  ['summary target links not inherited', 'for (let a = g.parent[v]!; a >= 0; a = g.parent[a]!) all.push(...g.own[a]!);', ''],
  ['zero-duration upper bounds read the start snap', 'atEnd || d === 0 ? maxPos', 'atEnd ? maxPos'],
  ['zero-duration lower bounds read the end snap', 'atEnd && d > 0 ? minPos', 'atEnd ? minPos'],
  ['milestones snap like task ends', 'g.sk[i] = d > 0 ? S : milestoneSnap;', 'g.sk[i] = S;'],
  ['ALAP tasks not moved', 'if (fw ? q >= first.q[i]! : q <= first.q[i]!) last.set(g, i, q, boundCause);', 'if (!fw && q <= first.q[i]!) last.set(g, i, q, boundCause);'],
  ['a conflict the constraint loses has no size', '[far, cause, span(g, i, bound, opposite)]', '[far, cause, 1]'],
  ['a conflict the constraint wins has no size', '[cause, far, span(g, i, bound, opposite)]', '[cause, far, 1]'],
  ['conflict sized in work minutes of the task calendar', 'Math.abs(instant(g.cal[i]!, g.sk[i]!, a) - instant(g.cal[i]!, g.sk[i]!, b))', 'Math.abs(a - b)'],
  ['strict mode keeps the links', 'p.set(g, i, wins ? opposite : bound, wins ? far : cause);', 'p.set(g, i, bound, cause);'],
  ['fixed tasks scheduled normally', 'const f = g.fixed[i] ?? null;', 'const f = null as number | null;'],
  ['free slack not capped by total slack', 'free[u] = Math.min(upper(g, early, u, cpmFinish) - early.q[u]!, total[u]!);', 'free[u] = upper(g, early, u, cpmFinish) - early.q[u]!;'],
  ['late dates ignore the finish anchor', 'if (a < best) (best = a), (cause = PROJECT);', ''],
  ['inherited summary limits ignored', 'if (p.limS[a]! < Infinity)', 'if (false)'],
  ['critical links need not drive', 'if (binding) criticalLinks.add', 'if (binding || true) criticalLinks.add'],
  ['cycle links out of order', 'frames.slice(1).map((f) => f.via)].reverse();', 'frames.slice(1).map((f) => f.via)];'],
  ['preserve ignores the constraint on the far side', 'else if (!breaks(opposite, k)) p.set(g, i, opposite, far);', ''],
  ['preserve keeps a start the bound has passed', 'if (k === undefined || !breaks(k, bound))', 'if (k === undefined)'],
  ['kept start snaps backward', 'g.keep[i] = g.sk[i] === S ? minPos(cal, S, t.start)', 'g.keep[i] = g.sk[i] === S ? maxPos(cal, S, t.start)'],
  ['default is compress', "this.preserve = input.gaps !== 'compress';", "this.preserve = input.gaps === 'preserve';"],
  ['MFO snaps to the start', 'MFO: (c, d, t) => [posOf(c, t) - d, posOf(c, t) - d],', 'MFO: (c, _d, t) => [posOf(c, t), posOf(c, t)],'],
  ['reach: summary not rolled up again', '      if (a >= 0) dirty[a] = 1;\n', ''],
  ['reach: link successors not placed again', '      for (const l of g.outgoing[i]!) for (const v of g.targets[l]!) dirty[v] = 1;\n', ''],
  ['reach: summary limits not passed to children', '      for (const c of g.children[i]!) dirty[c] = 1;\n', ''],
  ['reach: link predecessors not placed again', '      for (const l of g.incoming[i]!) dirty[g.src[l]!] = 1;\n    }\n', '    }\n'],
  ['reach: the last pass skips tasks the first pass moved', '      d2[i] = 1;\n      if (f & (fw', '      if (f & (fw'],
  ['reach: a new derived anchor does not move ALAP or ASAP tasks', 'for (const i of s.leaves) if (this.mover(i)) d2[i] = 1;', ''],
  ['reach: summaries of moved tasks not rolled up in the last pass', 'if (f & MOVED && g.parent[i]! >= 0) d3[g.parent[i]!] = 1;', ''],
  ['reach: an edited task does not mark its predecessors', '    for (const l of g.incoming[i]!) backward[g.src[l]!] = 1;\n', ''],
  ['reach: a new link does not mark its source', '      fresh.push(k);\n      backward[u] = 1;\n', '      fresh.push(k);\n'],
  ['reach: a removed link does not mark its source', '      swap(g.outgoing, u, g.outgoing[u]!.filter((x) => x !== l));\n      backward[u] = 1;\n', '      swap(g.outgoing, u, g.outgoing[u]!.filter((x) => x !== l));\n'],
  ['reach: new links keep the old order', '    if (!this.reorder()) return;\n    }\n', '    }\n'],
  ['reach: a task on the far side of its constraint keeps its cause', ' || (first.cause[i] === cause && q === far)', ''],
  ['reach: a new kept start never moves a task', 'return g.keep[i] !== q ||', 'return false ||'],
  ['reach: new fields other than the kept start never move a task', 'if (now.some((v, k) => v !== was[k])) return true;', ''],
  ['touched: a recompile reports every task as moved', 'if (old && this.log && !old.cycles && !wasAll) this.movedSince(old);', ''],
  ['touched: a task whose link source start changed counts as moved', 'if (f & MOVED && this.log && this.shifted(last, i)) this.moved.add(i);', 'if (f & MOVED && this.log) this.moved.add(i);'],
  ['actual: links into a task with actual dates still bind it', 'if (!g.linked[v]) return best;', ''],
  ['actual: a finished task does not hold its actual end', 'this.end[i] = g.ae[i] ?? Math.max(this.end[i]!, as);', 'this.end[i] = Math.max(this.end[i]!, as);'],
  ['actual: the work left ignores the status date', 'g.from[i] = Math.max(base, now);', 'g.from[i] = base;'],
  ['actual: a task that has not started may go before the status date', 'if (status !== undefined) g.from[i] = earliest(cal, d, false, status);', ''],
  ['actual: the work left is as long as the whole task', 'd = g.dur[i] = span;', ''],
  ['actual: the project anchor reaches a task with actual dates', 'if (a > best && g.as[v] === null) (best = a), (cause = PROJECT);', 'if (a > best) (best = a), (cause = PROJECT);'],
  ['actual: a finished task keeps its slack', 'if (g.ae[u] !== null) total[u] = free[u] = Infinity;', ''],
  ['actual: a link broken by what happened is not reported', 'if (l >= 0) found = [l, ACTUAL, this.late];', ''],
  ['actual: a started task is limited by the links off its start', 'if (started && !g.fromEnd[l]) continue;', ''],
  ['actual: compress leaves the work left where the plan put it', 'const base = at + (preserve || status === undefined ? offset : 0);', 'const base = at + offset;'],
  ['actual: a percent lag reads the length left, not the duration column', 'percentOf(live[s]!, graph.col[s]!, percent)', 'percentOf(live[s]!, dur[s]!, percent)'],
  ['rollback misses a placement', 'for (let k = log.placements.length - 1; k >= 0; k--) {', 'for (let k = log.placements.length - 1; k >= 1; k--) {'],
];
const split = [
  ['segments', 'split: a gap counts as work in the duration', 'segments.reduce((sum, s) => sum + s.duration, 0)', 'cal.workBetween(start, kept.at(-1)!.end)'],
  ['segments', 'split: every gap closes', 'cal.workBetween(last.end, s.start) <= 0', 'cal.workBetween(last.end, s.start) <= Infinity'],
  ['segments', 'split: a gap without work stays a gap', 'cal.workBetween(last.end, s.start) <= 0', 'cal.workBetween(last.end, s.start) < 0'],
  ['segments', 'split: a segment without work is kept', 'if (cal.workBetween(s.start, s.end) <= 0) continue;', 'if (cal.workBetween(s.start, s.end) < 0) continue;'],
  ['segments', 'split: a merged segment keeps the earlier end', 'asMinute(Math.max(last.end, s.end))', 'last.end'],
  ['segments', 'split: segment ends snap like starts', 'end: cal.add(start, s.offset + s.duration)', 'end: cal.next(cal.add(start, s.offset + s.duration))'],
  ['segments', 'split: segments placed without their offsets', 'start: cal.next(cal.add(start, s.offset))', 'start: cal.next(start)'],
  ['schedule', 'split: the span leaves out the gaps', '    end = offset + duration;\n  }\n  return end;', '    end = offset + duration;\n  }\n  return t.segments.reduce((sum, s) => sum + s.duration, 0);'],
  ['schedule', 'split: segments placed from the first pass', 'placeSegments(this.s.g.cal[i]!, asMinute(this.s.last.start[i]!)', 'placeSegments(this.s.g.cal[i]!, asMinute(this.s.first.start[i]!)'],
  ['schedule', 'split: touching segments pass the input check', 'if (offset <= end) throw bad', 'if (offset < end) throw bad'],
  ['schedule', 'split: an edit that keeps the span keeps the old offsets', 'live[i] = t;', 'if (durationOf(t) !== g.dur[i]) live[i] = t;'],
  ['segments', 'split: a merged segment ends at the front element', 'if (s.end > last.end) from[k] = { start: from[k]!.start, end: i };', ''],
  ['times', 'split: a segment write fills empty fields', "// Segments hold the task's dates, so a segment write fills no empty field.\n      const valued = (v: unknown) => w === undefined || v !== undefined;", 'const valued = (v: unknown) => true;'],
  ['times', 'split: an unchanged element is written anew', 'if (s !== undefined && s === e && !start && !end) return', 'if (false) return'],
  ['times', 'split: an unreadable element is dropped on write', '(g.values[k] ? (placed.get(k) ?? []) : [k])', '(g.values[k] ? (placed.get(k) ?? []) : [])'],
  ['times', 'split: a merged end keeps the front element end', '?? (e === s ? undefined : was)', ''],
  ['times', 'split: a milestone reads its segments', "kindOf(r) === 'task' ? workSegments(cal, tidy.kept) : undefined", 'workSegments(cal, tidy.kept)'],
  ['auto', 'split: an edited task is written only when it moves', 'ordered(m.engine, byId.keys(), touched)', 'ordered(m.engine, [], touched)'],
  ['auto', 'split: a split task is written as one segment', 'segments: { segments: placed ?? [dates] }', 'segments: { segments: [dates] }'],
  ['segments', 'split: a moved segment jumps over its neighbor', 'clamp(cal.workBetween(o, start), lo, hi - work)', 'clamp(cal.workBetween(o, start), lo, Infinity)'],
  ['segments', 'split: a join is not the inverse of a split', '...shiftSegments(cal, list.slice(gap + 1), -work)], indexes(list));', '...shiftSegments(cal, list.slice(gap + 1, gap + 2), -work), ...list.slice(gap + 2)], indexes(list));'],
  ['segments', 'split: a split pushes the rear piece alone', '...shiftSegments(cal, list.slice(i + 1), gap)];', '...list.slice(i + 1)];'],
  ['auto', 'split: a start cell edit reverts to the segments', 'return after && after !== c.after ? { ...c, after } : c;', 'return c;'],
  ['auto', 'split: an end cell at the last segment start is accepted', 'if (work !== undefined && work <= 0) return null;', 'if (work !== undefined && work < 0) return null;'],
  ['auto', 'split: a calendar that merges the segments drops a start cell edit', 'times.segmentsChanged(c.before!, c.after!)', '((w) => w!.kept.length !== span.kept.length || w!.kept.some((s, i) => s.start !== span.kept[i]!.start || s.end !== span.kept[i]!.end))(times.segments(c.before!))'],
  ['auto', 'split: a cell edit with new segments is translated', 'times.segmentsChanged(c.before!, c.after!)', 'false'],
  ['auto', 'actual: a date edit off the actual dates commits', 'if (off.length > 0) return { kind: \'actual\', tasks: store.ids().filter((id) => off.includes(id)) };', ''],
  ['auto', 'actual: an inverted actual pair is accepted', '(actualInverts(r) && !actualInverts(c.before))', 'false'],
  ['auto', 'actual: a grown end leaves the work left alone', 'const left = leftEdit(edited);', 'const left = undefined;'],
  ['auto', 'actual: a finished task keeps the length it was planned', "if (act?.end !== undefined && !times.segments(r)) return calendarOf(r).workBetween(act.start, act.end) || times.duration(r);", ''],
  ['auto', 'actual: a started task is moved by leveling', 'started: (r) => times.actual(r) !== undefined,', 'started: () => false,'],
  ['times', 'actual: a date-only actual date is the day boundary', 'return snapped >= from && snapped <= to && cal.workBetween(asMinute(from), asMinute(to)) > 0 ? snapped : v.minute;', 'return v.minute;'],
  ['times', 'actual: no work left is not finished', 'const stop = work === 0 ? (entry(r).segments?.span?.end ?? entry(r).end.minute) : undefined;', 'const stop = undefined;'],
  ['schedule', 'split: segments and a duration together pass the input check', "if ((t as { duration?: unknown }).duration !== undefined) throw bad('takes segments or a duration, not both');", ''],
];
const only = process.argv[2];
const all = [...mutations.map((m) => ['schedule', ...m]), ...auto.map((m) => ['auto', ...m]), ...split].filter(([, name]) => !only || name.includes(only));
const tests = ['test/segments.test.ts', 'test/segment-fields.test.ts', 'test/segment-calendar.test.ts', 'test/times.test.ts', 'test/schedule.test.ts', 'test/schedule-oracle.test.ts', 'test/incremental-oracle.test.ts', 'test/auto-schedule.test.ts', 'test/auto-schedule-oracle.test.ts', 'test/level.test.ts', '../../fixtures/reference/test/contracts.test.ts'];
let survived = 0;
try {
  for (const [key, name, from, to] of all) {
    if (originals[key].split(from).length !== 2) throw new Error(`mutation "${name}" does not match the source exactly once`);
    writeFileSync(files[key], originals[key].replace(from, to));
    const run = spawnSync(process.execPath, ['--test', ...tests], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
    writeFileSync(files[key], originals[key]);
    const killed = run.status !== 0;
    if (!killed) survived++;
    console.log(`${killed ? 'killed  ' : 'SURVIVED'} ${name}`);
  }
} finally {
  for (const [key, f] of Object.entries(files)) writeFileSync(f, originals[key]);
}
console.log(`${all.length - survived}/${all.length} mutations killed`);
process.exitCode = survived === 0 ? 0 : 1;
