// Mutation check of test/chain-budget.test.mjs. A 5 ms busy loop in the plan step that preview and commit share must
// fail both attempts of the gate; a preview that drops a moved task must fail at once with no second attempt; the
// unmutated code must pass. It edits src/auto-schedule.ts and restores it after.
//   node packages/scheduling/bench/chain-budget.mutation.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const pkg = new URL('..', import.meta.url).pathname;
const file = new URL('../src/auto-schedule.ts', import.meta.url);
const original = readFileSync(file, 'utf8');
const PLAN = 'const p = plan(get, changes);';
const TASKS = 'const tasks = new Map([...touched].map(';
const mutations = {
  none: (src) => src,
  busy: (src) => src.replace(PLAN, `const end = performance.now() + 5; while (performance.now() < end); ${PLAN}`),
  wrong: (src) => src.replace(TASKS, 'const tasks = new Map([...touched].slice(1).map('),
};

function run(name) {
  const src = mutations[name](original);
  assert.ok(name === 'none' || src !== original, `${name}: the mutation no longer applies to auto-schedule.ts`);
  writeFileSync(file, src);
  try {
    const r = spawnSync('node', ['--test', '--test-reporter=spec', 'test/chain-budget.test.mjs'], { cwd: pkg, encoding: 'utf8', timeout: 300_000 });
    const out = r.stdout + r.stderr;
    const lines = out.split('\n').filter((l) => /attempt|median|moves every task/.test(l)).map((l) => l.trim());
    console.log(`${name}: exit ${r.status}\n  ${lines.join('\n  ')}`);
    return { status: r.status, retried: out.includes('attempt 2 after waiting'), out };
  } finally {
    writeFileSync(file, original);
  }
}

const none = run('none');
assert.equal(none.status, 0, none.out);
const busy = run('busy');
assert.notEqual(busy.status, 0, 'a 5 ms plan step fails the gate');
assert.match(busy.out, /attempt 2 failed/, 'a slow recalculation is retried and fails again');
const wrong = run('wrong');
assert.notEqual(wrong.status, 0, 'a preview missing a task fails the gate');
assert.equal(wrong.retried, false, 'a wrong result fails at once, with no retry');
console.log('PASS chain budget mutations: busy fails both attempts, wrong fails at once, unmutated passes');
