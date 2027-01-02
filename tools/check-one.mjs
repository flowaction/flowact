// Release gate for the one installable package: packs it (tools/one-package.mjs), installs the tarball
// into a fresh app per framework in tools/fixtures/one-consumer, and runs that framework's own
// toolchain over it. Every example of the four READMEs is type-checked there too, in an app with plain
// settings, as is every block of the showcase site's registry, and each React one is drawn on a page of its own to check flowact/ui.css. A fifth app is Next.js,
// with a Server Component that draws the kit. A sixth app is on React 18: every React example is written by a server and
// taken over in StrictMode, with no message in the console. The starters of examples/ are built and used once too, each a copy with
// its own package.json where only `flowact` is the tarball. Each app installs the tarball and its own framework and nothing else, so it also
// measures that nothing drags a second framework or @ui-sdk in. The apps run side by side; the
// browser pass is serial, on one browser.
//   node tools/check-one.mjs [--keep]
// The same check runs as a test in tools/check-one.test.mjs, behind FLOWACT_PACK like check:pack.
import { cpSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { launch, suiteLock } from './browser-gate.mjs';
import { BLOCKS } from '../apps/showcase/src/blocks.ts';
import { filesOf } from '../apps/showcase/src/registry.ts';
import { loadAllowlist, runtimeCheck, scanDir, serve } from './check-external-urls.mjs';
import { exportProblems } from './check-pack.mjs';
import { PACKAGE, REPO, packOne } from './one-package.mjs';
import { reactSet, reactVersion } from './react18.mjs';
import { bomProblems } from './sbom.mjs';

const root = new URL('..', import.meta.url).pathname;
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const execFileAsync = promisify(execFile);

/** Runs a command without blocking the event loop, so the apps make progress side by side. */
async function run(cmd, args, cwd) {
	try {
		return (await execFileAsync(cmd, args, { cwd, encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024 })).stdout;
	} catch (e) {
		throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}\n${e.stdout ?? ''}${e.stderr ?? ''}`);
	}
}

/**
 * One app per framework, in tools/fixtures/one-consumer/<name>. `deps` are the packages it needs
 * besides the one tarball, at the versions apps/demo uses unless `versions` names one. The Angular app
 * compiles ahead of time with ngc, which needs the TypeScript its compiler supports, and
 * Vite then bundles that output through the linker.
 */
export const APPS = [
	{ name: 'react', server: true, deps: ['react', 'react-dom', '@types/react', '@types/react-dom', '@vitejs/plugin-react', 'vite'] },
	{ name: 'vue', server: true, deps: ['vue', 'vue-tsc', 'vite'], versions: { 'vue-tsc': '3.4.4' } },
	{ name: 'svelte', deps: ['svelte', 'svelte-check', '@sveltejs/vite-plugin-svelte', 'vite'] },
	{
		name: 'angular',
		deps: ['@angular/common', '@angular/compiler', '@angular/compiler-cli', '@angular/core', '@angular/platform-browser', '@babel/core', 'rxjs', 'vite'],
		versions: { '@angular/compiler-cli': '22.3.0', '@babel/core': '8.1.0', typescript: '6.0.3' },
	},
];
/** The Next.js app. It has no Grid and no README examples, so it is built and looked at on its own. */
export const NEXT = { name: 'next', deps: ['next', 'react', 'react-dom', '@types/node', '@types/react', '@types/react-dom'], versions: { next: '16.5.3', '@types/node': '26.6.6' } };
/** The app on React 18, whatever React the others take. */
export const REACT18 = { name: 'react18', framework: 'react', deps: ['react', 'react-dom', '@types/react', '@types/react-dom', '@types/node', '@vitejs/plugin-react', 'vite'], versions: { '@types/node': '26.6.6', ...reactSet('18.3.1') } };
/** The frameworks no app but its own may install: one React, one Vue, one Svelte, one Angular. */
const RUNTIMES = { react: ['react', 'react-dom'], vue: ['vue'], svelte: ['svelte'], angular: ['@angular/core'] };
/** `pnpm check:one:floor` sets this: the apps take the lowest version of every peer range instead of the pinned one. */
export const floorRun = () => process.env.FLOWACT_PEER_FLOOR === '1';

/**
 * The lowest version every peer range takes, as an exact version: `>=19 <20` gives `19.0.0`. The release runs
 * the apps on these too, so the lower bound in the published manifest is one somebody built against.
 */
export function peerFloor(peers) {
	const floor = {};
	for (const [name, range] of Object.entries(peers)) {
		const low = /^>=\s*(\d+(?:\.\d+)*)/.exec(range)?.[1];
		if (!low) throw new Error(`${name} ${range}: no >= lower bound to run the apps at`);
		floor[name] = [...low.split('.'), '0', '0'].slice(0, 3).join('.');
	}
	// Angular's compiler and its platform move with the core, so the floor run takes the whole set down together.
	for (const n of ['@angular/compiler', '@angular/compiler-cli', '@angular/platform-browser']) if (floor['@angular/core']) floor[n] = floor['@angular/core'];
	// React's types are a package of their own, with the same major.
	return floor.react ? { ...floor, ...reactSet(floor.react) } : floor;
}

/** The app's package.json: the one tarball, its own framework, nothing else. `floor` replaces the pinned framework versions. */
export function appManifest(app, tarball, floor = {}) {
	const demo = readJson(join(root, 'apps/demo/package.json'));
	const versions = { typescript: readJson(join(root, 'package.json')).devDependencies.typescript, ...demo.dependencies, ...demo.devDependencies, ...app.versions, ...floor };
	const missing = app.deps.filter((n) => versions[n] === undefined);
	if (missing.length) throw new Error(`${app.name}: no version for ${missing.join(', ')}; add it to apps/demo or to the app's versions`);
	return {
		name: `flowact-one-consumer-${app.name}`,
		private: true,
		type: 'module',
		dependencies: { [PACKAGE]: `file:${tarball}`, ...Object.fromEntries(app.deps.map((n) => [n, versions[n]])), typescript: versions.typescript },
	};
}

/**
 * Every copy of a framework runtime, and of the vendored packages, the install put on disk, by name.
 * Top level and pnpm's virtual store, deduplicated by real path so the store entry and the symlink
 * that points at it count once: two entries for one name mean two copies in the app.
 */
export function installed(app, vendored = ['@ui-sdk']) {
	const patterns = ['node_modules', 'node_modules/.pnpm/*/node_modules'].flatMap((d) => [`${d}/*/package.json`, `${d}/@*/*/package.json`]);
	const found = {};
	const seen = new Set();
	for (const f of globSync(patterns.map((p) => join(app, p)))) {
		const real = realpathSync(f);
		if (seen.has(real)) continue;
		seen.add(real);
		let name;
		try { name = readJson(f).name; } catch { continue; }
		if (Object.values(RUNTIMES).flat().includes(name) || vendored.some((v) => name?.startsWith(`${v}/`))) (found[name] ??= []).push(f.slice(app.length + 1));
	}
	return found;
}

const FENCE = { react: 'tsx', vue: 'vue', svelte: 'svelte', angular: 'ts' };

/** The components a kit README lists and the example of each. */
export function readmeExamples(framework, readme = readFileSync(join(root, `packages/ui-${framework}/README.md`), 'utf8')) {
	const fence = new RegExp(`\n\`\`\`${FENCE[framework]}\n([\\s\\S]*?)\`\`\``);
	const sections = readme.split('ui-docs:start')[1].split('\n## ').slice(1);
	return sections.map((text) => {
		const code = fence.exec(text)?.[1];
		// Without an example the first block of an Angular section is its types, which import nothing.
		return { name: /^\w+/.exec(text)[0], code: code?.includes(`'${PACKAGE}/`) ? code : undefined };
	});
}

/** What type-checks each app: the Angular app is also compiled by it. */
export const CHECK = {
	react: ['tsc', '-p'],
	vue: ['vue-tsc', '-p'],
	svelte: ['svelte-check', '--threshold', 'error', '--tsconfig'],
	angular: ['ngc', '-p'],
};

/**
 * Type-checks every README example as an app with its framework's starter settings would. The apps' own code keeps
 * `exactOptionalPropertyTypes` on; no starter has it, and without it an optional prop or slot has another type.
 */
async function checkExamples(app, out) {
	const framework = app.framework ?? app.name;
	const examples = readmeExamples(framework);
	mkdirSync(join(out, 'examples'));
	for (const { name, code } of examples) if (code) writeFileSync(join(out, 'examples', `${name}.${FENCE[framework]}`), code);
	const compilerOptions = { exactOptionalPropertyTypes: false, noUncheckedIndexedAccess: false, ...(app.name === 'angular' && { rootDir: '.', outDir: 'aot-examples' }) };
	writeFileSync(join(out, 'tsconfig.examples.json'), JSON.stringify({ extends: './tsconfig.json', compilerOptions, include: ['examples'], ...(app.name === 'angular' && { angularCompilerOptions: { strictTemplates: true } }) }));
	// The views' examples come from the installed package: its MCP server hands them out as compiled.
	const views = join(out, 'node_modules', PACKAGE, 'docs/examples', framework);
	for (const file of readdirSync(views)) cpSync(join(views, file), join(out, 'examples', `view-${file}`));
	const errors = await run('pnpm', ['exec', ...CHECK[framework], 'tsconfig.examples.json'], out).then(() => null, (e) => e.message);
	return { names: examples.map((e) => e.name), without: examples.filter((e) => !e.code).map((e) => e.name), errors };
}

/** What the starters of the frameworks ask of a file that the README examples are not asked. */
const STRICT = { lib: ['ES2022', 'DOM', 'DOM.Iterable'], noUnusedLocals: true };

/** Type-checks every block as the registry of the showcase site gives it. Returns what the compiler said, or null. */
export async function checkBlocks(framework, out) {
	mkdirSync(join(out, 'blocks'));
	for (const [id] of BLOCKS) for (const [name, text] of await filesOf(framework, id, join(root, 'apps/showcase'))) writeFileSync(join(out, 'blocks', name), text);
	// Angular's starter allows an unused name and no property of an index signature, the others the reverse.
	const compilerOptions = { ...STRICT, exactOptionalPropertyTypes: false, ...(framework === 'angular' && { noUnusedLocals: false, noPropertyAccessFromIndexSignature: true, rootDir: '.', outDir: 'aot-blocks' }) };
	writeFileSync(join(out, 'tsconfig.blocks.json'), JSON.stringify({ extends: './tsconfig.json', compilerOptions, include: ['blocks'], ...(framework === 'angular' && { angularCompilerOptions: { strictTemplates: true } }) }));
	return run('pnpm', ['exec', ...CHECK[framework], 'tsconfig.blocks.json'], out).then(() => null, (e) => e.message);
}

/** The cached version lists come first; one from before a pinned version came out does not know it. */
const pnpmInstall = (out) => run('pnpm', ['install', '--prefer-offline'], out).catch((e) => {
	if (!e.message.includes('ERR_PNPM_NO_MATCHING_VERSION')) throw e;
	return run('pnpm', ['install'], out);
});

/** Installs the tarball into a copy of the app's fixture under `dir`. Returns the app's folder and pnpm's peer warnings. */
export async function install(app, tarball, dir, floor) {
	const out = join(dir, app.name);
	cpSync(join(root, 'tools/fixtures/one-consumer', app.name), out, { recursive: true });
	writeFileSync(join(out, 'package.json'), `${JSON.stringify(appManifest(app, tarball, floor), null, 2)}\n`);
	// The file also ends pnpm's search for a workspace, so the app installs as an app outside this repo would.
	writeFileSync(join(out, 'pnpm-workspace.yaml'), JSON.stringify({ allowBuilds: { esbuild: false, sharp: false } }));
	const log = await pnpmInstall(out);
	return { out, peers: log.split('\n').filter((l) => /peer|ERESOLVE|unmet/i.test(l)) };
}

/** Installs one app, type-checks it and the README examples of its framework, and builds it. */
async function buildApp(app, tarball, dir, floor) {
	const { out, peers } = await install(app, tarball, dir, floor);
	await run('pnpm', ['exec', ...CHECK[app.name], 'tsconfig.json'], out);
	const examples = await checkExamples(app, out);
	const blocks = await checkBlocks(app.name, out);
	const served = app.server ? (await run('node', ['server.mjs'], out)).trim().split('\n').at(-1) : null;
	await run('pnpm', ['exec', 'vite', 'build'], out);
	// Not minified, so a rule of the file and the same rule in the script read the same.
	if (app.name === 'react') await run('pnpm', ['exec', 'vite', 'build', 'sheet', '--config', 'vite.config.js', '--base', './', '--minify', 'false', '--outDir', '../dist-sheet'], out);
	// The package has no root export; what an app that imports the bare name gets is part of the contract.
	const rootImport = await run('node', ['-e', `import('${PACKAGE}').then(() => console.log('resolved'), (e) => console.log(e.code))`], out);
	const ask = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_example', arguments: { name: 'Gantt', framework: app.name }, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } };
	const mcp = JSON.parse(await run('sh', ['-c', `printf '%s\\n' "$0" | pnpm exec ${PACKAGE} mcp`, JSON.stringify(ask)], out)).result?.content[0].text ?? '';
	return { name: app.name, dir: out, peers, examples, blocks, served, mcp: mcp.includes(`from '${PACKAGE}/${app.name}'`), rootImport: rootImport.trim(), frameworks: installed(out) };
}

/** Installs a copy of a starter with the tarball for `flowact`, and runs its own build. Returns where the build is. */
export async function buildStarter(framework, tarball, dir) {
	const out = join(dir, `starter-${framework}`);
	const source = join(root, 'examples', framework);
	cpSync(source, out, { recursive: true, filter: (from) => !/\/(node_modules|dist|\.angular)$/.test(from) });
	const manifest = readJson(join(source, 'package.json'));
	manifest.dependencies[PACKAGE] = `file:${tarball}`;
	writeFileSync(join(out, 'package.json'), JSON.stringify(manifest, null, 2));
	writeFileSync(join(out, 'pnpm-workspace.yaml'), JSON.stringify({ allowBuilds: { '@parcel/watcher': false, esbuild: false, lmdb: false, 'msgpackr-extract': false } }));
	await pnpmInstall(out);
	await run('pnpm', ['build'], out);
	return { name: framework, dist: join(out, 'dist') };
}

/** Uses a built starter once: a task added in the dialog shows in both views, and Undo takes it back. Returns what went wrong. */
export async function useStarter(browser, dist) {
	const server = await serve(dist);
	const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1200, height: 900 } });
	page.setDefaultTimeout(10_000);
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	try {
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
		const shown = page.getByRole('gridcell', { name: 'Paint', exact: true });
		await page.getByRole('gridcell', { name: 'Handover', exact: true }).nth(1).waitFor();
		await page.getByRole('button', { name: 'New task' }).click();
		const dialog = page.getByRole('dialog', { name: 'New task' });
		await dialog.getByLabel('Name', { exact: true }).fill('Paint');
		await dialog.getByRole('spinbutton').first().click();
		await page.keyboard.type('02082027');
		await dialog.getByRole('button', { name: 'Add', exact: true }).click();
		await dialog.waitFor({ state: 'hidden' });
		await shown.nth(1).waitFor();
		await page.getByRole('button', { name: 'Undo' }).click();
		await shown.first().waitFor({ state: 'detached' });
	} catch (e) {
		errors.push(e.message.split('\n').slice(0, 3).join(' '));
	} finally {
		await page.close();
		server.close();
	}
	return errors;
}

