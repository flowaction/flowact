import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { barrels, conditionalImports, description, exportHostDirectives, exportsOf, frameworkOf, frameworkPeers, oneVersion, publicNames, quoted, resolveInner, run, testedMajors } from './one-package.mjs';
import { cssOf, rulesOf } from './ui-sheet.mjs';
import { exportTargets, markChanged, packageOf, specifiers } from './vendor.mjs';

test('a framework wrapper is a package whose peerDependencies name a framework', () => {
	assert.equal(frameworkOf({ peerDependencies: { react: '>=19', 'react-dom': '>=19' } }), 'react');
	assert.equal(frameworkOf({ peerDependencies: { '@angular/core': '>=22' } }), 'angular');
	assert.equal(frameworkOf({ peerDependencies: { typescript: '*' } }), undefined);
	assert.equal(frameworkOf({}), undefined);
});

test('the peers are the frameworks the inner packages declare, closed above the major the gates ran', () => {
	const packages = [
		{ manifest: { peerDependencies: { react: '>=19', 'react-dom': '>=19' } } },
		{ manifest: { peerDependencies: { svelte: '>=5.59', 'svelte-check': '4' } } },
		{ manifest: {} },
	];
	assert.deepEqual(frameworkPeers(packages, { react: 19, 'react-dom': 19, svelte: 5 }), { react: '>=19 <20', 'react-dom': '>=19 <20', svelte: '>=5.59 <6' });
	assert.throws(() => frameworkPeers(packages, { react: 19, 'react-dom': 19 }), /svelte is a peer/);
	// The parts of one framework move together: the highest floor any of them states is the one published, on
	// every name of that framework, whichever package declared it.
	const angular = [{ manifest: { peerDependencies: { '@angular/common': '>=22', '@angular/core': '>=22' } } }, { manifest: { peerDependencies: { '@angular/core': '>=22.1.0' } } }];
	assert.deepEqual(frameworkPeers(angular, { '@angular/core': 22, '@angular/common': 22 }), { '@angular/common': '>=22.1.0 <23', '@angular/core': '>=22.1.0 <23' });
	assert.deepEqual(frameworkPeers([...angular].reverse(), { '@angular/core': 22, '@angular/common': 22 }), { '@angular/common': '>=22.1.0 <23', '@angular/core': '>=22.1.0 <23' });
	assert.throws(() => frameworkPeers([{ manifest: { peerDependencies: { vue: '^3.5' } } }], { vue: 3 }), /must start with >=/);
	// The majors are the versions apps/demo pins: tools/check-one.mjs installs those into the apps it builds.
	assert.deepEqual(testedMajors({ dependencies: { react: '19.3.1', vue: '3.5.44' }, devDependencies: { svelte: '^5.59.1' } }).react, 19);
	assert.ok(Object.values(testedMajors()).every(Number.isInteger), 'apps/demo pins every framework');
});

test("the npm description is the README's own first sentence, so the two cannot say different things", () => {
	assert.equal(description('# flowact\n\n**One line about it.** Then more.\n'), 'One line about it.');
	assert.throws(() => description('# flowact\n\nNo bold line.\n'), /no \*\*bold first sentence\*\*/);
	assert.match(description(), /^\S.{19,}/);
});

test('one package carries one version', () => {
	assert.equal(oneVersion([{ manifest: { version: '0.1.0' } }, { manifest: { version: '0.1.0' } }]), '0.1.0');
	assert.throws(() => oneVersion([{ manifest: { version: '0.1.0' } }, { manifest: { version: '0.2.0' } }]), /must share one version/);
});

test('a cross-package specifier becomes a relative path into the other package', () => {
	const packages = [
		{ name: '@flowact/grid', slot: 'grid', exports: { '.': { default: './dist/index.js' } } },
		{ name: '@flowact/theme', slot: 'theme', exports: { '.': './dist/index.js', './presets/*': { default: './dist/presets/*.js' } } },
	];
	const from = '/out/p/gantt/dist';
	assert.equal(resolveInner('@flowact/grid', from, '/out', packages), '../../grid/dist/index.js');
	assert.equal(resolveInner('@flowact/theme/presets/dim', from, '/out', packages), '../../theme/dist/presets/dim.js');
	assert.throws(() => resolveInner('@flowact/nope', from, '/out', packages), /not an inner package/);
	assert.throws(() => resolveInner('@flowact/grid/sub', from, '/out', packages), /no exports key/);
});

