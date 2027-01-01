// Dependency gate. Usage: node tools/check-deps.mjs [root] [--release]   (root defaults to the repo root)
// For every packages/*/package.json and fixtures/*/package.json, and (a) alone for every apps/*/package.json:
//  (a) walks the installed node_modules tree of dependencies and peerDependencies (and, separately, devDependencies) and reports a
//      license outside tools/license-allowlist.txt ("<SPDX>" or "<SPDX> dev" for devDependency trees only).
//      A notice during development, a failure with --release;
//  (b) fails on @flowact/* deps not allowed and externals forbidden by the package's own "flowact" field
//      ({ "flowact": { "allow": [...], "forbid": ["react", "@emotion/*"] } }); a package without it fails;
//  (c) fails on src imports (.svelte included) of another workspace package's subpath that its "exports" map does not export;
//  (d) fails on src and test relative imports that reach into another @flowact/* package (the nearest package.json above the
//      target), which would bypass (b) and (c). Shared non-package files such as fixtures/server-computed and tools stay allowed;
//  (e) fails on src imports, other than `import type`, of a package listed only in devDependencies, which installs leave out;
//  (f) fails on a src import of a package the package's own "flowact" field does not allow: another @flowact/*
//      package outside "allow", or an external matching "forbid". (b) reads the declared dependencies, (f) the code, so
//      an import nobody declared is caught too. This is what keeps the schedule and grid packages off @flowact/ui*;
//  (g) fails on a Trusted Types sink in src. A page that enforces `require-trusted-types-for 'script'` blocks markup
//      and script-URL sinks, and the suite promises every view draws there with no policy of ours, so markup goes in
//      through createElement and setAttribute. SINK_KEPT names the files where the app's own TrustedHTML passes
//      through instead.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const INTERNAL = '@flowact/';
const SRC_EXT = /\.(?:[cm]?[jt]sx?|svelte)$/;
/** Sinks a page that enforces `require-trusted-types-for 'script'` blocks. */
const SINK = /\b(?:innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment|dangerouslySetInnerHTML|srcdoc|importScripts)\b|\{@html|\bnew (?:Worker|SharedWorker|Function)\s*\(|\bDOMParser\b|\bdocument\.write(?:ln)?\s*\(/;
/** A comment line, where a sink is only named. */
const COMMENTED = /^\s*(?:\/\/|\/?\*)/;
/**
 * The files that keep a sink: CodeBlock writes the markup the app passed in its `html` prop, which the app must make
 * trusted; the wrappers' first view writes a table on a server only, and apps/demo/test/first-view.test.mjs starts the
 * views on a page that enforces Trusted Types.
 */
const SINK_KEPT = /\/(?:ui(?:-\w+)?\/src\/[Cc]ode-?[Bb]lock|(?:react|vue|svelte|angular)\/src\/[Ff]irst-?[Vv]iew)\.\w+$/;

export function loadAllowlist(file) {
	const runtime = new Set();
	const dev = new Set();
	for (const line of readFileSync(file, 'utf8').split('\n').map((l) => l.trim())) {
		if (!line || line.startsWith('#')) continue;
		const [id, scope] = line.split(/\s+/);
		dev.add(id);
		if (scope !== 'dev') runtime.add(id);
	}
	return { runtime, dev };
}

export function licenseOf(manifest) {
	const l = manifest.license ?? manifest.licenses;
	if (typeof l === 'string') return l;
	if (Array.isArray(l)) return l.map((x) => x.type ?? x).join(' OR ');
	return l?.type ?? 'UNKNOWN';
}

// SPDX subset: OR passes if any part passes, AND needs every part. Parentheses are flattened.
export function licenseAllowed(expr, allowed) {
	return expr.replace(/[()]/g, ' ').split(/\s+OR\s+/i).some((alt) => alt.trim().split(/\s+AND\s+/i).every((id) => allowed.has(id.trim())));
}

function findInstalled(fromDir, name) {
	for (let dir = fromDir; ; dir = dirname(dir)) {
		const p = join(dir, 'node_modules', name, 'package.json');
		if (existsSync(p)) return realpathSync(p);
		if (dirname(dir) === dir) return null;
	}
}

// Walks the installed tree from `names` and returns license problems. Optional and peer deps are skipped when absent.
function walkLicenses(pkgDir, names, allowed, label) {
	const problems = [];
	const seen = new Set();
	const queue = names.map((n) => ({ from: pkgDir, name: n, chain: [n], required: true }));
	while (queue.length) {
		const { from, name, chain, required } = queue.shift();
		if (name.startsWith(INTERNAL)) continue;
		const manifestPath = findInstalled(from, name);
		if (!manifestPath) { if (required) problems.push(`${label}: ${chain.join(' > ')} is not installed`); continue; }
		if (seen.has(manifestPath)) continue;
		seen.add(manifestPath);
		const m = readJson(manifestPath);
		const license = licenseOf(m);
		if (!licenseAllowed(license, allowed)) problems.push(`${label}: ${chain.join(' > ')}@${m.version} has license ${license}`);
		const dir = dirname(manifestPath);
		for (const d of Object.keys(m.dependencies ?? {})) queue.push({ from: dir, name: d, chain: [...chain, d], required: true });
		for (const d of Object.keys(m.optionalDependencies ?? {})) queue.push({ from: dir, name: d, chain: [...chain, d], required: false });
	}
	return problems;
}

const matches = (pattern, name) => (pattern.endsWith('/*') ? name.startsWith(pattern.slice(0, -1)) : pattern === name);

export function exportsSubpath(exportsField, subpath) {
	if (!exportsField || typeof exportsField === 'string' || Array.isArray(exportsField)) return subpath === '.';
	const keys = Object.keys(exportsField);
	if (!keys.some((k) => k.startsWith('.'))) return subpath === '.'; // conditions-only object exports just "."
	return keys.some((k) => {
		if (!k.includes('*')) return k === subpath;
		const [pre, post] = k.split('*');
		return subpath.startsWith(pre) && subpath.endsWith(post) && subpath.length >= pre.length + post.length;
	});
}

function walkSrc(dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory() ? walkSrc(p) : SRC_EXT.test(n) ? [p] : [];
	});
}

function owningPackage(root, file) {
	for (let dir = dirname(file); dir.startsWith(root); dir = dirname(dir)) {
		if (existsSync(join(dir, 'package.json'))) return { dir, name: readJson(join(dir, 'package.json')).name };
	}
	return null;
}

// Ends at the module string, not at a semicolon: a file without semicolons would otherwise lose the lines after it.
const TYPE_ONLY = /^\s*(?:import|export)\s+type\s+(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\}|[\w$]+)\s*from\s*['"][^'"]*['"]/gm;
const packageOf = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+|^\s*export\s+\*\s+from\s+)['"]([^'"]+)['"]/gm;

