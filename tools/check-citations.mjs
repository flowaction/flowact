// Citation check of a page that rests on tests. Usage: node tools/check-citations.mjs <page.md> [rev].
// rev defaults to HEAD; every file is read from rev with `git show`, not from the working tree.
// A citation is a backticked test file followed by double-quoted test names joined by ", ". A bare file name is
// apps/demo/test/<name>, anything else a repo path. A shared file that test files run, such as ui-kit/overlays.mjs, is
// cited the same way once quoted names follow it; there a method with a quoted name is a test too. Each name must be
// the full name of exactly one test in that file: enclosing describe names (and a parent test of t.test) joined with
// " > ". A template interpolation of a for-of variable over an array of strings matches one of those strings. The array
// is a literal, a top-level `const` of one or its `.slice(n)`, and its elements may be strings, top-level `const`
// strings or spreads of such arrays, as `[...PAGES, RTL]`. A for-of `[a, b]` over an array of string tuples and a block
// `const` of a string or a `? :` of strings fill a name the same way; any other interpolation matches any text. A name
// holding a double quote cannot be cited. A list that goes on after a break, as `"a"(note), "b"`, is reported, not
// skipped. Every other backticked repo path (apps/, packages/, tools/, fixtures/, docs/, api/, also after `node `) must
// exist at rev. Prints each bad citation; exits 1 on any.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
const REPO_PATH = /^(?:apps|packages|tools|fixtures|docs|api)\/[^{}<>*?]*$/;
const GROUPS = new Set(['describe', 'suite']);
const TESTS = new Set(['test', 'it']);
const MODIFIERS = new Set(['skip', 'only', 'todo']);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Each `` `file` "name", "name" `` run and each other backticked repo path in a judgment table. */
export function citations(markdown) {
	const cites = [];
	const paths = [];
	const unparsed = [];
	for (const [, token, run, rest] of markdown.matchAll(/`([^`\n]+)`((?: ?"[^"\n]*"(?:, "[^"\n]*")*)?)([^`|\n]*)/g)) {
		if (TEST_FILE.test(token) || (run && token.endsWith('.mjs'))) {
			const file = REPO_PATH.test(token) ? token : `apps/demo/test/${token}`;
			for (const [, name] of run.matchAll(/"([^"\n]*)"/g)) cites.push({ file, name });
			if (rest.includes(', "')) unparsed.push({ file, text: rest.trim() });
			continue;
		}
		const path = token.startsWith('node ') ? token.split(' ')[1] : token;
		if (REPO_PATH.test(path)) paths.push(path.replace(/\/$/, ''));
	}
	return { cites, paths: [...new Set(paths)], unparsed };
}

// `consts` holds the file's top-level `const` strings and string arrays by name.
function strings(node, consts) {
	if (ts.isArrayLiteralExpression(node)) {
		const out = [];
		for (const e of node.elements) {
			const one = ts.isIdentifier(e) ? consts.get(e.text) : ts.isStringLiteralLike(e) ? e.text : null;
			const values = ts.isSpreadElement(e) ? strings(e.expression, consts) : typeof one === 'string' ? [one] : null;
			if (!values) return null;
			out.push(...values);
		}
		return out;
	}
	if (ts.isIdentifier(node)) {
		const values = consts.get(node.text);
		return Array.isArray(values) ? values : null;
	}
	if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'slice' && node.arguments.every(ts.isNumericLiteral)) {
		return strings(node.expression.expression, consts)?.slice(...node.arguments.map((a) => Number(a.text))) ?? null;
	}
	return null;
}

function pattern(node, scope) {
	if (ts.isStringLiteralLike(node)) return escape(node.text);
	if (ts.isTemplateExpression(node)) {
		return escape(node.head.text) + node.templateSpans.map((s) => {
			const values = ts.isIdentifier(s.expression) ? scope.get(s.expression.text) : null;
			return (values ? `(?:${values.map(escape).join('|')})` : '.*') + escape(s.literal.text);
		}).join('');
	}
	if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return pattern(node.left, scope) + pattern(node.right, scope);
	if (ts.isIdentifier(node) && scope.has(node.text)) return `(?:${scope.get(node.text).map(escape).join('|')})`;
	return '.+';
}

function choices(node) {
	if (ts.isParenthesizedExpression(node)) return choices(node.expression);
	if (ts.isStringLiteralLike(node)) return [node.text];
	if (!ts.isConditionalExpression(node)) return null;
	const a = choices(node.whenTrue);
	const b = choices(node.whenFalse);
	return a && b ? [...a, ...b] : null;
}

// `context` is the first parameter of the enclosing test's callback, so t.test is a subtest and /re/.test is not.
function callKind(callee, context) {
	if (ts.isPropertyAccessExpression(callee) && MODIFIERS.has(callee.name.text)) callee = callee.expression;
	if (ts.isIdentifier(callee)) return GROUPS.has(callee.text) ? 'group' : TESTS.has(callee.text) ? 'test' : null;
	if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'test' && ts.isIdentifier(callee.expression) && callee.expression.text === context) return 'test';
	return null;
}

