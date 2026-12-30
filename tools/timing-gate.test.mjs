import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing, timingGate } from './timing-gate.mjs';

// The tests below state the default (assert) mode; CI runs the suite with FLOWACT_TIMING=report.
const mode = process.env.FLOWACT_TIMING;
delete process.env.FLOWACT_TIMING;

const opts = { maxWaitMs: 0 };
/** Runs a gate whose attempts follow `outcomes` ('pass', 'slow', 'wrong', or 'crash'); returns the attempts made, the log, and the error. */
async function run(outcomes) {
	const log = [];
	let made = 0, error;
	try {
		await timingGate({ diagnostic: (m) => log.push(m) }, 'g', async () => {
			const o = outcomes[made++];
			if (o === 'slow') timing.ok(false, `slow ${made}`);
			if (o === 'wrong') assert.equal(made, 0, `wrong ${made}`);
			if (o === 'crash') throw new TypeError('crash');
		}, opts);
	} catch (e) { error = e; }
	return { made, log, error };
}

test('a passing gate runs once and logs the load', async () => {
	const r = await run(['pass']);
	assert.equal(r.made, 1);
	assert.equal(r.error, undefined);
	assert.match(r.log[0], /^g: attempt 1 at load [\d.]+ [\d.]+ [\d.]+ on \d+ cores$/);
});

test('a failed timing assertion reruns once; the rerun decides', async () => {
	const ok = await run(['slow', 'pass']);
	assert.equal(ok.made, 2);
	assert.equal(ok.error, undefined);
	assert.ok(ok.log.some((m) => /attempt 2 after waiting \d+ s, at load/.test(m)), ok.log.join('\n'));
	assert.ok(ok.log.includes('g: attempt 2 passed (retried)'));

	const bad = await run(['slow', 'slow', 'pass']);
	assert.equal(bad.made, 2, 'never a third attempt');
	assert.equal(bad.error.code, 'ERR_ASSERTION');
	assert.equal(bad.error.message, 'slow 2');
	assert.ok(bad.log.includes('g: attempt 1 failed: slow 1') && bad.log.includes('g: attempt 2 failed: slow 2'), bad.log.join('\n'));

	const wrongOnRetry = await run(['slow', 'wrong', 'pass']);
	assert.equal(wrongOnRetry.made, 2);
	assert.match(wrongOnRetry.error.message, /^wrong 2/);
});

test('a failed functional assertion or any other error fails at once', async () => {
	for (const [o, message] of [['wrong', 'wrong 1'], ['crash', 'crash']]) {
		const r = await run([o, 'pass']);
		assert.equal(r.made, 1, o);
		assert.ok(r.error.message.startsWith(message), r.error.message);
		assert.equal(r.error.timing, undefined);
		assert.ok(!r.log.some((m) => m.includes('attempt 2')), r.log.join('\n'));
	}
});

test('timing checks behave as node:assert/strict and tag only their own failures', () => {
	timing.ok(true);
	timing.equal(1, 1);
	timing.deepEqual([{ a: 1 }], [{ a: 1 }]);
	for (const [check, args] of [[timing.ok, [0, 'ok']], [timing.equal, [1, '1', 'equal']], [timing.deepEqual, [[], [1], 'deepEqual']]]) {
		assert.throws(() => check(...args), (e) => e.code === 'ERR_ASSERTION' && e.timing === true && e.message.startsWith(args.at(-1)));
	}
});

test('FLOWACT_TIMING=report logs a failed timing assertion and goes on; other assertions still fail', async (t) => {
	process.env.FLOWACT_TIMING = 'report';
	const warn = t.mock.method(console, 'warn', () => {});
	try {
		const r = await run(['slow', 'pass']);
		assert.equal(r.made, 1, 'no retry');
		assert.equal(r.error, undefined);
		assert.ok(r.log.includes('g: attempt 1 passed'), r.log.join('\n'));
		assert.deepEqual(warn.mock.calls.map((c) => c.arguments), [['timing report: slow 1']]);
		assert.equal((await run(['wrong'])).error.message.split('\n')[0], 'wrong 1');
		assert.equal((await run(['crash'])).error.message, 'crash');
	} finally {
		delete process.env.FLOWACT_TIMING;
		if (mode !== undefined) process.env.FLOWACT_TIMING = mode;
	}
});