/** Opens a built app and counts what the one package put on the page. */
async function render(browser, dist) {
	const server = await serve(dist);
	const page = await browser.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	try {
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
		await page.locator('[data-index]').first().waitFor({ timeout: 10_000 }).catch(() => {});
		const count = (s) => page.locator(s).count();
		// The grid builds its header menu from the same primitives, so the kit's own Button is the one named Rename.
		const button = page.locator('button.fs-btn').filter({ hasText: 'Rename' });
		// The look too: the app imports no CSS, so a Button whose component did not adopt the ui-css rules into
		// the page would be a bare <button>. `.fs-btn` makes it an inline-flex box.
		const display = await button.first().evaluate((el) => getComputedStyle(el).display).catch(() => 'no button');
		return { rows: await count('[data-index]'), buttons: await button.count(), selects: await count('.fs-select'), dialogs: await count('.fs-dialog'), display, errors };
	} finally {
		await page.close();
		server.close();
	}
}

/** Builds the Next.js app: a Server Component that draws the kit's Button, written to static files. */
async function buildNext(tarball, dir, floor) {
	const { out } = await install(NEXT, tarball, dir, floor);
	const error = await run('pnpm', ['exec', 'next', 'build'], out).then(() => null, (e) => e.message);
	return { dir: out, error };
}

