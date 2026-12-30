import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiReport, checkApi } from './check-api.mjs';

const demo = new URL('fixtures/api/demo', import.meta.url).pathname;

test('report: entry exports only, declarations without bodies or comments, sorted, aliases named', () => {
	const report = apiReport(demo);
	assert.equal(
		report,
		[
			'export declare const LIMIT = 10;',
			'export type Shape = \'circle\' | \'square\';',
			'export interface Thing {\n    readonly id: string;\n    readonly size: number;\n}',
			'export declare function area(shape: Shape, size: number): number;',
			'// exported as createThing\nexport declare function makeThing(id: string): Thing;',
		].join('\n\n'),
	);
	assert.ok(!report.includes('internalHelper'), 'module export not re-exported by the entry stays out');
});

// The gate itself: `node --test "tools/*.test.mjs"` runs in `pnpm check`, so a public API change without an
// updated api/ snapshot fails the check with the diff.
const noPackages = !existsSync(new URL('../packages', import.meta.url)) && 'no workspace packages until M0';

test('every package matches its committed api/ snapshot', { skip: noPackages }, () => {
	const problems = checkApi();
	assert.deepEqual(problems.map((p) => p.package), [], problems.map((p) => `${p.package}:\n${p.diff}`).join('\n'));
});

test('no package names the behaviour library in its public API', { skip: noPackages }, () => {
	// @ui-sdk is how the kit is built, not what an app writes against: a name of it in a snapshot would mean an app
	// has to install it or see its types. Only the ui packages depend on it at all (check-deps rule f).
	const api = new URL('../api/', import.meta.url).pathname;
	const leaks = readdirSync(api)
		.filter((f) => f.endsWith('.api.md'))
		.filter((f) => /@ui-sdk/.test(readFileSync(join(api, f), 'utf8')));
	assert.deepEqual(leaks, []);
});
