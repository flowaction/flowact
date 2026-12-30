import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { publishArgs, tarballProblems } from './release.mjs';
import { REPO } from './one-package.mjs';

const FILES = ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'sbom.cdx.json', 'p/grid/dist/index.js'];
const MANIFEST = { name: 'flowact', version: '0.1.0', description: 'The kit.', license: 'Apache-2.0', repository: { type: 'git', url: `git+${REPO}.git` }, peerDependencies: { react: '>=19 <20' } };

test('nothing leaves this machine without --publish, and provenance travels with it', () => {
	assert.deepEqual(publishArgs('a.tgz', false), ['publish', 'a.tgz', '--access', 'public', '--dry-run']);
	assert.deepEqual(publishArgs('a.tgz', true), ['publish', 'a.tgz', '--access', 'public', '--provenance']);
});

test('the tarball is refused without its licence, notice, readme or SBOM, and with a test file', () => {
	assert.deepEqual(tarballProblems(FILES, MANIFEST), []);
	assert.deepEqual(tarballProblems(FILES.filter((f) => f !== 'sbom.cdx.json'), MANIFEST), ['no sbom.cdx.json']);
	assert.deepEqual(tarballProblems([...FILES, 'p/grid/src/grid.test.ts'], MANIFEST), ['ships test file p/grid/src/grid.test.ts']);
	assert.deepEqual(tarballProblems([...FILES, 'p/grid/test/a.ts'], MANIFEST), ['ships test file p/grid/test/a.ts']);
});

// A tag moves, a commit does not: what CI runs with the npm token has to be a commit somebody read.
test('every action a workflow runs is pinned to a commit, and every workflow says what it may do', () => {
	const github = new URL('../.github/', import.meta.url).pathname;
	const files = globSync([`${github}workflows/*.yml`, `${github}actions/*/action.yml`]);
	assert.ok(files.length >= 4, `${files.length} workflow files found`);
	for (const file of files) {
		const text = readFileSync(file, 'utf8');
		for (const [, step, rest] of text.matchAll(/^\s*(?:- )?uses: (\S+)(.*)$/gm)) {
			if (step.startsWith('./')) continue;
			assert.match(step, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${file}: ${step} is not pinned to a commit`);
			assert.match(rest, /# v[\d.]+/, `${file}: ${step} does not say which version that commit is`);
		}
		if (!file.endsWith('action.yml')) assert.match(text, /^permissions:$/m, `${file} declares no permissions`);
	}
});

test('the tarball is refused when its manifest is not the one a review can read', () => {
	const bad = (change) => tarballProblems(FILES, { ...MANIFEST, ...change });
	assert.deepEqual(bad({ private: true }), ['still private']);
	assert.deepEqual(bad({ description: undefined }), ['no description']);
	assert.deepEqual(bad({ license: undefined }), ['no license']);
	assert.deepEqual(bad({ repository: { url: 'git+https://github.com/someone/else.git' } }), [`repository is {"url":"git+https://github.com/someone/else.git"}, not git+${REPO}.git`]);
	assert.deepEqual(bad({ peerDependencies: { react: '>=19' } }), ['the peer range of react is >=19, which has no upper bound']);
	assert.deepEqual(bad({ dependencies: { '@flowact/grid': 'workspace:*' } }), ['dependencies @flowact/grid is still workspace:*']);
});
