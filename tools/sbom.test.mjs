import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOM, bomProblems, buildBom, components, licensesOf } from './sbom.mjs';

const FILES = {
	'package.json': JSON.stringify({ name: 'flowact', version: '0.1.0', license: 'Apache-2.0' }),
	'p/grid/dist/index.js': 'const gridSource: GridSource<R> = {};\n',
	'p/grid/src/icons.ts': '// Source: lucide-static@1.94.0 icons/*.svg (ISC, Copyright (c) 2026 Lucide)\nconst gridSource: GridSource<R> = {};\n',
	'p/theme/src/values/palettes.ts': '// Source: https://example.org/nord (nord10, nord11; MIT)\n// Source: lucide-static@1.94.0 icons/*.svg (ISC, Copyright (c) 2026 Lucide)\n',
	'v/core/dist/a.js': '',
	'v/core/LICENSE': 'text',
};
const VENDORED = [{ name: '@ui-sdk/core', version: '0.1.0-beta.26', license: 'Apache-2.0', dir: 'v/core' }];
const tarball = (more = {}) => {
	const all = { ...FILES, ...more };
	return { files: Object.keys(all).filter((f) => all[f] !== null), read: (f) => all[f], vendored: VENDORED };
};

test('a licence text is an SPDX id only when tools/license-allowlist.txt knows it, else it stays as written', () => {
	assert.deepEqual(licensesOf('ISC, Copyright (c) 2026 Lucide'), [{ license: { id: 'ISC' } }]);
	assert.deepEqual(licensesOf('nord10, nord11; MIT'), [{ license: { id: 'MIT' } }]);
	assert.deepEqual(licensesOf('public domain'), [{ license: { name: 'public domain' } }]);
	assert.equal(licensesOf(undefined), undefined);
});

test('the components are the workspace packages, the copied packages and the copied outside code', () => {
	const list = components(tarball());
	assert.deepEqual(list.map((c) => c['bom-ref']), ['p/grid', 'p/theme', 'v/core', 'source:lucide-static@1.94.0', 'source:https://example.org/nord']);
	assert.deepEqual(list[0], { type: 'library', 'bom-ref': 'p/grid', name: '@flowact/grid', version: '0.1.0', licenses: [{ license: { id: 'Apache-2.0' } }], description: 'A package of this repository, in p/grid/.' });
	assert.deepEqual(list[2], {
		type: 'library',
		'bom-ref': 'v/core',
		name: '@ui-sdk/core',
		version: '0.1.0-beta.26',
		purl: 'pkg:npm/%40ui-sdk/core@0.1.0-beta.26',
		licenses: [{ license: { id: 'Apache-2.0' } }],
		description: 'Copied in with its licence file, in v/core/.',
	});
	// One entry per source, with every file that copied from it, and no purl: not every source is an npm package.
	assert.deepEqual(list[3], {
		type: 'library',
		'bom-ref': 'source:lucide-static@1.94.0',
		name: 'lucide-static',
		version: '1.94.0',
		licenses: [{ license: { id: 'ISC' } }],
		description: 'Code or data copied into files of this package.',
		properties: [
			{ name: 'flowact:file', value: 'p/grid/src/icons.ts' },
			{ name: 'flowact:file', value: 'p/theme/src/values/palettes.ts' },
		],
	});
	assert.equal(list[4].version, undefined, 'a source that names no version gets none');
});

test('a word that ends in Source is not a Source line, and dist is not read twice', () => {
	assert.deepEqual(components({ ...tarball(), vendored: [], files: ['package.json', 'p/grid/dist/index.js'] }).map((c) => c['bom-ref']), ['p/grid']);
});

test('the document carries no timestamp, so the same package packs to the same bytes', () => {
	const text = JSON.stringify(buildBom(tarball()));
	assert.equal(text, JSON.stringify(buildBom(tarball())));
	assert.doesNotMatch(text, /timestamp|serialNumber/);
	const bom = buildBom(tarball());
	assert.equal(bom.specVersion, '1.6');
	assert.deepEqual(bom.metadata.component, { type: 'library', 'bom-ref': 'flowact@0.1.0', name: 'flowact', version: '0.1.0', purl: 'pkg:npm/flowact@0.1.0', licenses: [{ license: { id: 'Apache-2.0' } }] });
});

test('the gate reports a package the SBOM leaves out, one it invents, and a wrong version', () => {
	const packed = (more, change = (b) => b) => {
		const t = tarball(more);
		const bom = change(buildBom(t));
		return bomProblems({ ...t, files: [...t.files, BOM], read: (f) => (f === BOM ? JSON.stringify(bom) : t.read(f)) });
	};
	assert.deepEqual(packed(), []);
	assert.match(bomProblems(tarball())[0], /is not in the tarball/);
	// A package copied in after the SBOM was written: what the 5.10 finding is about.
	assert.match(packed({ 'v/extra/dist/b.js': '', 'v/extra/LICENSE': 'text' })[0], /v\/extra/);
	assert.match(packed({}, (b) => ({ ...b, components: b.components.filter((c) => c['bom-ref'] !== 'v/core') }))[0], /does not name @ui-sdk\/core/);
	assert.match(packed({}, (b) => ({ ...b, components: [...b.components, { 'bom-ref': 'v/gone', name: '@x/gone' }] }))[0], /names v\/gone, which is not in the tarball/);
	assert.match(packed({}, (b) => ({ ...b, components: b.components.map((c) => (c['bom-ref'] === 'v/core' ? { ...c, version: '9' } : c)) }))[0], /v\/core/);
	assert.match(packed({}, (b) => ({ ...b, metadata: { component: { ...b.metadata.component, version: '0.2.0' } } }))[0], /version 0\.2\.0, which is not the packed 0\.1\.0/);
});
