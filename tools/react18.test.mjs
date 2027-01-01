import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import ts from 'typescript';
import { react18, reactAlias, reactDir, reactSet } from './react18.mjs';

const root = new URL('..', import.meta.url).pathname;
const kit = createRequire(`${root}packages/ui-react/package.json`);
const COMPAT = `${root}packages/ui-react/src/compat.ts`;

// React 18 as far as compat.ts sees it: an element keeps its ref beside its props, and a clone keeps it.
const OLD = `
const make = (type, props) => ({ $$typeof: Symbol.for('react.element'), type, key: null, ref: null, props: { ...props } });
export const version = '18.3.1';
export const createElement = make, jsx = make, jsxs = make, Fragment = Symbol.for('react.fragment');
export const cloneElement = (el, props) => ({ ...el, props: { ...el.props, ...props } });
export const forwardRef = (render) => ({ $$typeof: Symbol.for('react.forward_ref'), render });
export const useEffect = () => 'effect', useLayoutEffect = () => 'layout';`;
registerHooks({
	resolve: (spec, context, next) => (context.parentURL?.endsWith('?old') && spec.startsWith('react') ? { url: `data:text/javascript,${encodeURIComponent(OLD)}`, shortCircuit: true } : next(spec, context)),
});
const now = await import(COMPAT);
const old = await import(`${COMPAT}?old`);

test('on React 19 compat.ts is React itself, and a component and a ref come back as they were', () => {
	const React = kit('react');
	const runtime = kit('react/jsx-runtime');
	for (const name of ['jsx', 'jsxs', 'Fragment']) assert.equal(now[name], runtime[name], name);
	for (const name of ['createElement', 'cloneElement', 'useLayoutEffect']) assert.equal(now[name], React[name], name);
	const component = () => null;
	assert.equal(now.takesRef(component), component);
	assert.equal(now.plainRef(component), component);
});

test('on React 18 a function component gets the ref as a prop, and an element runs what the ref returned', () => {
	const seen = [];
	const ref = (el) => (seen.push(el), () => seen.push('left'));
	const Inner = () => null;
	assert.deepEqual({ ref: old.jsx(Inner, { ref, a: 1 }).ref, props: old.jsx(Inner, { ref, a: 1 }).props }, { ref: null, props: { a: 1, ref } });

	const host = old.jsx('b', { ref, a: 1 });
	assert.deepEqual(host.props, { a: 1 });
	assert.equal(host.ref, old.jsx('i', { ref }).ref, 'the same ref each time, so a rerender does not call it again');
	assert.equal(host.ref('one'), undefined);
	assert.equal(host.ref(null), undefined);
	assert.deepEqual(seen, ['one', 'left']);

	const calls = [];
	const silent = old.plainRef((el) => void calls.push(el));
	silent('one');
	silent(null);
	assert.deepEqual(calls, ['one', null], 'a ref that returns nothing is called with null');

	const Taking = old.takesRef(function Named(props) { return props; });
	assert.equal(Taking.displayName, 'Named');
	assert.deepEqual(Taking.render({ a: 1 }, ref), { a: 1, ref });
	assert.deepEqual(Taking.render({ a: 1 }, null), { a: 1 });
});

test('on React 18 a clone keeps both refs, a context is its provider, and inert is an attribute', () => {
	const seen = [];
	const own = { current: null };
	const other = (el) => (seen.push(el), () => seen.push('left'));
	const element = old.jsx('b', { ref: own });
	const clone = old.cloneElement(element, { ref: other });
	assert.equal(old.cloneElement(element, { ref: other }).ref, clone.ref);
	clone.ref('one');
	assert.equal(own.current, 'one');
	clone.ref(null);
	assert.equal(own.current, null);
	assert.deepEqual(seen, ['one', 'left']);
	assert.equal(old.cloneElement(element, { a: 1 }).ref, own);

	const Provider = {};
	assert.equal(old.jsx({ $$typeof: Symbol.for('react.context'), Provider }, { value: 1 }).type, Provider);
	assert.equal(old.jsx('b', { inert: true }).props.inert, '');
	assert.equal(old.jsx('b', { inert: false }).props.inert, undefined);
	assert.equal(old.useLayoutEffect(), 'effect', 'no layout effect without a document');
});

