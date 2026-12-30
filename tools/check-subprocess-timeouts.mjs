// Every synchronous child process in tests and tools must carry a `timeout`. A sync spawn blocks the
// event loop, so node:test's own timeout never fires and a stuck child hangs the whole check.
// A call whose options cannot be read here needs `// subprocess-timeout: <reason>` on the line above.
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SCOPE = ['packages/*/test/**/*.{mjs,cjs,js,ts,mts,cts,tsx}', 'apps/*/test/**/*.{mjs,cjs,js,ts,mts,cts,tsx}', 'tools/*.mjs'];
const CALL = /\b(spawnSync|execFileSync|execSync)\s*\(/g;
const ESCAPE = /\/\/\s*subprocess-timeout:\s*\S/;
const TIMEOUT_KEY = /^(timeout|'timeout'|"timeout")\s*(:|$)/;

// Index of the closing quote of the string literal that opens at `i`.
function stringEnd(src, i) {
	for (let j = i + 1; j < src.length; j++) {
		if (src[j] === '\\') j++;
		else if (src[j] === src[i]) return j;
	}
	return src.length;
}

// Walks `src` from `start`, skipping strings and comments, and calls visit(char, index, depth) on code.
// Returns the index of the bracket that closes below the starting depth.
// Limit: regex literals and `${}` holding backticks are not tokenized; the escape comment covers them.
function scan(src, start, visit) {
	let depth = 0;
	for (let i = start; i < src.length; i++) {
		const c = src[i];
		if (c === '"' || c === "'" || c === '`') i = stringEnd(src, i);
		else if (c === '/' && src[i + 1] === '/') i = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
		else if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i + 2) === -1 ? src.length : src.indexOf('*/', i + 2) + 1;
		else if ('([{'.includes(c)) depth++;
		else if (')]}'.includes(c) && --depth < 0) return i;
		else visit(c, i, depth);
	}
	return src.length;
}

// Top-level comma-separated parts of the bracket group whose opening bracket sits at `open`.
function parts(src, open) {
	const out = [];
	let from = open + 1;
	const end = scan(src, open + 1, (c, i, depth) => {
		if (c === ',' && depth === 0) out.push(src.slice(from, i)), (from = i + 1);
	});
	out.push(src.slice(from, end));
	return out.map((p) => p.replace(/^(\s|\/\/.*|\/\*[\s\S]*?\*\/)*/, '').trim()).filter(Boolean);
}

// Property texts of a call's options object, null when the call has none, or undefined when it cannot be read.
function optionsOf(src, args) {
	const last = args.at(-1);
	if (args.length < 2) return null;
	if (last.startsWith('{')) return parts(last, 0);
	if (!/^[\w$]+$/.test(last)) return /^['"`[]/.test(last) ? null : undefined;
	const decl = new RegExp(`\\b(?:const|let|var)\\s+${last.replace(/\$/g, '\\$')}\\s*=\\s*`).exec(src);
	if (!decl) return undefined;
	const at = decl.index + decl[0].length;
	if (src[at] === '[') return null;
	if (src[at] !== '{') return undefined;
	return parts(src, at);
}

/** Calls in `src` lacking a timeout: [{ line, call, reason }], line 1-based. */
export function findMissingTimeouts(src) {
	const lines = src.split('\n');
	const missing = [];
	for (const m of src.matchAll(CALL)) {
		const line = src.slice(0, m.index).split('\n').length;
		const before = lines[line - 1].slice(0, m.index - src.lastIndexOf('\n', m.index - 1) - 1);
		if (/\/\/|^\s*\*/.test(before) || ESCAPE.test(lines[line - 2] ?? '')) continue;
		const args = parts(src, m.index + m[0].length - 1);
		const options = optionsOf(src, args);
		if (options === undefined) missing.push({ line, call: m[1], reason: `options \`${args.at(-1)}\` not resolvable in this file` });
		else if (!options?.some((p) => TIMEOUT_KEY.test(p))) missing.push({ line, call: m[1], reason: 'no `timeout` option' });
	}
	return missing;
}

/** Problems under `root` as "file:line: message" strings, empty when every call is bounded. */
export function checkSubprocessTimeouts(root) {
	const files = globSync(SCOPE, { cwd: root, exclude: (p) => p.includes('node_modules') }).sort();
	return files.flatMap((file) =>
		findMissingTimeouts(readFileSync(join(root, file), 'utf8')).map(
			({ line, call, reason }) => `${file}:${line}: ${call} ${reason}; add \`timeout\` (and killSignal: 'SIGKILL') or a \`// subprocess-timeout: <reason>\` comment above`,
		),
	);
}
