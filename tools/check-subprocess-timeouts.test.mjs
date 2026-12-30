import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSubprocessTimeouts, findMissingTimeouts } from './check-subprocess-timeouts.mjs';

const fixture = (name) => fileURLToPath(new URL(`fixtures/subprocess-timeout/${name}`, import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));

// Fixtures sit flat on disk so `node --test "tools/*.test.mjs"` never runs them; the test places them where the scan looks.
// [path in the workspace, fixture, scanned]
const LAYOUT = [
	['packages/a/test/missing.test.mjs', 'missing.mjs', true],
	['packages/a/test/ok.test.ts', 'ok.ts', true],
	['apps/b/test/nested/escaped.test.mjs', 'escaped.mjs', true],
	['tools/probe.mjs', 'probe.mjs', true],
	['tools/nested/probe.mjs', 'probe.mjs', false],
	['packages/a/src/run.mjs', 'out-of-scope.mjs', false],
	['packages/a/test/node_modules/dep/index.mjs', 'out-of-scope.mjs', false],
];

test('reports exactly the in-scope calls marked expect-missing, by file:line', (t) => {
	const root = mkdtempSync(join(tmpdir(), 'subprocess-timeouts-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	for (const [path, name] of LAYOUT) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		cpSync(fixture(name), join(root, path));
	}
	const expected = LAYOUT.filter(([, , scanned]) => scanned).flatMap(([path, name]) =>
		readFileSync(fixture(name), 'utf8')
			.split('\n')
			.flatMap((l, i) => (l.includes('expect-missing') ? [`${path}:${i + 1}`] : [])),
	);
	assert.equal(expected.length, 13);
	const got = checkSubprocessTimeouts(root);
	assert.deepEqual(got.map((e) => e.split(': ')[0]).sort(), expected.sort());
	assert.match(got.find((e) => e.includes('missing.test.mjs:12:')), /`imported` not resolvable/);
	assert.match(got.find((e) => e.includes('missing.test.mjs:21:')), /no `timeout` option/);
});

test('the escape comment is what lets an unbounded call through', () => {
	const src = readFileSync(fixture('escaped.mjs'), 'utf8');
	assert.deepEqual(findMissingTimeouts(src), []);
	const bare = src.replace(/^\/\/ subprocess-timeout:.*\n/m, '');
	assert.deepEqual(findMissingTimeouts(bare).map((m) => [m.line, m.call]), [[3, 'execFileSync']]);
});

test('every subprocess call in this repo is bounded or justified', () => {
	assert.deepEqual(checkSubprocessTimeouts(repo), []);
});
