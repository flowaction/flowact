// A grid inside a shadow root, on test/grid-editor-outside-fixture?shadow: a shadow root reports its host as
// `document.activeElement`, so every check that compares that against an element of the grid answers wrong there.
// Copy, paste, the focus the grid puts back after a column change, and the column menu are what a user reaches with
// the keyboard. The clipboard here is a `DataTransfer` this file makes and reads; nothing here touches the system
// pasteboard (the suite runner still serializes the file, by the word "clipboard" in its source). The same checks run
// in plain DOM, where a browser that drops a synthetic ClipboardEvent fails too.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const COLS = ['name', 'region', 'nest', 'plain', 'note'];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-editor-outside-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForSelector('[role=gridcell]');
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const cell = (tab, row, col) => tab.locator('.fs-grid-body [role=row]').nth(row).locator('[role=gridcell]').nth(COLS.indexOf(col));

/** The innermost focused element: a grid cell as its role and its ARIA place, anything else as its text. */
const focus = (tab) =>
  tab.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const cell = el?.closest('[role=gridcell],[role=columnheader]');
    if (!cell) return el?.id || el?.textContent?.trim() || el?.tagName.toLowerCase() || 'nothing';
    return `${cell.getAttribute('role')} ${cell.getAttribute('aria-colindex')}x${cell.parentElement?.getAttribute('aria-rowindex')}`;
  });

// Firefox drops the data handed to `new ClipboardEvent`, so both events are plain ones that carry it.
/** Dispatches a copy the grid can answer and reads what it wrote. */
const copy = (tab) =>
  tab.evaluate(() => {
    const data = new DataTransfer();
    const e = Object.defineProperty(new Event('copy', { bubbles: true, cancelable: true }), 'clipboardData', { value: data });
    document.dispatchEvent(e);
    return { text: data.getData('text/plain'), html: data.getData('text/html'), answered: e.defaultPrevented };
  });

/** Dispatches a paste of `text`. */
const paste = (tab, text) =>
  tab.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    const e = Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data });
    document.dispatchEvent(e);
    return e.defaultPrevented;
  }, text);

for (const query of ['?shadow', '']) {
  const root = query ? 'a shadow root' : 'the document';

  test(`copy takes the active cell of a grid in ${root}`, { skip }, async () => {
    const tab = await open(query);
    await cell(tab, 0, 'region').click();
    assert.equal(await focus(tab), 'gridcell 2x2', 'the click focused the cell');

    assert.deepEqual(await copy(tab), { text: 'EU', html: '<table><tr><td>EU</td></tr></table>', answered: true });
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`paste writes into the active cell of a grid in ${root}`, { skip }, async () => {
    const tab = await open(query);
    const before = await tab.evaluate(() => window.store.version);
    await cell(tab, 0, 'note').click();

    assert.equal(await paste(tab, 'Z'), true, 'the grid answered the paste');
    assert.equal(await tab.evaluate(() => window.store.get(1).note), 'Z');
    assert.equal((await tab.evaluate(() => window.store.version)) - before, 1, 'one transaction');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`a column change puts focus back on the active cell of a grid in ${root}`, { skip }, async () => {
    const tab = await open(query);
    await cell(tab, 0, 'note').click();
    assert.equal(await focus(tab), 'gridcell 5x2');

    // Pinning builds every cell anew, so the element that had focus is gone and the grid focuses the new one.
    await tab.evaluate(() => window.grid.pinColumn('name', 'start'));
    assert.equal(await focus(tab), 'gridcell 5x2', 'focus followed the active cell through the rebuild');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`the column menu of a grid in ${root} roves with the arrows and gives the header its focus back`, { skip }, async () => {
    const tab = await open(query);
    await cell(tab, 0, 'region').click();
    await tab.keyboard.press('ArrowUp');
    assert.equal(await focus(tab), 'columnheader 2x1', 'ArrowUp from the first row reached the header');

    await tab.keyboard.press('Alt+ArrowDown');
    const first = await focus(tab);
    assert.doesNotMatch(first, /header/, 'the menu opened with focus on its first item');
    await tab.keyboard.press('ArrowDown');
    assert.notEqual(await focus(tab), first, 'ArrowDown moved to the next item');

    await tab.keyboard.press('Escape');
    assert.equal(await focus(tab), 'columnheader 2x1', 'closing the menu put focus back on the header cell');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}
