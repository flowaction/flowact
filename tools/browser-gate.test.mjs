import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { boundClose, BROWSERS, browserName, browserSkip, cdpGate, launch, OPT_OUT, PAGES_PER_WEBKIT, relaunching } from './browser-gate.mjs';

const present = process.execPath;
const noChrome = '/nonexistent/chrome';

function emptyTools(fn) {
	const dir = mkdtempSync(join(tmpdir(), 'fs-tools-'));
	try {
		writeFileSync(join(dir, 'package.json'), '{}');
		return fn(join(dir, 'package.json'));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('missing Chrome fails by default and names the opt-out', () => {
	assert.throws(() => browserSkip({ env: {}, chromePath: noChrome }), (e) => e.message.includes(noChrome) && e.message.includes(`${OPT_OUT}=1`));
});

test('missing Chrome skips with the reason when the opt-out is set', () => {
	const skip = browserSkip({ env: { [OPT_OUT]: '1' }, chromePath: noChrome });
	assert.match(skip, /Chrome not found/);
	assert.match(skip, new RegExp(`${OPT_OUT}=1`));
});

test('only the value 1 opts out', () => {
	assert.throws(() => browserSkip({ env: { [OPT_OUT]: 'true' }, chromePath: noChrome }));
});

test('FLOWACT_BROWSER names one of chromium, firefox, webkit, and Chrome by default', () => {
	assert.equal(browserName({}), 'chromium');
	assert.equal(browserName({ FLOWACT_BROWSER: 'webkit' }), 'webkit');
	assert.throws(() => browserName({ FLOWACT_BROWSER: 'chrome' }), /use one of chromium, firefox, webkit/);
});

test('cdpGate lets a test on in Chrome and skips it with the reason in Firefox and WebKit', () => {
	const skipped = [];
	const t = { skip: (msg) => skipped.push(msg) };
	assert.equal(cdpGate(t, {}), true);
	assert.deepEqual(skipped, []);
	assert.deepEqual([cdpGate(t, { FLOWACT_BROWSER: 'firefox' }), cdpGate(t, { FLOWACT_BROWSER: 'webkit' })], [false, false]);
	assert.equal(skipped.length, 2);
	assert.match(skipped[0], /Chrome DevTools Protocol/);
});

test('the WebKit browser starts another WebKit for new contexts every PAGES_PER_WEBKIT pages, and closes the old one after its last context', async () => {
	const { EventEmitter } = await import('node:events');
	const started = [];
	const start = async () => {
		const b = { id: started.length, closed: false, async close() { this.closed = true; }, version: () => `v${b.id}` };
		b.newContext = async () => {
			const context = new EventEmitter();
			context.browser = b;
			context.newPage = async () => (context.emit('page'), {});
			context.close = async () => context.emit('close');
			return context;
		};
		started.push(b);
		return b;
	};
	const browser = await relaunching(start, 3);
	const held = await browser.newContext();
	for (let i = 0; i < 3; i++) {
		const context = await browser.newContext();
		await context.newPage();
		await context.close();
	}
	assert.equal(browser.version(), 'v0', 'other members come from the current browser');
	const next = await browser.newContext();
	assert.equal(next.browser.id, 1, 'the context after 3 pages comes from a new browser');
	assert.equal(started[0].closed, false, 'the old browser stays while a context of it is open');
	await held.close();
	assert.equal(started[0].closed, true, 'and closes with its last context');
	assert.equal(browser.version(), 'v1');
	await browser.close();
	assert.equal(started[1].closed, true, 'close closes the current browser');
	assert.equal(PAGES_PER_WEBKIT < 69, true, 'below the 70th page that hangs');
});

test('a browser close that never answers ends all the same; one that fails still fails', { timeout: 5000 }, async () => {
	await boundClose({ close: () => new Promise(() => {}) }, 50).close();
	await assert.rejects(boundClose({ close: async () => { throw new Error('refused'); } }).close(), /refused/);
	const got = [];
	await boundClose({ close: async (options) => void got.push(options) }).close({ reason: 'done' });
	assert.deepEqual(got, [{ reason: 'done' }]);
});

test('missing tools/node_modules says to run npm ci in tools/', () => {
	emptyTools((toolsPackage) => {
		assert.throws(() => browserSkip({ env: {}, chromePath: present, toolsPackage }), /playwright-core, axe-core: run \(cd tools && npm ci\)/);
	});
});

const root = new URL('..', import.meta.url).pathname;
const sources = (pattern) => globSync(pattern, { cwd: root, exclude: (p) => p.includes('node_modules') }).map((f) => [f, readFileSync(join(root, f), 'utf8')]);

test('every browser test under apps/ and packages/ takes its skip from browserSkip and its Chrome path from the gate', () => {
	const launching = sources('{apps,packages}/**/*.test.mjs').filter(([, src]) => /\blaunch\(/.test(src));
	assert.ok(launching.length > 0, 'found the browser tests');
	const bypass = launching.filter(([, src]) => !/\bbrowserSkip\(\)/.test(src) || /process\.env\.CHROME_PATH|Google Chrome\.app/.test(src)).map(([f]) => f);
	assert.deepEqual(bypass, []);
});

/** The arguments of the call whose `(` ends before `start` in `src`, and the index after its `)`. */
function callArgs(src, start) {
	const args = [];
	let depth = 1;
	let i = start;
	for (; i < src.length && depth; i++) {
		const c = src[i];
		if (`'"\``.includes(c)) {
			while (++i < src.length && src[i] !== c) if (src[i] === '\\') i++;
			continue;
		}
		if ('([{'.includes(c)) depth++;
		else if (')]}'.includes(c)) depth--;
		if ((depth === 1 && c === ',') || !depth) {
			args.push(src.slice(start, i).trim());
			start = i + 1;
		}
	}
	return { args, end: i };
}

/** Lines in `src` where an assert other than assert.ok takes a Playwright handle, directly or through a variable. */
function handleAsserts(src) {
	const unwrap = (e) => (e.startsWith('(') && callArgs(e, 1).end === e.length ? unwrap(e.slice(1, -1).trim()) : e);
	// A handle when the last call is one that returns a handle, so `.then()` or `.length` after it is not.
	const isHandle = (e) => {
		e = unwrap(e);
		const last = [...e.matchAll(/\.(?:\$\$?|waitForSelector|elementHandles?|evaluateHandle)\(/g)].at(-1);
		return Boolean(last) && callArgs(e, last.index + last[0].length).end === e.length;
	};
	const bound = new Set([...src.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*([^;\n]+)/g)].filter((m) => isHandle(m[2].trim().replace(/;$/, ''))).map((m) => m[1]));
	return [...src.matchAll(/\bassert\.(?!ok\b)\w+\(/g)]
		.filter((m) => callArgs(src, m.index + m[0].length).args.some((a) => isHandle(a) || bound.has(unwrap(a))))
		.map((m) => src.slice(0, m.index).split('\n').length);
}

test('no browser test asserts on a Playwright element handle', () => {
	// A failing assert.equal(handle, null) makes node inspect Playwright's object graph for the message: 16 GB, then
	// SIGKILL with no output. assert.ok(handle) fails only on null, so it is safe.
	const forms = [
		"assert.equal(await tab.$('a'), null);",
		"assert.equal(null, await tab.$$('a'), 'second argument');",
		"assert.equal((await tab.$('a')), null);",
		"assert.notEqual(await tab.mainFrame().$('a'), null);",
		"assert.equal(await tab.locator('a').elementHandle(), null);",
		"assert.deepEqual(await tab.waitForSelector('a'), {});",
		"const box = await tab.$('a');\nassert.equal(box, null);",
		"const x = 1;\nassert.equal(\n  await tab.$(`a(${x}`),\n  null,\n);",
	];
	assert.deepEqual(forms.map(handleAsserts), [[1], [1], [1], [1], [1], [1], [2], [2]], 'every form is found');
	const safe = [
		"assert.equal((await tab.$('a')) === null, true, 'a, b (');",
		"assert.ok(await tab.$('a'));",
		"assert.equal(await tab.$eval('a', (e) => e.id), 'x');",
		"const n = (await tab.$$('a')).length;\nassert.equal(n, 2);",
		"assert.equal(await tab.$('a').then((h) => h === null), true);",
	];
	assert.deepEqual(safe.map(handleAsserts), [[], [], [], [], []], 'a compared handle, assert.ok, $eval, a count and a .then() pass');
	const found = sources('{apps,packages}/**/*.test.mjs').flatMap(([f, src]) => handleAsserts(src).map((line) => `${f}:${line}`));
	assert.deepEqual(found, [], 'compare (await tab.$(sel)) === null or a $$eval count instead');
});

test('Chrome starts only through launch(), so it dies with the process that started it', () => {
	// A probe run by hand, outside every check, opts out with a first line `// browser-gate: exempt`.
	const direct = sources('{apps,packages,tools}/**/*.mjs').filter(([f, src]) => f !== 'tools/browser-gate.mjs' && !src.startsWith('// browser-gate: exempt') && /chromium\.launch/.test(src)).map(([f]) => f);
	assert.deepEqual(direct, []);
});

test('Chrome from launch() exits when the process that started it dies by SIGKILL', { skip: browserSkip() }, async () => {
	const gate = new URL('browser-gate.mjs', import.meta.url).href;
	const script = `import { launch } from ${JSON.stringify(gate)};
const browser = await launch();
await (await browser.newPage()).setContent('<p>open</p>');
const cdp = await browser.newBrowserCDPSession();
const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
console.log(processInfo.find((p) => p.type === 'browser').id);`;
	// Playwright's profile and artifacts folders outlive a SIGKILL; they go to a temp folder of this test.
	const temp = mkdtempSync(join(tmpdir(), 'fs-kill-'));
	const child = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TMPDIR: temp }, stdio: ['ignore', 'pipe', 'inherit'] });
	const pid = Number(String((await once(child.stdout, 'data'))[0]));
	const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
	try {
		assert.ok(alive(), 'Chrome runs while its process lives');
		child.kill('SIGKILL');
		const deadline = Date.now() + 10_000;
		while (alive() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
		assert.ok(!alive(), `Chrome ${pid} outlived the SIGKILLed process`);
	} finally {
		child.kill('SIGKILL');
		try { if (alive()) process.kill(-pid, 'SIGKILL'); } catch {}
		rmSync(temp, { recursive: true, force: true });
	}
});

for (const name of ['firefox', 'webkit']) {
	const env = { ...process.env, FLOWACT_BROWSER: name };
	// Firefox and WebKit may be missing, so a machine without them skips this.
	test(`${name} from launch() exits with its process group when the process that started it dies by SIGKILL`, { skip: browserSkip({ env: { ...env, [OPT_OUT]: '1' } }) }, async () => {
		const gate = new URL('browser-gate.mjs', import.meta.url).href;
		const script = `import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { launch } from ${JSON.stringify(gate)};
const browser = await launch();
await (await browser.newPage()).setContent('<p>open</p>');
const path = createRequire(${JSON.stringify(gate)})('playwright-core')[${JSON.stringify(name)}].executablePath();
console.log(execFileSync('pgrep', ['-P', String(process.pid), '-f', path], { encoding: 'utf8', timeout: 10_000, killSignal: 'SIGKILL' }).trim());`;
		const temp = mkdtempSync(join(tmpdir(), 'fs-kill-'));
		const child = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { ...env, TMPDIR: temp }, stdio: ['ignore', 'pipe', 'inherit'] });
		const pid = Number(String((await once(child.stdout, 'data'))[0]));
		const alive = () => { try { process.kill(-pid, 0); return true; } catch { return false; } };
		try {
			assert.ok(pid > 0 && alive(), `${name} runs while its process lives`);
			child.kill('SIGKILL');
			const deadline = Date.now() + 10_000;
			while (alive() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
			assert.ok(!alive(), `${name} group ${pid} outlived the SIGKILLed process`);
		} finally {
			child.kill('SIGKILL');
			try { if (pid > 0) process.kill(-pid, 'SIGKILL'); } catch {}
			rmSync(temp, { recursive: true, force: true });
		}
	});
}

for (const name of ['firefox', 'webkit']) {
	test(`${name} pages from launch() take the system locale, Tab to every control, and accept Chrome's clipboard permissions`, { skip: browserSkip({ env: { ...process.env, FLOWACT_BROWSER: name, [OPT_OUT]: '1' } }) }, async () => {
		const before = process.env.FLOWACT_BROWSER;
		process.env.FLOWACT_BROWSER = name;
		const browser = await launch().finally(() => { if (before === undefined) delete process.env.FLOWACT_BROWSER; else process.env.FLOWACT_BROWSER = before; });
		try {
			const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
			await context.grantPermissions(['clipboard-read', 'clipboard-write']);
			for (const page of [await context.newPage(), await browser.newPage()]) {
				await page.setContent('<input id="a"><button id="b">b</button><a id="c" href="#c">c</a>');
				const focus = [];
				for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
					await page.keyboard.press(key);
					focus.push(await page.evaluate(() => document.activeElement.id));
				}
				assert.deepEqual(focus, ['a', 'b', 'c', 'b']);
				assert.equal(await page.evaluate(() => navigator.language), Intl.DateTimeFormat().resolvedOptions().locale);
			}
		} finally {
			await browser.close();
		}
	});
}

