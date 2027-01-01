// Kanban board in a right-to-left host (kanban-rtl.html, `dir="rtl"` on the board's container)
// against the same board on kanban.html: the RTL screenshot is the LTR one mirrored, the arrow keys follow what the user
// sees, and mirrored drags, the keyboard move, and an auto-scrolled drop save the LTR diff. The first-render budget and
// axe are `pnpm check:demo`'s. Mirrored touch long-press drags are in touch.test.mjs. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const PAGES = { ltr: 'kanban.html', rtl: 'kanban-rtl.html' };

/** Opens the board in direction `dir` and records every later transaction's changes in `window.saved`. */
async function open(dir, query = '', viewport = { width: 1280, height: 720 }) {
  const page = await browser.newPage({ viewport });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/${PAGES[dir]}${query}`);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  await page.evaluate(() => {
    window.saved = [];
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  });
  page.errors = errors;
  return page;
}

const cellSel = (column, lane) => `[role=list][aria-label^="${column}, Team ${lane},"]`;
const cellIds = (page, column, lane) =>
  page.$$eval(`${cellSel(column, lane)} .fs-kb-card`, (els) =>
    els.map((e) => [Number(e.getAttribute('aria-posinset')), Number(e.dataset.id)]).sort((a, b) => a[0] - b[0]).map(([, id]) => id));
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const live = (page) => page.$eval('.fs-kb [role=status]', (e) => e.textContent);
const active = (page) => page.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.getAttribute('aria-label'));
const saved = (page) => page.evaluate(() => window.saved);
/** A point `dx` px in from the card's inline start edge, 6 px below its top: the left edge in ltr, the right edge in rtl. */
const startOf = (page, id, dx = 40) =>
  page.$eval(`.fs-kb-card[data-id="${id}"]`, (e, dx) => {
    const r = e.getBoundingClientRect();
    return [getComputedStyle(e).direction === 'rtl' ? r.right - dx : r.left + dx, r.top + 6];
  }, dx);

test('columns run right to left, and the RTL screenshot is the LTR screenshot mirrored once text is hidden', { skip }, async () => {
  const shots = {};
  const boxes = {};
  for (const dir of ['ltr', 'rtl']) {
    const page = await open(dir, '?relations=1&dates=1');
    await page.evaluate(() => window.kanban.setCollapsed('column', 'testing', true));
    // Text boxes the hidden-text screenshot cannot see: each one's distance from the board's inline start edge, and its width.
    boxes[dir] = await page.evaluate(() => {
      const root = document.querySelector('.fs-kb');
      const left = root.getBoundingClientRect().left + root.clientLeft;
      const rtl = getComputedStyle(root).direction === 'rtl';
      return ['.fs-kb-card[data-id="1"] .fs-kb-rel', '.fs-kb-card[data-id="1"] .fs-kb-date', '.fs-kb-colhead .fs-kb-title'].map((sel) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return [sel, Math.round(rtl ? left + root.clientWidth - r.right : r.left - left), Math.round(r.width)];
      });
    });
    await page.addStyleTag({ content: '.fs-kb *, .fs-kb *::before { color: transparent !important } .demo-head { visibility: hidden }' });
    await frame(page);
    const heads = await page.$$eval('.fs-kb-colhead', (els) => els.map((e) => [e.querySelector('.fs-kb-label').textContent, e.getBoundingClientRect().left]));
    const xs = heads.map(([, x]) => x);
    assert.deepEqual(xs, [...xs].sort((a, b) => (dir === 'rtl' ? b - a : a - b)), `${dir}: column order ${JSON.stringify(heads)}`);
    // The shut toggle's chevron-right icon, mirrored in right-to-left text, points to where the column opens.
    const chevron = await page.$eval('.fs-kb-toggle[aria-expanded=false] svg', (e) => [e.dataset.fsIcon, e.hasAttribute('data-open'), getComputedStyle(e).scale]);
    assert.deepEqual(chevron, ['chevron-right', false, dir === 'rtl' ? '-1 1' : 'none'], `${dir}: a collapsed column's toggle points to where it opens`);
    shots[dir] = (await page.screenshot()).toString('base64');
    assert.deepEqual(page.errors, []);
    await page.close();
  }
  const page = await browser.newPage();
  const { differ, total } = await page.evaluate(async ({ ltr, rtl }) => {
    const pixels = async (b64, mirror) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      if (mirror) g.setTransform(-1, 0, 0, 1, img.width, 0);
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height).data;
    };
    const a = await pixels(ltr, true);
    const b = await pixels(rtl, false);
    let differ = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 16) differ++;
    return { differ, total: a.length / 4 };
  }, shots);
  await page.close();
  assert.deepEqual(boxes.rtl, boxes.ltr);
  assert.equal(differ, 0, `${differ} of ${total} pixels differ from the mirrored LTR screenshot`);
});

