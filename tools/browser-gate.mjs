// Shared skip decision and browser launch for browser tests and tools. A missing browser or missing tools/node_modules
// fails the test file by default, so `pnpm check` cannot pass without running any browser assertion.
// FLOWACT_SKIP_BROWSER=1 turns the failure into a skip, for machines that cannot run a browser.
// FLOWACT_BROWSER picks the browser: chromium (the installed Chrome, the default), firefox or webkit (Playwright's
// builds for the pinned playwright-core).
import { spawn } from 'node:child_process';
import { accessSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export const OPT_OUT = 'FLOWACT_SKIP_BROWSER';
export const BROWSERS = ['chromium', 'firefox', 'webkit'];
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const tools = new URL('package.json', import.meta.url).pathname;

/** The browser `launch()` starts, from FLOWACT_BROWSER. */
export function browserName(env = process.env) {
	const name = env.FLOWACT_BROWSER || 'chromium';
	if (!BROWSERS.includes(name)) throw new Error(`FLOWACT_BROWSER=${name}: use one of ${BROWSERS.join(', ')}`);
	return name;
}

/**
 * True in Chrome. Elsewhere skips `t` and returns false, so the test returns before the part that needs the Chrome
 * DevTools Protocol (touch input, CPU throttling, heap, coverage, the accessibility tree), which Playwright has only in
 * Chrome. Called where that part starts, so the steps before it still run in every browser.
 * @param {{ skip: (msg: string) => void }} t
 */
export function cdpGate(t, env = process.env) {
	if (browserName(env) === 'chromium') return true;
	t.skip('needs the Chrome DevTools Protocol, which Playwright has only in Chrome');
	return false;
}

export function browserSkip({ env = process.env, chromePath = chrome, toolsPackage = tools } = {}) {
	const missing = [];
	const name = browserName(env);
	const req = createRequire(toolsPackage);
	const deps = ['playwright-core', 'axe-core'].filter((dep) => { try { req.resolve(dep); return false; } catch { return true; } });
	if (name === 'chromium') {
		try { accessSync(chromePath); } catch { missing.push(`Chrome not found at ${chromePath} (set CHROME_PATH)`); }
	} else if (!deps.includes('playwright-core')) {
		const path = req('playwright-core')[name].executablePath();
		try { accessSync(path); } catch { missing.push(`${name} not found at ${path}: run (cd tools && npx playwright-core install ${name})`); }
	}
	if (deps.length) missing.push(`tools/node_modules lacks ${deps.join(', ')}: run (cd tools && npm ci)`);
	if (!missing.length) return false;
	const reason = missing.join('; ');
	if (env[OPT_OUT] === '1') return `${reason} (${OPT_OUT}=1)`;
	throw new Error(`${reason}. On a machine that cannot run a browser, set ${OPT_OUT}=1 to skip browser tests.`);
}

/** playwright-core, or `file` inside the same playwright-core package. */
function playwright(file) {
	const req = createRequire(import.meta.url);
	for (const from of [process.env.PLAYWRIGHT_CORE, 'playwright-core']) {
		let main;
		try { main = req.resolve(from); } catch { continue; }
		return req(file ? join(dirname(main), file) : main);
	}
	throw new Error('playwright-core not found; set PLAYWRIGHT_CORE');
}

/**
 * Launch options that add MacAppCodeSignClone to Playwright's own --disable-features switch. Chrome keeps only the last
 * --disable-features switch, so a second one would drop Playwright's list. The list is read from Playwright's module,
 * which its package exports do not list, so the path is required directly.
 */
function chromeFeatureArgs(options = {}) {
	const { chromiumSwitches } = playwright('lib/server/chromium/chromiumSwitches.js');
	const own = chromiumSwitches().find((a) => a.startsWith('--disable-features='));
	if (!own) throw new Error('playwright-core has no --disable-features switch; update chromeFeatureArgs in tools/browser-gate.mjs');
	return { ignoreDefaultArgs: [...(options.ignoreDefaultArgs ?? []), own], args: [...(options.args ?? []), `${own},MacAppCodeSignClone`] };
}

/**
 * Waits until this process is the only one on this machine running browser tests, and holds that place until it
 * ends or calls the function this returns. Runs side by side (several agents, several worktrees) load the host until timing gates retry and page loads
 * time out, so every browser runner takes this first. The lock is a folder holding the owner's pid; a lock whose pid
 * is gone (a runner killed by SIGKILL) is taken over. FLOWACT_SUITE_LOCK moves it (the runner's own tests).
 * `stopped` lets a runner that caught a signal leave instead of waiting on.
 * Runners take it in the order they came: each writes a ticket to `<lock>.queue` again at every look, and waits for the
 * older tickets written in the last minute. A runner that is gone writes no more, so its ticket runs out.
 * Limit: polls every 5 s, and a hung owner holds the lock until it is killed (remove the folder by hand to go past
 * it).
 */
export async function suiteLock({ lock = process.env.FLOWACT_SUITE_LOCK || '/tmp/flowact-browser-suite.lock', stopped = () => false } = {}) {
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
	const queue = `${lock}.queue`;
	const ticket = `${String(Date.now()).padStart(15, '0')}-${process.pid}`;
	const leave = () => rmSync(join(queue, ticket), { force: true });
	mkdirSync(queue, { recursive: true });
	process.on('exit', leave);
	const free = () => rmSync(lock, { recursive: true, force: true });
	/** The pid of the first runner in line, 0 when it is this one. */
	const ahead = () => {
		writeFileSync(join(queue, ticket), '');
		for (const t of readdirSync(queue).sort()) {
			if (t >= ticket) break;
			// A ticket that goes between the two reads is one less to wait for.
			const at = statSync(join(queue, t), { throwIfNoEntry: false })?.mtimeMs ?? 0;
			if (Date.now() - at < 60_000) return Number(t.split('-')[1]);
			rmSync(join(queue, t), { force: true });
		}
		return 0;
	};
	for (let said = false; ;) {
		const before = ahead();
		if (before) {
			if (!said) console.log(`# waiting for the browser tests run by pid ${before} (${lock})`);
			said = true;
			if (stopped()) process.exit(1);
			await sleep(5000);
			continue;
		}
		try {
			mkdirSync(lock);
			writeFileSync(join(lock, 'pid'), String(process.pid));
			process.on('exit', free);
			process.off('exit', leave);
			leave();
			if (stopped()) process.exit(1);
			return () => {
				process.off('exit', free);
				free();
			};
		} catch (e) {
			// ENOENT from the pid write: another runner took the lock over after this mkdir. From mkdir: the folder that
			// holds the lock is gone, and waiting would never end.
			if (e.code !== 'EEXIST' && !(e.code === 'ENOENT' && e.syscall !== 'mkdir')) throw e;
		}
		let owner = 0;
		try { owner = Number(readFileSync(join(lock, 'pid'), 'utf8')); } catch {}
		let alive = false;
		try { alive = owner > 0 && process.kill(owner, 0); } catch (e) { alive = e.code === 'EPERM'; }
		if (!alive) {
			// A runner between mkdir and writing its pid reads as gone; one more look after a pause tells them apart.
			await sleep(1000);
			try { if (Number(readFileSync(join(lock, 'pid'), 'utf8')) !== owner) continue; } catch {}
			rmSync(lock, { recursive: true, force: true });
			continue;
		}
		if (!said) console.log(`# waiting for the browser tests run by pid ${owner} (${lock})`);
		said = true;
		if (stopped()) process.exit(1);
		await sleep(5000);
	}
}

/**
 * Runs the sh `script` once this process ends, however it ends: sh holds a pipe from this process, and the pipe closes
 * also on SIGKILL, which skips exit handlers. `args` reach the script as $1, $2 and so on. Returns a function that
 * cancels it. Windows has no sh, and only a throwaway CI machine runs this there, so nothing is cleaned up.
 */
export function lifeline(script, ...args) {
	if (process.platform === 'win32') return () => {};
	const sh = spawn('/bin/sh', ['-c', `cat >/dev/null; ${script}`, 'sh', ...args], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
	sh.unref();
	sh.stdin.unref();
	return () => { try { process.kill(-sh.pid, 'SIGKILL'); } catch {} };
}

// Permissions Playwright's Firefox and WebKit do not know. Their pages use the clipboard without them.
const UNKNOWN = { firefox: ['clipboard-read', 'clipboard-write'], webkit: ['clipboard-write'] };
// WebKit on macOS moves Tab focus only between text fields and lists unless the user turns on full keyboard access,
// which it reads from the system preferences alone. Option+Tab moves it as Tab does in Chrome and Firefox.
const OPTION_TAB = { Tab: 'Alt+Tab', 'Shift+Tab': 'Alt+Shift+Tab' };

/**
 * Bounds `browser.close()`. Playwright (1.58.2) can drop the browser and never answer the close: seen in an
 * `after()` hook, which no timeout of the test runner covers, so one file held the machine's lock with nothing running.
 * A browser that still lives after `ms` goes with this process, as one that was never closed does.
 */
export function boundClose(browser, ms = 15_000) {
	const close = browser.close.bind(browser);
	browser.close = async (options) => {
		let timer;
		const late = new Promise((r) => { timer = setTimeout(r, ms); });
		try { await Promise.race([close(options), late]); } finally { clearTimeout(timer); }
	};
	return browser;
}

/** Gives every page of a Firefox or WebKit `browser` what a Chrome page has without asking, so a test reads the same. */
function likeChrome(browser, name) {
	const known = (permissions) => permissions?.filter((p) => !UNKNOWN[name].includes(p));
	const newContext = browser.newContext.bind(browser);
	// Browser.newPage makes its context through this.newContext.
	browser.newContext = async (options = {}) => {
		// Playwright's Firefox starts pages in en-GB, where Chrome follows the system locale.
		const context = await newContext({ ...(name === 'firefox' && { locale: Intl.DateTimeFormat().resolvedOptions().locale }), ...options, permissions: known(options.permissions) });
		const grant = context.grantPermissions.bind(context);
		context.grantPermissions = (permissions, o) => grant(known(permissions), o);
		if (name === 'webkit') {
			context.on('page', (page) => {
				const press = page.keyboard.press.bind(page.keyboard);
				page.keyboard.press = (key, o) => press(OPTION_TAB[key] ?? key, o);
			});
		}
		return context;
	};
	return browser;
}

/**
 * Pages one WebKit makes before the browser returned by `launch()` starts another. Playwright's WebKit on macOS
 * (webkit-2248) hangs making its 70th page, in one context or many, so a long test file stalled about 69 tests in.
 */
export const PAGES_PER_WEBKIT = 50;

/**
 * A browser that makes new contexts in the browser `start()` gives, and calls `start()` again once that browser made
 * `pages` pages. A replaced browser closes when its last context does.
 */
export async function relaunching(start, pages = PAGES_PER_WEBKIT) {
	let current = await start();
	let made = 0;
	/** Open contexts of each browser started. */
	const open = new Map([[current, 0]]);
	const retire = (b) => {
		if (b === current || open.get(b)) return;
		open.delete(b);
		b.close().catch(() => {});
	};
	const newContext = async (options) => {
		if (made >= pages) {
			const old = current;
			current = await start();
			open.set(current, 0);
			made = 0;
			retire(old);
		}
		const b = current;
		const context = await b.newContext(options);
		open.set(b, open.get(b) + 1);
		context.on('page', () => void (b === current && made++));
		context.on('close', () => {
			open.set(b, open.get(b) - 1);
			retire(b);
		});
		return context;
	};
	const newPage = async (options) => {
		const context = await newContext(options);
		const page = await context.newPage();
		page.on('close', () => context.close().catch(() => {}));
		return page;
	};
	const close = () => Promise.all([...open.keys()].map((b) => b.close()));
	return new Proxy(current, {
		get(_, key) {
			if (key === 'newContext') return newContext;
			if (key === 'newPage') return newPage;
			if (key === 'close') return close;
			const value = current[key];
			return typeof value === 'function' ? value.bind(current) : value;
		},
	});
}

/** A headless browser (see `browserName`) that dies with this process, also when this process dies by SIGKILL. */
export async function launch(options = {}) {
	const name = browserName();
	// Firefox and WebKit exit when their pipe to this process closes, also on SIGKILL; Chrome does not.
	if (name === 'firefox') return boundClose(likeChrome(await playwright().firefox.launch({ headless: true, ...options }), name));
	if (name === 'webkit') return relaunching(async () => boundClose(likeChrome(await playwright().webkit.launch({ headless: true, ...options }), name)));
	// MacAppCodeSignClone off: Chrome does not hard-link its app into a code_sign_clone folder, which a killed Chrome
	// leaves behind.
	const start = () => playwright().chromium.launch({ executablePath: chrome, headless: true, ...options, ...chromeFeatureArgs(options) });
	// macOS Chrome hard-links its app into a code_sign_clone folder; a Chrome starting meanwhile can resolve its
	// framework through another instance's clone and abort in dyld. That is a race between Chromes, so start once more.
	const browser = await start().catch((e) => { if (/code_sign_clone/.test(e.message)) return start(); throw e; });
	const cdp = await browser.newBrowserCDPSession();
	const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
	await cdp.detach();
	const pid = processInfo.find((p) => p.type === 'browser').id;
	// Playwright puts Chrome in a process group of its own and stops it only from exit handlers, which SIGKILL skips,
	// and Chrome keeps running after its DevTools pipe closes.
	browser.on('disconnected', lifeline(`kill -s KILL -- -${pid}`));
	return boundClose(browser);
}