export function checkDeps(root, { allowlistFile } = {}) {
	root = resolve(root);
	const allow = loadAllowlist(allowlistFile ?? join(root, 'tools/license-allowlist.txt'));
	const manifestsIn = (tops) =>
		tops
			.flatMap((top) => (existsSync(join(root, top)) ? readdirSync(join(root, top)).map((n) => join(root, top, n)) : []))
			.filter((d) => existsSync(join(d, 'package.json')))
			.map((dir) => ({ dir, manifest: readJson(join(dir, 'package.json')) }));
	const pkgs = manifestsIn(['packages', 'fixtures']);
	// An app ships nothing to the registry, so the edge rules below do not bind it, but its install reaches the same
	// registry and can bring in a license the suite would not take. Apps get (a) and nothing else.
	const apps = manifestsIn(['apps']);
	const byName = new Map(pkgs.map((p) => [p.manifest.name, p]));
	const errors = [];
	for (const { dir, manifest } of apps) {
		const where = relative(root, dir);
		errors.push(...walkLicenses(dir, [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})], allow.runtime, `${where} license`));
		errors.push(...walkLicenses(dir, Object.keys(manifest.devDependencies ?? {}), allow.dev, `${where} dev license`));
	}
	for (const { dir, manifest } of pkgs) {
		const name = manifest.name;
		const where = relative(root, dir);
		const runtime = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})];
		const dev = Object.keys(manifest.devDependencies ?? {});
		// (a) licenses
		// Peers ship with the app at runtime too, so they get the runtime allowlist.
		errors.push(...walkLicenses(dir, runtime, allow.runtime, `${where} license`));
		errors.push(...walkLicenses(dir, dev, allow.dev, `${where} dev license`));
		// (b) edges
		const rule = manifest.flowact;
		if (!rule) errors.push(`${where} edges: ${name} has no "flowact" field in its package.json`);
		else for (const d of new Set([...runtime, ...dev])) {
			if (d.startsWith(INTERNAL) && !(rule.allow ?? []).includes(d)) errors.push(`${where} edges: ${name} may not depend on ${d}`);
			if ((rule.forbid ?? []).some((f) => matches(f, d))) errors.push(`${where} edges: ${name} may not depend on forbidden ${d}`);
		}
		// (c) deep imports into other workspace packages, and (f) imports the package's own rule does not allow
		for (const file of walkSrc(join(dir, 'src'))) {
			const text = readFileSync(file, 'utf8');
			for (const m of text.matchAll(SPECIFIER)) {
				const spec = m[1];
				const imported = packageOf(spec);
				if (rule && !spec.startsWith('.') && !spec.startsWith(INTERNAL) && (rule.forbid ?? []).some((f) => matches(f, imported)))
					errors.push(`${relative(root, file)}: imports forbidden ${imported}`);
				if (!spec.startsWith(INTERNAL)) continue;
				const [, pkgPart, ...rest] = spec.split('/');
				const target = `${INTERNAL}${pkgPart}`;
				const subpath = rest.length ? `./${rest.join('/')}` : '.';
				const t = byName.get(target);
				if (!t) errors.push(`${relative(root, file)}: imports unknown workspace package ${target}`);
				else if (!exportsSubpath(t.manifest.exports, subpath)) errors.push(`${relative(root, file)}: imports ${spec}, which ${target} does not export`);
				if (rule && target !== name && !(rule.allow ?? []).includes(target)) errors.push(`${relative(root, file)}: imports ${target}, which ${name} may not depend on`);
			}
		}
		// (g) Trusted Types sinks
		for (const file of walkSrc(join(dir, 'src'))) {
			const where = relative(root, file);
			if (SINK_KEPT.test(`/${where}`)) continue;
			readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
				if (SINK.test(line) && !COMMENTED.test(line)) errors.push(`${where}:${i + 1}: a Trusted Types sink; build the DOM with createElement and setAttribute instead`);
			});
		}
		// (e) runtime imports of devDependencies
		const devOnly = new Set(dev.filter((d) => !runtime.includes(d)));
		for (const file of walkSrc(join(dir, 'src'))) {
			for (const m of readFileSync(file, 'utf8').replace(TYPE_ONLY, '').matchAll(SPECIFIER)) {
				const d = packageOf(m[1]);
				if (devOnly.has(d)) errors.push(`${relative(root, file)}: imports ${d} at runtime, but ${name} lists it only in devDependencies`);
			}
		}
		// (d) relative imports into other workspace packages
		for (const file of [...walkSrc(join(dir, 'src')), ...walkSrc(join(dir, 'test'))]) {
			for (const m of readFileSync(file, 'utf8').matchAll(SPECIFIER)) {
				const spec = m[1];
				if (!spec.startsWith('.')) continue;
				const owner = owningPackage(root, resolve(dirname(file), spec));
				if (owner && owner.dir !== dir && owner.name?.startsWith(INTERNAL)) {
					errors.push(`${relative(root, file)}: imports ${spec}, a file of ${owner.name}, by relative path; import ${owner.name} by name`);
				}
			}
		}
	}
	return { packages: [...pkgs, ...apps].map((p) => p.manifest.name), errors };
}

// Licenses are free during development and settled right before the npm release, so only --release fails on one.
export function split(errors, release) {
	const isLicense = (e) => !release && / has license /.test(e);
	return { errors: errors.filter((e) => !isLicense(e)), notices: errors.filter(isLicense) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const root = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? fileURLToPath(new URL('..', import.meta.url));
	const { packages, errors: all } = checkDeps(root);
	const { errors, notices } = split(all, process.argv.includes('--release'));
	for (const n of notices) console.warn(`notice: ${n}`);
	for (const e of errors) console.error(e);
	console.log(`${packages.length} packages, ${errors.length} errors${notices.length ? `, ${notices.length} license notices` : ''}`);
	process.exit(errors.length ? 1 : 0);
}