test('keyboard: ArrowLeft moves focus to the column on the left, and a Space, ArrowLeft, Space move saves the LTR Space, ArrowRight, Space diff', { skip }, async () => {
  const rtl = await open('rtl');
  await rtl.focus('.fs-kb-card[data-id="2"]');
  await rtl.keyboard.press('ArrowLeft');
  assert.equal(await active(rtl), '4002', 'the card at the same index in Ready, the column on the left');
  await rtl.keyboard.press('ArrowRight');
  assert.equal(await active(rtl), '2', 'back to Backlog on the right');
  await rtl.keyboard.press('ArrowRight');
  assert.equal(await active(rtl), '2', 'nothing right of the first column: focus stays');
  await rtl.keyboard.press('Space');
  await rtl.keyboard.press('ArrowLeft');
  assert.equal(await live(rtl), 'Ready, Team alpha, position 2 of 501.');
  await rtl.keyboard.press('ArrowLeft');
  await rtl.keyboard.press('ArrowRight');
  assert.equal(await live(rtl), 'Ready, Team alpha, position 2 of 501.', 'left then right comes back');
  await rtl.keyboard.press('Space');
  await frame(rtl);
  assert.deepEqual((await cellIds(rtl, 'Ready', 'alpha')).slice(0, 3), [4001, 2, 4002]);
  assert.equal(await active(rtl), '2', 'focus stays on the moved card');

  const ltr = await open('ltr');
  await ltr.focus('.fs-kb-card[data-id="2"]');
  for (const key of ['Space', 'ArrowRight', 'Space']) await ltr.keyboard.press(key);
  await frame(ltr);
  const diff = await saved(ltr);
  assert.equal(diff.length, 1);
  assert.deepEqual(await saved(rtl), diff);
  assert.deepEqual([...rtl.errors, ...ltr.errors], []);
  await rtl.close();
  await ltr.close();
});

/**
 * Drags card 1 to the board's inline end edge (left in rtl), holds it there until the board has scrolled to its end, then
 * drops it in front of the second card of Testing, Team alpha. Returns the saved diff, where the slot was, and scrollLeft.
 */
async function autoScrollDrop(dir) {
  const page = await open(dir, '', { width: 1000, height: 720 });
  const [x, y] = await startOf(page, 1, 30);
  const edge = await page.$eval('.fs-kb', (e, dir) => {
    const r = e.getBoundingClientRect();
    return dir === 'rtl' ? r.left + e.clientLeft + 10 : r.left + e.clientLeft + e.clientWidth - 10;
  }, dir);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y + 10, { steps: 2 });
  await page.mouse.move(edge, y + 10, { steps: 8 });
  await page.waitForFunction(() => {
    const e = document.querySelector('.fs-kb');
    return Math.abs(e.scrollLeft) >= e.scrollWidth - e.clientWidth - 1;
  });
  const scrollLeft = await page.$eval('.fs-kb', (e) => e.scrollLeft);
  const [second] = (await cellIds(page, 'Testing', 'alpha')).slice(1, 2);
  await page.mouse.move(...(await startOf(page, second)), { steps: 8 });
  const slot = await page.$eval('.fs-kb-slot', (e) => [e.closest('[role=list]').getAttribute('aria-label').split(',').slice(0, 2).join(','), e.style.transform]);
  await page.mouse.up();
  await frame(page);
  const result = { diff: await saved(page), slot, scrollLeft, cell: (await cellIds(page, 'Testing', 'alpha')).slice(0, 3), second };
  assert.deepEqual(page.errors, []);
  await page.close();
  return result;
}

