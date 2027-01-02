// The column panel on grid-column-panel.html and its wrapper pages: a list of the columns beside a grid, one column state
// for both. Keys and pointer order, pin, show, and hide; the grid and the panel stay in step both ways; the last column
// stays; a saved state comes back and Reset goes to it; what changed is announced and the focus stays on the row; the
// same in a right-to-left page; axe finds nothing serious or critical. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base, axe;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '', fw = '', options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...options });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/grid-column-panel${fw && `-${fw}`}.html${query}`);
  await tab.waitForFunction(() => window.grid && window.demo && document.querySelector('.fs-column-row') && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

/** The rows of the panel: id, `-` before one that is hidden, and the text beside it. */
const rows = (tab) => tab.$$eval('.fs-column-row', (els) => els.map((e) => `${e.querySelector('input').checked ? '' : '-'}${e.dataset.col}${e.querySelector('.fs-column-note').textContent && ` (${e.querySelector('.fs-column-note').textContent})`}`));
/** The grid's state in the same words, and the headers it draws. */
const state = (tab) => tab.evaluate(() => window.grid.getColumnState().columns.map((c) => `${c.hidden ? '-' : ''}${c.id}${c.pin ? ` ${c.pin}` : ''}`));
const live = (tab) => tab.textContent('.fs-column-live');
const row = (id) => `.fs-column-row[data-col="${id}"]`;
const box = (id) => `${row(id)} input`;
const on = (tab, id) => tab.$eval(box(id), (e) => e === document.activeElement);
const button = (tab, name) => tab.locator('.fs-column-panel').getByRole('button', { name, exact: true });
async function drag(tab, id, target, after) {
  const from = await tab.locator(`${row(id)} .fs-column-grip`).boundingBox();
  const to = await tab.locator(row(target)).boundingBox();
  await tab.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(to.x + 60, to.y + to.height * (after ? 0.8 : 0.2), { steps: 6 });
}
const FIRST = ['id', 'customer', 'city', 'day (Dates)', 'due (Dates)', 'amount', 'note'];

test('keys alone find, hide, order, and pin, each change is announced, and the focus stays on the row', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await rows(tab), FIRST);
  const before = await tab.evaluate(() => window.grid.getColumnState().columns.map((c) => c.width));
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  assert.ok(await on(tab, 'id'), 'the list is one tab stop');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Space');
  assert.equal(await live(tab), 'City of the customer, as billed hidden.');
  assert.deepEqual(await state(tab), ['fs-select start', 'id', 'customer', '-city', 'day', 'due', 'amount', 'note'], 'the column the grid adds stays in front');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().columns.map((c) => c.width)), before, 'a panel that got no state leaves the widths the grid measured');
  await tab.keyboard.press('Alt+ArrowUp');
  assert.equal(await live(tab), 'City of the customer, as billed moved up, 2 of 7.');
  assert.ok(await on(tab, 'city'), 'the focus moves with the row');
  await tab.keyboard.press('Alt+ArrowUp');
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await rows(tab), ['-city', 'id', 'customer', ...FIRST.slice(3)], 'the first place is the end of the way');
  await tab.keyboard.press('End');
  assert.ok(await on(tab, 'note'));
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Move up', 'the buttons act on the row');
  assert.equal(await tab.getAttribute('.fs-column-actions', 'aria-label'), 'Place of Note');
  await button(tab, 'Pin to left').focus();
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Note pinned to the left.');
  assert.equal(await button(tab, 'Pin to left').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await state(tab), ['fs-select start', 'note start', '-city', 'id', 'customer', 'day', 'due', 'amount']);
  assert.equal(await tab.getAttribute('.fs-column-actions', 'aria-label'), 'Place of Note', 'the row stays the chosen one');
  assert.equal(await tab.$eval(box('note'), (e) => document.getElementById(e.getAttribute('aria-describedby')).textContent), 'Pinned left');
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Note unpinned.');
  await tab.done();
});

test('the grid and the panel follow each other, and a state of the app shows in both', { skip }, async () => {
  const tab = await open();
  // The grid's own keys: move and pin from its column menu.
  await tab.evaluate(() => window.grid.pinColumn('amount', 'start'));
  assert.deepEqual(await rows(tab), ['amount (Pinned left)', ...FIRST.filter((c) => c !== 'amount')]);
  await tab.locator('.fs-grid-head').getByRole('button', { name: /Customer/ }).first().click();
  await tab.getByRole('menuitem', { name: 'Hide column' }).click();
  assert.equal((await rows(tab))[2], '-customer');
  await tab.check(box('customer'));
  assert.ok((await state(tab)).includes('customer'));
  assert.ok(await tab.locator('.fs-grid-head').getByText('Customer', { exact: true }).isVisible());
  await tab.evaluate(() => window.demo.set({ ...window.grid.getColumnState(), sort: [{ col: 'id', dir: 'desc' }], columns: window.grid.getColumnState().columns.map((c) => ({ ...c, hidden: c.id === 'note' })) }));
  assert.equal((await rows(tab)).at(-1), '-note');
  await button(tab, 'Show all').click();
  assert.equal(await live(tab), 'All columns shown.');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().sort), [{ col: 'id', dir: 'desc' }], 'the rest of the state passes through');
  assert.equal(await button(tab, 'Show all').getAttribute('aria-disabled'), 'true');
  await tab.done();
});

