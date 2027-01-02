// Release step: builds the workspace packages and assembles them into one installable package,
// `flowact`, whose subpaths are `flowact/gantt`, `flowact/react/button` and so on. The inner
// packages keep their own builds; this copies each `dist` and `src` in, rewrites the cross-package
// specifiers to relative paths, vendors the part of @ui-sdk the UI packages reach (tools/vendor.mjs),
// and writes one exports map.
//   pnpm one:pack            -> pkgs/flowact-<version>.tgz
//   node tools/one-package.mjs --out <dir>   (assemble only, no pack)
// The package list comes from pnpm-workspace.yaml through publishable(), so a new inner package needs
// no edit here. A package whose peerDependencies name a framework is that framework's wrapper: its
// modules become `flowact/<framework>/<module>` and feed the `flowact/<framework>` barrel.
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publishable } from './check-pack.mjs';
import { writeDocs } from './mcp/docs.mjs';
import { react18 } from './react18.mjs';
import { BOM, buildBom } from './sbom.mjs';
import { markChanged, vendor } from './vendor.mjs';

const root = new URL('..', import.meta.url).pathname;
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
export const PACKAGE = 'flowact';
export const SCOPE = '@flowact';
/** This repository, as npm and its provenance statement want it, letter for letter. */
export const REPO = 'https://github.com/flowaction/flowact';

/** The peer dependency names that make a package a framework wrapper. */
export const FRAMEWORKS = {
	react: ['react', 'react-dom'],
	vue: ['vue'],
	svelte: ['svelte'],
	angular: ['@angular/core', '@angular/common'],
};

