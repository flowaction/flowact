// Copies the reachable part of an installed package into another package being assembled, so it is
// neither a dependency nor a peer of the result. Nothing is re-emitted: Angular's partial declarations
// and Svelte's component source are copied byte for byte, which a bundler would not preserve. The
// caller rewrites the bare specifiers with the returned `target`.
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

/** Every `from '...'`, `import '...'` and `import('...')` specifier in a JS, .d.ts or .svelte file. */
const SPECS = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"\n]+)\1/g;
export const specifiers = (text) => [...text.matchAll(SPECS)].map((m) => m[2]);

/** The package a bare specifier names: `@scope/name` or `name`. */
export const packageOf = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');

/**
 * Every file an exports subpath names, the runtime file first. Handles a literal key and one `*`
 * pattern; undefined when no key matches.
 */
export function exportTargets(exports, sub) {
	const key = exports[sub] !== undefined ? sub : Object.keys(exports).find((k) => k.endsWith('/*') && sub.startsWith(k.slice(0, -1)));
	if (key === undefined) return undefined;
	const fill = (t) => (key.endsWith('/*') ? t.replace('*', sub.slice(key.length - 1)) : t);
	const entry = exports[key];
	if (typeof entry === 'string') return [fill(entry)];
	const run = entry.default ?? entry.svelte ?? Object.values(entry)[0];
	return [...new Set([run, ...Object.values(entry)])].map(fill);
}

const CHANGED = 'Changed by flowact: ';

/** `text` with the line Apache-2.0 section 4(b) asks for at the head of a changed file. A second call adds no second line. */
export function markChanged(text, file, what = 'import paths') {
	if (text.includes(CHANGED)) return text;
	return `${file.endsWith('.svelte') ? `<!-- ${CHANGED}${what}. -->` : `// ${CHANGED}${what}.`}\n${text}`;
}

/**
 * Copies the files `entries` reach into `outDir/<name without scope>/`, keeping each package's own
 * layout, and copies each package's licence beside them. `roots` maps a package name to a path its
 * resolution starts from; a package reached from a copied file and not listed there is resolved from
 * that file, so a vendored package's own dependencies come along. A bare specifier whose package is
 * in `external` is left alone: those are the peers the assembled package keeps. `root` is the
 * assembled package's directory, which the paths in `imports` and `notices` are relative to.
 * Returns `{ files, packages, notices, imports, target }`; `target(spec)` is the copied file a bare
 * specifier now names.
 */
