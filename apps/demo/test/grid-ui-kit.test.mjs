// Grid and pivot panel built from the @flowact/ui-css primitives: the header menu button
// an xs ghost `.fs-btn`, the column menu a `.fs-pop` of `.fs-item` rows with a leading icon slot and hiding last after a
// separator, the filter row's xs `.fs-field` groups with a leading filter icon and a clear button shown while the filter
// has a value, the 14px sort icon, and the pivot toolbars' ghost icon buttons and field chips. Under the compact and
// touch densities no filter group or menu row clips its text or outgrows its row. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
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

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector('.fs-grid-body [role=row]');
  await tab.evaluate(() => document.fonts.ready);
  tab.done = async () => {
    assert.deepEqual(errors, []);
    await tab.close();
  };
  return tab;
}

const focusHeader = (tab, label) =>
  tab.evaluate((label) => {
    const c = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.querySelector('.fs-grid-label')?.textContent === label);
    window.grid.focusCell(-2, Number(c.getAttribute('aria-colindex')) - 1);
  }, label);

test('header menu button, column menu rows, sort icon, and filter groups are UI kit primitives', { skip }, async () => {
  const tab = await open('grid.html');
  const head = await tab.evaluate(() => {
    const b = document.querySelector('.fs-grid-menu');
    const f = document.querySelector('.fs-grid-fcell .fs-grid-ffield');
    return { menu: [b.className, b.dataset.variant, b.dataset.size, 'icon' in b.dataset], field: f.className, lead: f.firstElementChild.closest('.fs-grid-op') ? f.querySelector('.fs-grid-op > .fs-icon').dataset.fsIcon : f.firstElementChild.dataset.fsIcon };
  });
  assert.deepEqual(head.menu, ['fs-btn fs-grid-menu', 'ghost', 'xs', true]);
  assert.match(head.field, /\bfs-field\b/);
  assert.equal(head.lead, 'filter', 'a filter group leads with the filter icon');

  await focusHeader(tab, 'Name');
  await tab.keyboard.press('Alt+ArrowDown');
  const menu = await tab.evaluate(() => {
    const pop = document.querySelector('.fs-grid-pop:popover-open');
    const rows = [...pop.children].map((c) => (c.getAttribute('role') === 'separator' ? '|' : `${c.querySelector('svg')?.dataset.fsIcon ?? '-'} ${c.textContent}`));
    const item = document.activeElement;
    const first = item.querySelector(':scope > :first-child').getBoundingClientRect();
    return { classes: pop.className, rows, active: [item.className, getComputedStyle(item).backgroundColor !== 'rgba(0, 0, 0, 0)'], slot: [first.width, first.height] };
  });
  assert.match(menu.classes, /\bfs-pop\b.*\bfs-menu\b/);
  assert.deepEqual(menu.rows.slice(0, 3), ['sort-asc Sort ascending', 'sort-desc Sort descending', '|']);
  assert.deepEqual(menu.rows.slice(-2), ['|', 'minus Hide column'], 'hiding comes last, after a separator');
  assert.ok(menu.rows.includes('- Resize with keyboard'), 'a row without an icon keeps the empty slot');
  assert.deepEqual(menu.active, ['fs-item', true], 'the focused row shows the active fill');
  assert.deepEqual(menu.slot, [16, 16]);
  await tab.keyboard.press('Escape');

  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().sort[0]?.dir), 'asc');
  const sortIcon = await tab.evaluate(() => {
    const r = document.querySelector('.fs-grid-sort[data-dir=asc] > [data-fs-icon=arrow-up]').getBoundingClientRect();
    return [r.width, r.height];
  });
  assert.deepEqual(sortIcon, [14, 14]);

  const clear = tab.locator('button[aria-label="Clear Estimate h filter"]');
  assert.equal(await clear.count(), 1);
  assert.equal(await clear.isVisible(), false, 'no clear button without a value');
  await tab.getByLabel('Estimate h minimum').fill('400');
  assert.equal(await clear.isVisible(), true, 'a value shows the clear button');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().filters.m1), { kind: 'number', min: 400 });
  await clear.click();
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().filters.m1), undefined, 'clear drops the filter');
  assert.equal(await tab.getByLabel('Estimate h minimum').inputValue(), '');
  assert.equal(await clear.isVisible(), false);
  await tab.done();
});

for (const [name, query] of [['compact', 'theme=dense&density=compact'], ['touch', 'theme=touch&density=spacious']]) {
  test(`${name}: filter groups and menu rows fit their row and show their text whole`, { skip }, async () => {
    const tab = await open(`grid.html?${query}`);
    await tab.waitForFunction(() => document.documentElement.hasAttribute('data-fs-mode'));
    await focusHeader(tab, 'Name');
    await tab.keyboard.press('Alt+ArrowDown');
    const out = await tab.evaluate(() => {
      const rh = document.querySelector('.fs-grid-body [role=row]').getBoundingClientRect().height;
      const tall = [...document.querySelectorAll('.fs-grid-ffield')].filter((f) => f.getBoundingClientRect().height > rh - 4).length;
      const cut = [...document.querySelectorAll('.fs-grid-ffield input, .fs-grid-ffield select, .fs-grid-pop .fs-item, .fs-grid-ffield.fs-select > span')].filter((e) => e.scrollHeight > e.clientHeight + 1 || (e.matches('.fs-item') && e.scrollWidth > e.clientWidth)).length;
      return { rh, tall, cut };
    });
    assert.equal(out.tall, 0, `filter groups fit inside a ${out.rh}px row`);
    assert.equal(out.cut, 0, 'no filter control or menu row clips its text');
    await tab.done();
  });
}

test('pivot panel: ghost icon toolbars, field chips, and a settings popover of menu rows', { skip }, async () => {
  const tab = await open('grid-pivot-panel.html');
  const out = await tab.evaluate(() => {
    const b = document.querySelector('.fs-pivot-panel [role=toolbar] > button');
    const chip = getComputedStyle(document.querySelector('.fs-pivot-panel [role=option]'));
    return { button: [b.className, b.dataset.variant, b.dataset.size], chip: [chip.borderTopStyle, chip.borderTopLeftRadius !== '0px', chip.boxShadow !== 'none'], grip: document.querySelector('.fs-pivot-grip > svg')?.dataset.fsIcon };
  });
  assert.deepEqual(out.button, ['fs-btn', 'ghost', 'xs']);
  assert.deepEqual(out.chip, ['solid', true, true], 'an item is a raised chip');
  assert.equal(out.grip, 'grip-vertical');
  await tab.locator('.fs-pivot-zone[data-zone=columns] [data-icon=settings]').click();
  const pop = await tab.evaluate(() => {
    const d = document.querySelector('.fs-pivot-panel [role=dialog]:popover-open');
    return { classes: d.className, rows: [...d.querySelectorAll(':scope > button')].map((b) => b.className), field: d.querySelector('.fs-pivot-choice > .fs-field > select') !== null };
  });
  assert.match(pop.classes, /\bfs-pop\b/);
  assert.ok(pop.rows.length && pop.rows.every((c) => c === 'fs-item'), 'actions are menu rows');
  assert.equal(pop.field, true, 'a choice is a select in a field');
  await tab.done();
});
