import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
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