/** Opens the Next.js page twice: without script, where only flowact/ui.css can style it, and with it, to press both buttons. */
export async function renderNext(browser, dist) {
	const server = await serve(dist);
	const url = `http://127.0.0.1:${server.address().port}/index.html`;
	const errors = [];
	const look = (page) => page.getByRole('button', { name: 'Send' }).evaluate((el) => { const s = getComputedStyle(el); return `${s.display} ${s.height} ${s.backgroundColor}`; });
	const plain = await browser.newContext({ javaScriptEnabled: false });
	const page = await browser.newPage();
	page.on('pageerror', (e) => errors.push(String(e)));
	page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
	try {
		const still = await plain.newPage();
		await still.goto(url);
		const first = await look(still);
		await page.goto(url);
		await page.waitForFunction(() => document.adoptedStyleSheets.length > 0, null, { timeout: 10_000 }).catch(() => {});
		const hydrated = await look(page);
		await page.getByRole('button', { name: 'Pressed 0' }).click();
		const pressed = await page.getByRole('button', { name: 'Pressed 1' }).waitFor({ timeout: 5000 }).then(() => true, () => false);
		await page.getByRole('button', { name: 'Send' }).click();
		const sent = await page.waitForURL(/sent=yes/, { timeout: 5000 }).then(() => true, () => false);
		return { first, hydrated, pressed, sent, errors };
	} finally {
		await page.close();
		await plain.close();
		server.close();
	}
}

