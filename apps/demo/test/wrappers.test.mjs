// The vanilla VirtualList page: rows, recycling on scroll without remounting, a count change, and unmount
// releasing every row. The React and Vue VirtualList are `wrapper-contract.test.mjs`'s.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page, query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}.html${query}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const visible = (tab) =>
  tab.$$eval('#root [data-index]', (els) => els.filter((e) => e.closest('[hidden]') === null).map((e) => ({ i: Number(e.dataset.index), text: e.textContent })));
const scrollTo = (tab, px) =>
  tab.evaluate(async (px) => {
    const s = document.querySelector('#root div[style*="overflow"]');
    s.scrollTop = px;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, px);

for (const page of ['vanilla']) {
  describe(page, { skip }, () => {
    test('10,000 rows: at most 60 rows mounted', async () => {
      const tab = await open(page);
      assert.ok((await tab.evaluate(() => window.log.mounted)) <= 60);
      await tab.close();
    });

    test('scroll shows the right rows and reuses row components', async () => {
      const tab = await open(page);
      assert.deepEqual((await visible(tab)).slice(0, 3), [{ i: 0, text: 'row 0' }, { i: 1, text: 'row 1' }, { i: 2, text: 'row 2' }]);
      await scrollTo(tab, 5000 * 32);
      const mounted = await tab.evaluate(() => window.log.mounted);
      await scrollTo(tab, 8000 * 32);
      const rows = await visible(tab);
      assert.ok(rows.some((r) => r.i === 8000), JSON.stringify(rows.slice(0, 3)));
      for (const r of rows) assert.equal(r.text, `row ${r.i}`);
      assert.equal(await tab.evaluate(() => window.log.mounted), mounted, 'no remount on scroll');
      await tab.close();
    });

    test('a count change shows only the remaining rows', async () => {
      const tab = await open(page);
      await tab.evaluate(() => window.demo.setCount(10));
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
      assert.deepEqual((await visible(tab)).map((r) => r.i).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      await tab.close();
    });

    test('unmount releases every row component it mounted', async () => {
      const tab = await open(page);
      await scrollTo(tab, 300 * 32);
      await tab.evaluate(() => window.demo.unmount());
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));
      const { mounted, unmounted } = await tab.evaluate(() => window.log);
      assert.ok(mounted > 0);
      assert.equal(unmounted, mounted);
      await tab.close();
    });
  });
}
