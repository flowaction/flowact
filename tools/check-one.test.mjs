import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPS, appManifest, checkOne, floorRun, noticeProblems, peerFloor, problems, readmeExamples } from './check-one.mjs';
import { browserSkip, suiteLock } from './browser-gate.mjs';
import { loadAllowlist, licenseAllowed } from './check-deps.mjs';
import { PACKAGE, REPO } from './one-package.mjs';

const skip = browserSkip();
// Packing the one package and building five fresh apps against it takes minutes: `pnpm check:one` runs
// it, at a stage's completion judgment and before a release, not in every `pnpm check`.
const packSkip = skip || (!process.env.FLOWACT_PACK && 'set FLOWACT_PACK=1 (pnpm check:one)');

// Outside the test, so waiting behind other browser runs does not use up its time.
if (!packSkip) await suiteLock();

test(`one package installs into a fresh app per framework and builds, with nothing else${floorRun() ? ', at the lowest version of every peer range' : ''}`, { skip: packSkip, timeout: 1_800_000 }, async () => {
	const r = await checkOne({ floor: floorRun() });
	assert.deepEqual(problems(r), []);
	assert.deepEqual(r.apps.map((a) => a.name), APPS.map((a) => a.name));
	// The licences of what travels inside the package are the licences this repository allows.
	const allowed = loadAllowlist(new URL('license-allowlist.txt', import.meta.url).pathname).runtime;
	for (const v of r.packed.vendoredPackages) assert.ok(licenseAllowed(v.license, allowed), `${v.name} ${v.version} is ${v.license}`);
});

test('the floor of a range is the lowest version it takes, and Angular moves as one set', () => {
	assert.deepEqual(peerFloor({ react: '>=19 <20', vue: '>=3.5 <4', svelte: '>=5.59 <6' }), { react: '19.0.0', 'react-dom': '19.0.0', vue: '3.5.0', svelte: '5.59.0' });
	assert.deepEqual(peerFloor({ '@angular/core': '>=22 <23' }), {
		'@angular/core': '22.0.0',
		'@angular/compiler': '22.0.0',
		'@angular/compiler-cli': '22.0.0',
		'@angular/platform-browser': '22.0.0',
	});
	assert.match(peerFloor({ react: '>=18.2.0 <20', 'react-dom': '>=18.2.0 <20' })['@types/react'], /^18\./, 'and its types');
	assert.throws(() => peerFloor({ react: '^19' }), /no >= lower bound/);
	// The floor beats the version apps/demo pins, and nothing else moves.
	const low = appManifest(APPS[0], 'x.tgz', { react: '19.0.0', 'react-dom': '19.0.0' });
	assert.equal(low.dependencies.react, '19.0.0');
	assert.equal(low.dependencies.vite, appManifest(APPS[0], 'x.tgz').dependencies.vite);
});

test("an app gets the one tarball, its own framework and nothing else", () => {
	const manifest = appManifest(APPS[0], '/tmp/flowact-0.1.0.tgz');
	assert.equal(manifest.dependencies[PACKAGE], 'file:/tmp/flowact-0.1.0.tgz');
	assert.deepEqual(Object.keys(manifest.dependencies).filter((n) => n.startsWith('@flowact/') || n.startsWith('@ui-sdk/')), []);
	assert.ok(Object.keys(manifest.dependencies).includes('react'));
	for (const other of ['vue', 'svelte', '@angular/core']) assert.ok(!Object.keys(manifest.dependencies).includes(other), other);
	assert.throws(() => appManifest({ name: 'x', deps: ['no-such-package'] }, 'x.tgz'), /no version for no-such-package/);
});

