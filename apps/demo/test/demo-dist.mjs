// The full demo build that browser tests serve. `pnpm test` (test/run.mjs) builds it once in globalSetup and
// hands the folder to every test file in FLOWACT_DEMO_DIST. A test file run on its own
// builds a copy of its own, so it never serves a build older than the source.
// Fixture builds (test/<name>/) work the same way: under test/run.mjs a file that needs a fixture not yet built builds
// it into FLOWACT_FIXTURE_CACHE, and later files and browser passes serve that folder.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lifeline } from '../../../tools/browser-gate.mjs';

const SHARED = 'FLOWACT_DEMO_DIST';
const FIXTURES = 'FLOWACT_FIXTURE_CACHE';
const app = new URL('..', import.meta.url).pathname;

/** Builds `args` (vite build arguments before --outDir) into a new folder under `parent`. */
function build(args = [], parent = tmpdir(), prefix = 'fs-demo-') {
	const dir = mkdtempSync(join(parent, prefix));
	// globalTeardown and exit handlers remove it; a process killed by SIGKILL runs neither. A build still running
	// outlives that process and would write the folder again after the rm, so it is killed first.
	lifeline('pkill -KILL -f -- "outDir $1"; rm -rf -- "$1"', dir);
	execFileSync('pnpm', ['exec', 'vite', 'build', ...args, '--outDir', dir, '--emptyOutDir', '--logLevel', 'silent'], { cwd: app, stdio: 'ignore', timeout: 600_000, killSignal: 'SIGKILL' });
	return dir;
}

let own;
/** The folder of a full demo build. Read-only: other test files serve the same folder. */
export function demoDist() {
	if (process.env[SHARED]) return process.env[SHARED];
	if (!own) {
		own = build();
		process.on('exit', () => rmSync(own, { recursive: true, force: true }));
	}
	return own;
}

const fixtures = new Map();
/**
 * The folder of a build of test/<name>/, with test/fixture.vite.config.js when `config` (the Svelte and Angular
 * wrapper fixtures). Read-only: under test/run.mjs other test files and browser passes serve the same folder.
 */
export function fixtureDist(name, { config = false } = {}) {
	const key = config ? `${name}-config` : name;
	const args = [join(app, 'test', name), ...(config ? ['--config', 'test/fixture.vite.config.js'] : [])];
	const cache = process.env[FIXTURES];
	if (!cache) {
		if (!fixtures.has(key)) {
			const dir = build(args, tmpdir(), `fs-${name}-`);
			fixtures.set(key, dir);
			process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
		}
		return fixtures.get(key);
	}
	const dir = join(cache, key);
	if (existsSync(dir)) return dir;
	mkdirSync(cache, { recursive: true });
	// Two files that need the same fixture at once both build it; the first rename wins and the other copy goes.
	const built = build(args, cache, `${key}-`);
	try {
		renameSync(built, dir);
	} catch (e) {
		rmSync(built, { recursive: true, force: true });
		if (!existsSync(dir)) throw e;
	}
	return dir;
}

let suite;
export function globalSetup() {
	suite = build();
	process.env[SHARED] = suite;
	process.env[FIXTURES] = join(process.env.TMPDIR ?? tmpdir(), 'fixtures');
}

export function globalTeardown() {
	rmSync(suite, { recursive: true, force: true });
}