test('a pointer drag held at the left edge auto-scrolls an RTL board to its end, and the drop lands under the pointer with the LTR diff', { skip }, async () => {
  const rtl = await autoScrollDrop('rtl');
  const ltr = await autoScrollDrop('ltr');
  assert.ok(rtl.scrollLeft < 0, `rtl scrollLeft runs negative from the start edge: ${rtl.scrollLeft}`);
  assert.ok(ltr.scrollLeft > 0, `ltr scrollLeft: ${ltr.scrollLeft}`);
  assert.equal(rtl.slot[0], 'Testing, Team alpha', 'the drop slot is in the cell under the pointer');
  assert.deepEqual(rtl.slot, ltr.slot);
  assert.equal(rtl.cell[1], 1, 'card 1 lands in front of the card it was dropped on');
  assert.deepEqual(rtl.cell, ltr.cell);
  assert.equal(rtl.diff.length, 1);
  assert.deepEqual(rtl.diff, ltr.diff);
});

test('in RTL a setter keeps the first cell from the right where it was, and focusCard scrolls a far card into view', { skip }, async () => {
  const page = await open('rtl', '', { width: 1000, height: 720 });
  await page.$eval('.fs-kb', (e) => e.scrollBy({ left: -400 }));
  await frame(page);
  const firstShown = () =>
    page.$$eval('[role=list][aria-label*=", Team alpha,"]', (els) => {
      const b = document.querySelector('.fs-kb').getBoundingClientRect();
      const e = els.find((c) => {
        const r = c.getBoundingClientRect();
        return r.left < b.right && r.right > b.left;
      });
      return [e.getAttribute('aria-label').split(',')[0], e.getBoundingClientRect().left];
    });
  const [label, left] = await firstShown();
  assert.equal(label, 'Ready', 'Backlog scrolled out to the right');
  await page.evaluate(() => window.kanban.setColumns(window.columns.filter((c) => c.id !== 'backlog')));
  await frame(page);
  assert.deepEqual(await firstShown(), [label, left], 'removing the column out of view on the right keeps Ready in place');

  const far = await page.evaluate(() => window.kanban.getBoard().cell('done', 'delta').ids[5]);
  assert.equal(await page.evaluate((id) => window.kanban.focusCard(id), far), true);
  const inView = await page.evaluate((id) => {
    const r = document.querySelector(`.fs-kb-card[data-id="${id}"]`).getBoundingClientRect();
    const b = document.querySelector('.fs-kb').getBoundingClientRect();
    return r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom;
  }, far);
  assert.ok(inView, 'the Done card at the far left is in view');
  assert.equal(await active(page), String(far));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('in RTL the card editor time field takes the board direction: the input sits at the dialog right side', { skip }, async () => {
  const page = await open('rtl', '?messages=custom');
  await page.focus('.fs-kb-card');
  await page.keyboard.press('Enter');
  const editors = await page.$$eval('dialog[open] .fs-time-editor', (els) =>
    els.map((el) => {
      const d = el.closest('dialog').getBoundingClientRect();
      const i = el.querySelector('input').getBoundingClientRect();
      return { direction: getComputedStyle(el).direction, right: d.right - i.right < i.left - d.left };
    }));
  assert.ok(editors.length > 0, 'the dialog has a time field');
  assert.deepEqual(editors, editors.map(() => ({ direction: 'rtl', right: true })), 'an editor made off the page takes rtl once in the dialog');
  assert.deepEqual(page.errors, []);
  await page.close();
});
