// Mutation check for the board view: applies one deliberate bug at a time to src/view.ts, runs the
// browser tests in apps/demo/test/kanban.test.mjs, and reports which tests caught it. Restores the file.
//   node packages/kanban/bench/mutate-view.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));
const demo = fileURLToPath(new URL('../../../apps/demo/', import.meta.url));
const file = `${dir}src/view.ts`;
const orig = readFileSync(file, 'utf8');
const mutations = [
  ['give up on the first stale plan', "applied.refusal.reason !== 'stale' || attempt > 0", 'true'],
  ['no focus restore after a store change', 'if (target && doc.activeElement !== target) target.focus', 'if (false) target.focus'],
  ['Shift click acts as a plain click', "e.shiftKey ? 'range' : 'replace'", "'replace'"],
  ['ignore store changes', 'refreshFrame = win.requestAnimationFrame(refresh);', ''],
  ['Escape does not cancel a pointer drag', "if (e.key !== 'Escape') return;", 'return;'],
  ['drag only the pressed card', 'selection.ids.includes(id) ? ordered', 'false ? ordered'],
  ['no board-level culling', 'r.right > left && r.left < right', 'true'],
  ['no announcement on a slot move', 'announce(`${position(d.target, d)}', 'void (`${position(d.target, d)}'],
  ['recreate every cell on a structure change', 'let cv = cellAt.get(lane.id)?.get(col.id);', 'let cv: CellView<R> | undefined;'],
  ['moved cells lose their scroll', 'if (cv.el.isConnected && cv.el.scrollTop !== top) cv.el.scrollTop = top;', ''],
  ['no scroll anchor across a structure change', 'root.scrollLeft += r.left - anchor.x;', ''],
  ['moved elements lose focus', 'if (active instanceof HTMLElement && active !== doc.activeElement', 'if (false'],
  ['setCardHeight keeps the raw scroll offset', 'cv.el.scrollTop = Math.round(top * ratio)', 'cv.el.scrollTop = top'],
  ['selectionChange without a change', 'if (ids.length !== before.ids.length || ids.some((id, i) => id !== before.ids[i]))', 'if (true)'],
  ['pruned selection not reported', 'emitSelection(before.selection);', ''],
  ['focusCard reports its own change', 'focusCard: (id) => focusCard(id, true)', 'focusCard: (id) => focusCard(id)'],
  ['no dragCancel on Escape', "focusCard(from);\n    emit('dragCancel', ended);", 'focusCard(from);'],
  ['no dragCancel when a refresh ends the drag', "if (dropped) emit('dragCancel', dropped);", ''],
  ['no moveRefused', "emit('moveRefused', ", "void ('moveRefused', "],
  ['unsubscribe does nothing', 'return () => void set.delete(fn);', 'return () => {};'],
  ['scrollToCard skips the board scroll', 'else if (cell.right > view.right) root.scrollLeft', 'else if (false) root.scrollLeft'],
];
let missed = 0;
try {
  for (const [name, from, to] of mutations) {
    if (!orig.includes(from)) throw new Error(`mutation target missing: ${from}`);
    writeFileSync(file, orig.replace(from, to));
    const r = spawnSync(process.execPath, ['--test', 'test/kanban.test.mjs'], { cwd: demo, encoding: 'utf8', timeout: 600_000, killSignal: 'SIGKILL' });
    const caught = r.status !== 0;
    if (!caught) missed++;
    const failed = new Set(r.stdout.split('\n').filter((l) => l.startsWith('✖ ') && !l.startsWith('✖ failing')).map((l) => l.slice(2).replace(/ \([\d.]+ms\)$/, '')));
    console.log(`${caught ? 'caught' : 'MISSED'}  ${name}${caught ? `: ${[...failed].join('; ')}` : ''}`);
  }
} finally {
  writeFileSync(file, orig);
}
process.exitCode = missed ? 1 : 0;