/** Builds the app on React 18 in development, where React says what is wrong, and lets its server write the page. */
export async function buildReact18(tarball, dir) {
	const { out, peers } = await install(REACT18, tarball, dir, {});
	const errors = peers.map((line) => `peer warning: ${line.trim()}`);
	const development = (...args) => run('env', ['NODE_ENV=development', ...args], out);
	try {
		await run('pnpm', ['exec', ...CHECK.react, 'tsconfig.json'], out);
		const examples = await checkExamples(REACT18, out);
		if (examples.errors) errors.push(examples.errors);
		await development('pnpm', 'exec', 'vite', 'build', '--mode', 'development', '--ssr', 'server.tsx', '--outDir', 'server');
		await development('node', 'server/server.js');
		await development('pnpm', 'exec', 'vite', 'build', '--mode', 'development');
	} catch (e) {
		errors.push(e.message);
	}
	return { dist: join(out, 'dist'), errors };
}

/** Opens the page the server of the React 18 app wrote. Returns every message in the console, and the refs that are empty. */
export async function hydrateReact18(browser, dist) {
	const server = await serve(dist);
	const page = await browser.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/favicon|404/.test(m.text())) errors.push(m.text()); });
	try {
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
		const refs = await page.waitForFunction(() => document.documentElement.dataset.refs, null, { timeout: 30_000 }).then((found) => found.jsonValue(), () => 'the page did not start');
		if (refs !== 'all') errors.push(`no element for the refs: ${refs}`);
		// A message of an effect or of the takeover itself can come after the first one.
		await page.waitForTimeout(1000);
		return errors;
	} finally {
		await page.close();
		server.close();
	}
}