test('in the StrictMode of React 18 a part gets its element back', () => {
	const el = { isConnected: true };
	const part = { el };
	const hold = (one) => (part.el = one);
	const drop = () => (part.el = null);
	old.whileShown(part, hold, drop)();
	assert.equal(part.el, null);
	old.whileShown(part, hold, drop)();
	assert.equal(part.el, null);
	el.isConnected = false;
	old.whileShown(part, hold, drop);
	assert.equal(part.el, null, 'not one that left the page');
	el.isConnected = true;
	part.el = el;
	old.whileShown(part, hold, drop)();
	old.whileShown(part, hold, drop);
	assert.equal(part.el, el);
});

test('the vendored library calls nothing that React 18 lacks or answers in another way', () => {
	const dist = kit.resolve('@ui-sdk/react/button').replace(/[^/]+$/, '');
	const files = readdirSync(dist).filter((f) => f.endsWith('.js')).map((f) => [f, react18(readFileSync(dist + f, 'utf8'), './compat.js')]);
	assert.ok(files.length > 50);
	for (const [f, code] of files) {
		assert.doesNotMatch(code, /react\/jsx-runtime|\bReact\.(use|createElement|cloneElement|useLayoutEffect|useOptimistic|useActionState|useEffectEvent)\(/, f);
		assert.equal(/\bcompat\.\w+\(/.test(code), /^import \* as compat from "\.\/compat\.js";$/m.test(code), f);
	}
	assert.match(files.find(([f]) => f === 'use-primitive.js')[1], /\bcompat\.whileShown\(part, heldRef\(part\), ref\(part, host\)\)/);
});

test('every component that takes a ref gets one on React 18 too', () => {
	const missing = [];
	let found = 0;
	for (const [name, entry] of [['react', 'index.ts'], ['ui-react', 'index.tsx']]) {
		const dir = `${root}packages/${name}/`;
		const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(`${dir}tsconfig.json`, ts.sys.readFile).config, ts.sys, dir);
		const program = ts.createProgram([`${dir}src/${entry}`], options);
		const types = program.getTypeChecker();
		const source = program.getSourceFile(`${dir}src/${entry}`);
		for (const exported of types.getExportsOfModule(types.getSymbolAtLocation(source))) {
			const symbol = exported.flags & ts.SymbolFlags.Alias ? types.getAliasedSymbol(exported) : exported;
			if (!(symbol.flags & ts.SymbolFlags.Value) || !/^[A-Z]/.test(symbol.name)) continue;
			const takes = types.getTypeOfSymbolAtLocation(symbol, source).getCallSignatures().some(({ parameters: [props] }) => {
				const type = props && types.getTypeOfSymbolAtLocation(props, source);
				return type && (type.isUnion() ? type.types : [type]).some((one) => types.getPropertyOfType(one, 'ref'));
			});
			if (!takes) continue;
			found++;
			// `part` and `dateField` make their components with takesRef; IconButton is Button under another name.
			if (!/= (\/\* @__PURE__ \*\/ )?(takesRef|part|dateField)\(|^IconButton = Button /.test(symbol.valueDeclaration.getText())) missing.push(`${name}: ${symbol.name}`);
		}
	}
	assert.ok(found > 200, `${found} components`);
	assert.deepEqual(missing, [], 'wrap it in takesRef');
});

test('FLOWACT_REACT names one version, with its types when they are another major', () => {
	assert.deepEqual(reactAlias(undefined), {});
	assert.throws(() => reactDir('18'), /name one version/);
	assert.deepEqual(reactSet('19.0.0'), { react: '19.0.0', 'react-dom': '19.0.0' });
	assert.match(reactSet('18.2.0')['@types/react'], /^18\./);
	assert.match(reactSet('18.2.0')['@types/react-dom'], /^18\./);
});
