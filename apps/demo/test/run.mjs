// Runs the browser suite over one demo build, in Chrome, then Firefox and WebKit (FLOWACT_BROWSERS, a comma list,
// limits the browsers). In Chrome, files that read a clock or gate on timing run first, one at a time, so their budgets
// see an idle machine; the other files then run FLOWACT_TEST_CONCURRENCY at a time. A file that measures memory
// runs there too, for the same reason. A file joins the timed pass by what its source uses, so a new timing or memory
// gate cannot land in the parallel pass. Timing gates run only in Chrome
// (timing-gate.mjs skips them elsewhere). Firefox and WebKit copy and paste through the macOS pasteboard, which all
// their pages share with the user, so in those browsers the files that use the clipboard run one at a time, then the
// other files run in parallel, and the user's clipboard text is put back after that pass.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { globSync, mkdtempSync, readFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { BROWSERS, browserName, lifeline, suiteLock } from '../../../tools/browser-gate.mjs';
import { globalSetup, globalTeardown } from './demo-dist.mjs';

const TIMED = /timing-gate\.mjs|scroll-frames\.mjs|check-ui\.mjs|setCPUThrottlingRate|PerformanceObserver|HeapProfiler|performance\.(now|measure|mark)\(|Date\.now\(\)|hrtime/;
const CLIPBOARD = /clipboard|'(ControlOrMeta|Control|Meta)\+[cvx]'/i;

const app = new URL('..', import.meta.url).pathname;
// File arguments (paths from apps/demo, such as test/grid.test.mjs) limit the run to those files.
const files = (process.argv.length > 2 ? process.argv.slice(2) : globSync('test/**/*.test.*', { cwd: app })).sort();
const source = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const timed = files.filter((f) => TIMED.test(source(f)));
const parallel = files.filter((f) => !timed.includes(f));
const copying = files.filter((f) => CLIPBOARD.test(source(f)));
const rest = files.filter((f) => !copying.includes(f));
// Each file drives its own Chrome. On 14 cores, 4 files at a time ran clean; 7 and 10 timed out Chrome launches and
// broke layout checks.
const concurrency = Number(process.env.FLOWACT_TEST_CONCURRENCY) || Math.max(1, Math.floor(availableParallelism() / 3));
const browsers = [...new Set((process.env.FLOWACT_BROWSERS || BROWSERS.join(',')).split(',').map((b) => browserName({ FLOWACT_BROWSER: b })))];

// A runner stopped by a signal passes it on to the pass's process group and skips the next pass, so no Chrome outlives
// it and the build is removed. A runner killed by SIGKILL cannot pass anything on; its lifeline kills that group.
let child;
let stopped = false;
for (const sig of ['SIGINT', 'SIGTERM']) {
	process.on(sig, () => {
		stopped = true;
		try { if (child) process.kill(-child.pid, sig); } catch {}
	});
}

// One pass at a time on this machine, this runner and the other apps' browser tests together. The lock goes back after
// each pass, so a short run waits for one pass of a long one and not for all its browsers.
let built = false;
async function pass(name, n, list, browser) {
	if (stopped) return 1;
	// `node --test` without files would run every test file under the cwd.
	if (!list.length) return 0;
	const release = await suiteLock({ stopped: () => stopped });
	// Limit: only text, and not after SIGKILL. An image the user copied is lost, as the tests' own copies lose it.
	// Read under the lock: before it, the text could be a copy of another run's test.
	const clipboard = process.platform === 'darwin' && list === copying && execFileSync('pbpaste', { timeout: 10_000, killSignal: 'SIGKILL' });
	try {
		// Under the lock as well: a build beside another run's timing gates would slow them.
		if (!built) globalSetup();
		built = true;
		console.log(`# ${name}: ${list.length} files, ${n} at a time`);
		// A file that leaves a server or a timer open, or waits for a test with no limit of its own, would hold the lock for
		// good. after() and exit handlers still run, and a test's own timeout wins.
		child = spawn(process.execPath, ['--test', '--test-force-exit', '--test-timeout=600000', `--test-concurrency=${n}`, ...list], { cwd: app, stdio: 'inherit', detached: true, env: { ...process.env, FLOWACT_BROWSER: browser, FLOWACT_LOCKED: '1' } });
		const cancel = lifeline(`kill -s KILL -- -${child.pid}`);
		const [code] = await once(child, 'exit');
		cancel();
		child = undefined;
		return code;
	} finally {
		if (clipboard) execFileSync('pbcopy', { input: clipboard, timeout: 10_000, killSignal: 'SIGKILL' });
		release();
	}
}

// One temp folder per run holds the build and the temp folders of the test files and their Chrome (Playwright's profile
// and artifacts). Its lifeline removes it also after SIGKILL, which skips their exit handlers; the wait lets the other
// lifelines kill the processes still writing there.
// Limit: a fixed 2 s wait; a process alive past it can leave a file behind.
process.env.TMPDIR = mkdtempSync(join(tmpdir(), 'fs-test-'));
lifeline('sleep 2; rm -rf -- "$1"', process.env.TMPDIR);

try {
	const codes = [];
	for (const b of browsers) {
		if (b === 'chromium') codes.push(await pass('timed', 1, timed, b), await pass('parallel', concurrency, parallel, b));
		else codes.push(await pass(`${b} clipboard`, 1, copying, b), await pass(b, concurrency, rest, b));
	}
	process.exitCode = codes.some((c) => c !== 0) ? 1 : 0;
} finally {
	if (built) globalTeardown();
}
