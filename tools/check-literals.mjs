// User-facing literal gate. Usage: node tools/check-literals.mjs [package ...], each a name in PACKAGES (default: all).
// Scans packages/<name>/src/**/*.ts except messages.ts and <name>-messages.ts, the replaceable message tables.
// A string or template literal is copy when its static text reads as words: two words joined by a space, or one
// capitalized word that is not a key name. Skipped: module specifiers, literal types, property names, CSS (text with
// `{` or `var(--`), selectors, values only compared (`===`, `includes`), and arguments of thrown errors and console calls, which only developers read, also through
// a function of the same file that uses the parameter only in a throw statement (check(v, 'gap size')). An error
// returned as a value, such as a parse result, is shown to users and scanned. Any literal with a letter assigned to a
// text property (textContent, title, placeholder) or set as a named attribute (aria-label, title) is copy too, and so
// is a key name passed to a call that is not a lookup (button('Delete', remove)). A lone lowercase word reaching the
// DOM through a variable is not found; review keeps those in messages.ts.
// Prints file:line and the text of each offender; exits 1 on any, 2 on an argument not in PACKAGES.
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const PACKAGES = ['grid', 'gantt', 'scheduler', 'kanban', 'time-editor', 'timeline-view', 'chart', 'graph'];
const KEYS = new Set(['Enter', 'Escape', 'Tab', 'Home', 'End', 'PageUp', 'PageDown', 'Backspace', 'Delete', 'Shift', 'Control', 'Meta', 'Alt', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Spacebar', 'Esc', 'Dead', 'Process', 'Arrow']);
const W = '[A-Za-z]{2,}';
const GAP = '[,.:;!?]? +';
const END = '(?:[^\\w\\u0001-]|$)';
const START = '(?:^|[^\\w-])';
const WORDS = new RegExp(`${START}(?:${W}${GAP}${W}|${W}${GAP}\u0001|\u0001${GAP}${W})${END}`);
const CAPITALIZED = /^\s*([A-Z][a-z]{2,})\s*[.…]*\s*$/;
const CSS = /[{]|var\(--|\bpx\b|\u0001(?:px|%|ms)|calc\(|gradient\(/;
const SELECTOR_CALLS = new Set(['querySelector', 'querySelectorAll', 'matches', 'closest', 'startsWith', 'includes']);
const EQUALITY = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken]);
const SINK_PROPS = new Set(['textContent', 'innerText', 'title', 'placeholder', 'ariaLabel', 'alt']);
const SINK_ATTRS = new Set(['aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'title', 'placeholder', 'alt']);

/** `text` is a literal's static text with each interpolation as U+0001. */
export function isCopy(text) {
	if (CSS.test(text)) return false;
	if (WORDS.test(text)) return true;
	const m = text.match(CAPITALIZED);
	return m !== null && !KEYS.has(m[1]);
}

function skipped(node) {
	for (let n = node, child; n; child = n, n = n.parent) {
		if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isLiteralTypeNode(n) || ts.isTypeNode(n)) return true;
		if (child && (ts.isPropertyAssignment(n) || ts.isPropertyDeclaration(n) || ts.isPropertySignature(n) || ts.isMethodDeclaration(n)) && n.name === child) return true;
		if (child && ts.isElementAccessExpression(n) && n.argumentExpression === child) return true;
		if (child && ts.isBinaryExpression(n) && EQUALITY.has(n.operatorToken.kind)) return true;
		if (child && ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.InKeyword && n.left === child) return true;
		if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && /Error$/.test(n.expression.text) && ts.isThrowStatement(n.parent)) return true;
		if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) && n.expression.expression.text === 'console') return true;
		if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'require') return true;
		if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && SELECTOR_CALLS.has(n.expression.name.text)) return true;
		if (child && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && throwsOnly(n.expression.text, n.arguments.indexOf(child), n.getSourceFile())) return true;
	}
	return false;
}

