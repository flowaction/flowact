// React 18 and the code that is written for React 19. `react18` sends the JSX of a compiled file to
// packages/ui-react/src/compat.ts, which is React's own on React 19. tools/one-package.mjs runs it over the basic UI and
// the vendored behavior library.
//
// FLOWACT_REACT=18.3.1 runs the browser tests of the React pages and `pnpm check:one` on that version of React, and
// 19.0.0 or any other works the same. The version comes from npm into node_modules/.cache; the workspace keeps its own.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const COMPAT = join(root, 'packages/ui-react/src/compat.ts');

/** The functions of React that compat.ts has too, as the vendored library calls them: on the namespace. */
const CALLS = /\bReact\.(createElement|cloneElement|useLayoutEffect)\(/g;

/** Where the vendored library lets go of an element, for `whileShown` of compat.ts. StrictMode runs it on an element that stays. */
const LEAVES = /\(\) => \(\) => \{\s*if \(part\.el\) \{\s*(ref\(part, host\))\(null\);\s*\}\s*\}/;

/**
 * `code` with its JSX from `compat`, and with the calls React 18 answers in another way. React 18 has no `use`, and
 * naming it makes a bundler warn. The vendored library reads contexts alone with it, as `useContext` does.
 */
export function react18(code, compat) {
	const sent = code.replace(/(from\s*)(["'])react\/jsx-runtime\2/g, `$1$2${compat}$2`).replace(/\bReact\.use\(/g, 'React.useContext(');
	const out = sent.replace(CALLS, 'compat.$1(').replace(LEAVES, '() => compat.whileShown(part, heldRef(part), $1)');
	return out === sent ? sent : out.replace(/^import \* as React from ["']react["'];?\n/m, (line) => `${line}import * as compat from "${compat}";\n`);
}

/** The React the tests run on instead of the workspace's, or undefined. */
export const reactVersion = (env = process.env) => env.FLOWACT_REACT || undefined;

/** The dependencies of an app on that React. React 18 has types of its own. */
export const reactSet = (version) => ({ react: version, 'react-dom': version, ...(version.startsWith('18.') && { '@types/react': '18.3.33', '@types/react-dom': '18.3.7' }) });

/** The folder with that React and its react-dom, installed once. */
export function reactDir(version) {
	if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`FLOWACT_REACT=${version}: name one version, such as 18.3.1`);
	const cache = join(root, 'node_modules/.cache/flowact-react');
	const dir = join(cache, version);
	if (existsSync(dir)) return dir;
	mkdirSync(cache, { recursive: true });
	const made = mkdtempSync(join(cache, 'new-'));
	writeFileSync(join(made, 'package.json'), '{"private":true}\n');
	execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', `react@${version}`, `react-dom@${version}`], { cwd: made, stdio: ['ignore', 'ignore', 'inherit'], timeout: 300_000, killSignal: 'SIGKILL' });
	// Two test files may install at once; the first one's folder stays.
	try { renameSync(made, dir); } catch (e) { rmSync(made, { recursive: true, force: true }); if (!existsSync(dir)) throw e; }
	return dir;
}

/** What esbuild's `alias` takes to bundle that React. */
export const reactAlias = (version = reactVersion()) => (version ? Object.fromEntries(['react', 'react-dom'].map((n) => [n, join(reactDir(version), 'node_modules', n)])) : {});

/** The Vite plugin that builds the sources with that React, as the package build would. Null without FLOWACT_REACT. Build only. */
export function otherReact(version = reactVersion()) {
	if (!version) return null;
	const { resolve } = createRequire(join(reactDir(version), 'package.json'));
	return {
		name: 'other-react',
		enforce: 'pre',
		resolveId(source, importer = '') {
			if (source === 'react/jsx-runtime' && /\/packages\/ui-react\/src\//.test(importer) && !importer.startsWith(COMPAT)) return COMPAT;
			return /^react(-dom)?(\/|$)/.test(source) ? resolve(source) : null;
		},
		transform: (code, id) => (/\/@ui-sdk\/react\/dist\/[^?]+\.js/.test(id) ? { code: react18(code, COMPAT), map: null } : null),
	};
}