test('a demo test runner killed by SIGKILL leaves no temp folder, test pass, or Chrome behind', { skip: browserSkip() }, async () => {
	// A copy of the runner, its build module and the gate, over two small test files and a pnpm that only makes the
	// build folder. The parallel file holds a Chrome open until it is killed.
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const pidsFile = join(root, 'pids.json');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	for (const f of ['run.mjs', 'demo-dist.mjs']) cpSync(new URL(`../apps/demo/test/${f}`, import.meta.url), join(app, f));
	cpSync(new URL('browser-gate.mjs', import.meta.url), join(root, 'tools/browser-gate.mjs'));
	symlinkSync(new URL('node_modules', import.meta.url).pathname, join(root, 'tools/node_modules'));
	writeFileSync(join(root, 'bin/pnpm'), '#!/bin/sh\nwhile [ "$1" != --outDir ]; do shift; done\nmkdir -p "$2" && touch "$2/index.html"\n', { mode: 0o755 });
	writeFileSync(join(app, 'clock.test.mjs'), "import { test } from 'node:test';\ntest('timed', () => Date.now());\n");
	writeFileSync(join(app, 'hold.test.mjs'), `import { test } from 'node:test';
import { writeFileSync } from 'node:fs';
import { launch } from '../../../tools/browser-gate.mjs';
test('holds Chrome open', async () => {
	const browser = await launch();
	const cdp = await browser.newBrowserCDPSession();
	const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
	writeFileSync(${JSON.stringify(pidsFile)}, JSON.stringify({ file: process.pid, pass: process.ppid, chrome: processInfo.find((p) => p.type === 'browser').id }));
	await new Promise(() => {});
});
`);
	const env = { ...process.env, TMPDIR: temp, FLOWACT_SUITE_LOCK: join(root, 'suite.lock'), PATH: `${join(root, 'bin')}:${process.env.PATH}`, FLOWACT_TEST_CONCURRENCY: '1' };
	delete env.FLOWACT_DEMO_DIST;
	delete env.NODE_TEST_CONTEXT;
	const runner = spawn(process.execPath, [join(app, 'run.mjs')], { env, stdio: 'ignore' });
	const run = () => readdirSync(temp).map((n) => [n, readdirSync(join(temp, n)).map((m) => m.replace(/-\w+$/, '-'))]);
	const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
	const until = async (done, ms) => {
		for (const end = Date.now() + ms; !done() && Date.now() < end;) await new Promise((r) => setTimeout(r, 100));
	};
	let pids = {};
	try {
		await until(() => existsSync(pidsFile), 60_000);
		pids = JSON.parse(readFileSync(pidsFile, 'utf8'));
		const [[folder, inside]] = run();
		assert.match(folder, /^fs-test-/, 'one run folder in TMPDIR');
		// Chrome on Linux also makes its own com.google.Chrome.* (Chromium: org.chromium.Chromium.*) folder there.
		assert.deepEqual(inside.filter((n) => !/^(com\.google\.Chrome|org\.chromium\.Chromium)\./.test(n)).sort(), ['fs-demo-', 'playwright-artifacts-', 'playwright_chromiumdev_profile-'], 'the build and Playwright\'s folders are in it');
		assert.ok(Object.values(pids).every(alive), 'the pass, its test file and Chrome run');
		runner.kill('SIGKILL');
		const left = () => ({ processes: Object.entries(pids).filter(([, pid]) => alive(pid)).map(([k]) => k), temp: readdirSync(temp) });
		await until(() => !left().processes.length && !left().temp.length, 10_000);
		assert.deepEqual(left(), { processes: [], temp: [] });
	} finally {
		runner.kill('SIGKILL');
		for (const pid of [pids.pass, pids.file]) if (pid && alive(pid)) process.kill(pid, 'SIGKILL');
		try { if (pids.chrome && alive(pids.chrome)) process.kill(-pids.chrome, 'SIGKILL'); } catch {}
		rmSync(root, { recursive: true, force: true });
	}
});