test('the last column stays, though the checkboxes of the grid show', { skip }, async () => {
  const tab = await open();
  for (const id of ['id', 'customer', 'city', 'day', 'due', 'amount']) await tab.uncheck(box(id));
  await tab.click(box('note'));
  assert.ok(await tab.isChecked(box('note')));
  assert.equal(await live(tab), 'Note stays: one column has to show.');
  assert.ok((await state(tab)).includes('note'));
  await tab.done();
});

test('a drag from the grip orders, Escape and another side change nothing, and a press on the name checks', { skip }, async () => {
  const tab = await open();
  await drag(tab, 'note', 'customer', false);
  assert.equal(await tab.getAttribute(row('customer'), 'data-drop'), 'before');
  await tab.mouse.up();
  assert.deepEqual(await rows(tab), ['id', 'note', 'customer', ...FIRST.slice(2, 6)]);
  assert.equal(await live(tab), 'Note moved up, 2 of 7.');
  assert.ok(await on(tab, 'note'));
  assert.ok(await tab.isChecked(box('note')), 'a drag checks nothing');
  const was = await rows(tab);
  await drag(tab, 'note', 'amount', true);
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual(await rows(tab), was);
  await tab.evaluate(() => window.grid.pinColumn('id', 'start'));
  await drag(tab, 'note', 'id', false);
  assert.equal(await tab.locator('.fs-column-row[data-drop]').count(), 0, 'a pinned column is no place for another');
  await tab.mouse.up();
  assert.equal((await rows(tab))[1], 'note');
  await tab.click(`${row('note')} label span`);
  assert.equal(await tab.isChecked(box('note')), false);
  await tab.done();
});

test('a finger drags by the grip', { skip: skip || process.env.FLOWACT_BROWSER === 'firefox' }, async () => {
  const tab = await open('', '', { hasTouch: true });
  const fire = (type, sel, y) =>
    tab.$eval(sel, (e, [type, y]) => {
      const r = e.getBoundingClientRect();
      const target = type === 'pointerdown' ? e : document.querySelector('.fs-column-list');
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: 'touch', buttons: type === 'pointerup' ? 0 : 1, clientX: r.left + 10, clientY: r.top + r.height * y }));
    }, [type, y]);
  // A made-up pointer has no capture to take.
  await tab.evaluate(() => (Element.prototype.setPointerCapture = () => {}));
  await fire('pointerdown', `${row('id')} .fs-column-grip`, 0.5);
  await fire('pointermove', row('customer'), 0.8);
  await fire('pointerup', row('customer'), 0.8);
  assert.deepEqual((await rows(tab)).slice(0, 2), ['customer', 'id']);
  assert.equal(await tab.$eval('.fs-column-grip', (e) => getComputedStyle(e).touchAction), 'none');
  await tab.done();
});

test('a collapsed band goes as one, as in the grid', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.demo.set({ ...window.grid.getColumnState(), collapsedBands: [['Dates']] }));
  await tab.focus(box('amount'));
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await rows(tab), ['id', 'customer', 'city', 'amount', 'day (Dates)', 'due (Dates)', 'note'], 'past both columns of the band');
  await tab.focus(box('day'));
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await rows(tab), ['id', 'customer', 'city', 'day (Dates)', 'due (Dates)', 'amount', 'note'], 'the band comes along');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().collapsedBands), [['Dates']]);
  await tab.done();
});

test('the search finds by header and by band, says how many, and a move goes past the rows it shows', { skip }, async () => {
  const tab = await open();
  await tab.fill('.fs-column-panel input[type=search]', 'dates');
  assert.deepEqual(await rows(tab), ['day (Dates)', 'due (Dates)']);
  assert.equal(await live(tab), '2 columns found');
  await tab.focus(box('due'));
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await rows(tab), ['due (Dates)', 'day (Dates)']);
  await tab.fill('.fs-column-panel input[type=search]', 'zzz');
  assert.equal(await tab.textContent('.fs-column-list'), 'No column found');
  assert.equal(await button(tab, 'Move up').getAttribute('aria-disabled'), 'true');
  await tab.fill('.fs-column-panel input[type=search]', '');
  assert.deepEqual(await rows(tab), ['id', 'customer', 'city', 'due (Dates)', 'day (Dates)', 'amount', 'note']);
  await tab.done();
});

