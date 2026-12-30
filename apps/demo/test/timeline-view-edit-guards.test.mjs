// The timeline view's `readOnly` and `canDrop`: the shared rules of edit-guards.mjs on the timeline view page, then
// the rules only this view has. `t1` is the locked task and `t2` the free one, both drawn as bars in the month
// preset. `?block=` counts wall-clock minutes, as `DropPlace` does; the value below is one minute past `t2`'s own
// start, so its own place stays allowed and anything later is refused. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { editGuards } from './edit-guards.mjs';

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/timeline-view.html${query}`);
  await tab.waitForFunction(() => window.timeline && document.querySelector('.fs-tl-lane'));
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const box = (id) => `.fs-tl-item[data-key="${id}"]`;

editGuards({
  test,
  skip,
  open,
  view: {
    name: 'Timeline view',
    engine: 'timeline',
    ids: { locked: 't1', free: 't2' },
    at: box,
    // The two resize edges, which the lock turns off with one CSS rule rather than a guard where each is drawn.
    handles: (id) => {
      const el = document.querySelector(`.fs-tl-item[data-key="${id}"]`);
      if (!el) return -1;
      return [...el.querySelectorAll('.fs-tl-rs')].filter((h) => getComputedStyle(h).display !== 'none').length;
    },
    // Left along the row is earlier, which `?block` leaves allowed; right is later, which it refuses.
    drag: { dx: -70, dy: 0 },
    keys: { start: 'Enter', step: 'ArrowRight', commit: 'Enter' },
    live: '.fs-tl-sr',
    says: { locked: /Pick vent supplier is read only/, blocked: /Order glazing panels cannot go here/ },
    refused: () => document.querySelector('.fs-tl-ghost[data-refused]') !== null,
    block: { query: 'block=29553121', drag: { dx: 70, dy: 0 } },
  },
});

test('Timeline view read-only: a locked item is selectable, opens, and is not disabled to a screen reader', { skip }, async () => {
  const tab = await open('?lock=t1&open');
  const b = tab.locator(box('t1'));
  assert.equal(await b.getAttribute('aria-disabled'), null, 'not announced as disabled');
  assert.match(await b.getAttribute('aria-label'), /Pick vent supplier/, 'and reads out as any other item');
  await b.click();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.timeline.getSelection()), ['t1'], 'a click still selects it');
  await b.dblclick();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.opens.map((o) => o.id)), ['t1'], 'and the open is reported to the app');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Timeline view read-only: a locked undated record cannot be scheduled from the list', { skip }, async () => {
  // The undated list is the other way into a write: Enter on a button schedules the record. One `editable` call in
  // `pickUp` covers it, the list and the lane going through the same gesture.
  const tab = await open('?lock=all');
  const before = await tab.evaluate(() => window.store.ids().map((i) => JSON.stringify(window.store.get(i))));
  const first = tab.locator('.fs-tl-ud').first();
  if ((await first.count()) > 0) {
    await first.focus();
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.match(await tab.$eval('.fs-tl-sr', (e) => e.textContent), /is read only/, 'it reads the reason');
  }
  assert.deepEqual(await tab.evaluate(() => window.store.ids().map((i) => JSON.stringify(window.store.get(i)))), before, 'and nothing was written');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