test('a package with another file for a browser keeps its conditions through the imports map', () => {
	const packages = [{ name: '@flowact/first-view', slot: 'first-view', exports: { '.': { types: './dist/index.d.ts', browser: './dist/browser.js', default: './dist/index.js' } } }];
	assert.equal(resolveInner('@flowact/first-view', '/out/p/react/dist', '/out', packages), '#first-view');
	const at = (f) => `./p/first-view/dist/${f}`;
	assert.deepEqual(conditionalImports(packages, exportsOf(packages, '/out')), { '#first-view': { types: at('index.d.ts'), browser: at('browser.js'), default: at('index.js') } });
});

test('the subpaths come from each package: neutral by name, a wrapper by the modules it built', () => {
	const out = mkdtempSync(join(tmpdir(), 'fs-one-exports-'));
	try {
		mkdirSync(join(out, 'p/react/dist'), { recursive: true });
		for (const f of ['index.js', 'index.d.ts', 'gantt.js', 'gantt.d.ts', 'button.js', 'button.d.ts']) writeFileSync(join(out, 'p/react/dist', f), '');
		mkdirSync(join(out, 'p/svelte/dist'), { recursive: true });
		for (const f of ['index.js', 'Gantt.svelte']) writeFileSync(join(out, 'p/svelte/dist', f), '');
		const packages = [
			{ name: '@flowact/grid', slot: 'grid', framework: undefined, exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } } },
			{ name: '@flowact/react', slot: 'react', framework: 'react', exports: {} },
			{ name: '@flowact/svelte', slot: 'svelte', framework: 'svelte', exports: {} },
		];
		assert.deepEqual(exportsOf(packages, out), {
			'./grid': { types: './p/grid/dist/index.d.ts', default: './p/grid/dist/index.js' },
			'./react/button': { types: './p/react/dist/button.d.ts', default: './p/react/dist/button.js' },
			'./react/gantt': { types: './p/react/dist/gantt.d.ts', default: './p/react/dist/gantt.js' },
			'./svelte/Gantt.svelte': './p/svelte/dist/Gantt.svelte',
		}, 'no "." and no index subpath: the barrel is written separately');
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
});

test('a workspace name becomes the name an app imports', () => {
	const packages = [{ name: '@flowact/ui', slot: 'ui' }, { name: '@flowact/ui-css', slot: 'ui-css' }, { name: '@flowact/theme', slot: 'theme' }, { name: '@flowact/ui-react', slot: 'ui-react', framework: 'react' }];
	assert.equal(publicNames("`@flowact/ui`, `@flowact/ui-css`, '@flowact/theme/presets/soft', @flowact/ui-react.", packages), "`flowact/ui`, `flowact/ui-css`, 'flowact/theme/presets/soft', flowact/react.");
	assert.equal(publicNames('`@flowact/reference` `pnpm --filter @flowact/ui bench`', packages), '`@flowact/reference` `pnpm --filter @flowact/ui bench`');
});

test('a framework barrel re-exports every wrapper of that framework, so ui-react joins react', () => {
	assert.deepEqual(barrels([
		{ slot: 'react', framework: 'react' },
		{ slot: 'ui-react', framework: 'react' },
		{ slot: 'grid', framework: undefined },
	]), { react: "export * from '../p/react/dist/index.js';\nexport * from '../p/ui-react/dist/index.js';\n" });
});

test('the specifier pattern takes a named package with or without a subpath, and nothing else', () => {
	const text = `import a from '@ui-sdk/core/select';\nimport b from '@ui-sdk/core';\nimport c from './local';\nimport d from '@ui-sdk/core-extra';\n`;
	assert.deepEqual([...text.matchAll(quoted(['@ui-sdk/core']))].map((m) => m[2]), ['@ui-sdk/core/select', '@ui-sdk/core']);
	assert.deepEqual([...text.matchAll(quoted(['@flowact/grid']))].map((m) => m[2]), []);
});

test('specifiers are read from import and export clauses, not from every string', () => {
	const text = `import x from "./a.js";\nexport * from '@ui-sdk/core';\nconst id = import("./b.js");\nconst names = ["#keys", "./not-an-import"];\n`;
	assert.deepEqual(specifiers(text), ['./a.js', '@ui-sdk/core', './b.js']);
});

test('an exports key names its runtime file first and its declarations too', () => {
	const exports = { '.': { types: './dist/index.d.ts', default: './dist/index.js' }, './x': './dist/x.js', './icons/*': { types: './dist/icons/*.d.ts', default: './dist/icons/*.js' } };
	assert.deepEqual(exportTargets(exports, '.'), ['./dist/index.js', './dist/index.d.ts']);
	assert.deepEqual(exportTargets(exports, './x'), ['./dist/x.js']);
	assert.deepEqual(exportTargets(exports, './icons/line'), ['./dist/icons/line.js', './dist/icons/line.d.ts']);
	assert.equal(exportTargets(exports, './nope'), undefined);
	assert.equal(packageOf('@ui-sdk/core/select'), '@ui-sdk/core');
	assert.equal(packageOf('react-dom/server'), 'react-dom');
});