test('a process killed by SIGKILL during the demo build leaves no build folder: the build dies with it', async () => {
	// A copy of the build module and the gate over a pnpm that writes the build folder 2 s after it starts, as a build
	// that outlived its process would.
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const started = join(root, 'started');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	cpSync(new URL('../apps/demo/test/demo-dist.mjs', import.meta.url), join(app, 'demo-dist.mjs'));
	cpSync(new URL('browser-gate.mjs', import.meta.url), join(root, 'tools/browser-gate.mjs'));
	writeFileSync(join(root, 'bin/pnpm'), `#!/bin/sh\nwhile [ "$1" != --outDir ]; do shift; done\ntouch ${JSON.stringify(started)}\nsleep 2\nmkdir -p "$2" && touch "$2/index.html"\n`, { mode: 0o755 });
	const env = { ...process.env, TMPDIR: temp, PATH: `${join(root, 'bin')}:${process.env.PATH}` };
	delete env.FLOWACT_DEMO_DIST;
	const build = spawn(process.execPath, ['--input-type=module', '-e', `import { demoDist } from ${JSON.stringify(join(app, 'demo-dist.mjs'))}; demoDist();`], { env, stdio: 'ignore' });
	const until = async (done, ms) => {
		for (const end = Date.now() + ms; !done() && Date.now() < end;) await new Promise((r) => setTimeout(r, 100));
	};
	try {
		await until(() => existsSync(started), 10_000);
		assert.ok(existsSync(started), 'the build started');
		build.kill('SIGKILL');
		await new Promise((r) => setTimeout(r, 3000));
		assert.deepEqual(readdirSync(temp), [], 'nothing in TMPDIR after the build would have written its folder');
	} finally {
		build.kill('SIGKILL');
		rmSync(root, { recursive: true, force: true });
	}
});