export function vendor({ roots = {}, entries, outDir, root = dirname(outDir), external = [] }) {
	const pkgs = new Map();
	const add = (name, from) => {
		if (pkgs.has(name)) return pkgs.get(name);
		const file = createRequire(from).resolve(`${name}/package.json`);
		const pkg = { dir: dirname(file), manifest: readJson(file) };
		pkgs.set(name, pkg);
		return pkg;
	};
	for (const [name, from] of Object.entries(roots)) add(name, from);
	const owner = (abs) => [...pkgs].find(([, p]) => abs.startsWith(`${p.dir}/`))?.[0];
	const outOf = (name, rel) => join(outDir, name.slice(name.indexOf('/') + 1), rel);
	const out = (abs) => outOf(owner(abs), relative(pkgs.get(owner(abs)).dir, abs));

	const seen = new Set();
	const queue = [];
	const take = (abs) => {
		if (seen.has(abs) || !existsSync(abs) || !statSync(abs).isFile()) return;
		seen.add(abs);
		queue.push(abs);
	};
	const resolved = new Map();
	/** Records the runtime file a bare specifier names, and queues every target of its exports key. */
	const bare = (spec, from) => {
		const name = packageOf(spec);
		const pkg = add(name, roots[name] ?? from);
		const sub = spec === name ? '.' : `./${spec.slice(name.length + 1)}`;
		const targets = exportTargets(pkg.manifest.exports, sub);
		if (targets === undefined) throw new Error(`vendor: ${name} exports no ${sub} (${spec})`);
		for (const t of targets) take(join(pkg.dir, t));
		resolved.set(spec, join(pkg.dir, targets[0]));
	};

	// A package's own `#` imports resolve against its package.json, which the copies leave behind. Each
	// key is renamed per package and hoisted into the assembled manifest, conditions and all, so
	// `development` still picks the dev build and everything else the stub.
	const importKey = (name, key) => `#${name.replace('@', '').replaceAll('/', '-')}-${key.slice(1)}`;
	const hoisted = {};
	const hoist = () => {
		for (const [name, pkg] of pkgs) {
			for (const [key, entry] of Object.entries(pkg.manifest.imports ?? {})) {
				if (key.includes('*')) throw new Error(`vendor: ${name} imports ${key}: patterns are not supported`);
				const map = (e) => (typeof e === 'string' ? (take(join(pkg.dir, e)), `./${relative(root, outOf(name, e))}`) : Object.fromEntries(Object.entries(e).map(([c, v]) => [c, map(v)])));
				hoisted[importKey(name, key)] = map(entry);
			}
		}
	};
	const drain = () => {
		while (queue.length) {
			const abs = queue.pop();
			// A runtime file and its declarations are one unit.
			for (const sib of [abs.replace(/\.js$/, '.d.ts'), `${abs}.d.ts`]) if (sib !== abs) take(sib);
			if (!/\.(js|ts|svelte)$/.test(abs)) continue;
			for (const spec of specifiers(readFileSync(abs, 'utf8'))) {
				if (spec.startsWith('#') || spec.startsWith('node:') || external.includes(packageOf(spec))) continue;
				if (spec.startsWith('.')) {
					const base = resolve(dirname(abs), spec);
					for (const c of [base, `${base}.js`, `${base}.d.ts`, join(base, 'index.js')]) if (existsSync(c) && statSync(c).isFile()) { take(c); break; }
				} else bare(spec, abs);
			}
		}
	};

	for (const e of entries) bare(e, roots[packageOf(e)]);
	// A hoisted `#` target can pull in files, which can pull in a package with its own `#` imports.
	for (let n = -1; n !== seen.size + pkgs.size; ) {
		n = seen.size + pkgs.size;
		drain();
		hoist();
	}

	for (const abs of seen) {
		const dest = out(abs);
		mkdirSync(dirname(dest), { recursive: true });
		cpSync(abs, dest);
		const keys = Object.keys(pkgs.get(owner(abs)).manifest.imports ?? {});
		if (!keys.length || !/\.(js|ts|svelte)$/.test(dest)) continue;
		const text = readFileSync(dest, 'utf8');
		const next = text.replace(/(['"])(#[^'"\n]+)\1/g, (m, q, key) => (keys.includes(key) ? `${q}${importKey(owner(abs), key)}${q}` : m));
		if (next !== text) writeFileSync(dest, markChanged(next, dest));
	}

	// Redistribution: each vendored package's own licence travels beside its files, and its terms are
	// listed for the assembled NOTICE and for the licence gate.
	const notices = [];
	const packages = [];
	for (const [name, pkg] of pkgs) {
		if (![...seen].some((a) => owner(a) === name)) continue;
		if (!existsSync(join(pkg.dir, 'LICENSE'))) throw new Error(`vendor: ${name} has no LICENSE file to pass on`);
		for (const f of ['LICENSE', 'NOTICE']) if (existsSync(join(pkg.dir, f))) cpSync(join(pkg.dir, f), outOf(name, f));
		packages.push({ name, version: pkg.manifest.version, license: pkg.manifest.license, dir: relative(root, outOf(name, '')) });
		notices.push(`- ${name} ${pkg.manifest.version}, ${pkg.manifest.license}, in ${relative(root, outOf(name, ''))}/ with its own licence file.`);
	}
	const target = (spec) => {
		const file = resolved.get(spec);
		if (file === undefined) throw new Error(`vendor: ${spec} was not reached`);
		return out(file);
	};
	return { files: seen.size, packages, notices, imports: hoisted, target };
}
