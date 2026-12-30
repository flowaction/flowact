import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { browserSkip } from './browser-gate.mjs';
import { checkUi } from './check-ui.mjs';

const dir = new URL('fixtures/ui', import.meta.url).pathname;
const skip = browserSkip();

test('accessible table passes and reports the page mark', { skip }, async () => {
	const [r] = await checkUi(dir, ['accessible.html'], { runs: 3 });
	assert.equal(r.pass, true, JSON.stringify(r.violations));
	assert.deepEqual(r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)), []);
	assert.equal(r.firstRender.source, 'mark');
	assert.equal(r.firstRender.runs.length, 3);
});

test('div soup fails on serious and critical rules and falls back to the load event', { skip }, async () => {
	const [r] = await checkUi(dir, ['div-soup.html'], { runs: 1, markWaitMs: 200 });
	assert.equal(r.pass, false);
	const ids = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id);
	for (const id of ['aria-required-parent', 'button-name', 'html-has-lang', 'image-alt', 'label']) assert.ok(ids.includes(id), `${id} in ${ids}`);
	assert.equal(r.firstRender.source, 'load');
});

test('budget below the measured time fails an otherwise passing page', { skip }, async () => {
	const [r] = await checkUi(dir, ['render-start.html'], { runs: 1, budgetMs: 0 });
	assert.equal(r.pass, false);
	assert.equal(r.noRenderStart, false);
});

test('a budgeted page without fs:render-start fails however fast it renders', { skip }, async () => {
	const [r] = await checkUi(dir, ['accessible.html'], { runs: 1, budgetMs: 5000 });
	assert.equal(r.noRenderStart, true);
	assert.equal(r.pass, false);
});

test('axeExclude skips the named elements only', { skip }, async () => {
	const [r] = await checkUi(dir, ['div-soup.html'], { runs: 1, markWaitMs: 200, axeExclude: ['img'] });
	const ids = r.violations.map((v) => v.id);
	assert.ok(!ids.includes('image-alt'), ids.join());
	assert.ok(ids.includes('button-name'), ids.join());
});

test('fs:render-start excludes data loading from first render and still reports time since navigation', { skip }, async () => {
	const [r] = await checkUi(dir, ['render-start.html'], { runs: 1, budgetMs: 50 });
	assert.equal(r.firstRender.source, 'render-start..mark');
	assert.ok(r.firstRender.median_ms < 50, `component time ${r.firstRender.median_ms}`);
	assert.ok(r.firstRender.since_navigation_median_ms >= 120, `since navigation ${r.firstRender.since_navigation_median_ms}`);
	assert.equal(r.pass, true);
});

test('cpu throttles each run before navigation: fixed work takes several times longer at 4x', { skip }, async () => {
	const [plain] = await checkUi(dir, ['busy.html'], { runs: 3 });
	const [slow] = await checkUi(dir, ['busy.html'], { runs: 3, cpu: 4 });
	assert.equal(slow.cpu, 4);
	assert.equal(slow.firstRender.source, 'render-start..mark');
	const ratio = slow.firstRender.median_ms / plain.firstRender.median_ms;
	assert.ok(ratio >= 2.5, `4x CPU ${slow.firstRender.median_ms} ms vs ${plain.firstRender.median_ms} ms (ratio ${ratio.toFixed(2)})`);
});

// A launch that failed once left the server listening, so the test file never exited.
// `probe` fills process.argv[1], which the module's command-line check reads.
test('a failed Chrome launch rejects and leaves nothing that keeps the process alive', { skip }, async () => {
	const script = `import { checkUi } from ${JSON.stringify(new URL('check-ui.mjs', import.meta.url).href)};\n`
		+ `await checkUi(${JSON.stringify(dir)}, ['accessible.html'], { runs: 1 }).then(() => process.exit(2), () => {});`;
	const run = promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, 'probe'], { env: { ...process.env, CHROME_PATH: '/usr/bin/false' }, timeout: 30_000, killSignal: 'SIGKILL' });
	const { code, signal } = await run.then(() => ({ code: 0, signal: null }), (e) => e);
	assert.deepEqual({ code, signal }, { code: 0, signal: null }, 'the script ends by itself after the rejection');
});

test('the command fails a page over budget, and FLOWACT_TIMING=report passes it with the overrun logged', { skip }, async () => {
	const cli = (mode) => promisify(execFile)(process.execPath, [new URL('check-ui.mjs', import.meta.url).pathname, dir, '--page', 'render-start.html', '--runs', '1', '--budget-ms', '0'], { env: { ...process.env, FLOWACT_TIMING: mode }, timeout: 120_000, killSignal: 'SIGKILL' })
		.then((r) => ({ code: 0, ...r }), (e) => e);
	const asserted = await cli('assert');
	assert.equal(asserted.code, 1, asserted.stdout);
	assert.match(asserted.stdout, /^FAIL render-start\.html$/m);
	const reported = await cli('report');
	assert.equal(reported.code, 0, reported.stdout + reported.stderr);
	assert.match(reported.stdout, /^PASS render-start\.html$/m);
	assert.match(reported.stderr, /^timing report: median [\d.]+ ms over budget 0 ms$/m);
});

// The command line ran every page inside a Chrome-only timing gate, so in Firefox and WebKit it threw before axe ran.
const firefox = { ...process.env, FLOWACT_BROWSER: 'firefox' };
test('outside Chrome the command line runs axe and reports first render without the Chrome budget', { skip: browserSkip({ env: firefox }) }, async () => {
	const cli = new URL('check-ui.mjs', import.meta.url).pathname;
	const args = [cli, dir, '--page', 'accessible.html', '--page', 'div-soup.html', '--runs', '1', '--budget-ms', '0'];
	const { code, stdout } = await promisify(execFile)(process.execPath, args, { env: firefox, timeout: 60_000 }).then((r) => ({ code: 0, ...r }), (e) => e);
	assert.equal(code, 1, stdout);
	assert.match(stdout, /only in Chrome/);
	assert.match(stdout, /^PASS accessible\.html$/m);
	assert.match(stdout, /^FAIL div-soup\.html$/m);
	assert.match(stdout, /^ {2}a11y critical button-name /m);
	assert.match(stdout, /^ {2}first render [\d.]+ ms median \(load; runs [\d.]+\)$/m);
});
