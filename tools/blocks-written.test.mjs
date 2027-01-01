import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { BLOCKS } from '../apps/showcase/src/blocks.ts';
import { filesOf, FRAMEWORKS } from '../apps/showcase/src/registry.ts';
import { blocks } from '../apps/showcase/tools/blocks/write.mjs';

for (const framework of ['svelte', 'vue', 'angular']) {
  test(`the ${framework} blocks are what the React ones give: node apps/showcase/tools/blocks/write.mjs ${framework}`, async () => {
    const folder = new URL(`../apps/demo/src/blocks/${framework}/`, import.meta.url);
    const { files, failed } = await blocks(framework);
    assert.deepEqual([...failed.keys()], []);
    assert.deepEqual(readdirSync(folder).sort(), [...files.keys()].sort());
    assert.deepEqual([...files].filter(([name, text]) => readFileSync(new URL(name, folder), 'utf8') !== text).map(([name]) => name), []);
  });
}

for (const framework of FRAMEWORKS) {
  test(`the registry gives ${framework} apps whole blocks: every file they import, and nothing but flowact and the framework`, async () => {
    const root = new URL('../apps/showcase', import.meta.url).pathname;
    const allowed = new RegExp(`^(flowact/|${{ react: 'react', vue: 'vue', svelte: 'svelte', angular: '@angular/core' }[framework]}$)`);
    for (const [id] of BLOCKS) {
      const files = await filesOf(framework, id, root);
      for (const [name, text] of files) {
        for (const [, from] of text.matchAll(/^ *import [^;']*from '([^']+)';$/gm)) {
          assert.ok(from.startsWith('./') ? files.has(from.slice(2)) || files.has(`${from.slice(2)}.ts`) : allowed.test(from), `${id}, ${name} imports ${from}`);
        }
        assert.doesNotMatch(text, /@flowact\//, name);
      }
    }
  });
}
