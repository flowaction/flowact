// Publish gate: the publishable packages work when installed from tarballs outside this repo.
// Builds the publishable workspace packages (publishable()), packs each with `pnpm pack` (publishConfig.exports points "." at dist), checks that
// every exports target is in its tarball, then installs the tarballs into each consumer app in
// tools/fixtures/pack-consumer (CONSUMERS), copied outside the workspace (the framework and the Vite
// toolchain come from the pnpm store, --prefer-offline). In each it runs a strict tsc against the
// published .d.ts, its server.mjs (a plain Node import of every installed package and a server render of
// the wrapper, without a DOM), a Vite build, the static and runtime air-gap checks, and opens the build to
// count the rows, and the Kanban cards of a consumer with a board, that the framework rendered through its
// wrapper. A Next.js App Router app (NEXT) then builds and prerenders a Server Component page that imports
// the React wrapper.
//   node tools/check-pack.mjs [--keep]   (--keep leaves the temp dir and prints it)
// The same check runs as a test in tools/check-pack.test.mjs, so `pnpm check` covers it.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launch } from './browser-gate.mjs';
import { loadAllowlist, runtimeCheck, scanDir, serve } from './check-external-urls.mjs';

const root = new URL('..', import.meta.url).pathname;
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

/**
 * One app per framework wrapper, in tools/fixtures/pack-consumer/<name>. Each installs its wrapper
 * (`@flowact/<name>`, and the basic UI's `@flowact/ui-<name>`) and every tarball that is no consumer's wrapper. `deps` are the other
 * packages it needs, at the versions apps/demo uses unless `versions` names one. `board` marks a
 * consumer that also renders a Kanban board. `compile` replaces the strict tsc: the Angular consumer
 * builds ahead of time with ngc, which needs the TypeScript its compiler supports.
 */
export const CONSUMERS = [
	{ name: 'react', deps: ['react', 'react-dom', '@types/react', '@types/react-dom', '@vitejs/plugin-react', 'vite'] },
	{ name: 'vue', deps: ['vue', 'vite'] },
	{
		name: 'angular',
		board: true,
		compile: 'ngc',
		deps: ['@angular/common', '@angular/compiler', '@angular/compiler-cli', '@angular/core', '@angular/platform-browser', '@babel/core', 'rxjs', 'vite'],
		versions: { '@angular/compiler-cli': '22.3.0', '@babel/core': '8.1.0', typescript: '6.0.3' },
	},
	{ name: 'svelte', board: true, deps: ['svelte', '@sveltejs/vite-plugin-svelte', 'vite'] },
];
const wrappersOf = (name) => [`@flowact/${name}`, `@flowact/ui-${name}`];
const WRAPPERS = new Set(CONSUMERS.flatMap((c) => wrappersOf(c.name)));
/** tools/fixtures/pack-consumer/next: the React wrapper in a Next.js App Router build. */
export const NEXT = { name: 'next', wrapper: 'react', deps: ['next', 'react', 'react-dom'], versions: { next: '16.1.2' } };

function run(cmd, args, cwd, env) {
	const r = spawnSync(cmd, args, { cwd, env: env && { ...process.env, ...env }, encoding: 'utf8', timeout: 600_000, killSignal: 'SIGKILL' });
	if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}${r.error ? ` (${r.error.message})` : ''}\n${r.stdout}${r.stderr}`);
	return r.stdout;
}

/**
 * The workspace packages a consumer installs: every directory the pnpm-workspace.yaml `packages`
 * globs name whose package.json has publishConfig (apps have none). Supports `dir/*` and plain
 * directory entries; any other glob throws, so a new pattern cannot silently drop packages.
 * Returns { name, dir } sorted by name.
 */
