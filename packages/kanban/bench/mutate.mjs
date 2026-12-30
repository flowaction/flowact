// Mutation check for the board tests: applies one deliberate bug at a time to src/board.ts, runs
// test/board.test.ts, and reports which tests caught it. Restores the file afterwards.
//   node packages/kanban/bench/mutate.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));
const file = `${dir}src/board.ts`;
const orig = readFileSync(file, 'utf8');
const mutations = [
  ['ignore block policy', "limit?.policy === 'block') return", 'false) return'],
  ['reverse multi-card order', 'place(id, keys[i] as string)', 'place(id, keys[moved.length - 1 - i] as string)'],
  ['count incoming cards wrong', 'if (from !== at) cellIn++;', 'if (from === at) cellIn++;'],
  ['trust out-of-order neighbor ranks', '(left.rank as string) < (right.rank as string)', 'true'],
  ['never re-key long keys', 'k.length <= MAX_KEY_LENGTH', 'true'],
  ['drop unknown column values', 'if (!known.has(v)) extra.add(v);', ''],
  ['apply stale plans', '(plan.version !== null && plan.version !== store.version) ||', ''],
];
let missed = 0;
try {
  for (const [name, from, to] of mutations) {
    if (!orig.includes(from)) throw new Error(`mutation target missing: ${from}`);
    writeFileSync(file, orig.replace(from, to));
    const r = spawnSync(process.execPath, ['--test', 'test/board.test.ts'], { cwd: dir, encoding: 'utf8' });
    const caught = r.status !== 0;
    if (!caught) missed++;
    const failed = new Set(r.stdout.split('\n').filter((l) => l.startsWith('✖ ') && !l.startsWith('✖ failing')).map((l) => l.slice(2).replace(/ \([\d.]+ms\)$/, '')));
    console.log(`${caught ? 'caught' : 'MISSED'}  ${name}${caught ? `: ${[...failed].join('; ')}` : ''}`);
  }
} finally {
  writeFileSync(file, orig);
}
process.exitCode = missed ? 1 : 0;
