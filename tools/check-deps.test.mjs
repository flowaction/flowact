import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkDeps, exportsSubpath, licenseAllowed, split } from './check-deps.mjs';

const allowlistFile = new URL('license-allowlist.txt', import.meta.url).pathname;

const roots = [];
after(() => { for (const root of roots) rmSync(root, { recursive: true, force: true }); });
// Builds a throwaway workspace: { 'path/file': content-or-object }. node_modules is generated here because .gitignore excludes it.
function workspace(files) {
	const root = mkdtempSync(join(tmpdir(), 'check-deps-'));
	roots.push(root);
	for (const [p, c] of Object.entries(files)) {
		mkdirSync(dirname(join(root, p)), { recursive: true });
		writeFileSync(join(root, p), typeof c === 'string' ? c : JSON.stringify(c));
	}
	return { root, run: () => checkDeps(root, { allowlistFile }) };
}
const pkg = (name, license, extra = {}) => ({ name, version: '1.0.0', license, ...extra });

test('license expressions', () => {
	const s = new Set(['MIT', 'Apache-2.0']);
	assert.equal(licenseAllowed('MIT', s), true);
	assert.equal(licenseAllowed('(MIT OR GPL-3.0)', s), true);
	assert.equal(licenseAllowed('MIT AND GPL-3.0', s), false);
	assert.equal(licenseAllowed('UNKNOWN', s), false);
});

test('exports subpaths', () => {
	assert.equal(exportsSubpath({ '.': './src/index.ts' }, './internal'), false);
	assert.equal(exportsSubpath({ '.': './a.js', './hooks/*': './src/hooks/*.ts' }, './hooks/useX'), true);
	assert.equal(exportsSubpath({ import: './a.js' }, '.'), true);
	assert.equal(exportsSubpath(undefined, './x'), false);
});

test('clean workspace passes, including nested transitive deps and an MPL devDependency', () => {
	const { run } = workspace({
		'packages/a/package.json': pkg('@flowact/a', 'MIT', { dependencies: { left: '1.0.0', '@flowact/b': 'workspace:*' }, devDependencies: { axe: '1.0.0' }, exports: { '.': './src/index.ts' }, flowact: { allow: ['@flowact/b'], forbid: ['react', '@emotion/*'] } }),
		'packages/a/src/index.ts': "import { b } from '@flowact/b';\nexport const a = b;\n",
		'packages/b/package.json': pkg('@flowact/b', 'MIT', { exports: { '.': './src/index.ts', './tokens': './src/tokens.ts' }, flowact: { allow: [], forbid: [] } }),
		'packages/b/src/index.ts': "export { t } from '@flowact/b/tokens';\nexport const b = 1;\n",
		'packages/a/node_modules/left/package.json': pkg('left', 'ISC', { dependencies: { pad: '1.0.0' } }),
		'packages/a/node_modules/left/node_modules/pad/package.json': pkg('pad', '(MIT OR Apache-2.0)'),
		'packages/a/node_modules/axe/package.json': pkg('axe', 'MPL-2.0'),
	});
	assert.deepEqual(run().errors, []);
});