export function run(cmd, args, cwd, env) {
	const r = spawnSync(cmd, args, { cwd, env: env && { ...process.env, ...env }, encoding: 'utf8', timeout: 900_000, killSignal: 'SIGKILL' });
	if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}${r.error ? ` (${r.error.message})` : ''}\n${r.stdout}${r.stderr}`);
	return r.stdout;
}

/** The framework a manifest's peerDependencies name, or undefined for a framework-neutral package. */
export function frameworkOf(manifest) {
	const peers = Object.keys(manifest.peerDependencies ?? {});
	return Object.keys(FRAMEWORKS).find((fw) => FRAMEWORKS[fw].some((n) => peers.includes(n)));
}

/**
 * The inner packages: every publishable workspace package. Each is
 * `{ name, dir, manifest, exports, framework, slot }`; `slot` is the directory it gets inside the
 * assembled package and `exports` its published exports map.
 */
export function innerPackages(workspace = root) {
	return publishable(workspace).map(({ name, dir }) => {
		const manifest = readJson(join(dir, 'package.json'));
		return { name, dir, manifest, exports: manifest.publishConfig?.exports ?? manifest.exports, framework: frameworkOf(manifest), slot: basename(dir) };
	});
}

/** The name an inner package has inside the one package: a wrapper's modules are all under its framework. */
const publicSlot = (p) => p.framework ?? p.slot;

/**
 * `text` with every `@flowact/x[/sub]` as an app imports it: `flowact/gantt`, and `flowact/react` for
 * `@flowact/ui-react`. A name that is not an inner package stays, and so does the target of a `pnpm --filter`.
 */
export function publicNames(text, packages = innerPackages()) {
	const slots = new Map(packages.map((p) => [p.name, publicSlot(p)]));
	return text.replace(/(?<!--filter )@flowact\/[a-z]+(?:-[a-z]+)*/g, (name) => (slots.has(name) ? `${PACKAGE}/${slots.get(name)}` : name));
}

/** The version every inner package shares. One package carries one number. */
export function oneVersion(packages) {
	const versions = [...new Set(packages.map((p) => p.manifest.version).filter(Boolean))];
	if (versions.length !== 1) throw new Error(`the inner packages must share one version, found ${versions.join(', ')}`);
	return versions[0];
}

/* ---------- the assembled package ---------- */

/** A quoted specifier naming one of `names`, with or without a subpath. */
export function quoted(names) {
	const alt = names.map((n) => n.replaceAll(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
	return new RegExp(`(['"])((?:${alt})(?:/[^'"]+)?)\\1`, 'g');
}

/** The `imports` key of a package whose exports have a `browser` condition. */
const conditional = (pkg) => `#${pkg.slot}`;

/** The `imports` of the assembled package for those packages: their own conditions, in their own order. */
export const conditionalImports = (packages, exportsMap) => Object.fromEntries(packages.filter((p) => !p.framework && p.exports['.']?.browser).map((p) => [conditional(p), exportsMap[`./${publicSlot(p)}`]]));

/** The file a bare `@flowact/x[/sub]` specifier names in the assembled package, relative to `fromDir`. */
export function resolveInner(spec, fromDir, out, packages) {
	const [scope, name, ...rest] = spec.split('/');
	const pkg = packages.find((p) => p.name === `${scope}/${name}`);
	if (!pkg) throw new Error(`${spec}: not an inner package`);
	const sub = rest.length ? `./${rest.join('/')}` : '.';
	const key = pkg.exports[sub] !== undefined ? sub : Object.keys(pkg.exports).find((k) => k.endsWith('/*') && sub.startsWith(k.slice(0, -1)));
	if (!key) throw new Error(`${spec}: no exports key`);
	const entry = pkg.exports[key];
	// A relative path has no conditions, so a package that has another file for a browser is reached through `imports`.
	if (entry.browser) return conditional(pkg);
	let target = typeof entry === 'string' ? entry : entry.default;
	if (key.endsWith('/*')) target = target.replace('*', sub.slice(key.length - 1));
	const rel = relative(fromDir, join(out, 'p', pkg.slot, target.replace(/^\.\//, '')));
	return rel.startsWith('.') ? rel : `./${rel}`;
}

/**
 * Angular's compiler looks for a host directive in the module the component was imported from, so that module has to
 * export the vendored directives its components stand on, under any name (`\u0275` marks what is not for apps). Without
 * it a template that uses one of their inputs fails with NG3004. Adds them to each wrapper module and returns the lines
 * for the barrel. The compiler's generated .d.ts is read by its pattern, so finding none is an error.
 */
export function exportHostDirectives(packages, out) {
	const barrel = new Map();
	for (const p of packages.filter((x) => x.framework === 'angular')) {
		for (const f of globSync(join(out, 'p', p.slot, 'dist/*.d.ts'))) {
			const dts = readFileSync(f, 'utf8');
			const from = Object.fromEntries([...dts.matchAll(/import \* as (i\d+) from ['"]([^'"]*\/v\/[^'"]+)['"]/g)].map((m) => [m[1], m[2]]));
			const lines = new Set();
			for (const [, ns, name] of dts.matchAll(/directive: typeof (i\d+)\.(\w+)/g)) {
				if (!from[ns]) continue;
				const alias = `\u0275${basename(from[ns], '.js').replaceAll('-', '_')}_${name}`;
				lines.add(`export { ${name} as ${alias} } from '${from[ns]}';\n`);
				barrel.set(alias, `export { ${name} as ${alias} } from '${relative(join(out, 'e'), join(dirname(f), from[ns]))}';\n`);
			}
			if (!lines.size) continue;
			for (const file of [f, f.replace(/\.d\.ts$/, '.js')]) writeFileSync(file, [...lines, readFileSync(file, 'utf8')].join(''));
		}
	}
	if (!barrel.size) throw new Error('no vendored host directive found in the Angular .d.ts files: the pattern in exportHostDirectives no longer fits what ngc writes');
	return [...barrel.values()].join('');
}

/** Assembles the built inner packages into `out`. Returns what it wrote. */
export function assemble({ out, packages, version }) {
	rmSync(out, { recursive: true, force: true });
	mkdirSync(join(out, 'e'), { recursive: true });

	// dist and src keep their places inside each package, so every declaration map and source map still resolves.
	for (const p of packages) {
		cpSync(join(p.dir, 'dist'), join(out, 'p', p.slot, 'dist'), { recursive: true });
		if (existsSync(join(p.dir, 'src'))) cpSync(join(p.dir, 'src'), join(out, 'p', p.slot, 'src'), { recursive: true });
	}

	// Whatever the inner packages depend on and the frameworks do not provide (today the @ui-sdk the UI
	// packages are built on) travels inside the package, neither a dependency nor a peer, so Select and
	// Dialog work in an app that installs nothing but this one package and its own framework.
	const external = Object.keys(frameworkPeers(packages));
	const roots = {};
	for (const p of packages) {
		for (const name of Object.keys(p.manifest.dependencies ?? {})) {
			if (!name.startsWith(`${SCOPE}/`) && !external.includes(name)) roots[name] ??= p.resolveFrom ?? join(p.dir, 'package.json');
		}
	}
	const dist = globSync(join(out, 'p/*/dist/**/*.{js,d.ts,svelte}'));
	const names = Object.keys(roots);
	const entries = names.length === 0 ? [] : [...new Set(dist.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(quoted(names))].map((m) => m[2])))];
	const ui = vendor({ roots, entries, outDir: join(out, 'v'), root: out, external });

	// Every cross-package edge becomes a relative path: no resolver can land on a second copy of a package.
	const rel = (file, from) => { const r = relative(from, file); return r.startsWith('.') ? r : `./${r}`; };
	const bare = quoted([...packages.map((p) => p.name), ...names]);
	let rewritten = 0;
	// The basic UI and the library under it are written for React 19; compat.js is where React 18 differs.
	const compat = join(out, 'p/ui-react/dist/compat.js');
	const forReact = (f) => f.endsWith('.js') && f !== compat && [join(out, 'p/ui-react/dist/'), join(out, 'v/react/')].some((d) => f.startsWith(d));
	for (const f of globSync(join(out, '{p,v}/*/**/*.{js,d.ts,svelte}'))) {
		const text = readFileSync(f, 'utf8');
		const next = (forReact(f) ? react18(text, rel(compat, dirname(f))) : text).replace(bare, (m, q, spec) =>
			`${q}${spec.startsWith(`${SCOPE}/`) ? resolveInner(spec, dirname(f), out, packages) : rel(ui.target(spec), dirname(f))}${q}`);
		// What is left is prose: doc comments an editor shows, and messages.
		if (next !== text) rewritten++;
		const named = f.startsWith(join(out, 'v')) ? (next === text ? text : markChanged(next, f, forReact(f) ? 'import paths, and the calls React 18 answers in another way' : undefined)) : publicNames(next, packages);
		if (named !== text) writeFileSync(f, named);
	}

	const exportsMap = exportsOf(packages, out);
	const barrel = barrels(packages);
	barrel.angular += exportHostDirectives(packages, out);
	for (const [fw, js] of Object.entries(barrel)) {
		writeFileSync(join(out, 'e', `${fw}.js`), js);
		writeFileSync(join(out, 'e', `${fw}.d.ts`), js);
		exportsMap[`./${fw}`] = { types: `./e/${fw}.d.ts`, ...(fw === 'svelte' ? { svelte: `./e/${fw}.js` } : {}), default: `./e/${fw}.js` };
	}
	// The optional stylesheet of the basic UI. It has types because TypeScript 6 checks a bare `import 'flowact/ui.css'`.
	writeFileSync(join(out, 'e/ui.css'), run(process.execPath, [join(root, 'tools/ui-sheet.mjs'), join(out, 'p/ui/dist/internal.js')], root));
	writeFileSync(join(out, 'e/ui.css.d.ts'), 'export {};\n');
	exportsMap['./ui.css'] = { types: './e/ui.css.d.ts', default: './e/ui.css' };
	exportsMap['./package.json'] = './package.json';

	// `npx flowact mcp` gives a coding agent the documentation in docs/.
	writeDocs({ out, packages, root, named: (text) => publicNames(text, packages) });
	run(process.execPath, [join(root, 'tools/mcp/blocks.mjs'), out], root);
	mkdirSync(join(out, 'bin'));
	cpSync(join(root, 'tools/mcp/server.mjs'), join(out, 'bin/flowact.js'));

	// No "." key: this package has no one thing to import, and Node's "No exports main defined" names
	// the package and the mistake. A root export that resolved to some arbitrary part would not.
	const peers = frameworkPeers(packages);
	const imports = { ...ui.imports, ...conditionalImports(packages, exportsMap) };
	writeFileSync(join(out, 'package.json'), `${JSON.stringify({
		name: PACKAGE,
		version,
		// The MCP Registry takes server.json only when the package on npm names the same server.
		mcpName: readJson(join(root, 'server.json')).name,
		// npm shows these on the package's page; without them it is blank next to the products it stands beside.
		description: description(),
		type: 'module',
		license: 'Apache-2.0',
		// npm refuses a provenance statement unless this names the repository the release ran in, letter for letter.
		repository: { type: 'git', url: `git+${REPO}.git` },
		homepage: 'https://flowact.vercel.app',
		bugs: `${REPO}/issues`,
		keywords: ['ui', 'components', 'gantt', 'data-grid', 'scheduler', 'calendar', 'kanban', 'timeline', 'charts', 'diagram', 'react', 'vue', 'svelte', 'angular', 'typescript'],
		// Every inner package declares sideEffects: false; the stylesheets are the exception a bundler must keep.
		sideEffects: ['**/*.css'],
		exports: Object.fromEntries(Object.entries(exportsMap).sort(([a], [b]) => (a < b ? -1 : 1))),
		bin: { [PACKAGE]: 'bin/flowact.js' },
		// A vendored package's own `#` imports resolve against the manifest they came from; hoisted here.
		...(Object.keys(imports).length ? { imports } : {}),
		// Only the frameworks the inner packages declare, at the range they declare, each optional: an app
		// installs the one it uses and nothing drags the other three in.
		peerDependencies: peers,
		peerDependenciesMeta: Object.fromEntries(Object.keys(peers).map((n) => [n, { optional: true }])),
	}, null, 2)}\n`);
	cpSync(join(root, 'LICENSE'), join(out, 'LICENSE'));
	cpSync(join(root, 'README.md'), join(out, 'README.md'));
	writeFileSync(join(out, 'NOTICE'), packedNotice(readFileSync(join(root, 'NOTICE'), 'utf8'), ui, out));
	// Last, so it lists the finished package. A reviewer reads it to see what travels inside, licence by licence.
	const files = globSync('**/*', { cwd: out, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(out, join(e.parentPath, e.name)));
	writeFileSync(join(out, BOM), `${JSON.stringify(buildBom({ files, read: (f) => readFileSync(join(out, f), 'utf8'), vendored: ui.packages }), null, 2)}\n`);
	return { exports: Object.keys(exportsMap).length, rewritten, vendored: ui.files, vendoredPackages: ui.packages, notices: ui.notices };
}

/** The one line npm shows: the README's own first sentence, so the two never say different things. */
export function description(readme = readFileSync(join(root, 'README.md'), 'utf8')) {
	const first = /^\*\*(.+?)\*\*/m.exec(readme)?.[1];
	if (!first) throw new Error('README.md: no **bold first sentence** to take the npm description from');
	return first;
}

/** The NOTICE of the assembled package: the repository's, what was vendored, and the license and NOTICE texts that came with it, each text once. */
export function packedNotice(notice, { notices, packages }, out) {
	const texts = new Map();
	for (const { name, dir } of packages) {
		for (const file of ['LICENSE', 'NOTICE'].map((f) => join(out, dir, f)).filter(existsSync)) {
			const text = readFileSync(file, 'utf8').trim();
			texts.set(text, [...(texts.get(text) ?? []), `${name} (${basename(file)})`]);
		}
	}
	return `${[notice.trimEnd(), '', '-----', '', 'This package also redistributes, each with its own licence file. A file whose import paths were changed says so in its first line:', ...notices, ...[...texts].flatMap(([text, names]) => ['', `Text for ${names.join(', ')}:`, '', text])].join('\n')}\n`;
}

/** The major of each framework the gates run against: the version apps/demo pins, which tools/check-one.mjs installs. */
export function testedMajors(demo = readJson(join(root, 'apps/demo/package.json'))) {
	const versions = { ...demo.dependencies, ...demo.devDependencies };
	return Object.fromEntries(Object.values(FRAMEWORKS).flat().map((n) => [n, Number(/\d+/.exec(versions[n] ?? '')?.[0])]));
}

/** The `>=x.y.z` a range states, as numbers to compare. A framework peer range has to state one. */
export function lowerBound(range) {
	const low = /^>=\s*(\d+(?:\.\d+)*)/.exec(range)?.[1];
	if (!low) throw new Error(`a framework peer range must start with >=, found ${range}`);
	return low.split('.').map(Number);
}

/** Whether version `a` is lower than version `b`, each a list of numbers. */
function below(a, b) {
	for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
	return false;
}

/**
 * The framework peers the inner packages declare, one range per framework, closed above the major that was
 * really run. The parts of a framework move together, so every name of one takes the highest floor any part
 * declares: the part that needs the newer version would otherwise be installed against one it cannot use. An
 * open `>=19` would let React 20 into an app on a version nobody tried, and closing a range after a release
 * breaks the installs that relied on it.
 */
export function frameworkPeers(packages, majors = testedMajors()) {
	const group = Object.fromEntries(Object.entries(FRAMEWORKS).flatMap(([fw, names]) => names.map((n) => [n, fw])));
	const declared = new Set();
	const floor = {};
	for (const p of packages) {
		for (const [n, range] of Object.entries(p.manifest.peerDependencies ?? {})) {
			const fw = group[n];
			if (!fw) continue;
			const bound = lowerBound(range);
			declared.add(n);
			if (floor[fw] === undefined || below(lowerBound(floor[fw]), bound)) floor[fw] = range;
		}
	}
	return Object.fromEntries([...declared].sort().map((n) => {
		if (!Number.isInteger(majors[n])) throw new Error(`${n} is a peer, but no version of it is pinned in apps/demo: nothing runs against it`);
		return [n, `${floor[group[n]]} <${majors[n] + 1}`];
	}));
}

/** The subpaths of the framework-neutral packages and of each wrapper's built modules. */
export function exportsOf(packages, out) {
	const map = {};
	for (const p of packages) {
		if (p.framework) {
			// flowact/react/gantt, flowact/react/button: one subpath per module the wrapper built.
			for (const f of readdirSync(join(out, 'p', p.slot, 'dist'))) {
				const base = f.replace(/\.js$/, '');
				if (f.endsWith('.js') && base !== 'index') map[`./${publicSlot(p)}/${base}`] = { types: `./p/${p.slot}/dist/${base}.d.ts`, default: `./p/${p.slot}/dist/${base}.js` };
				// Svelte ships component source; the subpath names the .svelte file.
				if (f.endsWith('.svelte')) map[`./${publicSlot(p)}/${f}`] = `./p/${p.slot}/dist/${f}`;
			}
			continue;
		}
		for (const [key, target] of Object.entries(p.exports)) {
			const to = (t) => `./p/${p.slot}/${t.replace(/^\.\//, '')}`;
			map[`./${publicSlot(p)}${key.slice(1)}`] = typeof target === 'string' ? to(target) : Object.fromEntries(Object.entries(target).map(([c, t]) => [c, to(t)]));
		}
	}
	return map;
}

/** One barrel per framework, re-exporting every wrapper package of that framework. */
export function barrels(packages) {
	const out = {};
	for (const p of packages.filter((x) => x.framework)) {
		out[p.framework] = `${out[p.framework] ?? ''}export * from '../p/${p.slot}/dist/index.js';\n`;
	}
	return out;
}

/* ---------- build, assemble, pack ---------- */

/** Builds the inner packages, assembles and packs into `dest`. Returns the tarball path. */
export function packOne(dest = join(root, 'pkgs')) {
	const packages = innerPackages();
	run('pnpm', ['-r', ...publishable(root).flatMap((p) => ['--filter', p.name]), 'build'], root);
	const out = join(dest, PACKAGE);
	const result = assemble({ out, packages, version: oneVersion(packages) });
	mkdirSync(dest, { recursive: true });
	const file = run('pnpm', ['pack', '--pack-destination', dest], out).trim().split('\n').at(-1);
	// The paths in the tarball, so a caller can check every exports target is really in it.
	const files = run('tar', ['-tzf', file], dest).split('\n').filter(Boolean).map((f) => f.replace(/^package\//, ''));
	return { file, files, packages: packages.length, ...result };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const i = process.argv.indexOf('--out');
	if (i === -1) {
		const r = packOne();
		console.log(`${r.file}\n${r.packages} inner packages, ${r.exports} subpaths, ${r.rewritten} files rewritten, ${r.vendored} @ui-sdk files`);
	} else {
		const packages = innerPackages();
		const r = assemble({ out: process.argv[i + 1], packages, version: oneVersion(packages) });
		console.log(`${process.argv[i + 1]}: ${r.exports} subpaths, ${r.rewritten} files rewritten, ${r.vendored} @ui-sdk files`);
	}
}