test('an entry exports the vendored directives its Angular components stand on, and finding none is an error', () => {
	const out = mkdtempSync(join(tmpdir(), 'fs-one-host-'));
	const packages = [{ slot: 'ui-angular', framework: 'angular' }];
	const dist = join(out, 'p/ui-angular/dist');
	const write = (dts) => {
		writeFileSync(join(dist, 'field.d.ts'), dts);
		writeFileSync(join(dist, 'field.js'), 'export class Field {}\n');
	};
	try {
		mkdirSync(dist, { recursive: true });
		write('import * as i0 from "@angular/core";\nimport * as i1 from "../../../v/angular/dist/field-root.js";\nexport declare class Field { static x: i0.X<[{ directive: typeof i1.FieldRoot; inputs: {}; }]>; }\n');
		assert.equal(exportHostDirectives(packages, out), "export { FieldRoot as \u0275field_root_FieldRoot } from '../v/angular/dist/field-root.js';\n");
		for (const f of ['field.d.ts', 'field.js']) assert.match(readFileSync(join(dist, f), 'utf8'), /^export { FieldRoot as \u0275field_root_FieldRoot } from '\.\.\/\.\.\/\.\.\/v\/angular\/dist\/field-root\.js';\n/);
		write('export declare class Field {}\n');
		assert.throws(() => exportHostDirectives(packages, out), /no vendored host directive/);
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
});

test('ui.css: a constant that holds rules is told from one that does not, and a text is split into its rules', () => {
	assert.deepEqual(cssOf('.a{color:red}'), ['.a{color:red}']);
	assert.deepEqual(cssOf(['@media print{.a{color:red}}', 'text']), ['@media print{.a{color:red}}']);
	assert.deepEqual(cssOf({ tag: 'div', css: ['.a{color:red}'] }), ['.a{color:red}']);
	assert.deepEqual([cssOf('{count} files: {names}'), cssOf(3), cssOf(undefined), cssOf({ a: '.a{color:red}' })], [[], [], [], []]);
	assert.deepEqual(rulesOf('.a{color:red}\n@media print{.a{color:red}.b{color:red}}.c{}'), ['.a{color:red}', '@media print{.a{color:red}.b{color:red}}', '.c{}']);
	assert.throws(() => rulesOf('.a{color:red'), /not a list of rules/);
});

// tools/check-one.mjs asks each component in a page. This is the quick half: it names the file on every `pnpm check`.
test('ui.css has every rule written in the sources of the basic UI, in whatever way a component keeps it', () => {
	const root = new URL('..', import.meta.url).pathname;
	const sheet = run(process.execPath, [join(root, 'tools/ui-sheet.mjs'), join(root, 'packages/ui/src/internal.ts')], root).replaceAll('\n', '');
	// The views open a description box of their own on the same page, and its rules would change a tooltip of the kit.
	assert.doesNotMatch(sheet, /\.fs-tip\b/, 'the kit uses the class of the description box of @flowact/dom');
	const files = globSync(join(root, 'packages/ui{,-react,-vue,-svelte,-angular}/src/**/*.{ts,tsx,svelte}'));
	const missing = [];
	let seen = 0;
	for (const file of files) {
		const text = readFileSync(file, 'utf8');
		const code = file.endsWith('.svelte') ? [...text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n') : text;
		const visit = (node) => {
			if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
				for (const [rule] of node.text.replaceAll('\n', '').matchAll(/[^{}]*\.fs-[^{}]*\{[^{}]*:[^{}]*\}/g)) {
					seen++;
					if (!sheet.includes(rule)) missing.push(`${file.slice(root.length)}: ${rule}`);
				}
			}
			ts.forEachChild(node, visit);
		};
		visit(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
		if (/<style/.test(text) && file.endsWith('.svelte')) missing.push(`${file.slice(root.length)}: a <style> block`);
	}
	assert.ok(seen > 800, `only ${seen} rules found in the sources`);
	assert.deepEqual(missing, []);
});

test('a changed vendored file says so once, in its first line', () => {
	const js = markChanged("'use client';\n", 'a/index.js');
	assert.equal(js, "// Changed by flowact: import paths.\n'use client';\n");
	assert.equal(markChanged(js, 'a/index.js'), js);
	assert.equal(markChanged('<p></p>\n', 'a/b.svelte'), '<!-- Changed by flowact: import paths. -->\n<p></p>\n');
});