export function publishable(workspace = root) {
	const yaml = readFileSync(join(workspace, 'pnpm-workspace.yaml'), 'utf8');
	const block = /^packages:\s*\n((?:[ \t]+-.*\n?)+)/m.exec(yaml)?.[1] ?? '';
	const globs = block.split('\n').map((l) => l.replace(/^\s*-\s*/, '').replace(/^['"]|['"]$/g, '').trim()).filter(Boolean);
	const dirs = globs.flatMap((g) => {
		if (/^[\w./-]+\/\*$/.test(g)) {
			const parent = join(workspace, g.slice(0, -2));
			return existsSync(parent) ? readdirSync(parent).map((d) => join(parent, d)) : [];
		}
		if (/^[\w./-]+$/.test(g)) return [join(workspace, g)];
		throw new Error(`pnpm-workspace.yaml: unsupported packages pattern ${g}`);
	});
	return dirs
		.filter((d) => existsSync(join(d, 'package.json')))
		.map((d) => ({ dir: d, manifest: readJson(join(d, 'package.json')) }))
		.filter((p) => p.manifest.publishConfig !== undefined)
		.map((p) => ({ name: p.manifest.name, dir: p.dir }))
		.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Builds and packs every publishable package into `dir`; returns { name, file, bytes, problems } per tarball. */
export function packAll(dir) {
	const packages = publishable();
	run('pnpm', ['-r', ...packages.flatMap((p) => ['--filter', p.name]), 'build'], root);
	return packages.map(({ dir: pkgDir }) => {
		const file = run('pnpm', ['pack', '--pack-destination', dir], pkgDir).trim().split('\n').at(-1);
		const unpacked = join(dir, 'unpacked', basename(pkgDir));
		mkdirSync(unpacked, { recursive: true });
		run('tar', ['-xzf', file, '-C', unpacked], dir);
		const manifest = readJson(join(unpacked, 'package', 'package.json'));
		const problems = exportProblems(manifest, readdirSync(join(unpacked, 'package'), { recursive: true }));
		return { name: manifest.name, file, bytes: statSync(file).size, problems };
	});
}

/**
 * The exports problems of a packed manifest, given the paths in its tarball (relative to package/). A target is in the
 * tarball when it names one of the paths; a subpath pattern target (one `*`, which Node lets match any string, `/`
 * included) when it matches at least one.
 */
export function exportProblems(manifest, files) {
	const inTarball = (target) => {
		const [pre, post] = target.replace(/^\.\//, '').split('*');
		return post === undefined ? files.includes(pre) : files.some((f) => f.length >= pre.length + post.length && f.startsWith(pre) && f.endsWith(post));
	};
	const problems = Object.entries(manifest.exports)
		.map(([key, target]) => [key, typeof target === 'string' ? [target] : Object.values(target)])
		.flatMap(([key, targets]) => targets.filter((t) => !inTarball(t)).map((t) => `${manifest.name} exports ${key} -> ${t} is not in the tarball`));
	if (!/\.js$/.test(manifest.exports['.']?.default ?? '')) problems.push(`${manifest.name} exports "." does not resolve to built .js: ${JSON.stringify(manifest.exports['.'])}`);
	return problems;
}

/** A consumer's package.json: its tarballs as file: deps, other versions from this repo. */
export function consumerManifest(consumer, tarballs) {
	const demo = readJson(join(root, 'apps/demo/package.json'));
	const versions = { typescript: readJson(join(root, 'package.json')).devDependencies.typescript, ...demo.dependencies, ...demo.devDependencies, ...consumer.versions };
	const files = Object.fromEntries(tarballs.map((t) => [t.name, `file:${t.file}`]));
	const installed = Object.entries(files).filter(([n]) => !WRAPPERS.has(n) || wrappersOf(consumer.wrapper ?? consumer.name).includes(n));
	return {
		name: `flowact-pack-consumer-${consumer.name}`,
		private: true,
		type: 'module',
		dependencies: { ...Object.fromEntries(installed), ...Object.fromEntries(consumer.deps.map((n) => [n, versions[n]])), typescript: versions.typescript },
	};
}

/** Opens the built consumer and counts the rows and, with `board`, the Kanban cards it rendered. */
async function rendered(dist, board) {
	const server = await serve(dist);
	let browser;
	try {
		browser = await launch();
		const page = await browser.newPage();
		const errors = [];
		page.on('pageerror', (e) => errors.push(String(e)));
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
		// No rows in time is reported as 0 rows next to the page errors that explain it.
		await page.locator('[data-index]').first().waitFor({ timeout: 10_000 }).catch(() => {});
		const rows = await page.locator('[data-index]').count();
		if (board) await page.locator('[data-card]').first().waitFor({ timeout: 10_000 }).catch(() => {});
		const cards = await page.locator('[data-card]').count();
		return { rows, cards, errors };
	} finally {
		server.close();
		await browser?.close();
	}
}

/** Installs the tarballs into a copy of the consumer's fixture under `dir`; returns the app's directory. */
function install(consumer, tarballs, dir) {
	const app = join(dir, consumer.name);
	cpSync(new URL(`fixtures/pack-consumer/${consumer.name}`, import.meta.url).pathname, app, { recursive: true });
	writeFileSync(join(app, 'package.json'), JSON.stringify(consumerManifest(consumer, tarballs), null, 2));
	// Every tarball is an override, for the dependencies between them. The file also ends pnpm's search for a workspace.
	const overrides = Object.fromEntries(tarballs.map((t) => [t.name, `file:${t.file}`]));
	writeFileSync(join(app, 'pnpm-workspace.yaml'), JSON.stringify({ overrides, allowBuilds: { esbuild: false, sharp: false } }, null, 2));
	run('pnpm', ['install', '--prefer-offline'], app);
	return app;
}

/** Installs the tarballs into a copy of the consumer's fixture under `dir`, then typechecks, server-renders, builds, scans, and renders it. */
async function checkConsumer(consumer, tarballs, dir) {
	const app = install(consumer, tarballs, dir);
	run('pnpm', ['exec', consumer.compile ?? 'tsc', '-p', 'tsconfig.json'], app);
	const imported = JSON.parse(run('node', ['server.mjs'], app).trim().split('\n').at(-1));
	run('pnpm', ['exec', 'vite', 'build'], app);
	const dist = join(app, 'dist');
	const staticUrls = scanDir(dist, loadAllowlist(new URL('external-url-allowlist.txt', import.meta.url).pathname));
	const runtimeUrls = (await runtimeCheck(dist)).flatMap((r) => r.attempted);
	return { name: consumer.name, board: consumer.board === true, imported, staticUrls, runtimeUrls, ...(await rendered(dist, consumer.board)) };
}

/** Builds the Next.js consumer; returns whether its prerendered page holds the wrapper's server-rendered host. */
function checkNext(tarballs, dir) {
	const app = install(NEXT, tarballs, dir);
	run('pnpm', ['exec', 'next', 'build'], app, { NEXT_TELEMETRY_DISABLED: '1' });
	return { prerendered: readFileSync(join(app, '.next/server/app/index.html'), 'utf8').includes('class="fs-next-probe"') };
}

export async function checkPack({ keep = false } = {}) {
	const dir = mkdtempSync(join(tmpdir(), 'fs-pack-'));
	try {
		const tarballs = packAll(dir);
		const consumers = [];
		// A missing exports target would fail a consumer's install or build first and hide the problem.
		if (tarballs.some((t) => t.problems.length)) return { dir, tarballs, consumers };
		for (const c of CONSUMERS) consumers.push(await checkConsumer(c, tarballs, dir));
		return { dir, tarballs, consumers, next: checkNext(tarballs, dir) };
	} finally {
		if (!keep) rmSync(dir, { recursive: true, force: true });
	}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const r = await checkPack({ keep: process.argv.includes('--keep') });
	for (const t of r.tarballs) console.log(`${t.name}\t${t.bytes} bytes${t.problems.length ? `\t${t.problems.join('; ')}` : ''}`);
	for (const c of r.consumers) {
		for (const u of c.staticUrls) console.log(`${c.name}: static external URL: ${u.file}:${u.offset} ${u.url}`);
		for (const u of c.runtimeUrls) console.log(`${c.name}: runtime external request: ${u}`);
		for (const e of c.errors) console.log(`${c.name}: page error: ${e}`);
		console.log(`${c.name} consumer: ${c.rows} rows${c.board ? `, ${c.cards} cards` : ''}, ${c.imported.length} packages imported in Node`);
	}
	if (r.next) console.log(`next consumer: ${r.next.prerendered ? 'prerendered the wrapper' : 'no wrapper in the prerendered page'}`);
	if (process.argv.includes('--keep')) console.log(`kept ${r.dir}`);
	const imported = new Set(r.consumers.flatMap((c) => c.imported));
	const ok =
		r.tarballs.every((t) => !t.problems.length) &&
		r.consumers.every((c) => !c.staticUrls.length && !c.runtimeUrls.length && !c.errors.length && c.rows > 0 && (!c.board || c.cards > 0)) &&
		r.tarballs.every((t) => imported.has(t.name)) &&
		r.next?.prerendered === true;
	process.exit(ok ? 0 : 1);
}