/** Whether a function named `name` in `sf` uses its parameter at `index` only inside throw statements. */
function throwsOnly(name, index, sf) {
	let fn;
	const find = (n) => {
		if (fn) return;
		if (ts.isFunctionDeclaration(n) && n.name?.text === name) fn = n;
		else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) fn = n.initializer;
		else ts.forEachChild(n, find);
	};
	find(sf);
	const param = fn?.parameters[index]?.name;
	if (!param || !ts.isIdentifier(param) || !fn.body) return false;
	let uses = 0;
	let outside = 0;
	const visit = (n) => {
		if (ts.isIdentifier(n) && n.text === param.text) {
			uses++;
			let t = n.parent;
			while (t !== fn && !ts.isThrowStatement(t)) t = t.parent;
			if (t === fn) outside++;
		}
		ts.forEachChild(n, visit);
	};
	visit(fn.body);
	return uses > 0 && outside === 0;
}

/** A literal shown as is: assigned to a text property or set as a named attribute. Any letter makes it copy. */
function inSink(node) {
	let n = node;
	while (ts.isConditionalExpression(n.parent) || ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind !== ts.SyntaxKind.EqualsToken || ts.isParenthesizedExpression(n.parent)) n = n.parent;
	const p = n.parent;
	if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === n) return ts.isPropertyAccessExpression(p.left) && SINK_PROPS.has(p.left.name.text);
	if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === 'setAttribute' && p.arguments[1] === n) {
		const name = p.arguments[0];
		return name !== undefined && ts.isStringLiteral(name) && SINK_ATTRS.has(name.text);
	}
	return false;
}

const LOOKUPS = new Set(['has', 'includes', 'indexOf', 'get', 'startsWith', 'endsWith', 'push', 'add']);

/** A key name passed to a call that is not a lookup is a label, as in button('Delete', remove). */
function isLabelArgument(node) {
	const p = node.parent;
	if (!ts.isCallExpression(p) || !p.arguments.includes(node)) return false;
	const callee = ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : ts.isIdentifier(p.expression) ? p.expression.text : '';
	return !LOOKUPS.has(callee);
}

export function scanSource(file, source) {
	const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
	const out = [];
	const visit = (node) => {
		// A function that returns a `Schema` writes to a language model, which reads English, and not to a user.
		if (ts.isFunctionLike(node) && node.type?.getText(sf) === 'Schema') return;
		let text = null;
		if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) text = node.text;
		else if (ts.isTemplateExpression(node)) text = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join('\u0001');
		if (text !== null && (isCopy(text) || /[A-Za-z]/.test(text) && !CSS.test(text) && inSink(node) || KEYS.has(text) && isLabelArgument(node)) && !skipped(node)) {
			out.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, text: node.getText(sf).slice(0, 100) });
			return;
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return out;
}

export function scanPackages(names = PACKAGES, root = ROOT) {
	const out = [];
	for (const name of names) {
		const dir = join(root, 'packages', name, 'src');
		for (const f of readdirSync(dir, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !/(^|-)messages\.ts$/.test(basename(f))).sort()) {
			out.push(...scanSource(join('packages', name, 'src', f), readFileSync(join(dir, f), 'utf8')));
		}
	}
	return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const args = process.argv.slice(2);
	const unknown = args.filter((a) => !PACKAGES.includes(a));
	if (unknown.length) {
		console.error(`Usage: node tools/check-literals.mjs [package ...]\nunknown package ${unknown.map((a) => `"${a}"`).join(', ')}; packages: ${PACKAGES.join(' ')}`);
		process.exit(2);
	}
	const found = scanPackages(args.length ? args : PACKAGES);
	for (const o of found) console.log(`${o.file}:${o.line}\t${o.text}`);
	console.log(`${found.length} user-facing literal${found.length === 1 ? '' : 's'} outside messages.ts`);
	process.exit(found.length ? 1 : 0);
}
