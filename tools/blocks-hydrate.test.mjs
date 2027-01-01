// A block copied into a server-rendered app is drawn twice: on the server, and again in the browser over the HTML it got.
// Both have to give the same elements. So every React block is drawn here as a server draws it, and the HTML is held
// against the two ways it goes wrong: nesting that a browser corrects while it reads, and a text that depends on the
// clock or the time zone. React warns about the same nesting when an overlay opens, so the overlays are drawn open too.
// No browser and no DOM: what a block does after it is drawn is for apps/demo/test/blocks.test.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, mock, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const store = join(root, 'node_modules/.pnpm');
const esbuild = createRequire(join(store, readdirSync(store).find((name) => /^esbuild@/.test(name)), 'node_modules/esbuild/package.json'))('esbuild');
// The rules of what a browser corrects, as the compiler of Svelte has them. They are not among its exports.
const rules = await import(pathToFileURL(join(realpathSync(join(root, 'apps/demo/node_modules/svelte')), 'src/html-tree-validation.js')).href);
const dir = mkdtempSync(join(tmpdir(), 'blocks-hydrate-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
/** An element that a browser starts anew in: a `p` around it is not closed by what is inside. */
const SCOPE = /^(button|caption|foreignObject|object|table|td|th)$/;

/** What a browser would move or close in `html`, which React wrote, so every element is closed. */
function nesting(html) {
  const wrong = new Set();
  const open = [];
  for (const [, end, tag, last] of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|[^">])*?(\/?)>/g)) {
    if (end) {
      assert.equal(open.shift(), tag, 'the HTML is not read right');
      continue;
    }
    if (open.length) {
      const around = open.map((_, i) => open.slice(0, i + 1)).filter((list) => list.at(-1) !== 'p' || !list.slice(0, -1).some((one) => SCOPE.test(one)));
      for (const list of around) {
        const message = list.length > 1 ? rules.is_tag_valid_with_ancestor(tag, list) : rules.is_tag_valid_with_parent(tag, list[0]);
        if (message) wrong.add(message);
      }
    }
    if (!last && !VOID.test(tag)) open.unshift(tag);
  }
  assert.deepEqual(open, [], 'the HTML is not read right');
  return [...wrong];
}

test('the reader of the HTML finds what a browser corrects, and nothing else', () => {
  assert.equal(nesting('<p class="a>b"><span><div></div></span></p>').length, 1);
  assert.equal(nesting('<button><span><button></button></span></button>').length, 1);
  assert.equal(nesting('<table><tr></tr></table>').length, 1);
  assert.deepEqual(nesting('<div><p>a<br/><button><div></div></button></p><ul><li><ul><li></li></ul></li></ul></div>'), []);
});

test('every React block gives a browser the HTML it draws itself, with its overlays closed and open', async () => {
  const names = readdirSync(join(root, 'apps/showcase/src/blocks')).filter((file) => file.endsWith('.tsx')).map((file) => file.slice(0, -4));
  assert.ok(names.length > 150, `only ${names.length} blocks found`);
  const outfile = join(dir, 'blocks.mjs');
  let patched = 0;
  await esbuild.build({
    stdin: {
      contents: `import { renderToString } from 'react-dom/server'; import { createElement } from 'react';
${names.map((name, i) => `import B${i} from './src/blocks/${name}.tsx';`).join('\n')}
export const draw = (i) => renderToString(createElement([${names.map((_, i) => `B${i}`)}][i]));`,
      resolveDir: join(root, 'apps/showcase'), loader: 'js',
    },
    bundle: true, platform: 'node', format: 'esm', outfile, jsx: 'automatic', logLevel: 'silent', loader: { '.css': 'empty' },
    banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" },
    plugins: [{
      name: 'overlays-open',
      // The behavior library asks this one function whether a part is in the page.
      setup: (build) => build.onLoad({ filter: /@ui-sdk\/core\/dist\/foundation\/kernel\/part\.js$/ }, ({ path }) => ({
        contents: readFileSync(path, 'utf8').replace(/function present\([^{]*\{/, (head) => (patched++, `${head} if (globalThis.OVERLAYS_OPEN) return true;`)), loader: 'js',
      })),
    }],
  });
  assert.equal(patched, 1, 'the library decides in another place now');
  const { draw } = await import(pathToFileURL(outfile).href);
  const zone = process.env.TZ;
  const now = Date.now();
  const said = [];
  mock.method(console, 'error', (...parts) => said.push(parts.join(' ').slice(0, 200)));
  const as = (tz, ms, i) => {
    process.env.TZ = tz;
    mock.timers.enable({ apis: ['Date'], now: ms });
    try { return draw(i); } finally { mock.timers.reset(); }
  };
  const failed = [];
  let opened = 0;
  try {
    names.forEach((name, i) => {
      try {
        const html = as('America/Los_Angeles', now, i);
        const here = as('Asia/Seoul', now + 61_000, i);
        if (html !== here) {
          const at = [...html].findIndex((c, k) => c !== here[k]);
          failed.push(`${name}: the server writes "${html.slice(at - 30, at + 30)}", the browser "${here.slice(at - 30, at + 30)}"`);
        }
        failed.push(...nesting(html).map((one) => `${name}: ${one}`));
        globalThis.OVERLAYS_OPEN = true;
        const all = draw(i);
        opened += all.length > html.length;
        failed.push(...nesting(all).map((one) => `${name}, open: ${one}`));
      } catch (error) {
        failed.push(`${name}: ${error.message}`);
      } finally {
        delete globalThis.OVERLAYS_OPEN;
      }
    });
  } finally {
    mock.restoreAll();
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
  }
  assert.ok(opened > 20, `only ${opened} blocks drew an overlay`);
  assert.deepEqual(failed, []);
  assert.deepEqual(said, [], 'React complained');
});