/** The README's overlays: their examples draw a trigger, and most of what they look like is there once they are open. */
const OPEN = '.fs-pop,.fs-window,.fs-dialog,.fs-drawer,.fs-popover,.fs-tooltip,[role="menu"],[role="dialog"],[role="alertdialog"],[role="tooltip"]';
const OVERLAYS = ['Dialog', 'AlertDialog', 'Sheet', 'Popover', 'Tooltip', 'Drawer', 'HoverCard', 'DropdownMenu', 'ContextMenu', 'Select', 'DatePicker', 'TimePicker', 'DateTimePicker', 'MonthPicker', 'CommandDialog'];

/** Draws each README example of the React app on a page of its own, opens what it opens, and runs the page's `checkSheet`. */
export async function checkSheet(browser, dist, names) {
	const server = await serve(dist);
	const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
	const results = [];
	const queue = [...names];
	const worker = async () => {
		const page = await context.newPage();
		for (let name = queue.shift(); name; name = queue.shift()) {
			await page.goto(`http://127.0.0.1:${server.address().port}/index.html?name=${name}`);
			const drawn = await page.waitForFunction(() => document.adoptedStyleSheets.length > 0, null, { timeout: 10_000 }).then(() => true, () => false);
			const root = page.locator('#root');
			// The first control of a date picker is a part of the date, not what opens it.
			const target = /(Date|Time|Month)Picker$/.test(name) ? root.locator('button[popovertarget]').first() : root.locator('button, a, input, [role="combobox"], .fs-card').first();
			if (drawn && (await target.count())) {
				await target.hover({ timeout: 2000 }).catch(() => {});
				if (name === 'ContextMenu') await target.click({ button: 'right' });
				else if (!['Tooltip', 'HoverCard'].includes(name)) await target.click({ timeout: 2000 }).catch(() => {});
			}
			const opened = !OVERLAYS.includes(name) || (await page.locator(OPEN).first().waitFor({ timeout: 5000 }).then(() => true, () => false));
			results.push({ name, drawn, opened, ...(await page.evaluate(() => window.checkSheet?.() ?? { problems: ['the page did not start'], missing: [], buttons: {} })) });
		}
	};
	try {
		await Promise.all([worker(), worker(), worker(), worker()]);
		return results.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
	} finally {
		await context.close();
		server.close();
	}
}