test('a Chrome start that aborts in a code_sign_clone folder is started once more; other start failures are not', { skip: browserSkip() }, async () => {
	// A stand-in for Chrome that fails its first start the way a Chrome racing another instance's clone does, then
	// starts the real Chrome. `false` stands in for any other failure.
	const dir = mkdtempSync(join(tmpdir(), 'fs-clone-'));
	const real = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
	const fake = join(dir, 'chrome');
	writeFileSync(fake, `#!/bin/sh\nif [ ! -e ${JSON.stringify(join(dir, 'once'))} ]; then touch ${JSON.stringify(join(dir, 'once'))}; echo "dyld: Library not loaded. Referenced from: /x/com.google.Chrome.code_sign_clone/code_sign_clone.a/Google Chrome" >&2; kill -ABRT $$; fi\nexec ${JSON.stringify(real)} "$@"\n`, { mode: 0o755 });
	const gate = new URL('browser-gate.mjs', import.meta.url).href;
	const script = `import { launch } from ${JSON.stringify(gate)};
const browser = await launch().catch((e) => { console.log('failed', e.message.split('\\n')[0]); process.exit(0); });
console.log('started', browser.version().length > 0);
await browser.close();`;
	const run = (chrome) => new Promise((resolve) => {
		const child = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, CHROME_PATH: chrome }, stdio: ['ignore', 'pipe', 'inherit'] });
		let out = '';
		child.stdout.on('data', (d) => (out += d));
		child.on('exit', () => resolve(out.trim()));
	});
	try {
		assert.equal(await run(fake), 'started true', 'the second start runs Chrome');
		assert.match(await run('/usr/bin/false'), /^failed /, 'a start that fails another way is not repeated');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("launch passes one --disable-features flag with Playwright's list and MacAppCodeSignClone", { skip: browserName() !== 'chromium' ? 'a Chrome switch' : browserSkip() }, async () => {
	const pw = join(createRequire(import.meta.url).resolve('playwright-core/package.json'), '..');
	const { chromiumSwitches } = createRequire(import.meta.url)(join(pw, 'lib/server/chromium/chromiumSwitches.js'));
	const own = chromiumSwitches().filter((a) => a.startsWith('--disable-features='));
	assert.equal(own.length, 1, "Playwright's default switches hold one --disable-features");
	const browser = await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
	try {
		const cdp = await browser.newBrowserCDPSession();
		const { arguments: args } = await cdp.send('Browser.getBrowserCommandLine');
		await cdp.detach();
		const flags = args.filter((a) => a.startsWith('--disable-features='));
		assert.equal(flags.length, 1, `Chrome keeps only the last --disable-features switch: ${flags.join(' ')}`);
		const features = (flag) => flag.slice('--disable-features='.length).split(',').sort();
		assert.deepEqual(features(flags[0]), [...features(own[0]), 'MacAppCodeSignClone'].sort());
		assert.ok(!args.includes('--hide-scrollbars'), "the caller's ignoreDefaultArgs still apply");
	} finally {
		await browser.close();
	}
});

test('the demo test runner runs only the files it is given, and skips a pass that has none', async () => {
	// A copy of the runner over one timed and two other test files, each of which logs its name when it runs, and a pnpm
	// that only makes the build folder.
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const ran = join(root, 'ran.txt');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	for (const f of ['run.mjs', 'demo-dist.mjs']) cpSync(new URL(`../apps/demo/test/${f}`, import.meta.url), join(app, f));
	cpSync(new URL('browser-gate.mjs', import.meta.url), join(root, 'tools/browser-gate.mjs'));
	symlinkSync(new URL('node_modules', import.meta.url).pathname, join(root, 'tools/node_modules'));
	writeFileSync(join(root, 'bin/pnpm'), '#!/bin/sh\nwhile [ "$1" != --outDir ]; do shift; done\nmkdir -p "$2" && touch "$2/index.html"\n', { mode: 0o755 });
	const logs = (name, body = '') => `import { test } from 'node:test';\nimport { appendFileSync } from 'node:fs';\ntest('${name}', () => { ${body}appendFileSync(${JSON.stringify(ran)}, '${name}\\n'); });\n`;
	writeFileSync(join(app, 'clock.test.mjs'), logs('clock', 'Date.now(); '));
	writeFileSync(join(app, 'a.test.mjs'), logs('a'));
	writeFileSync(join(app, 'b.test.mjs'), logs('b'));
	const env = { ...process.env, TMPDIR: temp, FLOWACT_SUITE_LOCK: join(root, 'suite.lock'), PATH: `${join(root, 'bin')}:${process.env.PATH}`, FLOWACT_BROWSERS: 'chromium' };
	delete env.FLOWACT_DEMO_DIST;
	delete env.NODE_TEST_CONTEXT;
	const run = async (...files) => {
		rmSync(ran, { force: true });
		const runner = spawn(process.execPath, [join(app, 'run.mjs'), ...files], { env, stdio: ['ignore', 'pipe', 'inherit'] });
		let out = '';
		runner.stdout.on('data', (d) => (out += d));
		const [code] = await once(runner, 'exit');
		return { code, passes: out.split('\n').filter((l) => /^# (timed|parallel)/.test(l)).map((l) => l.split(',')[0]), ran: existsSync(ran) ? readFileSync(ran, 'utf8').split('\n').filter(Boolean).sort() : [] };
	};
	try {
		assert.deepEqual(await run('test/a.test.mjs'), { code: 0, passes: ['# parallel: 1 files'], ran: ['a'] });
		assert.deepEqual(await run('test/clock.test.mjs'), { code: 0, passes: ['# timed: 1 files'], ran: ['clock'] });
		assert.deepEqual(await run(), { code: 0, passes: ['# timed: 1 files', '# parallel: 2 files'], ran: ['a', 'b', 'clock'] });
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test('the demo test runner waits for a live lock, takes over a dead one, and builds a fixture once for every file and browser', async () => {
	// A copy of the runner over two files that serve the same fixture, and a pnpm that logs each build and only makes
	// the build folder.
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const builds = join(root, 'builds.txt');
	const lock = join(root, 'suite.lock');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	for (const f of ['run.mjs', 'demo-dist.mjs']) cpSync(new URL(`../apps/demo/test/${f}`, import.meta.url), join(app, f));
	cpSync(new URL('browser-gate.mjs', import.meta.url), join(root, 'tools/browser-gate.mjs'));
	writeFileSync(join(root, 'bin/pnpm'), `#!/bin/sh\necho "$*" >> ${JSON.stringify(builds)}\nwhile [ "$1" != --outDir ]; do shift; done\nmkdir -p "$2" && touch "$2/index.html"\n`, { mode: 0o755 });
	const serves = (name) => `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { existsSync } from 'node:fs';\nimport { fixtureDist } from './demo-dist.mjs';\ntest('${name}', () => assert.ok(existsSync(fixtureDist('fx') + '/index.html')));\n`;
	writeFileSync(join(app, 'a.test.mjs'), serves('a'));
	writeFileSync(join(app, 'b.test.mjs'), serves('b'));
	const env = { ...process.env, TMPDIR: temp, FLOWACT_SUITE_LOCK: lock, PATH: `${join(root, 'bin')}:${process.env.PATH}`, FLOWACT_BROWSERS: 'chromium,webkit', FLOWACT_TEST_CONCURRENCY: '1' };
	for (const k of ['FLOWACT_DEMO_DIST', 'FLOWACT_FIXTURE_CACHE', 'NODE_TEST_CONTEXT']) delete env[k];
	const holdLock = (pid) => { mkdirSync(lock); writeFileSync(join(lock, 'pid'), String(pid)); };
	const start = () => {
		const runner = spawn(process.execPath, [join(app, 'run.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
		runner.out = '';
		runner.stdout.on('data', (d) => (runner.out += d));
		return runner;
	};
	const holder = spawn('sleep', ['60']);
	try {
		holdLock(holder.pid);
		const waiting = start();
		for (const end = Date.now() + 10_000; !waiting.out.includes('# waiting') && Date.now() < end;) await new Promise((r) => setTimeout(r, 100));
		assert.match(waiting.out, new RegExp(`# waiting for the browser tests run by pid ${holder.pid}`));
		assert.ok(!existsSync(builds), 'nothing built while the lock is held');
		holder.kill('SIGKILL');
		const [code] = await once(waiting, 'exit');
		assert.equal(code, 0, waiting.out);
		const fixtureBuilds = readFileSync(builds, 'utf8').split('\n').filter((l) => l.includes('/fx'));
		assert.equal(fixtureBuilds.length, 1, `one fixture build for 2 files in 2 browsers: ${fixtureBuilds}`);
		assert.ok(!existsSync(lock), 'the lock goes with the runner');

		const gone = spawn('true');
		await once(gone, 'exit');
		holdLock(gone.pid);
		const taking = start();
		const [again] = await once(taking, 'exit');
		assert.equal(again, 0, taking.out);
		assert.doesNotMatch(taking.out, /# waiting/, 'a lock whose pid is gone is taken over');
	} finally {
		holder.kill('SIGKILL');
		rmSync(root, { recursive: true, force: true });
	}
});

test('waiting runners take the lock in the order they came; the ticket of a runner that is gone holds nobody', async () => {
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const lock = join(root, 'suite.lock');
	const order = join(root, 'order.txt');
	const gate = new URL('browser-gate.mjs', import.meta.url).href;
	const runner = (name) => spawn(process.execPath, ['--input-type=module', '-e', `import { appendFileSync } from 'node:fs';
import { suiteLock } from ${JSON.stringify(gate)};
await suiteLock({ lock: ${JSON.stringify(lock)} });
appendFileSync(${JSON.stringify(order)}, '${name}');`], { stdio: ['ignore', 'pipe', 'inherit'] });
	const holder = spawn('sleep', ['60']);
	try {
		mkdirSync(lock);
		writeFileSync(join(lock, 'pid'), String(holder.pid));
		mkdirSync(`${lock}.queue`);
		const dead = join(`${lock}.queue`, `${'0'.repeat(15)}-1`);
		writeFileSync(dead, '');
		utimesSync(dead, 0, 0);
		const runners = [];
		for (const name of ['a', 'b', 'c']) {
			const r = runner(name);
			await once(r.stdout, 'data');
			runners.push(r);
			await new Promise((done) => setTimeout(done, 1500));
		}
		// Each looks every 5 s. By now `a` and `b` have looked again, so without an order `c` would be the next to win.
		await new Promise((done) => setTimeout(done, 2500));
		holder.kill('SIGKILL');
		await Promise.all(runners.map((r) => once(r, 'exit')));
		assert.equal(readFileSync(order, 'utf8'), 'abc');
		assert.deepEqual(readdirSync(`${lock}.queue`), [], 'no ticket stays');
	} finally {
		holder.kill('SIGKILL');
		rmSync(root, { recursive: true, force: true });
	}
});

test('a run gives the lock back between its passes, so a run that waits goes in between; a file that leaves a timer open ends all the same', { timeout: 120_000 }, async () => {
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const lock = join(root, 'suite.lock');
	const ran = join(root, 'ran.txt');
	const builds = join(root, 'builds.txt');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	for (const f of ['run.mjs', 'demo-dist.mjs']) cpSync(new URL(`../apps/demo/test/${f}`, import.meta.url), join(app, f));
	cpSync(new URL('browser-gate.mjs', import.meta.url), join(root, 'tools/browser-gate.mjs'));
	writeFileSync(join(root, 'bin/pnpm'), `#!/bin/sh\necho build >> ${JSON.stringify(builds)}\nwhile [ "$1" != --outDir ]; do shift; done\nmkdir -p "$2" && touch "$2/index.html"\n`, { mode: 0o755 });
	// The first pass of the long run ends once the short run waits. The open timer would keep the process alive.
	writeFileSync(join(app, 'a.test.mjs'), `import { test } from 'node:test';
import { appendFileSync, readdirSync } from 'node:fs';
setInterval(() => {}, 1000);
test('a', async () => {
	appendFileSync(${JSON.stringify(ran)}, process.env.RUN + ' ' + process.env.FLOWACT_BROWSER + '\\n');
	if (process.env.FLOWACT_BROWSER !== 'chromium') return;
	for (let i = 0; i < 200 && !readdirSync(${JSON.stringify(`${lock}.queue`)}).length; i++) await new Promise((r) => setTimeout(r, 100));
});
`);
	const env = { ...process.env, TMPDIR: temp, FLOWACT_SUITE_LOCK: lock, PATH: `${join(root, 'bin')}:${process.env.PATH}`, FLOWACT_TEST_CONCURRENCY: '1' };
	for (const k of ['FLOWACT_DEMO_DIST', 'FLOWACT_FIXTURE_CACHE', 'NODE_TEST_CONTEXT', 'FLOWACT_BROWSER']) delete env[k];
	const start = (name, browsers) => spawn(process.execPath, [join(app, 'run.mjs')], { env: { ...env, RUN: name, FLOWACT_BROWSERS: browsers }, stdio: ['ignore', 'ignore', 'inherit'] });
	try {
		const long = start('long', 'chromium,webkit');
		for (const end = Date.now() + 15_000; !existsSync(ran) && Date.now() < end;) await new Promise((r) => setTimeout(r, 100));
		const short = start('short', 'webkit');
		const codes = await Promise.all([long, short].map(async (r) => (await once(r, 'exit'))[0]));
		assert.deepEqual(codes, [0, 0]);
		assert.deepEqual(readFileSync(ran, 'utf8').trim().split('\n'), ['long chromium', 'short webkit', 'long webkit']);
		assert.equal(readFileSync(builds, 'utf8').trim().split('\n').length, 2, 'each run builds once, not once a pass');
		assert.ok(!existsSync(lock), 'the lock is free after both');
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test('timing gates run only in Chrome; Firefox and WebKit run every file, clipboard files one at a time, and a failure in any browser fails the run', async () => {
	// A copy of the runner over a file with a timing gate and an ordinary test, a file that fails in the browser FAIL_IN,
	// a file that copies to the clipboard, and a pnpm that only makes the build folder. Each test logs its name and
	// browser when it runs.
	const root = mkdtempSync(join(tmpdir(), 'fs-runner-'));
	const app = join(root, 'apps/demo/test');
	const temp = join(root, 'tmp');
	const ran = join(root, 'ran.txt');
	for (const dir of [app, join(root, 'tools'), join(root, 'bin'), temp]) mkdirSync(dir, { recursive: true });
	for (const f of ['run.mjs', 'demo-dist.mjs']) cpSync(new URL(`../apps/demo/test/${f}`, import.meta.url), join(app, f));
	for (const f of ['browser-gate.mjs', 'timing-gate.mjs']) cpSync(new URL(f, import.meta.url), join(root, 'tools', f));
	writeFileSync(join(root, 'bin/pnpm'), '#!/bin/sh\nwhile [ "$1" != --outDir ]; do shift; done\nmkdir -p "$2" && touch "$2/index.html"\n', { mode: 0o755 });
	const log = (name) => `appendFileSync(${JSON.stringify(ran)}, \`${name} \${process.env.FLOWACT_BROWSER}\\n\`)`;
	writeFileSync(join(app, 'gate.test.mjs'), `import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
import { timingGate } from '../../../tools/timing-gate.mjs';
test('gate', (t) => timingGate(t, 'gate', async () => { ${log('gate')}; }));
test('plain', () => { ${log('plain')}; });
`);
	writeFileSync(join(app, 'other.test.mjs'), `import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
test('other', () => { ${log('other')}; if (process.env.FLOWACT_BROWSER === process.env.FAIL_IN) throw new Error('fails in FAIL_IN'); });
`);
	const mac = process.platform === 'darwin';
	writeFileSync(join(app, 'copy.test.mjs'), `import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
// navigator.clipboard
test('copy', () => { ${log('copy')}; ${mac ? "if (process.env.FLOWACT_BROWSER !== 'chromium') execFileSync('pbcopy', { input: 'copied by a test', timeout: 10_000, killSignal: 'SIGKILL' });" : ''} });
`);
	const env = { ...process.env, TMPDIR: temp, FLOWACT_SUITE_LOCK: join(root, 'suite.lock'), PATH: `${join(root, 'bin')}:${process.env.PATH}`, FLOWACT_TEST_CONCURRENCY: '2' };
	for (const k of ['FLOWACT_DEMO_DIST', 'NODE_TEST_CONTEXT', 'FLOWACT_BROWSER', 'FLOWACT_BROWSERS', 'FAIL_IN']) delete env[k];
	const run = async (extra = {}) => {
		const runner = spawn(process.execPath, [join(app, 'run.mjs')], { env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'ignore'] });
		let out = '';
		runner.stdout.on('data', (d) => (out += d));
		const [code] = await once(runner, 'exit');
		return { code, passes: out.split('\n').filter((l) => l.startsWith('# ') && l.includes(' files, ')) };
	};
	// A clipboard of its own: the real one belongs to the user and to a browser run that may be in its clipboard pass.
	const board = join(root, 'clipboard.txt');
	const before = 'copied by the user';
	writeFileSync(board, before);
	writeFileSync(join(root, 'bin/pbcopy'), `#!/bin/sh\ncat > ${JSON.stringify(board)}\n`, { mode: 0o755 });
	writeFileSync(join(root, 'bin/pbpaste'), `#!/bin/sh\ncat ${JSON.stringify(board)}\n`, { mode: 0o755 });
	try {
		assert.deepEqual(await run(), {
			code: 0,
			passes: [
				'# timed: 1 files, 1 at a time',
				'# parallel: 2 files, 2 at a time',
				'# firefox clipboard: 1 files, 1 at a time',
				'# firefox: 2 files, 2 at a time',
				'# webkit clipboard: 1 files, 1 at a time',
				'# webkit: 2 files, 2 at a time',
			],
		});
		assert.deepEqual(readFileSync(ran, 'utf8').split('\n').filter(Boolean).sort(), [
			'copy chromium', 'copy firefox', 'copy webkit',
			'gate chromium',
			'other chromium', 'other firefox', 'other webkit',
			'plain chromium', 'plain firefox', 'plain webkit',
		]);
		assert.equal(readFileSync(board, 'utf8'), before, 'the clipboard text a test overwrote is put back');
		for (const browser of BROWSERS) {
			assert.equal((await run({ FAIL_IN: browser, FLOWACT_BROWSERS: browser })).code, 1, `a failure in ${browser} fails the run`);
		}
		assert.deepEqual((await run({ FLOWACT_BROWSERS: 'webkit,webkit' })).passes, ['# webkit clipboard: 1 files, 1 at a time', '# webkit: 2 files, 2 at a time'], 'a browser named twice runs once');
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
