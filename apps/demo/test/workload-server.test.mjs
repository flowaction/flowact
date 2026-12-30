/**
 * Server-computed dates in the Workload view on workload-server.html (fixtures/server-computed): each of the five 1,000-record variants, each child assigned to its summary's lane, in
 * America/New_York. Drawing, navigation, preset changes, a pane resize, scrolling, and a drag or keyboard move that ends
 * where it started write no transaction and change no date, and each drawn load cell is `resourceLoad` of the records
 * as the server sent them. In period mode the only transactions are period answers, which keep every record as sent.
 * Builds the demo first. Needs Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { loadItems, MINUTES_PER_DAY, resourceLoad, WorkCalendar } from '../../../packages/scheduling/src/index.ts';
import { isoDate, isoDateTime, keyField } from '../../../packages/time/src/index.ts';
import { itemTimes } from '../../../packages/timeline-view/src/layout.ts';
import { assertAsSent, either, load, VARIANTS, ZONE } from '../../../fixtures/server-computed/harness.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const time = either(isoDate, isoDateTime);
const read = itemTimes({ start: keyField('start', time), end: keyField('end', time) }, ZONE);
/** The view's calendar when none is given: every minute works. */
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, MINUTES_PER_DAY]]) });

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
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/workload-server.html${search}`);
  await tab.waitForFunction(() => window.timeline && document.querySelector('.fs-tl-lane'));
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Each drawn load cell holds `resourceLoad` of the sent children of its summary lane. Returns how many cells. */
async function assertLoad(tab, sent, what) {
  const rows = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-row')].map((row) => ({
      lane: row.querySelector('[role=rowheader]').textContent,
      cells: [...row.querySelectorAll('.fs-tl-cell')].map((e) => ({ start: Number(e.dataset.start), end: Number(e.dataset.end), load: Number(e.dataset.load), available: Number(e.dataset.available) })).sort((a, b) => a.start - b.start),
    })),
  );
  const idOf = new Map(sent.filter((r) => r.parent === undefined).map((r) => [r.name, r.id]));
  let n = 0;
  for (const { lane, cells } of rows) {
    const id = idOf.get(lane);
    if (id === undefined) continue;
    const items = sent.filter((r) => r.parent === id).flatMap((r) => loadItems(read(r), { resource: id }, ALWAYS));
    const want = resourceLoad(items, cells, ALWAYS, 1);
    assert.deepEqual(cells.map((c) => [c.load, c.available]), want.map((w) => [w.load, w.available]), `${what}: ${lane} cells`);
    n += cells.length;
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

async function assertUnchanged(tab, records) {
  assert.deepEqual(await tab.evaluate(() => window.saves), [], 'nothing saved');
  const now = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
  assertAsSent(records, (id) => now[id], 'every record as sent');
  assert.deepEqual(tab.errors, [], 'page errors');
}

for (const variant of VARIANTS) {
  test(`${variant}: in Workload mode, drawing, navigation, presets, resize, scroll, and moves that end where they started change no date; load cells from the sent dates`, { skip }, async () => {
    const records = load(variant);
    const tab = await open(`?variant=${variant}`);
    assert.equal(await tab.evaluate(() => window.store.ids().length), records.length);
    assert.ok((await assertLoad(tab, records, 'first month')) > 0, 'load cells drawn in the first month');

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
    assert.ok((await assertLoad(tab, records, 'December')) > 20, 'load cells drawn in December');

    await dragAndReturn(tab, 80);
    await tab.locator('.fs-tl-item[tabindex="0"]').focus();
    for (const key of ['Enter', 'ArrowRight', 'ArrowLeft', 'Enter']) await tab.keyboard.press(key);
    assert.equal(await tab.locator('.fs-tl [role=status]').textContent(), 'Move cancelled', 'Enter with no change ends the move');

    assert.deepEqual(await tab.evaluate(() => window.txs), [], 'no transaction');
    await assertUnchanged(tab, records);
    await tab.close();
  });

  test(`${variant}: in Workload and period mode, period answers are the only transactions and keep every record as sent`, { skip }, async () => {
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
    assert.ok((await assertLoad(tab, records, 'period mode')) > 20, 'load cells drawn');
    await assertUnchanged(tab, records);
    await tab.close();
  });
}
