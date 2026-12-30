// Runs a timing gate (frame times, first-render budgets) with the host load on record. A 4x CPU
// throttled page spins its main thread for 4x the CPU time, so a host already running more runnable
// work than it has cores stretches frames the page did not cause. A gate whose `timing` assertion
// fails is run once more after the 1-minute load average falls to the core count, waiting at most
// `maxWaitMs`, and passes only if that second attempt passes. Any other failure (a blank frame, wrong
// rows, a short scroll) is not explained by load and fails at once. Thresholds stay as the gate states them.
// FLOWACT_TIMING=report logs each failed `timing` assertion to stderr and lets the test go on, for hosts whose
// timing says nothing about the code (shared CI runners). Every other assertion still fails.
import assert from 'node:assert/strict';
import { availableParallelism, loadavg } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserName } from './browser-gate.mjs';

const cores = availableParallelism();
const load = () => `load ${loadavg().map((l) => l.toFixed(2)).join(' ')} on ${cores} cores`;

/** True when FLOWACT_TIMING=report: timing assertions log instead of failing. */
export const reportOnly = () => process.env.FLOWACT_TIMING === 'report';

/** Tags a failed assertion as a timing failure, the only kind `timingGate` retries; in report mode logs it instead. */
const timed = (check) => (...args) => {
	try {
		check(...args);
	} catch (e) {
		if (reportOnly()) return console.warn(`timing report: ${e.message}`);
		e.timing = true;
		throw e;
	}
};

/** `node:assert/strict` checks for timing thresholds (budgets, long tasks, slow frames). */
export const timing = { ok: timed(assert.ok), equal: timed(assert.equal), deepEqual: timed(assert.deepEqual) };

/**
 * Runs `attempt(n)`; on a `timing` assertion failure waits for the load to fall and runs `attempt(2)`.
 * Every other error fails at once. Logs each attempt with the load through `t.diagnostic`. Skips `t` in a browser
 * other than Chrome.
 * @param {{ diagnostic: (msg: string) => void, skip: (msg: string) => void }} t
 * @param {string} name
 * @param {(n: 1 | 2) => Promise<void>} attempt runs the whole gate, setup included, and asserts its thresholds with `timing`
 */
export async function timingGate(t, name, attempt, { maxWaitMs = 60_000, pollMs = 2000 } = {}) {
	// Budgets are measured in Chrome; other browsers run the rest of the file.
	if (browserName() !== 'chromium') return t.skip('timing gates run only in Chrome');
	t.diagnostic(`${name}: attempt 1 at ${load()}`);
	let first;
	try {
		await attempt(1);
		t.diagnostic(`${name}: attempt 1 passed`);
		return;
	} catch (e) {
		if (e?.timing !== true) throw e;
		first = e;
	}
	t.diagnostic(`${name}: attempt 1 failed: ${first.message}`);
	const start = Date.now();
	while (loadavg()[0] > cores && Date.now() - start < maxWaitMs) await sleep(pollMs);
	t.diagnostic(`${name}: attempt 2 after waiting ${((Date.now() - start) / 1000).toFixed(0)} s, at ${load()}`);
	try {
		await attempt(2);
	} catch (e) {
		t.diagnostic(`${name}: attempt 2 failed: ${e.message}`);
		throw e;
	}
	t.diagnostic(`${name}: attempt 2 passed (retried)`);
}
