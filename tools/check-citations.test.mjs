import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, citations, testPatterns } from './check-citations.mjs';

const SOURCE = [
	"const FRAMEWORKS = ['vanilla', 'react'];",
	"test('plain name', () => {});",
	"describe('group', () => { it('inner', () => {}); describe('deeper', () => { test.skip('leaf', () => {}); }); });",
	'for (const fw of FRAMEWORKS) test(`${fw}: draws the axis`, () => {});',
	'for (const fw of FRAMEWORKS.slice(1)) describe(fw, () => { test(`rows${label}`, () => {}); });',
	"test('parent', async (t) => { await t.test('child', () => {}); assert.ok(/x/.test('x')); });",
	"const re = /y/; re.test('top'); test('regex', (t) => { re.test('inner'); });",
	"test('same', () => {}); test('same', () => {});",
].join('\n');
const read = (files) => (path) => files[path] ?? null;
const full = (names) => names.map((p) => new RegExp(`^(?:${p})$`, 's'));

test('test names join describe names with " > ", fill a for-of variable with its array strings, and skip regex .test calls', () => {
	const names = full(testPatterns(SOURCE));
	const hits = (n) => names.filter((re) => re.test(n)).length;
	for (const n of ['plain name', 'group > inner', 'group > deeper > leaf', 'vanilla: draws the axis', 'react > rows', 'react > rows (rtl)', 'parent', 'parent > child', 'regex']) assert.equal(hits(n), 1, n);
	for (const n of ['svelte: draws the axis', 'vanilla > rows', 'inner', 'group > leaf', 'plain', 'parent > x', 'top', 'regex > inner']) assert.equal(hits(n), 0, n);
	assert.equal(hits('same'), 2);
});

test('a for-of over string tuples and a block const of strings or ? : of strings fill a name; other names match any text', () => {
	const source = [
		"for (const [query, name] of [['?a', 'first tuple'], ['?b', 'second tuple']]) test(name, () => {});",
		"for (const hide of [false, true]) { const name = hide ? 'hidden name' : 'shown name'; test(name, () => {}); }",
		"for (const page of PAGES) test(`${page.name}: any`, () => {});",
		"test('literal', () => {});",
	].join('\n');
	const names = full(testPatterns(source));
	const hits = (n) => names.filter((re) => re.test(n)).length;
	for (const n of ['first tuple', 'second tuple', 'hidden name', 'shown name', 'literal', 'x: any']) assert.equal(hits(n), 1, n);
	for (const n of ['?a', 'third tuple', 'other name']) assert.equal(hits(n), 0, n);
});

test('a citation is a backticked test file and its quoted names; other backticked repo paths are listed', () => {
	const md = '| x | `chart.test.mjs` "a, b", "c" and `packages/data/test/bucket.test.ts` "d"(note) | `tools/check-demo.mjs`, `node tools/x.mjs`, `GridOptions` "not a name", `packages/{a,b}/README.md`, `docs/dir/` |';
	assert.deepEqual(citations(md), {
		cites: [
			{ file: 'apps/demo/test/chart.test.mjs', name: 'a, b' },
			{ file: 'apps/demo/test/chart.test.mjs', name: 'c' },
			{ file: 'packages/data/test/bucket.test.ts', name: 'd' },
		],
		paths: ['tools/check-demo.mjs', 'tools/x.mjs', 'docs/dir'],
		unparsed: [],
	});
});

test('a shared file cited with names counts its methods with a quoted name as tests; without names it is a path', () => {
	const shared = "export default { async 'opens on hover'(page) {}, 'closes: by Escape'() {}, helper() {} };";
	const md = '`ui-kit/overlays.mjs` "opens on hover", "closes: by Escape", "helper" and `tools/x.mjs`, `ui-kit/overlays.mjs`';
	assert.deepEqual(check(md, read({ 'apps/demo/test/ui-kit/overlays.mjs': shared }), () => true).bad, [{ file: 'apps/demo/test/ui-kit/overlays.mjs', name: 'helper', why: 'no such test' }]);
	assert.deepEqual(citations(md).paths, ['tools/x.mjs']);
	assert.deepEqual(testPatterns(shared, 'a.test.mjs'), []);
});

test('names after a note inside the list are reported, not skipped', () => {
	const md = '| `a.test.mjs` "plain name"(note), "regex", "nope" and `a.test.mjs` "parent" (a "quoted" word) |';
	const result = check(md, read({ 'apps/demo/test/a.test.mjs': SOURCE }), () => true);
	assert.deepEqual(result.bad, [{ file: 'apps/demo/test/a.test.mjs', name: '(note), "regex", "nope" and', why: 'names after a break in the list are not read' }]);
	assert.equal(result.cites, 2);
});

test('a missing file, a missing or ambiguous name, and a missing path are bad; an exact citation is not', () => {
	const md = [
		'`a.test.mjs` "plain name", "vanilla: draws the axis", "nope", "same"',
		'`gone.test.mjs` "x"',
		'`tools/real.mjs` `tools/gone.mjs`',
	].join('\n');
	const result = check(md, read({ 'apps/demo/test/a.test.mjs': SOURCE }), (p) => p === 'tools/real.mjs');
	assert.deepEqual(result.bad, [
		{ file: 'apps/demo/test/a.test.mjs', name: 'nope', why: 'no such test' },
		{ file: 'apps/demo/test/a.test.mjs', name: 'same', why: 'matches 2 tests' },
		{ file: 'apps/demo/test/gone.test.mjs', name: 'x', why: 'no such file' },
		{ file: 'tools/gone.mjs', why: 'no such path' },
	]);
	assert.deepEqual([result.cites, result.files, result.paths], [5, 2, 2]);
});

test('spread arrays name the pages of the loop', () => {
	const source = [
		"const PAGES = ['graph.html', 'graph-react.html'];",
		"const RTL = 'graph-rtl.html';",
		'for (const page of [...PAGES, RTL]) test(`${page}: fits`, () => {});',
		"for (const fw of [...PAGES.slice(1), 'extra.html', ...['x.html']]) test(`${fw}: more`, () => {});",
		'for (const id of [...PAGES, other]) test(`${id}: any`, () => {});',
	].join('\n');
	const names = full(testPatterns(source));
	const hits = (n) => names.filter((re) => re.test(n)).length;
	for (const n of ['graph.html: fits', 'graph-rtl.html: fits', 'graph-react.html: more', 'extra.html: more', 'x.html: more', 'anything: any']) assert.equal(hits(n), 1, n);
	for (const n of ['graph-vue.html: fits', 'graph.html: more', 'graph-rtl.html: more']) assert.equal(hits(n), 0, n);
});
