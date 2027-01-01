// Keeps the promises of docs/accessibility-conformance.md and docs/compatibility.md tied to something that can be run:
// every test they name exists, every WCAG 2.2 A and AA criterion has a verdict of the report's own list, and a verdict
// that claims a result names a test or a dated measurement.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { check, citations } from './check-citations.mjs';

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => (existsSync(at(path)) ? readFileSync(at(path), 'utf8') : null);
const REPORT = 'docs/accessibility-conformance.md';

const A = '1.1.1 1.2.1 1.2.2 1.2.3 1.3.1 1.3.2 1.3.3 1.4.1 1.4.2 2.1.1 2.1.2 2.1.4 2.2.1 2.2.2 2.3.1 2.4.1 2.4.2 2.4.3 2.4.4 2.5.1 2.5.2 2.5.3 2.5.4 3.1.1 3.2.1 3.2.2 3.2.6 3.3.1 3.3.2 3.3.7 4.1.2';
const AA = '1.2.4 1.2.5 1.3.4 1.3.5 1.4.3 1.4.4 1.4.5 1.4.10 1.4.11 1.4.12 1.4.13 2.4.5 2.4.6 2.4.7 2.4.11 2.5.7 2.5.8 3.1.2 3.2.3 3.2.4 3.3.3 3.3.4 3.3.8 4.1.3';
const CLAIMS = ['Supports', 'Partially Supports', 'Does Not Support'];
const VERDICTS = [...CLAIMS, 'Not Applicable', 'Not Evaluated'];

/** What is wrong with the verdicts of a report: missing criteria, unknown words, and claims without evidence. */
function faults(markdown) {
	const out = [];
	const rows = markdown.split('\n').filter((line) => /^\| \D*\d/.test(line)).map((line) => line.slice(2, -2).split(' | '));
	const dated = new Set(rows.filter(([mark, date]) => /^M\d+$/.test(mark) && /^\d{4}-\d\d-\d\d$/.test(date)).map(([mark]) => mark));
	const found = { A: [], AA: [] };
	for (const [name, ...cells] of rows) {
		const [, id, level] = /^(\d\.\d+\.\d+) .*\((AA?)\)$/.exec(name) ?? [];
		const verdicts = id ? cells.slice(0, 2) : cells.slice(0, 1).filter((cell) => /support|applic|evaluat/i.test(cell) && cell.length < 30);
		if (id) found[level].push(id);
		for (const verdict of verdicts) if (!VERDICTS.includes(verdict)) out.push(`${name}: "${verdict}" is not a verdict`);
		if (!verdicts.some((verdict) => CLAIMS.includes(verdict))) continue;
		const remark = cells.at(-1);
		const marks = remark.match(/\bM\d+\b/g) ?? [];
		for (const mark of marks) if (!dated.has(mark)) out.push(`${name}: ${mark} is not a dated measurement`);
		// A row of the other two standards may point at the WCAG row that holds the evidence.
		if (!citations(remark).cites.length && !marks.length && (id || !/\bSee .*\d/.test(remark))) out.push(`${name}: a claim without evidence`);
	}
	for (const [level, ids] of [['A', A], ['AA', AA]]) if (found[level].join(' ') !== ids) out.push(`level ${level} is ${found[level].join(' ')}`);
	return out;
}

test('the conformance report names only tests that exist and gives every criterion a verdict', () => {
	const report = read(REPORT);
	assert.deepEqual(check(report, read, (path) => existsSync(at(path))).bad, []);
	assert.deepEqual(faults(report), []);
});

test('the support page names only tests that exist', () => {
	const result = check(read('docs/compatibility.md'), read, (path) => existsSync(at(path)));
	assert.deepEqual(result.bad, []);
	assert.ok(result.cites > 0, 'the promised roles name their tests');
});

test('a claim without evidence, an unknown verdict, an undated measurement, and a missing criterion are faults', () => {
	const report = read(REPORT);
	const swap = (from, to) => {
		assert.ok(report.includes(from), from);
		return faults(report.replace(from, to));
	};
	assert.deepEqual(swap('| 3.2.6 Consistent Help (A) | Not Applicable |', '| 3.2.6 Consistent Help (A) | Supports |'), ['3.2.6 Consistent Help (A): a claim without evidence']);
	assert.deepEqual(swap('| 2.4.2 Page Titled (A) | Not Applicable |', '| 2.4.2 Page Titled (A) | Passes |'), ['2.4.2 Page Titled (A): "Passes" is not a verdict']);
	assert.deepEqual(swap('| M1 | 2026-12-26 |', '| M1 | soon |'), ['2.1.2 No Keyboard Trap (A): M1 is not a dated measurement']);
	assert.match(swap('| 2.4.2 Page Titled (A) |', '| Page Titled |')[0], /^level A is /);
});