test('fails on bad licenses, missing installs, edges, forbidden externals, undeclared packages and deep imports', () => {
	const { root, run } = workspace({
		'packages/a/package.json': pkg('@flowact/a', 'MIT', { dependencies: { gpl: '1.0.0', mpl: '1.0.0', ghost: '1.0.0', '@emotion/react': '1.0.0', '@flowact/b': 'workspace:*' }, peerDependencies: { lgpl: '1.0.0' }, flowact: { allow: [], forbid: ['react', '@emotion/*'] } }),
		'packages/a/node_modules/lgpl/package.json': pkg('lgpl', 'LGPL-3.0'),
		'packages/a/src/index.ts': "import x from '@flowact/b/src/internal';\nexport default x;\n",
		'packages/a/src/Cell.svelte': "<script lang=\"ts\">\n  import y from '@flowact/b/src/cell';\n</script>\n",
		'packages/a/node_modules/gpl/package.json': pkg('gpl', 'GPL-2.0'),
		'packages/a/node_modules/mpl/package.json': pkg('mpl', 'MPL-2.0'),
		'packages/a/node_modules/@emotion/react/package.json': pkg('@emotion/react', 'MIT'),
		'packages/b/package.json': pkg('@flowact/b', 'MIT', { dependencies: { sym: '1.0.0' }, exports: { '.': './src/index.ts' }, flowact: { allow: [], forbid: [] } }),
		'packages/c/package.json': pkg('@flowact/c', 'MIT'),
	});
	// pnpm layout: packages/b/node_modules/sym is a symlink into the store; its own dep is a sibling there.
	const store = join(root, 'node_modules/.pnpm/sym@1.0.0/node_modules');
	mkdirSync(join(store, 'sym'), { recursive: true });
	mkdirSync(join(store, 'agpl'), { recursive: true });
	writeFileSync(join(store, 'sym/package.json'), JSON.stringify(pkg('sym', 'BSD-3-Clause', { dependencies: { agpl: '1.0.0' } })));
	writeFileSync(join(store, 'agpl/package.json'), JSON.stringify(pkg('agpl', 'AGPL-3.0')));
	mkdirSync(join(root, 'packages/b/node_modules'), { recursive: true });
	symlinkSync(join(store, 'sym'), join(root, 'packages/b/node_modules/sym'));
	const errors = run().errors.join('\n');
	assert.match(errors, /packages\/a license: gpl@1\.0\.0 has license GPL-2\.0/);
	assert.match(errors, /packages\/a license: mpl@1\.0\.0 has license MPL-2\.0/);
	assert.match(errors, /packages\/a license: lgpl@1\.0\.0 has license LGPL-3\.0/);
	assert.match(errors, /ghost is not installed/);
	assert.match(errors, /may not depend on @flowact\/b/);
	assert.match(errors, /may not depend on forbidden @emotion\/react/);
	assert.match(errors, /@flowact\/c has no "flowact" field/);
	assert.match(errors, /imports @flowact\/b\/src\/internal, which @flowact\/b does not export/);
	assert.match(errors, /Cell\.svelte: imports @flowact\/b\/src\/cell, which @flowact\/b does not export/);
	assert.match(errors, /packages\/b license: sym > agpl@1\.0\.0 has license AGPL-3\.0/);
	assert.doesNotMatch(errors, /sym@1\.0\.0 has license/);
});