/**
 * Packs, builds and opens the apps. With `floor`, the apps take the lowest version every peer range allows
 * instead of the pinned ones. The caller takes the browser lock first: the wait for it can be longer than any limit.
 */
export async function checkOne({ keep = false, floor = false } = {}) {
	const dir = mkdtempSync(join(tmpdir(), 'fs-one-'));
	try {
		const packed = packOne(dir);
		const manifest = readJson(join(dir, PACKAGE, 'package.json'));
		const versions = { ...(floor && peerFloor(manifest.peerDependencies)), ...(reactVersion() && reactSet(reactVersion())) };
		// The apps install and build side by side; each is its own pnpm store client and temp directory. Every one
		// is waited for even when another fails: ending early leaves four builds writing into the directory the
		// cleanup below removes, and the ENOTEMPTY it then throws is what the caller sees instead of the failure.
		// The starters pin their versions, so a run on others leaves them out.
		const starting = Promise.allSettled(Object.keys(versions).length ? [] : APPS.map((a) => buildStarter(a.name, packed.file, dir)));
		const built = await Promise.allSettled([buildNext(packed.file, dir, versions), buildReact18(packed.file, dir), ...APPS.map((a) => buildApp(a, packed.file, dir, versions))]);
		const started = await starting;
		const failed = [...built, ...started].find((r) => r.status === 'rejected');
		if (failed) throw failed.reason;
		const [next, react18, ...apps] = built.map((r) => r.value);
		const starters = started.map((r) => r.value);
		const css = readFileSync(join(dir, PACKAGE, manifest.exports['./ui.css'].default));
		const sheet = { bytes: css.length, gzip: gzipSync(css).length };
		const browser = await launch();
		const allowlist = loadAllowlist(new URL('external-url-allowlist.txt', import.meta.url).pathname);
		try {
			for (const app of apps) {
				const dist = join(app.dir, 'dist');
				app.staticUrls = scanDir(dist, allowlist);
				app.runtimeUrls = (await runtimeCheck(dist)).flatMap((r) => r.attempted);
				Object.assign(app, await render(browser, dist));
			}
			for (const starter of starters) starter.errors = await useStarter(browser, starter.dist);
			const react = apps.find((a) => a.name === 'react');
			sheet.components = await checkSheet(browser, join(react.dir, 'dist-sheet'), react.examples.names);
			if (!react18.errors.length) react18.errors = await hydrateReact18(browser, react18.dist);
			if (!next.error) Object.assign(next, await renderNext(browser, join(next.dir, 'out')));
		} finally {
			await browser.close();
		}
		const read = (f) => readFileSync(join(dir, PACKAGE, f), 'utf8');
		return { dir, packed, manifest, apps, starters, sheet, next, react18, versions, notice: noticeProblems(packed, read), bom: bomProblems({ files: packed.files, read, vendored: packed.vendoredPackages }) };
	} finally {
		if (!keep) rmSync(dir, { recursive: true, force: true });
	}
}

