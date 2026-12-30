// A click or double click on a Timeline item reaches the app with the item as its target, a drag gives the item no click,
// and a drag that leaves the view still ends. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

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

/** Two bars in one lane and an undated record; `heard()` lists the clicks since the last call as `type:key`. */
async function open() {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 700 } });
  tab.setDefaultTimeout(10_000);
  await tab.goto(`${base}/timeline-view.html?tasks=0&people=2&calendar=0`);
  await tab.waitForFunction(() => window.timeline);
  await tab.evaluate(() => {
    const t = (id, start, end) => ({ id, title: id, start, end, who: [{ resource: 'p0' }] });
    window.store.transact((tx) => ['a', 'b'].forEach((id, i) => tx.add(t(id, `2026-03-0${3 + 3 * i}`, `2026-03-0${4 + 3 * i}`))));
    window.store.transact((tx) => tx.add(t('u')));
    window.heard = [];
    for (const type of ['click', 'dblclick'])
      document.addEventListener(type, (e) => {
        const hit = e.target.closest('[data-key], [data-undated]');
        window.heard.push(`${type}:${hit ? (hit.dataset.key ?? hit.dataset.undated) : 'none'}`);
      });
  });
  await tab.waitForSelector('.fs-tl-item[data-key=b]');
  const heard = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.heard.splice(0))))));
  const middle = async (selector) => {
    const b = await tab.locator(selector).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const startOf = (id) => tab.evaluate((k) => window.store.get(k).start, id);
  return { tab, heard, middle, startOf };
}

test('a click and a double click have the item for a target', { skip }, async () => {
  const { tab, heard, middle } = await open();
  for (const [key, selector] of [['a', '.fs-tl-item[data-key=a]'], ['u', '[data-undated=u]:visible']]) {
    const [x, y] = await middle(selector);
    await tab.mouse.click(x, y);
    assert.deepEqual(await heard(), [`click:${key}`]);
    await tab.waitForTimeout(600);
    await tab.mouse.dblclick(x, y);
    assert.deepEqual(await heard(), [`click:${key}`, `click:${key}`, `dblclick:${key}`]);
    // The view's own answer to a double click is the item editor; Escape puts the page back under the pointer.
    await tab.keyboard.press('Escape');
    await tab.waitForSelector('dialog[open]', { state: 'detached' });
    await tab.waitForTimeout(600);
  }
  // A hand that shakes under the drag's threshold still clicks.
  const [x, y] = await middle('.fs-tl-item[data-key=a]');
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + 2, y + 1);
  await tab.mouse.up();
  assert.deepEqual(await heard(), ['click:a']);
  await tab.close();
});

test('a drag moves the item and gives no item a click', { skip }, async () => {
  const { tab, heard, middle, startOf } = await open();
  const [x, y] = await middle('.fs-tl-item[data-key=a]');
  const [bx] = await middle('.fs-tl-item[data-key=b]');
  const day = (bx - x) / 3;
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + day, y, { steps: 6 });
  await tab.mouse.up();
  assert.equal(await startOf('a'), '2026-03-04');
  assert.deepEqual((await heard()).filter((h) => h !== 'click:none'), []);
  await tab.close();
});

test('a drag that leaves the view ends at the release, however fast it left', { skip }, async () => {
  const { tab, heard, middle, startOf } = await open();
  await tab.evaluate(() => (document.body.style.paddingTop = '80px'));
  const taken = () => tab.evaluate(() => document.querySelectorAll('[data-drag], .fs-tl-ghost').length);
  for (const steps of [1, 8]) {
    const [x, y] = await middle('.fs-tl-item[data-key=a]');
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    await tab.mouse.move(x, 10, { steps });
    // Playwright's Firefox delivers no event past the window's edge.
    await tab.mouse.move(x, browserName() === 'firefox' ? 5 : -40, { steps });
    await tab.mouse.up();
    assert.equal(await taken(), 0, `${steps} steps: no drag left`);
    // The next press works, so the last one has ended.
    await heard();
    await tab.waitForTimeout(600);
    await tab.mouse.click(x, y);
    assert.deepEqual(await heard(), ['click:a'], `${steps} steps`);
    await tab.waitForTimeout(600);
  }
  assert.equal(await startOf('a'), '2026-03-03');
  await tab.close();
});
