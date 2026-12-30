import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePreset } from '../src/index.ts';
import { soft } from '../src/presets/soft.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const README = fileURLToPath(new URL('../README.md', import.meta.url));

/** Every fenced `ts` block of a README, with package imports pointed at this package's source files. */
function blocks(path: string): string[] {
  return [...readFileSync(path, 'utf8').matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]!.replace(
    /'flowact\/theme(\/[^']*)?'/g,
    (_, sub: string | undefined) => `'${pathToFileURL(join(SRC, sub ? `${sub}.ts` : 'index.ts')).href}'`,
  ));
}

test('README theme example code runs', async () => {
  const props: Record<string, string> = {};
  const root = {
    style: { setProperty: (k: string, v: string) => void (props[k] = v), removeProperty: (k: string) => delete props[k] },
    dataset: {} as Record<string, string>,
    ownerDocument: { defaultView: {} },
    dispatchEvent() {},
  };
  const calls: unknown[] = [];
  // Names the examples take from the page around them.
  Object.assign(globalThis, { document: { getElementById: () => root }, el: root, options: {}, createGrid: (...args: unknown[]) => calls.push(args) });
  const dir = mkdtempSync(join(tmpdir(), 'theme-readme-'));
  try {
    const codes = blocks(README);
    assert.ok(codes.length > 0, 'the README has ts examples');
    for (const [i, code] of codes.entries()) {
      const file = join(dir, `readme-${i}.ts`);
      writeFileSync(file, code);
      await import(pathToFileURL(file).href);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
    for (const name of ['document', 'el', 'options', 'createGrid']) delete (globalThis as Record<string, unknown>)[name];
  }
  // The first example applies soft to the page root; with no matchMedia, system reads as light.
  assert.equal(root.dataset.fsPreset, 'soft');
  assert.equal(props['--fs-density'], resolvePreset(soft, { density: 'compact' })['--fs-density']);
  assert.ok(calls.length > 0, 'the icon example reaches its component call');
});