test('every consumer fixture imports the one package and never a @flowact or @ui-sdk name', () => {
	for (const app of APPS) {
		const main = readFileSync(new URL(`fixtures/one-consumer/${app.name}/main.ts${app.name === 'react' ? 'x' : ''}`, import.meta.url), 'utf8');
		assert.match(main, new RegExp(`from '${PACKAGE}/`), app.name);
		assert.doesNotMatch(main, /@flowact\/|@ui-sdk\//, app.name);
		// The basic UI comes from the framework barrel: that is what pulls the vendored code in.
		assert.match(main, /\bSelect\b/, app.name);
		assert.match(main, /\bDialog\b/, app.name);
	}
});

test('the gate is not vacuous: each thing it looks for is reported when it is wrong', () => {
	const ok = {
		manifest: {
			description: 'The kit.',
			license: 'Apache-2.0',
			repository: { type: 'git', url: `git+${REPO}.git` },
			exports: { './react': { types: './e/react.d.ts', default: './e/react.js' } },
			peerDependencies: { react: '>=19 <20' },
		},
		packed: { files: ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'e/react.d.ts', 'e/react.js'] },
		notice: [],
		bom: [],
		starters: [{ name: 'react', errors: [] }],
		react18: { errors: [] },
		sheet: { components: [{ name: 'Button', drawn: true, opened: true, missing: [], problems: [], buttons: { plain: { background: 'blue' }, app: { background: 'rgb(1, 2, 3)', spacing: '3px' }, 'app and preset': { background: 'purple', spacing: '3px' } } }] },
		next: { error: null, first: 'inline-flex 36px blue', hydrated: 'inline-flex 36px blue', pressed: true, sent: true, errors: [] },
		apps: [{ name: 'react', mcp: true, examples: { names: Array(100).fill('Button'), without: [], errors: null }, peers: [], staticUrls: [], runtimeUrls: [], errors: [], rows: 31, buttons: 1, selects: 1, dialogs: 1, display: 'inline-flex', rootImport: 'ERR_PACKAGE_PATH_NOT_EXPORTED', frameworks: { react: ['node_modules/react/package.json'], 'react-dom': ['node_modules/react-dom/package.json'] } }],
	};
	assert.deepEqual(problems(ok), []);
	const broken = (change) => problems({ ...ok, ...change(structuredClone(ok)) });
	assert.match(broken((r) => ({ manifest: { ...r.manifest, dependencies: { '@ui-sdk/core': '1' } } }))[0], /has dependencies/);
	assert.match(broken((r) => ({ manifest: { ...r.manifest, peerDependencies: { '@ui-sdk/react': '1' } } }))[0], /still a peer/);
	assert.match(broken((r) => ({ manifest: { ...r.manifest, exports: { ...r.manifest.exports, '.': './e/react.js' } } }))[0], /has a "\." export/);
	assert.match(broken((r) => ({ packed: { files: ['package.json'] } }))[0], /is not in the tarball/);
	assert.match(broken((r) => ({ bom: ['sbom.cdx.json is not in the tarball'] }))[0], /sbom\.cdx\.json/);
	assert.match(broken((r) => ({ manifest: { ...r.manifest, repository: { url: 'git+https://github.com/someone/else.git' } } }))[0], /provenance/);
	assert.match(broken((r) => { delete r.manifest.description; return r; })[0], /no description/);
	assert.match(broken((r) => { delete r.manifest.license; return r; })[0], /no license/);
	assert.match(broken((r) => ({ packed: { files: r.packed.files.filter((f) => f !== 'README.md') } }))[0], /README\.md is not in the tarball/);
	assert.match(broken((r) => ({ manifest: { ...r.manifest, peerDependencies: { react: '>=19' } } }))[0], /no upper bound/);
	assert.match(broken((r) => { r.apps[0].frameworks['@ui-sdk/core'] = ['x']; return r; })[0], /@ui-sdk was installed/);
	assert.match(broken((r) => { r.apps[0].frameworks['vue'] = ['x']; return r; })[0], /another framework/);
	assert.match(broken((r) => { r.apps[0].frameworks['react'].push('y'); return r; })[0], /2 copies of react/);
	assert.match(broken((r) => { delete r.apps[0].frameworks['react-dom']; return r; })[0], /react-dom was not installed/);
	assert.match(broken((r) => { r.apps[0].peers = ['unmet peer x']; return r; })[0], /peer warnings/);
	assert.match(broken((r) => { r.apps[0].errors = ['boom']; return r; })[0], /page error/);
	assert.match(broken((r) => { r.apps[0].rows = 0; return r; })[0], /no rows/);
	assert.match(broken((r) => { r.apps[0].selects = 0; return r; })[0], /0 select parts/);
	assert.match(broken((r) => { r.apps[0].rootImport = 'resolved'; return r; })[0], /importing the bare name/);
	assert.match(broken((r) => { r.apps[0].display = 'inline-block'; return r; })[0], /ui-css did not reach it/);
	assert.match(broken((r) => { r.apps[0].examples.without = ['New']; return r; })[0], /New has no README example/);
	assert.match(broken((r) => { r.apps[0].examples.names = []; return r; })[0], /only 0 components/);
	assert.match(broken((r) => { r.apps[0].examples.errors = 'NG3004'; return r; })[0], /does not compile: NG3004/);
	assert.match(broken((r) => { r.apps[0].mcp = false; return r; })[0], /did not give the example/);
	assert.match(broken((r) => { r.starters[0].errors = ['boom']; return r; })[0], /examples\/react: boom/);
	assert.match(broken((r) => { r.react18.errors = ['Warning: x']; return r; })[0], /react18: Warning: x/);
	const sheet = (change) => broken((r) => { Object.assign(r.sheet.components[0], change); return r; })[0];
	assert.match(sheet({ drawn: false }), /was not drawn/);
	assert.match(sheet({ opened: false }), /did not open/);
	assert.match(sheet({ missing: ['.fs-new{color:red}'] }), /1 rules of Button are missing: \.fs-new/);
	assert.match(sheet({ problems: ['plain: color'] }), /Button looks different, plain/);
	assert.match(broken((r) => { r.sheet.components[0].buttons.app.background = 'blue'; return r; })[0], /the app's CSS lost/);
	assert.match(broken((r) => { r.sheet.components[0].buttons['app and preset'].background = 'rgb(1, 2, 3)'; return r; })[0], /the preset lost/);
	const next = (change) => broken((r) => { Object.assign(r.next, change); return r; })[0];
	assert.match(next({ error: 'Refs cannot be used in Server Components' }), /the build failed: Refs/);
	assert.match(next({ first: 'inline-block 19px grey' }), /before the script/);
	assert.match(next({ pressed: false }), /did nothing/);
	assert.match(next({ sent: false }), /did not send/);
	assert.match(next({ errors: ['boom'] }), /next: page error boom/);
});

test('the README of a kit gives every component it lists, and says which has no example', () => {
	const readme = 'x\n## Before\nui-docs:start\n## Button\n\n```ts\nimport { Button } from \'flowact/angular\';\n```\n\n## New\n\nTypes in these tables:\n\n```ts\ntype New = 1;\n```\n';
	assert.deepEqual(readmeExamples('angular', readme), [{ name: 'Button', code: "import { Button } from 'flowact/angular';\n" }, { name: 'New', code: undefined }]);
});

test('the packed NOTICE has to name every package that was copied, and hold its license text', () => {
	const files = { NOTICE: '- @x/a 1.0.0, MIT, in v/a/\n\nLicense of a', 'v/a/LICENSE': 'License of a\n', 'v/a/dist/a.js': '' };
	const check = (more = {}, vendoredPackages = [{ name: '@x/a', version: '1.0.0', dir: 'v/a' }]) => {
		const all = { ...files, ...more };
		return noticeProblems({ files: Object.keys(all).filter((f) => all[f] !== null), vendoredPackages }, (f) => all[f]);
	};
	assert.deepEqual(check(), []);
	assert.match(check({ 'v/b/dist/b.js': '' })[0], /does not name the package copied to v\/b/);
	assert.match(check({ NOTICE: 'License of a' })[0], /does not name the package copied to v\/a/);
	assert.match(check({ NOTICE: null })[0], /does not name/);
	assert.match(check({ NOTICE: '- @x/a 1.0.0, MIT, in v/a/' })[0], /lacks the license text of @x\/a/);
	assert.match(check({ 'v/a/LICENSE': null })[0], /has no LICENSE/);
	assert.match(noticeProblems({ files: ['NOTICE'], vendoredPackages: [] }, () => '')[0], /no vendored package/);
});

test('the starters pin every version, share their plan, and use the versions this repository is tested with', () => {
	const read = (file) => readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8');
	const demo = JSON.parse(readFileSync(new URL('../apps/demo/package.json', import.meta.url), 'utf8'));
	for (const { name } of APPS) {
		const { dependencies, devDependencies } = JSON.parse(read(`${name}/package.json`));
		for (const [dep, version] of Object.entries({ ...dependencies, ...devDependencies })) {
			assert.match(version, /^\d+\.\d+\.\d+$/, `${name}: ${dep}`);
			const pinned = demo.dependencies[dep] ?? demo.devDependencies[dep];
			if (pinned) assert.equal(version, pinned, `${name}: ${dep}`);
		}
		assert.equal(read(`${name}/src/plan.ts`), read('react/src/plan.ts'), `${name}: src/plan.ts is the same file in each`);
	}
});