test('fails on a relative import into another workspace package, from src or test', () => {
	const { run } = workspace({
		'package.json': pkg('root', 'MIT'),
		'packages/a/package.json': pkg('@flowact/a', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'packages/a/src/index.ts': "import { own } from './own.ts';\nimport { b } from '../../b/src/index.ts';\nexport const a = own + b;\n",
		'packages/a/test/a.test.ts': "import { r } from '../../../fixtures/ref/src/index.ts';\nimport { h } from '../../../fixtures/shared/harness.ts';\nimport { g } from '../../../tools/gate.mjs';\nimport { a } from '../src/index.ts';\n",
		'packages/b/package.json': pkg('@flowact/b', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'fixtures/ref/package.json': pkg('@flowact/ref', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'tools/package.json': pkg('tools', 'MIT'),
	});
	assert.deepEqual(run().errors, [
		'packages/a/src/index.ts: imports ../../b/src/index.ts, a file of @flowact/b, by relative path; import @flowact/b by name',
		'packages/a/test/a.test.ts: imports ../../../fixtures/ref/src/index.ts, a file of @flowact/ref, by relative path; import @flowact/ref by name',
	]);
});

test('fails on a runtime import of a devDependency, in a fixtures manifest too', () => {
	const { run } = workspace({
		'packages/b/package.json': pkg('@flowact/b', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'packages/c/package.json': pkg('@flowact/c', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'fixtures/ref/package.json': pkg('@flowact/ref', 'MIT', { dependencies: { '@flowact/c': 'workspace:*' }, devDependencies: { '@flowact/b': 'workspace:*' }, flowact: { allow: ['@flowact/b', '@flowact/c'], forbid: [] } }),
		'fixtures/ref/src/index.ts': "import type { B } from '@flowact/b';\nimport { c } from '@flowact/c';\nimport { readFileSync } from 'node:fs';\nimport { b } from '@flowact/b';\nexport const r: B = b + c;\n",
		'fixtures/ref/test/ref.test.ts': "import { b } from '@flowact/b';\n",
	});
	assert.deepEqual(run().errors, ['fixtures/ref/src/index.ts: imports @flowact/b at runtime, but @flowact/ref lists it only in devDependencies']);
});

test("an import type without a semicolon does not hide the next line's devDependency import", () => {
	const { run } = workspace({
		'packages/b/package.json': pkg('@flowact/b', 'MIT', { flowact: { allow: [], forbid: [] } }),
		'packages/a/package.json': pkg('@flowact/a', 'MIT', { devDependencies: { '@flowact/b': 'workspace:*' }, flowact: { allow: ['@flowact/b'], forbid: [] } }),
		'packages/a/src/index.ts': "import type { B } from '@flowact/b'\nimport { b } from '@flowact/b'\nexport type {\n  B as C,\n} from '@flowact/b'\nimport type * as All from '@flowact/b'\nexport type N = number\nexport const r: B = b;\n",
	});
	assert.deepEqual(run().errors, ['packages/a/src/index.ts: imports @flowact/b at runtime, but @flowact/a lists it only in devDependencies']);
});

test('fails on a src import that the package may not depend on, declared or not', () => {
	const { run } = workspace({
		'packages/ui/package.json': pkg('@flowact/ui', 'MIT', { exports: { '.': './src/index.ts' }, flowact: { allow: [], forbid: [] } }),
		'packages/ui-react/package.json': pkg('@flowact/ui-react', 'MIT', { exports: { '.': './src/index.ts' }, flowact: { allow: ['@flowact/ui'], forbid: [] } }),
		'packages/gantt/package.json': pkg('@flowact/gantt', 'MIT', { exports: { '.': './src/index.ts' }, flowact: { allow: [], forbid: ['@ui-sdk/*'] } }),
		// Nothing in the manifest: the kit reaches the Gantt only through its code, which is what (f) reads.
		'packages/gantt/src/index.ts': "import { Button } from '@flowact/ui-react';\nimport { press } from '@ui-sdk/core';\nexport const g = [Button, press];\n",
	});
	assert.deepEqual(run().errors, [
		'packages/gantt/src/index.ts: imports @flowact/ui-react, which @flowact/gantt may not depend on',
		'packages/gantt/src/index.ts: imports forbidden @ui-sdk/core',
	]);
});

test('fails on a Trusted Types sink in src, but not on one named in a comment or kept by CodeBlock', () => {
	const { run } = workspace({
		'packages/grid/package.json': pkg('@flowact/grid', 'MIT', { exports: { '.': './src/index.ts' }, flowact: { allow: [], forbid: [] } }),
		'packages/grid/src/index.ts': 'export const a = (e) => { e.innerHTML = x; };\n// innerHTML is a sink\nexport const b = () => new Worker(u);\nexport const c = () => document.createElement("div");\n',
		'packages/ui-svelte/package.json': pkg('@flowact/ui-svelte', 'MIT', { exports: { '.': './src/index.ts' }, flowact: { allow: [], forbid: [] } }),
		'packages/ui-svelte/src/CodeBlock.svelte': '<span>{@html line.html}</span>\n',
	});
	assert.deepEqual(run().errors, [
		'packages/grid/src/index.ts:1: a Trusted Types sink; build the DOM with createElement and setAttribute instead',
		'packages/grid/src/index.ts:3: a Trusted Types sink; build the DOM with createElement and setAttribute instead',
	]);
});

const noPackages =!existsSync(new URL('../packages', import.meta.url)) && 'no workspace packages until M0';

test('repo workspace passes', { skip: noPackages }, () => {
	const r = checkDeps(new URL('..', import.meta.url).pathname);
	assert.deepEqual(r.errors, []);
});

test('a license is a notice in development and an error for a release; every other error stays one', () => {
	const all = ['packages/a license: gpl@1.0.0 has license GPL-2.0', 'packages/a edges: a may not depend on b'];
	assert.deepEqual(split(all, false), { errors: [all[1]], notices: [all[0]] });
	assert.deepEqual(split(all, true), { errors: all, notices: [] });
});