function contextOf(args) {
	const fn = args.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a));
	const first = fn?.parameters[0]?.name;
	return first && ts.isIdentifier(first) ? first.text : null;
}

/** Regex sources, one per test, of the full names a test file reports. */
export function testPatterns(source, file = 'x.mjs') {
	const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, /\.[cm]?tsx?$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JS);
	const consts = new Map();
	for (const st of sf.statements) {
		if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const)) continue;
		for (const d of st.declarationList.declarations) {
			if (!ts.isIdentifier(d.name) || !d.initializer) continue;
			const values = ts.isStringLiteralLike(d.initializer) ? d.initializer.text : strings(d.initializer, consts);
			if (values !== null) consts.set(d.name.text, values);
		}
	}
	const out = [];
	const visit = (node, prefix, scope, context) => {
		if (ts.isMethodDeclaration(node) && ts.isStringLiteralLike(node.name) && !TEST_FILE.test(file)) out.push(escape(node.name.text));
		if (ts.isForOfStatement(node) && ts.isVariableDeclarationList(node.initializer)) {
			const [d] = node.initializer.declarations;
			const values = ts.isIdentifier(d.name) ? strings(node.expression, consts) : null;
			if (values) scope = new Map(scope).set(d.name.text, values);
			if (ts.isArrayBindingPattern(d.name) && ts.isArrayLiteralExpression(node.expression) && node.expression.elements.every(ts.isArrayLiteralExpression)) {
				scope = new Map(scope);
				d.name.elements.forEach((b, i) => {
					const column = node.expression.elements.map((row) => row.elements[i]);
					if (ts.isBindingElement(b) && ts.isIdentifier(b.name) && column.every((e) => e && ts.isStringLiteralLike(e))) scope.set(b.name.text, column.map((e) => e.text));
				});
			}
		}
		if (ts.isBlock(node)) {
			let inner = scope;
			for (const st of node.statements) {
				if (ts.isVariableStatement(st)) {
					for (const d of st.declarationList.declarations) {
						const values = ts.isIdentifier(d.name) && d.initializer ? choices(d.initializer) : null;
						if (values) inner = new Map(inner).set(d.name.text, values);
					}
				}
				visit(st, prefix, inner, context);
			}
			return;
		}
		const kind = ts.isCallExpression(node) && node.arguments.length ? callKind(node.expression, context) : null;
		if (kind) {
			const full = (prefix ? `${prefix} > ` : '') + pattern(node.arguments[0], scope);
			if (kind === 'test') out.push(full);
			const inner = kind === 'test' ? contextOf(node.arguments) : context;
			for (const arg of node.arguments.slice(1)) visit(arg, full, scope, inner);
			return;
		}
		ts.forEachChild(node, (child) => visit(child, prefix, scope, context));
	};
	visit(sf, '', new Map(), null);
	return out;
}

/** Bad citations and missing paths. `read(path)` returns the file text at the checked rev, or null. */
export function check(markdown, read, exists) {
	const { cites, paths, unparsed } = citations(markdown);
	const bad = [];
	const files = new Map();
	for (const { file, name } of cites) {
		if (!files.has(file)) {
			const source = read(file);
			files.set(file, source === null ? null : testPatterns(source, file).map((p) => new RegExp(`^(?:${p})$`, 's')));
		}
		const tests = files.get(file);
		if (tests === null) { bad.push({ file, name, why: 'no such file' }); continue; }
		const hits = tests.filter((re) => re.test(name)).length;
		if (hits !== 1) bad.push({ file, name, why: hits ? `matches ${hits} tests` : 'no such test' });
	}
	for (const { file, text } of unparsed) bad.push({ file, name: text, why: 'names after a break in the list are not read' });
	for (const path of paths) if (!exists(path)) bad.push({ file: path, why: 'no such path' });
	return { cites: cites.length, files: files.size, paths: paths.length, bad };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [table, rev = 'HEAD'] = process.argv.slice(2);
	if (!table) {
		console.error('usage: node tools/check-citations.mjs <page.md> [rev]');
		process.exit(2);
	}
	const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26, timeout: 30_000, killSignal: 'SIGKILL' });
	const read = (path) => { try { return git(['show', `${rev}:${path}`]); } catch { return null; } };
	const exists = (path) => { try { git(['cat-file', '-e', `${rev}:${path}`]); return true; } catch { return false; } };
	const result = check(readFileSync(table, 'utf8'), read, exists);
	for (const b of result.bad) console.log(`BAD ${b.file}${b.name === undefined ? '' : ` "${b.name}"`}: ${b.why}`);
	console.log(`${rev}: ${result.cites} test citations in ${result.files} files, ${result.paths} paths, ${result.bad.length} bad`);
	process.exit(result.bad.length ? 1 : 0);
}
