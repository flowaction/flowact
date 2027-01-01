// `firstView` in the four wrappers: the HTML each framework writes on a server, opened with scripts off and then on. With
// scripts off every view shows its values. With them on, on a page that enforces Trusted Types, the view takes the
// table's place with no console message, no layout shift, no table left for a screen reader, and no id used twice.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { reactAlias } from '../../../tools/react18.mjs';

const skip = browserSkip();
const root = fileURLToPath(new URL('../../../', import.meta.url));
const fixture = fileURLToPath(new URL('first-view-fixture/', import.meta.url));
const store = join(root, 'node_modules/.pnpm');
const esbuild = createRequire(join(store, readdirSync(store).find((name) => /^esbuild@/.test(name)), 'node_modules/esbuild/package.json'))('esbuild');
const svelte = createRequire(join(root, 'apps/demo/package.json'))('svelte/compiler');
const VIEWS = { grid: '.fs-grid', gantt: '.fs-gantt', scheduler: '.fs-sched', timeline: '.fs-tl', kanban: '.fs-kb' };
const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'];

const dir = mkdtempSync(join(tmpdir(), 'first-view-'));
const pages = new Map();
let server, browser, base;

/** Bundles `<framework>.<side>` as an app's own build would: the browser side with the `browser` condition. */
async function bundle(framework, side) {
  const outfile = join(dir, `${framework}.${side}.mjs`);
  await esbuild.build({
    entryPoints: [join(fixture, `${framework}.${side}.${framework === 'react' ? 'tsx' : 'ts'}`)],
    bundle: true,
    platform: side === 'server' ? 'node' : 'browser',
    format: 'esm',
    outfile,
    jsx: 'automatic',
    logLevel: 'silent',
    conditions: ['svelte', 'development'],
    alias: reactAlias(),
    // `ngServerMode` as the Angular CLI sets it.
    define: { ngServerMode: String(side === 'server'), 'process.env.NODE_ENV': '"development"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true' },
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false, jsx: 'react-jsx' } },
    ...(side === 'server' && { banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" } }),
    plugins: [
      {
        name: 'svelte',
        setup(build) {
          build.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({ contents: svelte.compile(readFileSync(path, 'utf8'), { generate: side, dev: true, filename: path }).js.code, loader: 'js', resolveDir: dirname(path) }));
        },
      },
    ],
  });
  return outfile;
}

before(async () => {
  if (skip) return;
  for (const framework of FRAMEWORKS) {
    const { render } = await import(pathToFileURL(await bundle(framework, 'server')).href);
    const html = await render();
    const script = readFileSync(await bundle(framework, 'client'), 'utf8');
    pages.set(`/${framework}`, [
      'text/html',
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'"><title>${framework}</title><style>body{margin:0;font:14px sans-serif}section{height:300px}</style></head><body>${framework === 'angular' ? html : `<div id="app">${html}</div>`}<script type="module" src="/${framework}.js"></script></body></html>`,
    ]);
    pages.set(`/${framework}.js`, ['text/javascript', script]);
  }
  server = createServer((req, res) => {
    const page = pages.get(req.url);
    res.writeHead(page ? 200 : 204, { 'content-type': page?.[0] ?? 'text/plain' }).end(page?.[1]);
  }).listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

for (const framework of FRAMEWORKS)
  test(`${framework}: the rows are in the first HTML, and the view takes their place without a jump`, { skip }, async () => {
    const off = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1000, height: 1700 } });
    const quiet = await off.newPage();
    await quiet.goto(`${base}/${framework}`);
    const cells = await quiet.locator('#grid tbody tr').evaluateAll((rows) => rows.map((r) => [...r.cells].map((c) => c.textContent)));
    assert.equal(cells.length, 51);
    assert.deepEqual(cells.at(-1), ['+30']);
    for (const [view, texts] of Object.entries({
      gantt: ['Dig <b>"deep"</b> & wide', '2026-03-02 09:00 to 2026-03-03 09:00'],
      scheduler: ['Monday, March 2, 2026', '9:00'],
      timeline: ['Team a', 'Task 0', 'March 2026'],
      kanban: ['To do 53', 'Dig <b>"deep"</b> & wide'],
    })) {
      const text = await quiet.locator(`#${view}`).innerText();
      for (const t of texts) assert.ok(text.includes(t), `${view} shows ${t}: ${text.slice(0, 300)}`);
      assert.ok((await quiet.locator(`#${view} table`).boundingBox()).height > 100, `${view} is seen`);
    }
    const still = await quiet.locator('#after').boundingBox();
    if (process.env.FIRST_VIEW_SHOT) await quiet.screenshot({ path: `${process.env.FIRST_VIEW_SHOT}/${framework}-off.png` });
    await off.close();

    const on = await browser.newContext({ viewport: { width: 1000, height: 1700 } });
    const page = await on.newPage();
    const said = [];
    // React marks its work on the profiler with `console.timeStamp`, which Firefox sends along.
    page.on('console', (m) => void (m.type() !== 'timeStamp' && said.push(m.text())));
    page.on('pageerror', (e) => said.push(e.message));
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver((list) => list.getEntries().forEach((e) => window.shifts.push(e.value))).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(`${base}/${framework}`);
    await page.locator('#kanban .fs-kb b').first().waitFor({ timeout: 10_000 }).catch((e) => assert.fail(`${e.message}\n${said.join('\n')}`));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.deepEqual(said.filter((t) => !/DevTools|development mode|hydrated \d+ component|^\[JavaScript Warning: "(Ignoring unsupported entryTypes|Content-Security-Policy: Couldn)/.test(t)), []);
    assert.deepEqual(await page.evaluate(() => window.shifts), []);
    assert.deepEqual(await page.locator('#after').boundingBox(), still);
    assert.equal(await page.locator('.fs-first-view').count(), 0);
    for (const [view, root] of Object.entries(VIEWS)) assert.equal(await page.locator(`#${view} ${root}`).count(), 1, view);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i)), []);
    // The table said what the grid says, row by row.
    const drawn = await page.locator('#grid [role=row]:has([role=gridcell]):not(.fs-grid-foot)').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('[role=gridcell]')].map((c) => c.textContent)));
    assert.ok(drawn.length > 5, `${drawn.length} rows drawn`);
    assert.deepEqual(drawn, cells.slice(0, drawn.length));
    if (process.env.FIRST_VIEW_SHOT) await page.screenshot({ path: `${process.env.FIRST_VIEW_SHOT}/${framework}-on.png` });
    await on.close();
    // The browser's bundle carries no table.
    assert.ok(!pages.get(`/${framework}.js`)[1].includes('data-indent'), 'the bundle holds the table code');
  });
