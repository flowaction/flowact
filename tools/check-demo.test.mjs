import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { budgetOf, pagesByBudget } from './check-demo.mjs';

test('budgetOf reads the meta tag in either attribute order and rejects a non-positive budget', () => {
	assert.equal(budgetOf('<meta charset="utf-8">\n<meta name="fs-budget-ms" content="100">'), 100);
	assert.equal(budgetOf("<META content='250.5' name='fs-budget-ms'>"), 250.5);
	assert.equal(budgetOf('<meta name="description" content="100">'), undefined);
	assert.throws(() => budgetOf('<meta name="fs-budget-ms" content="fast">', 'x.html'), /x\.html/);
	assert.throws(() => budgetOf('<meta name="fs-budget-ms" content="0">'));
	assert.throws(() => budgetOf('<meta name="fs-budget-ms">'));
});

test('pagesByBudget groups only top-level html pages by their budget', () => {
	const dir = mkdtempSync(join(tmpdir(), 'fs-check-demo-'));
	try {
		writeFileSync(join(dir, 'b.html'), '<meta name="fs-budget-ms" content="100">');
		writeFileSync(join(dir, 'a.html'), '<meta name="fs-budget-ms" content="100">');
		writeFileSync(join(dir, 'slow.html'), '<meta name="fs-budget-ms" content="200">');
		writeFileSync(join(dir, 'free.html'), '<title>no budget</title>');
		writeFileSync(join(dir, 'app.js'), '');
		mkdirSync(join(dir, 'assets'));
		writeFileSync(join(dir, 'assets/nested.html'), '<meta name="fs-budget-ms" content="1">');
		assert.deepEqual(
			pagesByBudget(dir),
			new Map([
				[100, ['a.html', 'b.html']],
				[undefined, ['free.html']],
				[200, ['slow.html']],
			]),
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
