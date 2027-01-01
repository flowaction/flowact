// What `flowact/ui` and `flowact/dom` promise. An app may import the names of `.`; `./internal` is outside the version
// promise (docs/compatibility.md, Internal entries), so nothing may be in both, and nothing may reach an app from there.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const packages = new URL('../packages/', import.meta.url).pathname;
const read = (file) => readFileSync(packages + file, 'utf8');
const code = (file) => read(file).replace(/^\/\/.*$/gm, '');
const lists = (file, pattern) => [...code(file).matchAll(pattern)].flatMap((m) => m[1].split(',').map((name) => name.trim()).filter(Boolean));

for (const pkg of ['ui', 'dom']) {
	test(`${pkg}: a name is in one entry, and a value an app may import is in the API table of the README`, () => {
		const all = /export (?:type )?\{([^}]*)\}/g;
		for (const entry of ['index', 'internal']) assert.doesNotMatch(code(`${pkg}/src/${entry}.ts`), /export (type )?\*/, `${entry}.ts names what it exports`);
		const inside = new Set(lists(`${pkg}/src/internal.ts`, all));
		assert.deepEqual(lists(`${pkg}/src/index.ts`, all).filter((name) => inside.has(name)), []);
		const api = read(`${pkg}/README.md`).split('\n## API')[1];
		const named = new Set([...api.matchAll(/`(\w+)/g)].map((m) => m[1]));
		const values = lists(`${pkg}/src/index.ts`, /export \{([^}]*)\}/g);
		assert.ok(values.length > 5);
		assert.deepEqual(values.filter((name) => !named.has(name)), []);
	});
}

test('no package exports an internal name again', () => {
	const again = globSync('*/src/**/*.{ts,tsx,svelte}', { cwd: packages }).filter((file) => /export (type )?(\{[^}]*\}|\*) from '@flowact\/\w+\/internal'/.test(read(file)));
	assert.deepEqual(again, []);
});