/**
 * What the NOTICE of the packed package leaves out. The packages are the folders of v/ in the tarball, so one that was
 * copied and recorded nowhere is found too. `read` gives a file of the assembled package.
 */
export function noticeProblems({ files, vendoredPackages }, read) {
	const notice = files.includes('NOTICE') ? read('NOTICE') : '';
	const dirs = [...new Set(files.filter((f) => f.startsWith('v/')).map((f) => f.split('/').slice(0, 2).join('/')))];
	if (!dirs.length) return ['no vendored package found in the tarball, so its NOTICE is not checked'];
	return dirs.flatMap((dir) => {
		const pkg = vendoredPackages.find((p) => p.dir.replace(/\/$/, '') === dir);
		if (!pkg || !notice.includes(`- ${pkg.name} ${pkg.version},`)) return [`NOTICE does not name the package copied to ${dir}`];
		if (!files.includes(`${dir}/LICENSE`)) return [`${dir} has no LICENSE in the tarball`];
		return notice.includes(read(`${dir}/LICENSE`).trim()) ? [] : [`NOTICE lacks the license text of ${pkg.name}`];
	});
}

/** What a result has to satisfy, as one list, so the test and the CLI read the same. */
export function problems({ manifest, packed, apps, starters, sheet, next, react18, notice, bom }) {
	const out = [...notice, ...bom];
	// Every subpath names a file that is in the tarball, the ones no app imports included. The "."
	// exportProblems wants is the one this package deliberately leaves out.
	out.push(...exportProblems(manifest, packed.files).filter((p) => !p.includes('exports "." does not resolve')));
	if (manifest.dependencies) out.push(`the package has dependencies: ${Object.keys(manifest.dependencies).join(', ')}`);
	if (Object.keys(manifest.peerDependencies).some((n) => n.startsWith('@ui-sdk/'))) out.push('@ui-sdk is still a peer dependency');
	if (manifest.exports['.']) out.push('the package has a "." export; it has no one thing to import');
	// What a buyer's review reads first: where the source is, what it is, and which versions it promises.
	if (manifest.repository?.url !== `git+${REPO}.git`) out.push(`the manifest's repository is ${JSON.stringify(manifest.repository)}, not git+${REPO}.git, so npm refuses the provenance statement`);
	if (!manifest.description) out.push('the manifest has no description, so the npm page is blank');
	if (!manifest.license) out.push('the manifest has no license');
	for (const f of ['README.md', 'LICENSE', 'NOTICE']) if (!packed.files.includes(f)) out.push(`${f} is not in the tarball`);
	for (const [n, range] of Object.entries(manifest.peerDependencies)) if (!range.includes('<')) out.push(`the peer range of ${n} is ${range}, which has no upper bound: a major nobody ran would install`);
	for (const a of apps) {
		const own = RUNTIMES[a.name];
		for (const [name, copies] of Object.entries(a.frameworks)) {
			if (name.startsWith('@ui-sdk/')) out.push(`${a.name}: @ui-sdk was installed (${copies.join(', ')})`);
			else if (!own.includes(name)) out.push(`${a.name}: installed another framework, ${name}`);
			else if (copies.length !== 1) out.push(`${a.name}: ${copies.length} copies of ${name}: ${copies.join(', ')}`);
		}
		for (const n of own) if (!a.frameworks[n]) out.push(`${a.name}: ${n} was not installed`);
		if (a.peers.length) out.push(`${a.name}: ${a.peers.length} peer warnings: ${a.peers[0].trim()}`);
		for (const u of a.staticUrls) out.push(`${a.name}: static external URL ${u.url}`);
		for (const u of a.runtimeUrls) out.push(`${a.name}: runtime external request ${u}`);
		for (const e of a.errors) out.push(`${a.name}: page error ${e}`);
		if (!(a.rows > 0)) out.push(`${a.name}: the Grid rendered no rows`);
		if (a.rootImport !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') out.push(`${a.name}: importing the bare name gave ${a.rootImport}, not the "no exports main defined" error`);
		for (const [part, n] of [['button', a.buttons], ['select', a.selects], ['dialog', a.dialogs]]) if (n !== 1) out.push(`${a.name}: ${n} ${part} parts, expected 1`);
		if (a.display !== 'inline-flex') out.push(`${a.name}: the Button's display is ${a.display}, so @flowact/ui-css did not reach it`);
		for (const n of a.examples.without) out.push(`${a.name}: ${n} has no README example, so nothing checks it`);
		if (a.examples.names.length < 100) out.push(`${a.name}: only ${a.examples.names.length} components found in the README`);
		if (!a.mcp) out.push(`${a.name}: \`${PACKAGE} mcp\` did not give the example of the Gantt`);
		if (a.blocks) out.push(`${a.name}: a block does not compile in an app: ${a.blocks}`);
		if (a.examples.errors) out.push(`${a.name}: a README example does not compile: ${a.examples.errors}`);
	}
	for (const e of react18.errors) out.push(`react18: ${e}`);
	for (const s of starters) for (const e of s.errors) out.push(`examples/${s.name}: ${e}`);
	for (const c of sheet.components) {
		if (!c.drawn) out.push(`ui.css: ${c.name} was not drawn, so its rules are not checked`);
		if (!c.opened) out.push(`ui.css: ${c.name} did not open, so its rules are not checked`);
		if (c.missing.length) out.push(`ui.css: ${c.missing.length} rules of ${c.name} are missing: ${c.missing[0]}`);
		for (const p of c.problems) out.push(`ui.css: ${c.name} looks different, ${p}`);
	}
	// The scenes above only say that the file changes nothing. This says who wins, on the primary Button.
	const { plain, app, 'app and preset': preset } = sheet.components.find((c) => c.name === 'Button')?.buttons ?? {};
	if (app?.background !== 'rgb(1, 2, 3)' || app.spacing !== '3px') out.push(`ui.css: the app's CSS lost on the Button: ${JSON.stringify(app)}`);
	if (!preset || preset.background === app?.background || preset.background === plain?.background) out.push(`ui.css: the preset lost on the Button: ${JSON.stringify(preset)}`);
	if (next.error) out.push(`next: the build failed: ${next.error}`);
	else {
		if (!/^(inline-)?flex /.test(next.first) || next.first !== next.hydrated) out.push(`next: the Button is "${next.first}" before the script and "${next.hydrated}" after it`);
		if (!next.pressed) out.push('next: the Button with onPress did nothing');
		if (!next.sent) out.push('next: the submit Button of the Server Component did not send its form');
		for (const e of next.errors) out.push(`next: page error ${e}`);
	}
	return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	await suiteLock();
	const r = await checkOne({ keep: process.argv.includes('--keep'), floor: floorRun() });
	console.log(`${r.packed.file}: ${r.packed.packages} inner packages, ${r.packed.exports} subpaths, ${r.packed.vendored} vendored files`);
	console.log(`peers: ${Object.entries(r.manifest.peerDependencies).map(([n, v]) => `${n} ${v}`).join(', ')}`);
	console.log(Object.keys(r.versions).length ? `at other versions than the pinned ones: ${Object.entries(r.versions).map(([n, v]) => `${n} ${v}`).join(', ')}` : 'at the pinned versions');
	for (const a of r.apps) console.log(`${a.name}: ${a.rows} rows, ${a.buttons} button, ${a.selects} select, ${a.dialogs} dialog, ${Object.keys(a.frameworks).length} framework packages, ${a.examples.names.length} README examples${a.served ? `, ${a.served}` : ''}`);
	console.log(`starters: ${r.starters.map((s) => s.name).join(', ') || 'left out'}`);
	console.log(`ui.css: ${r.sheet.bytes} bytes, ${r.sheet.gzip} gzipped, ${r.sheet.components.length} components looked at`);
	console.log(`next: ${r.next.error ? 'build failed' : `${r.next.first} before the script, pressed ${r.next.pressed}, sent ${r.next.sent}`}`);
	const bad = problems(r);
	for (const p of bad) console.log(`problem: ${p}`);
	if (process.argv.includes('--keep')) console.log(`kept ${r.dir}`);
	process.exit(bad.length ? 1 : 0);
}
