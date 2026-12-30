// The first example of each view's README, taken out of the README and run as it stands: it must draw, with nothing in
// the console. A reader copies that one first.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build } from 'vite';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';

/** What each example must show, as text on the page or as the name of its element. */
const VIEWS = {
  gantt: 'Draw the plan',
  grid: 'Desk',
  scheduler: 'Design review',
  kanban: 'Write the guide',
  'timeline-view': 'Trade fair',
  chart: 'Feb',
  graph: 'Build',
  'time-editor': 'Due date',
};
const app = new URL('..', import.meta.url).pathname;
const exampleOf = (view) => {
  const [, html, code] = /^## First example\n[\s\S]*?`(<div id="app".*?)`[\s\S]*?```ts\n([\s\S]*?)```/m.exec(readFileSync(join(app, '../../packages', view, 'README.md'), 'utf8')) ?? [];
  assert.ok(code, `packages/${view}/README.md has a first example`);
  return { html, code };
};

const skip = browserSkip();
let dir, server, browser;
before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'readme-first-'));
  const name = (id) => /first:([\w-]+)\.ts$/.exec(id)?.[1];
  await build({
    root: app, configFile: false, logLevel: 'error',
    // The README has the names of the one package; here its parts are the packages of the workspace.
    resolve: { alias: [{ find: /^flowact\//, replacement: '@flowact/' }] },
    plugins: [{
      name: 'readme', enforce: 'pre',
      resolveId: (id) => (name(id) ? `${app}first:${name(id)}.ts` : null),
      load: (id) => (name(id) ? exampleOf(name(id)).code : null),
    }],
    build: { outDir: dir, target: 'es2022', rollupOptions: { input: Object.fromEntries(Object.keys(VIEWS).map((view) => [view, `first:${view}.ts`])), output: { entryFileNames: '[name].js' } } },
  });
  server = await serve(dir);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

for (const [view, shows] of Object.entries(VIEWS)) {
  test(`the first example of the ${view} README draws as it stands`, { skip }, async () => {
    const page = await browser.newPage();
    const faults = [];
    page.on('pageerror', (error) => faults.push(error.message));
    page.on('console', (message) => ['error', 'warning'].includes(message.type()) && faults.push(message.text()));
    const base = `http://127.0.0.1:${server.address().port}`;
    await page.route(`${base}/`, (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">${exampleOf(view).html}<script type="module" src="/${view}.js"></script>` }));
    await page.goto(`${base}/`);
    await page.locator('#app').getByText(shows).or(page.locator('#app').getByLabel(shows)).first().waitFor({ timeout: 10_000 });
    assert.deepEqual(faults, []);
    await page.close();
  });
}
