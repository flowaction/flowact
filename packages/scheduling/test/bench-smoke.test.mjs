// Runs every bench script once with its smallest arguments, so a bench broken by a package change fails here instead
// of on the next measurement. The A/B benches compare this checkout's src with itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { promisify } from 'node:util';

const pkg = new URL('..', import.meta.url).pathname;
const BENCHES = {
  'array-kinds.ts': { node: ['--allow-natives-syntax'], args: [] },
  'chain.ts': { args: ['1'] },
  'full-pass-ab.ts': { args: ['1', '1', 'self=src'] },
  'level.ts': { args: ['1', '200'] },
  'main-ab.ts': { args: ['src', '1'] },
  'preview.ts': { args: ['1'] },
  'refusal-diff.ts': { args: ['20', '1', 'main=src'] },
};

test('every bench/*.ts script has a smoke run', () => {
  assert.deepEqual(readdirSync(new URL('../bench', import.meta.url)).filter((f) => f.endsWith('.ts')).sort(), Object.keys(BENCHES).sort());
});

for (const [file, { node = [], args }] of Object.entries(BENCHES)) {
  test(`bench/${file} ${args.join(' ')} runs to the end`, async () => {
    const { stdout } = await promisify(execFile)(process.execPath, [...node, `bench/${file}`, ...args], { cwd: pkg, timeout: 60_000 });
    assert.ok(stdout.trim(), `bench/${file} printed its measurements`);
  });
}
