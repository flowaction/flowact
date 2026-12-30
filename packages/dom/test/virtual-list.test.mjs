// Browser checks for createVirtualList on test/page/index.html: first render budget, DOM row count,
// row recycling, and that every row view is destroyed exactly once. Builds the package and its
// dependencies first. Needs Chrome (CHROME_PATH or the macOS default) and tools/node_modules.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const packages = new URL('../../', import.meta.url).pathname;
const skip = browserSkip();

let root, server, browser, base;
before(async () => {
  if (skip) return;
  execFileSync('pnpm', ['--filter', '@flowact/dom...', 'build'], { cwd: packages, stdio: 'ignore', timeout: 600_000, killSignal: 'SIGKILL' });
  // Serve only what the page needs: the page and the dist folders the dom entry imports.
  root = mkdtempSync(join(tmpdir(), 'fs-dom-'));
  cpSync(join(packages, 'dom/test/page'), root, { recursive: true });
  cpSync(join(packages, 'dom/dist'), join(root, 'dom/dist'), { recursive: true });
  cpSync(join(packages, 'virtual/dist'), join(root, 'virtual/dist'), { recursive: true });
  cpSync(join(packages, 'export/dist'), join(root, 'export/dist'), { recursive: true });
  server = await serve(root);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

async function open(query = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await page.goto(base + query);
  await page.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  return page;
}

const visibleRows = (page) =>
  page.$$eval('#list [data-index]', (els) => els.filter((e) => !e.hidden).map((e) => ({ i: Number(e.dataset.index), text: e.textContent })));

test('10,000 rows: first render median under 100 ms, at most 60 rows in the DOM', { skip }, async (t) => {
  await timingGate(t, 'virtual list first render', async () => {
    const times = [];
    for (let k = 0; k < 3; k++) {
      const page = await open('?rows=10000');
      times.push(await page.evaluate(() => performance.measure('r', 'fs:render-start', 'fs:first-render').duration));
      if (k === 0) assert.ok((await page.$$('#list [data-index]')).length <= 60);
      await page.close();
    }
    const median = times.sort((a, b) => a - b)[1];
    t.diagnostic(`virtual list 10k first render median ${median.toFixed(1)} ms`);
    timing.ok(median < 100, `median ${median} ms`);
  });
});

test('scrolling recycles rows: the window shows the right items and no row views are added', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => list.scrollToIndex(5000));
  const created = await page.evaluate(() => log.created);
  assert.ok(created <= 60, `${created} row views`);
  await page.evaluate(() => list.scrollToIndex(8000));
  const rows = await visibleRows(page);
  assert.ok(rows.some((r) => r.i === 8000));
  for (const r of rows) assert.equal(r.text, `row ${r.i}`);
  assert.equal(await page.evaluate(() => log.created), created);
  await page.close();
});

test('setCount updates mounted rows and hides rows past the end', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => list.setCount(10));
  const rows = await visibleRows(page);
  assert.deepEqual(rows.map((r) => r.i).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  await page.close();
});

test('setCount re-renders mounted rows from the current data behind item', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => {
    data.label = 'item';
    list.setCount(20);
  });
  const rows = await visibleRows(page);
  assert.equal(rows.length, 20);
  for (const r of rows) assert.equal(r.text, `item ${r.i}`);
  await page.close();
});

test('a pinned row keeps its element, index, and focus while the window scrolls away and back; setPin and setCount move or drop it', { skip }, async () => {
  const page = await open('?pin=3');
  const row = await page.$('#list [data-index="3"]');
  await row.evaluate((el) => {
    el.tabIndex = 0;
    el.focus();
  });
  for (const at of [5000, 9000]) {
    await page.evaluate((i) => list.scrollToIndex(i), at);
    assert.deepEqual(
      await row.evaluate((el) => ({ on: el.isConnected && !el.hidden, index: el.dataset.index, text: el.textContent, focused: document.activeElement === el })),
      { on: true, index: '3', text: 'row 3', focused: true },
      `scrolled to ${at}`,
    );
  }
  assert.ok((await visibleRows(page)).some((r) => r.i === 9000));
  const created = await page.evaluate(() => log.created);
  assert.ok(created <= 61, `${created} row views: the window's plus the pin`);
  await page.evaluate(() => list.scrollToIndex(0));
  assert.equal(await page.$$eval('#list [data-index="3"]:not([hidden])', (els) => els.length), 1, 'back in the window, index 3 is still one element');
  assert.equal(await row.evaluate((el) => document.activeElement === el && !el.hidden), true);

  await page.evaluate(() => list.setPin(7000));
  assert.ok((await visibleRows(page)).some((r) => r.i === 7000 && r.text === 'row 7000'), 'setPin mounts a row outside the window');
  await page.evaluate(() => list.scrollToIndex(5000));
  await page.evaluate(() => list.setPin(null));
  assert.ok(!(await visibleRows(page)).some((r) => r.i === 7000 || r.i === 3), 'no pin: rows outside the window are recycled');
  await page.evaluate(() => {
    list.setPin(9990);
    list.setCount(100);
  });
  assert.ok(!(await visibleRows(page)).some((r) => r.i >= 100), 'a pin past the count is not mounted');
  await page.close();
});

test('destroy calls destroy once on every row view ever created and removes the scroller', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => list.scrollToIndex(300));
  await page.evaluate(() => list.setCount(5));
  await page.evaluate(() => {
    list.destroy();
    list.destroy();
  });
  const { created, destroyed } = await page.evaluate(() => log);
  assert.ok(created > 0);
  assert.equal(destroyed, created);
  assert.equal(await page.$$eval('#list *', (els) => els.length), 0);
  await page.close();
});