test('a saved state comes back, JSON and all, and Reset goes to it', { skip }, async () => {
  const tab = await open('?saved');
  const first = ['id (Pinned left)', 'amount', 'customer', '-city', 'day (Dates)', 'due (Dates)', '-note'];
  assert.deepEqual(await rows(tab), first);
  await tab.check(box('note'));
  await tab.focus(box('amount'));
  await tab.keyboard.press('Alt+ArrowDown');
  await button(tab, 'Pin to right').click();
  const changed = await rows(tab);
  const json = await tab.evaluate(() => JSON.stringify(window.grid.getColumnState()));
  assert.deepEqual([...new Set(JSON.parse(json).columns.flatMap(Object.keys))].sort(), ['hidden', 'id', 'pin', 'width'], 'nothing new in the shape');
  await button(tab, 'Reset').click();
  assert.equal(await live(tab), 'Columns reset.');
  assert.deepEqual(await rows(tab), first);
  assert.equal((await state(tab))[0], 'fs-select start');
  await tab.evaluate((json) => window.demo.set(JSON.parse(json)), json);
  assert.deepEqual(await rows(tab), changed);
  await tab.done();
});

test('Reset keeps a column the user made last, and the checkboxes of the grid first', { skip }, async () => {
  const tab = await open('?saved');
  const ids = () => tab.evaluate(() => window.demo.current().columns.map((c) => c.id));
  await tab.evaluate(() => {
    const now = window.grid.getColumnState();
    window.panel.setColumnState({ ...now, columns: [...now.columns, { id: 'made' }] });
  });
  await button(tab, 'Reset').click();
  const after = await ids();
  assert.deepEqual([after[0], after.at(-1)], ['fs-select', 'made']);
  await tab.done();
});

test('right to left: the start side is on the right, in words and in place', { skip }, async () => {
  const tab = await open('?rtl');
  await tab.focus(box('amount'));
  await button(tab, 'Pin to right').click();
  assert.equal(await live(tab), 'Amount pinned to the right.');
  assert.equal((await state(tab))[1], 'amount start');
  assert.equal((await rows(tab))[0], 'amount (Pinned right)');
  const [left, right] = [await button(tab, 'Pin to left').boundingBox(), await button(tab, 'Pin to right').boundingBox()];
  assert.ok(left.x < right.x || left.y !== right.y, 'the button of a side is on that side');
  await drag(tab, 'note', 'id', false);
  await tab.mouse.up();
  assert.equal((await rows(tab))[1], 'note');
  await tab.done();
});

test('axe finds nothing serious or critical, and a narrow panel does not scroll sideways', { skip }, async () => {
  for (const query of ['', '?rtl', '?saved&theme=graphite&mode=dark']) {
    const tab = await open(query);
    await tab.focus(box('amount'));
    await tab.addScriptTag({ content: axe });
    const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
    assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], query);
    await tab.$eval('#panel', (e) => (e.style.flex = '0 0 220px'));
    assert.equal(await tab.$eval('#panel', (e) => e.scrollWidth - e.clientWidth), 0);
    await tab.done();
  }
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the same state for the panel and the grid, without a new panel, and every option arrives`, { skip }, async () => {
    const tab = await open('?saved&messages=custom', fw);
    await tab.$eval('.fs-column-panel', (e) => (e.dataset.same = ''));
    assert.ok(await button(tab, 'Alle zeigen').isVisible(), 'messages');
    await tab.uncheck(box('customer'));
    await tab.waitForFunction(() => window.grid.getColumnState().columns.find((c) => c.id === 'customer').hidden);
    await tab.evaluate(() => window.grid.pinColumn('due', 'end'));
    await tab.waitForFunction(() => document.querySelector('.fs-column-row:last-child').dataset.col === 'due');
    await tab.focus(box('amount'));
    await tab.keyboard.press('Alt+ArrowDown');
    await tab.waitForFunction(() => window.grid.getColumnState().columns[3].id === 'amount');
    assert.ok(await on(tab, 'amount'));
    await button(tab, 'Reset').click();
    await tab.waitForFunction(() => window.grid.getColumnState().columns[2].id === 'amount');
    assert.deepEqual(await rows(tab), ['id (Pinned left)', 'amount', 'customer', '-city', 'day (Dates)', 'due (Dates)', '-note'], 'firstState');
    assert.equal(await tab.locator('.fs-column-panel[data-same]').count(), 1);
    await tab.done();
  });
