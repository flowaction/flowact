import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { checkEnglish, checkText, koreanLines, mdFiles, packageLinks, workspaceNames } from './check-docs.mjs';

const none = () => false;
const all = () => true;

test('flags em dash and emoji', () => {
	const errors = checkText('a — b\nok \u{1F600}', 'x.md', all);
	assert.deepEqual(errors, ['x.md:1: em dash', 'x.md:2: emoji']);
});

test('flags relative links to missing files, decoding spaces', () => {
	let seen;
	const errors = checkText('[a](../b%20c.md#h) [w](https://x.io) [s](#top)', 'docs/x.md', (p) => { seen = p; return false; });
	assert.equal(seen, 'b c.md');
	assert.deepEqual(errors, ['docs/x.md:1: broken link ../b%20c.md#h']);
});

test('flags a missing picture of a tag, but not a tag shown in code', () => {
	const md = '<source srcset="a.png">\n<img src="b.png" alt="x"> <a href="https://x.io">w</a>\n`<a href="c.md">`';
	assert.deepEqual(checkText(md, 'x.md', none), ['x.md:1: broken link a.png', 'x.md:2: broken link b.png']);
});

test('flags Korean in the pages a visitor reads first, and nowhere else', (t) => {
	const root = mkdtempSync(join(tmpdir(), 'check-docs-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	for (const d of ['docs', '.github/ISSUE_TEMPLATE']) mkdirSync(join(root, d), { recursive: true });
	for (const f of ['README.md', 'docs/gallery.md', '.github/ISSUE_TEMPLATE/bug.yml', 'docs/other.md']) writeFileSync(join(root, f), 'ok\n![한 화면](a.png)\n');
	writeFileSync(join(root, 'CONTRIBUTING.md'), 'English only\n');
	assert.deepEqual(checkEnglish(root), ['README.md', 'docs/gallery.md', '.github/ISSUE_TEMPLATE/bug.yml'].map((f) => `${f}:2: Korean text in an English page`));
});

test('requires URL or Unverified in source column', () => {
	const md = ['| Product | Source |', '|---|---|', '| Gantt | https://example.com |', '| Pivot | Unverified |', '| Kanban | official site |', '', '| a | b |', '|---|---|', '| c | d |'].join('\n');
	assert.deepEqual(checkText(md, 'x.md', all), ['x.md:5: source cell has no URL, path, or Unverified']);
});

test('ignores links inside fenced code', () => {
	assert.deepEqual(checkText('```\n[a](missing.md)\n```', 'x.md', none), []);
});

test('flags app-specific names outside archive', () => {
	assert.deepEqual(checkText('for Flow-Space only', 'docs/x.md', all), ['docs/x.md:1: app-specific name outside an archive folder']);
	assert.deepEqual(checkText('flow-space run', 'notes/archive/x.md', all), []);
});

test('walks docs without following symlinks or entering build output', (t) => {
	const root = mkdtempSync(join(tmpdir(), 'check-docs-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	for (const d of ['docs/sub', 'packages/a/dist', 'packages/a/node_modules']) mkdirSync(join(root, d), { recursive: true });
	for (const f of ['docs/a.md', 'docs/sub/b.md', 'packages/a/README.md', 'packages/a/dist/README.md', 'packages/a/node_modules/x.md']) writeFileSync(join(root, f), 'ok');
	symlinkSync(join(root, 'missing'), join(root, 'docs/dangling'));
	symlinkSync(join(root, 'docs'), join(root, 'packages/a/docs-link'));
	symlinkSync(join(root, 'docs/a.md'), join(root, 'packages/a/link.md'));
	const found = mdFiles(root).map((f) => relative(root, f)).sort();
	assert.deepEqual(found, ['docs/a.md', 'docs/sub/b.md', 'packages/a/README.md']);
});

test('a package README links only where its reader on npm can follow', () => {
	const repo = ['https://github.com', 'flowaction', 'flowact', 'blob', 'main', ''].join('/');
	const text = `[a](../b/README.md)\n[b](${repo}docs/gone.md)\n[c](${repo}docs/here.md#part) [d](src/a.ts)`;
	assert.deepEqual(packageLinks(text, 'packages/a/README.md', (p) => p === 'docs/here.md'), [
		'packages/a/README.md:1: relative link ../b/README.md leaves the package',
		`packages/a/README.md:2: broken link ${repo}docs/gone.md`,
	]);
});

test('a package README names what an app can import', () => {
	const text = "import { createGantt } from '@flowact/gantt';\nimport { createGrid } from 'flowact/grid';\n`pnpm --filter @flowact/export bench`";
	assert.deepEqual(workspaceNames(text, 'packages/a/README.md'), ['packages/a/README.md:1: @flowact/gantt is not a name an app can import']);
});

test('a package README holds no Korean but its sample values', () => {
	assert.deepEqual(koreanLines('IME text (`오후`)', 'packages/time-editor/README.md'), []);
	assert.equal(koreanLines('IME text (`오후`)', 'packages/grid/README.md').length, 1);
	assert.equal(koreanLines('오후 시간', 'packages/time-editor/README.md').length, 1);
});
