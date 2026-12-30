import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONSUMERS, checkPack, exportProblems, publishable } from './check-pack.mjs';
import { browserSkip } from './browser-gate.mjs';

const skip = browserSkip();
// Packing, installing and building every package takes a minute or more: `pnpm check:pack` runs it, at a stage's
// completion judgment and before a release, not in every `pnpm check`.
const packSkip = skip || (!process.env.FLOWACT_PACK && 'set FLOWACT_PACK=1 (pnpm check:pack)');

test('packed tarballs install, typecheck, build and render outside the workspace', { skip: packSkip, timeout: 600_000 }, async () => {
	const r = await checkPack();
	assert.deepEqual(r.tarballs.map((t) => t.name), publishable().map((p) => p.name));
	assert.deepEqual(r.tarballs.flatMap((t) => t.problems), []);
	assert.deepEqual(r.consumers.map((c) => c.name), CONSUMERS.map((c) => c.name));
	assert.deepEqual([...new Set(r.consumers.flatMap((c) => c.imported))].sort(), publishable().map((p) => p.name), 'every package imports in plain Node');
	assert.ok(r.next.prerendered, 'a Next.js Server Component page imports the React wrapper and prerenders it');
	for (const c of r.consumers) {
		assert.deepEqual(c.staticUrls, [], c.name);
		assert.deepEqual(c.runtimeUrls, [], c.name);
		assert.deepEqual(c.errors, [], c.name);
		assert.ok(c.rows > 0, `${c.name} consumer rendered rows`);
		if (c.board) assert.ok(c.cards > 0, `${c.name} consumer rendered Kanban cards`);
	}
});

test('the package list comes from the workspace: pnpm-workspace.yaml globs, publishConfig in package.json', () => {
	const ws = mkdtempSync(join(tmpdir(), 'fs-workspace-'));
	try {
		const pkg = (dir, manifest) => {
			mkdirSync(join(ws, dir), { recursive: true });
			writeFileSync(join(ws, dir, 'package.json'), JSON.stringify(manifest));
		};
		writeFileSync(join(ws, 'pnpm-workspace.yaml'), "packages:\n  - packages/*\n  - 'apps/*'\n  - tools/lib\n");
		pkg('packages/core', { name: '@x/core', publishConfig: {} });
		pkg('apps/site', { name: '@x/site', private: true });
		pkg('tools/lib', { name: '@x/lib', publishConfig: {} });
		mkdirSync(join(ws, 'packages/notes'));
		assert.deepEqual(publishable(ws).map((p) => p.name), ['@x/core', '@x/lib']);

		pkg('packages/new-widget', { name: '@x/new-widget', publishConfig: {} });
		assert.deepEqual(publishable(ws).map((p) => p.name), ['@x/core', '@x/lib', '@x/new-widget'], 'a new package directory is picked up');

		writeFileSync(join(ws, 'pnpm-workspace.yaml'), 'packages:\n  - packages/**\n');
		assert.throws(() => publishable(ws), /unsupported packages pattern packages\/\*\*/);
	} finally {
		rmSync(ws, { recursive: true, force: true });
	}
});

test('exports targets: a literal path must be in the tarball, a * pattern must match a file in it', () => {
	const manifest = {
		name: '@x/theme',
		exports: {
			'.': { types: './dist/index.d.ts', default: './dist/index.js' },
			'./presets/*': { types: './dist/presets/*.d.ts', default: './dist/presets/*.js' },
			'./icons/*': './dist/icons/*.js',
		},
	};
	const files = ['package.json', 'dist/index.d.ts', 'dist/index.js', 'dist/presets/dim.d.ts', 'dist/presets/dim.js', 'dist/icons/line.d.ts'];
	assert.deepEqual(exportProblems(manifest, files), ['@x/theme exports ./icons/* -> ./dist/icons/*.js is not in the tarball']);
	assert.deepEqual(exportProblems(manifest, [...files, 'dist/icons/line.js']), []);
	assert.deepEqual(exportProblems({ ...manifest, exports: { '.': './src/index.ts' } }, files), [
		'@x/theme exports . -> ./src/index.ts is not in the tarball',
		'@x/theme exports "." does not resolve to built .js: "./src/index.ts"',
	]);
});
