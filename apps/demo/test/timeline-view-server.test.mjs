// Server-computed dates on timeline-view-server.html (fixtures/server-computed): each of the five 1,000-record
// variants drawn by the Timeline view in America/New_York. Drawing, navigation, preset changes, a pane resize, scrolling,
// and a drag or keyboard move that ends where it started write no transaction, and every record stays as the server
// sent it. In period mode the only transactions are period answers, which also keep every record as sent. Drawn boxes
// are where the pure layout (packages/timeline-view/src/layout.ts) puts the sent records. Builds the demo first. Needs
// Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { isoDate, isoDateTime, keyField } from '../../../packages/time/src/index.ts';
import { parentLanes } from '../../../packages/timeline/src/index.ts';
import { itemTimes, LANE_SIZE, laneItems, MIN_ITEM_PX, placeLanes, stackRows } from '../../../packages/timeline-view/src/layout.ts';
import { presetZoom } from '../../../packages/timeline-view/src/range.ts';
import { assertAsSent, either, getId, load, VARIANTS, ZONE } from '../../../fixtures/server-computed/harness.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const NAME_PX = 160;
const time = either(isoDate, isoDateTime);
const fields = { start: keyField('start', time), end: keyField('end', time) };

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

async function open(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/timeline-view-server.html${search}`);
  await tab.waitForFunction(() => window.timeline && document.querySelector('.fs-tl-lane'));
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const storeNow = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);

/** Every drawn item box sits where the layout of the sent `records`, in store order, puts it in the shown range. Returns how many. */
async function assertPlaced(tab, sent, what) {
  const { ids, preset, range, width, rows } = await tab.evaluate(() => ({
    ids: window.store.ids(),
    preset: window.timeline.getPreset(),
    range: window.timeline.getRange(),
    width: document.querySelector('.fs-tl-grid').clientWidth,
    rows: [...document.querySelectorAll('.fs-tl-lane')].map((cell) => {
      const r = cell.getBoundingClientRect();
      return { lane: Number(cell.dataset.lane), items: [...cell.querySelectorAll('.fs-tl-item:not([data-drag])')].map((e) => ({ key: e.dataset.key, left: e.getBoundingClientRect().left - r.left, width: e.getBoundingClientRect().width })) };
    }),
  }));
  const ppm = presetZoom(preset, range, width - NAME_PX).pxPerDay / 1440;
  const byId = new Map(sent.map((r) => [r.id, r]));
  const records = ids.map((id) => byId.get(id));
  const store = createStore({ getId, records });
  const index = new Map(records.filter((r) => r.parent === undefined).map((r, i) => [r.id, i + 1]));
  const items = laneItems(store, parentLanes('parent', store, getId), index, itemTimes(fields, ZONE));
  const layout = placeLanes(items, stackRows(items, (t) => t * ppm, MIN_ITEM_PX), index.size + 1, { start: range.from / 60_000, end: range.to / 60_000, x: (t) => (t - range.from / 60_000) * ppm, minWidth: MIN_ITEM_PX, maxStack: 3, size: LANE_SIZE });
  let n = 0;
  for (const row of rows) {
    const at = new Map(layout[row.lane].items.map((p) => [String(p.item.id), p]));
    for (const e of row.items) {
      const p = at.get(e.key);
      assert.ok(p, `${what}: ${e.key} in lane ${row.lane} is in the layout`);
      near(e.left, p.x, `${what}: ${e.key} left`);
      near(e.width, p.width, `${what}: ${e.key} width`);
      n++;
    }
  }
  return n;
}

/** Presses the first bar fully in view, drags it `dx` px across and back, and releases it where it started. */
async function dragAndReturn(tab, dx) {
  const box = await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid').getBoundingClientRect();
    const bars = [...document.querySelectorAll('.fs-tl-item[data-shape=bar]')].map((e) => e.getBoundingClientRect());
    const b = bars.find((r) => r.width >= 30 && r.left >= g.left + 160 && r.right <= g.right - 20 && r.top >= g.top + 60 && r.bottom <= g.bottom);
    return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  assert.ok(box, 'a bar in view to drag');
  await tab.mouse.move(box.x, box.y);
  await tab.mouse.down();
  await tab.mouse.move(box.x + dx, box.y, { steps: 6 });
  assert.equal(await tab.locator('.fs-tl-ghost').count(), 1, 'the bar is dragged');
  await tab.mouse.move(box.x, box.y, { steps: 6 });
  await tab.mouse.up();
}

for (const variant of VARIANTS) {
  test(`${variant}: drawing, navigation, presets, resize, scroll, and moves that end where they started write nothing; boxes at the sent dates`, { skip }, async () => {
    const records = load(variant);
    const tab = await open(`?variant=${variant}`);
    assert.equal(await tab.evaluate(() => window.store.ids().length), records.length);
    assert.ok((await assertPlaced(tab, records, 'first month')) > 0, 'items drawn in the first month');

    for (let i = 0; i < 6; i++) await tab.evaluate(() => window.timeline.next());
    await tab.evaluate(() => window.timeline.previous());
    for (const preset of ['week', 'day', 'quarter', 'month']) {
      await tab.evaluate((p) => window.timeline.setPreset(p), preset);
      await frames(tab);
    }
    await tab.evaluate((d) => window.timeline.setDate(d), Date.UTC(2026, 11, 1));
    await tab.setViewportSize({ width: 700, height: 500 });
    await frames(tab);
    await tab.$eval('.fs-tl-grid', (g) => g.scrollTo(g.scrollWidth / 2, g.scrollHeight / 2));
    await frames(tab);
    await tab.setViewportSize({ width: 1280, height: 720 });
    await tab.$eval('.fs-tl-grid', (g) => g.scrollTo(0, 0));
    await frames(tab);
    assert.ok((await assertPlaced(tab, records, 'December')) > 20, 'items drawn in December');

    await dragAndReturn(tab, 80);
    await tab.locator('.fs-tl-item[tabindex="0"]').focus();
    for (const key of ['Enter', 'ArrowRight', 'ArrowLeft', 'Enter']) await tab.keyboard.press(key);
    assert.equal(await tab.locator('.fs-tl [role=status]').textContent(), 'Move cancelled', 'Enter with no change ends the move');

    assert.deepEqual(await tab.evaluate(() => [window.txs, window.saves]), [[], []], 'no transaction, nothing saved');
    const now = await storeNow(tab);
    assertAsSent(records, (id) => now[id], 'every record as sent');
    assert.deepEqual(tab.errors, [], 'page errors');
    await tab.close();
  });

  test(`${variant}: in period mode, period answers across the project are the only transactions and keep every record as sent`, { skip }, async () => {
    const records = load(variant);
    const tab = await open(`?variant=${variant}&period=1`);
    for (let i = 0; i < 6; i++) {
      await tab.evaluate(() => window.timeline.next());
      await frames(tab);
    }
    await tab.evaluate(() => window.timeline.setPreset('quarter'));
    await tab.evaluate(() => window.timeline.previous());
    await tab.waitForFunction((n) => window.store.ids().length === n && !document.querySelector('.fs-tl-grid[aria-busy]'), records.length);
    const txs = await tab.evaluate(() => window.txs);
    assert.ok(txs.length > 0, 'periods were answered');
    assert.deepEqual(txs.filter((t) => t.origin !== 'load'), [], 'only period answers write');
    assert.deepEqual(await tab.evaluate(() => window.saves), [], 'nothing saved');
    const now = await storeNow(tab);
    assertAsSent(records, (id) => now[id], 'every record as sent');
    assert.ok((await assertPlaced(tab, records, 'period mode')) > 20, 'items drawn');
    assert.deepEqual(tab.errors, [], 'page errors');
    await tab.close();
  });
}
