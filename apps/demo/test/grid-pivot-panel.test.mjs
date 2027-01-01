// The pivot settings panel on grid-pivot-panel.html:
// the pivot pages' tasks with a panel beside the grid. The APG
// rearrangeable listbox keys place, order, and remove fields with the announcements and focus of 5.12; a pointer drag
// adds, moves, and removes with a drop line, refuses a field already on an axis, and cancels on Escape; touch drags from
// the grip only; the settings dialog sets a date unit, an aggregate, and the date filter of a column-axis or off-axis
// date field; a calendar without quarters offers no quarter. The page shows the pivot the panel gives with one grid,
// axe finds nothing serious or critical, and the pivot page without the panel loads none of the panel's code.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-pivot-panel.html' : `grid-pivot-panel-${fw}.html`);
const START = { rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }] };

let dist, server, browser, base, axe;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

/**
 * Polls `fn` in the page. Not `waitForFunction`: after Playwright's own page script runs, Chrome sends a touch's first
 * touchmove as cancelable whatever listeners the page has, so a touch test could not see what the page's own
 * listeners do.
 */
async function until(tab, fn) {
  while (!(await tab.evaluate(fn))) await new Promise((r) => setTimeout(r, 10));
}

async function open(page, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul', ...contextOptions });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await until(tab, () => window.grid && window.demo && document.querySelector('.fs-pivot-panel [role=option]') && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const live = (tab) => tab.textContent('.fs-pivot-live');
const current = (tab) => tab.evaluate(() => window.demo.current());
/** Where focus is: an area's listbox and the text of its active item, or a button and its text. */
const focused = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    if (a?.getAttribute('role') === 'listbox') return `${a.dataset.zone}: ${a.querySelector('[aria-selected=true]')?.textContent ?? ''}`;
    // A toolbar button shows an icon; its name is the aria-label.
    return `${a?.tagName.toLowerCase()} ${a?.textContent || a?.getAttribute('aria-label')}`;
  });
const items = (tab, zone) => tab.$$eval(`.fs-pivot-panel [role=listbox][data-zone=${zone}] [role=option]`, (os) => os.map((o) => o.textContent));
/** The grid's header band texts: one per column line, as the grid shows them. */
const bands = (tab) => tab.$$eval('.fs-grid .fs-grid-band', (bs) => bs.map((b) => b.textContent));
const dialog = (tab) =>
  tab.evaluate(() => {
    const d = document.querySelector('.fs-pivot-panel [role=dialog]:popover-open');
    if (!d) return null;
    return {
      name: d.getAttribute('aria-label'),
      controls: [...d.querySelectorAll('button:not([hidden]), select, input')].map((c) =>
        c.tagName === 'BUTTON' ? `${c.textContent || c.getAttribute('aria-label')}${c.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : ''}` : c.tagName === 'SELECT' ? `${c.closest('label').firstChild.textContent}: ${[...c.options].map((o) => `${o.value}${o.selected ? '*' : ''}${o.disabled ? '-' : ''}`).join(' ')}` : c.getAttribute('aria-label'),
      ),
    };
  });
async function axeClean(tab, why) {
  await tab.addScriptTag({ content: axe });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
  assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], `axe serious or critical, ${why}`);
}
const focusArea = (tab, zone) => tab.focus(`.fs-pivot-panel [role=listbox][data-zone=${zone}]`);
const center = async (tab, selector) => {
  const b = await tab.locator(selector).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const option = (zone, text) => `.fs-pivot-panel [role=listbox][data-zone=${zone}] [role=option]:has(> span:text-is("${text}"))`;
/** Drags with the mouse from the center of `from` to `to` (a point) in steps, calling `during` before the release. */
async function mouseDrag(tab, from, to, during = async () => {}) {
  const a = await center(tab, from);
  await tab.mouse.move(a.x, a.y);
  await tab.mouse.down();
  for (let k = 1; k <= 8; k++) await tab.mouse.move(a.x + ((to.x - a.x) * k) / 8, a.y + ((to.y - a.y) * k) / 8);
  await during();
  await tab.mouse.up();
}
/** A point in the upper part of an item: dropping there lands before it. */
const above = async (tab, selector) => {
  const b = await tab.locator(selector).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + 3 };
};
const areaEnd = async (tab, zone) => {
  const b = await tab.locator(`.fs-pivot-panel [role=listbox][data-zone=${zone}]`).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height - 6 };
};

test('APG rearrangeable listbox keys: move between items, place, order, and remove fields, with 5.12 focus and announcements', { skip }, async () => {
  const tab = await open(pageOf('vanilla'));
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'fields: Owner', 'the Fields listbox is the first tab stop, its first item active');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focused(tab), 'fields: Status');
  await tab.keyboard.press('End');
  assert.equal(await focused(tab), 'fields: Cost');
  await tab.keyboard.press('Home');
  assert.equal(await focused(tab), 'fields: Owner');
  await tab.keyboard.press('d');
  assert.equal(await focused(tab), 'fields: Due', 'a letter moves to the next item starting with it');
  assert.equal(
    await tab.$eval('.fs-pivot-panel [role=listbox][data-zone=fields]', (l) => document.getElementById(l.getAttribute('aria-activedescendant'))?.getAttribute('aria-selected')),
    'true',
    'the active descendant is the selected option',
  );

  const stops = [];
  for (let k = 0; k < 8; k++) {
    stops.push(await focused(tab));
    await tab.keyboard.press('Tab');
  }
  assert.deepEqual(stops, ['fields: Due', 'button Settings', 'rows: Owner', 'button Move up', 'columns: Due by Month', 'button Move up', 'values: Cost Sum', 'button Move up'], 'each area is a listbox and a toolbar tab stop');
  for (let k = 0; k < 8; k++) await tab.keyboard.press('Shift+Tab');
  assert.equal(await focused(tab), 'fields: Due');

  await tab.keyboard.press('ArrowUp');
  assert.equal(await focused(tab), 'fields: Status');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await dialog(tab), { name: 'Status settings', controls: ['Add to Rows', 'Add to Columns', 'Add to Values'] });
  assert.equal(await focused(tab), 'button Add to Rows', 'the dialog opens on its first control');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await current(tab)).rows, ['owner', 'status']);
  assert.equal(await live(tab), 'Status added to Rows, 2 of 2.');
  assert.equal(await focused(tab), 'fields: Status', 'after an add, focus stays on the field');
  assert.equal(await dialog(tab), null);

  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await dialog(tab)).controls, ['Add to Rows (disabled)', 'Add to Columns (disabled)', 'Add to Values'], 'a field on an axis goes on no axis again');
  await tab.keyboard.press('Escape');
  assert.equal(await dialog(tab), null);
  assert.equal(await focused(tab), 'fields: Owner', 'Escape closes the dialog and focus goes back to the item');
  const before = await current(tab);
  await tab.keyboard.press('Delete');
  assert.deepEqual(await current(tab), before, 'Delete does nothing in Fields');

  await focusArea(tab, 'rows');
  assert.equal(await focused(tab), 'rows: Status', 'an added item is the active one of its area');
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await current(tab)).rows, ['status', 'owner']);
  assert.equal(await live(tab), 'Owner moved down, 2 of 2.');
  assert.equal(await focused(tab), 'rows: Owner', 'focus follows the moved item');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await current(tab)).rows, ['status', 'owner'], 'the last item moves no further down');
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual((await current(tab)).rows, ['owner', 'status']);
  assert.equal(await live(tab), 'Owner moved up, 1 of 2.');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Delete');
  assert.deepEqual((await current(tab)).rows, ['owner']);
  assert.equal(await live(tab), 'Status removed from Rows.');
  assert.equal(await focused(tab), 'rows: Owner', 'after removing the last item, focus goes to the one before');

  await focusArea(tab, 'columns');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await dialog(tab), {
    name: 'Due settings',
    controls: ['Move to Rows', 'Remove', 'Group by: day week month* quarter year', 'Due from', 'Due to'],
  });
  await tab.selectOption('.fs-pivot-panel [role=dialog] select', 'quarter');
  assert.equal(await live(tab), 'Due grouped by Quarter.');
  assert.deepEqual((await current(tab)).columns, [{ column: 'due', unit: 'quarter' }]);
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-grid .fs-grid-band')].some((b) => b.textContent === 'Q1 2025'));
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'columns: Due by Quarter');

  await focusArea(tab, 'values');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await dialog(tab)).controls, ['Remove', 'Summarize by: sum* avg min max count- countUnique', 'Show as: value* percent-of-total percent-of-row percent-of-column running-total-down running-total-across'], 'an aggregate already in Values is disabled');
  await tab.selectOption('.fs-pivot-panel [role=dialog] select', 'avg');
  assert.equal(await live(tab), 'Cost summarized by Average.');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await items(tab, 'values'), ['Cost Average', 'Cost Count']);

  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'button Move up');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-disabled')), 'true', 'Move up does not apply to the first item');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await focused(tab), 'button Move down');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await items(tab, 'values'), ['Cost Count', 'Cost Average']);
  assert.equal(await live(tab), 'Cost moved down, 2 of 2.');
  assert.equal(await focused(tab), 'button Move down', 'a toolbar button keeps focus');
  await tab.keyboard.press('End');
  assert.equal(await focused(tab), 'button Remove');
  await tab.keyboard.press('Home');
  assert.equal(await focused(tab), 'button Move up');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await focused(tab), 'button Remove', 'the arrows wrap around the toolbar');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await items(tab, 'values'), ['Cost Count']);
  assert.equal(await live(tab), 'Cost removed from Values.');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await items(tab, 'values'), []);
  assert.equal(await tab.getAttribute('.fs-pivot-panel [role=listbox][data-zone=values]', 'aria-activedescendant'), '', 'an empty area has no active item');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-disabled')), 'true', 'Remove keeps focus, now with nothing to remove');
  await axeClean(tab, 'with an empty area');
  await tab.done();
});

test('the settings dialog sets the date filter of a date field on any axis or off them, keeping the grid pins', { skip }, async () => {
  const tab = await open(pageOf('vanilla'));
  await tab.evaluate(() => window.grid.pinColumn('[]0', 'end'));
  await focusArea(tab, 'columns');
  await tab.keyboard.press('Enter');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due from"]', '2025-03-01');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due to"]', '2025-05-31');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().filters), { due: { kind: 'date', from: '2025-03-01', to: '2025-05-31' } });
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().columns.find((c) => c.id === '[]0')?.pin), 'end', 'a panel filter keeps the pin the grid had');
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-grid .fs-grid-band')].some((b) => b.textContent === 'Mar 2025'));
  assert.deepEqual(
    (await bands(tab)).filter((b) => /20\d\d/.test(b)),
    ['Mar 2025', 'Apr 2025', 'May 2025'],
    'the filter days give the month cells, empty and unreadable dates filtered out',
  );
  await tab.keyboard.press('Escape');

  await tab.keyboard.press('Enter');
  await tab.click('.fs-pivot-panel [role=dialog] button:text-is("Move to Rows")');
  assert.deepEqual(await current(tab), { ...START, rows: ['owner', { column: 'due', unit: 'month' }], columns: [] });
  assert.equal(await live(tab), 'Due moved to Rows, 2 of 2.');
  assert.equal(await focused(tab), 'rows: Due by Month', 'a move between axes takes focus with the item');
  await tab.keyboard.press('Enter');
  assert.deepEqual(
    (await dialog(tab)).controls,
    ['Move to Columns', 'Remove', 'Group by: day week month* quarter year', 'Due from', 'Due to', 'Clear Due filter'],
    'a row-axis date field keeps its filter input: the page has no header filter row',
  );
  assert.equal(await tab.inputValue('.fs-pivot-panel [role=dialog] input[aria-label="Due to"]'), '2025-05-31');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Delete');
  await focusArea(tab, 'fields');
  await tab.keyboard.press('d');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await dialog(tab)).controls, ['Add to Rows', 'Add to Columns', 'Add to Values', 'Due from', 'Due to', 'Clear Due filter'], 'an off-axis date field takes its filter in Fields');
  assert.equal(await tab.inputValue('.fs-pivot-panel [role=dialog] input[aria-label="Due from"]'), '2025-03-01', 'the dialog shows the filter the grid holds');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due from"]', '');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due to"]', '');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().filters), {}, 'clearing both ends drops the filter');
  await tab.done();
});

test('pointer drag: Fields to an area adds at the drop line, an axis item moves or leaves, a refused drop shows no line, Escape cancels', { skip }, async () => {
  const tab = await open(pageOf('vanilla'));
  let line = null;
  await mouseDrag(tab, option('fields', 'Status'), await above(tab, option('columns', 'Due by Month')), async () => {
    line = await tab.evaluate(() => ({ drop: [...document.querySelectorAll('.fs-pivot-panel [data-drop]')].map((e) => `${e.textContent}:${e.dataset.drop}`), ghost: document.querySelector('.fs-pivot-ghost')?.textContent }));
  });
  assert.deepEqual(line, { drop: ['Due by Month:before'], ghost: 'Status' }, 'a line before the item it lands before, and a ghost of the dragged item');
  assert.deepEqual((await current(tab)).columns, ['status', { column: 'due', unit: 'month' }]);
  assert.equal(await live(tab), 'Status added to Columns, 1 of 2.');
  assert.equal(await tab.locator('.fs-pivot-ghost, .fs-pivot-panel [data-drop]').count(), 0, 'the ghost and the line go on drop');
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-grid .fs-grid-band')].some((b) => b.textContent === 'Doing'));

  await mouseDrag(tab, option('columns', 'Due by Month'), await areaEnd(tab, 'rows'));
  assert.deepEqual((await current(tab)).rows, ['owner', { column: 'due', unit: 'month' }], 'a level moved to Rows keeps its unit');
  assert.equal(await live(tab), 'Due moved to Rows, 2 of 2.');

  await mouseDrag(tab, option('rows', 'Owner'), await areaEnd(tab, 'fields'));
  assert.deepEqual((await current(tab)).rows, [{ column: 'due', unit: 'month' }]);
  assert.equal(await live(tab), 'Owner removed from Rows.');

  const before = await current(tab);
  await mouseDrag(tab, option('fields', 'Due'), await areaEnd(tab, 'columns'), async () => {
    line = { drop: await tab.locator('.fs-pivot-panel [data-drop]').count(), ghost: await tab.locator('.fs-pivot-ghost').count() };
  });
  assert.deepEqual(line, { drop: 0, ghost: 1 }, 'the drag runs, with no line for a field already on an axis');
  assert.deepEqual(await current(tab), before, 'the refused drop changes nothing');

  await mouseDrag(tab, option('fields', 'Cost'), await areaEnd(tab, 'rows'), async () => {
    assert.equal(await tab.locator('.fs-pivot-panel [data-drop]').count(), 1);
    await tab.keyboard.press('Escape');
    line = await tab.locator('.fs-pivot-ghost, .fs-pivot-panel [data-drop]').count();
  });
  assert.equal(line, 0, 'Escape takes the ghost and the line away');
  assert.deepEqual(await current(tab), before, 'a cancelled drag changes nothing');
  await tab.done();
});

test('touch: an item grip takes the touch for a drag, and the item text leaves it to scrolling', { skip }, async () => {
  const tab = await open(pageOf('vanilla'), { hasTouch: true });
  assert.equal(await tab.$eval(`${option('fields', 'Status')} .fs-pivot-grip`, (g) => getComputedStyle(g).touchAction), 'none');
  assert.equal(await tab.$eval(option('fields', 'Status'), (o) => getComputedStyle(o).touchAction), 'auto');
  await tab.done();
});

test('touch: a drag from an item grip moves it, a swipe on the item text does not and its first move does not wait for the page', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open(pageOf('vanilla'), { hasTouch: true });
  await tab.evaluate(() => addEventListener('touchmove', (e) => (window.firstMoveCancelable ??= e.cancelable), { capture: true, passive: true }));
  const cdp = await tab.context().newCDPSession(tab);
  const swipe = async (from, to) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  // Measured with evaluate: a locator, like waitForFunction, runs Playwright's page script first.
  const [status, target] = await tab.evaluate(() => {
    const item = [...document.querySelectorAll('.fs-pivot-panel [role=listbox][data-zone=fields] [role=option]')].find((o) => [...o.children].some((c) => c.matches('span') && c.textContent === 'Status')).getBoundingClientRect();
    const rows = document.querySelector('.fs-pivot-panel [role=listbox][data-zone=rows]').getBoundingClientRect();
    return [{ x: item.right - 10, y: item.top + item.height / 2 }, { x: rows.left + rows.width / 2, y: rows.bottom - 6 }];
  });
  await swipe(status, target);
  assert.deepEqual(await current(tab), START, 'a swipe on the item text starts no drag');
  // A non-passive touchmove listener under the swipe would make Chrome hold its first move, and the scroll, for the page.
  assert.equal(await tab.evaluate(() => window.firstMoveCancelable), false, 'the swipe on the item text is not held for the page');
  await swipe(await center(tab, `${option('fields', 'Status')} .fs-pivot-grip`), target);
  assert.deepEqual((await current(tab)).rows, ['owner', 'status']);
  await tab.done();
});

test('a mouse released outside the panel ends the drag: hovering back shows no ghost, and a toolbar click moves nothing', { skip }, async () => {
  const tab = await open(pageOf('vanilla'));
  const from = await center(tab, option('fields', 'Status'));
  const panel = await tab.locator('.fs-pivot-panel').boundingBox();
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  // A flick: the first move after the press already lands on the grid, outside the panel.
  await tab.mouse.move(panel.x + panel.width + 40, from.y);
  await tab.mouse.move(panel.x + panel.width + 60, from.y);
  await tab.mouse.up();
  await tab.mouse.move(from.x, from.y + 60);
  assert.equal(await tab.locator('.fs-pivot-ghost, .fs-pivot-panel [data-drop]').count(), 0, 'no ghost once the button is up');
  await tab.click('.fs-pivot-panel [role=toolbar][aria-label="Rows actions"] button[aria-label="Settings"]');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'button Settings', 'a dialog opened from the toolbar gives focus back to its button');
  assert.deepEqual(await current(tab), START);
  await tab.done();
});

test('right to left: the toolbar arrows move the way they point', { skip }, async () => {
  const tab = await open(`${pageOf('vanilla')}?rtl`);
  await focusArea(tab, 'values');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'button Move up');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await focused(tab), 'button Move down', 'ArrowLeft goes to the next button, on its left');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await focused(tab), 'button Move up');
  await axeClean(tab, 'right to left');
  await tab.done();
});

test('a calendar without quarters offers no quarter unit', { skip }, async () => {
  const tab = await open(`${pageOf('vanilla')}?calendarSystem=hebrew`);
  await focusArea(tab, 'columns');
  await tab.keyboard.press('Enter');
  assert.equal((await dialog(tab)).controls[2], 'Group by: day week month* year');
  await tab.done();
});

for (const fw of FRAMEWORKS) {
  test(`${fw}: the panel gives the grid each pivot and filter, with one grid, and axe finds nothing serious`, { skip }, async () => {
    const tab = await open(pageOf(fw));
    assert.deepEqual(await current(tab), START);
    await axeClean(tab, 'on load');
    await focusArea(tab, 'fields');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await axeClean(tab, 'with the settings dialog open');
    await tab.click('.fs-pivot-panel [role=dialog] button:text-is("Add to Columns")');
    await tab.waitForFunction(() => window.demo.current().columns.length === 2);
    assert.deepEqual((await current(tab)).columns, [{ column: 'due', unit: 'month' }, 'status']);
    await tab.waitForFunction(() => [...document.querySelectorAll('.fs-grid .fs-grid-band')].some((b) => b.textContent === 'Doing'));
    assert.equal(await focused(tab), 'fields: Status', 'focus stays in the panel while the grid shows the new pivot');
    await focusArea(tab, 'columns');
    await tab.keyboard.press('Home');
    await tab.keyboard.press('Enter');
    await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due from"]', '2026-01-01');
    await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due to"]', '2026-01-31');
    await tab.waitForFunction(() => window.grid?.getColumnState().filters.due?.to === '2026-01-31');
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => {
      const shown = [...document.querySelectorAll('.fs-grid .fs-grid-band')].map((b) => b.textContent);
      return shown.includes('Jan 2026') && !shown.includes('Feb 2026');
    });
    assert.deepEqual((await bands(tab)).filter((b) => /20\d\d/.test(b)), ['Jan 2026'], 'the filter reaches the grid');
    await tab.keyboard.press('Alt+ArrowDown');
    await tab.waitForFunction(() => window.demo.current().columns[0] === 'status');
    assert.equal(await focused(tab), 'columns: Due by Month', 'a prop round trip keeps the panel and its focus');
    assert.equal(await tab.locator('.fs-grid').count(), 1);
    assert.equal(await tab.locator('.fs-pivot-panel').count(), 1);
    await tab.done();
  });
}

test('the pivot page without the panel loads none of its code; the panel page does', { skip }, async () => {
  /** The JS a page loads: its module entry and every chunk the entry imports, followed through static imports. */
  const loaded = (page) => {
    const seen = new Set();
    const visit = (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = readFileSync(join(dist, file), 'utf8');
      for (const m of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.js)["']/g)) visit(join(file, '..', m[1]));
    };
    for (const m of readFileSync(join(dist, page), 'utf8').matchAll(/<script[^>]*type="module"[^>]*src="\/([^"]+)"/g)) visit(m[1]);
    return [...seen].map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
  };
  assert.equal(loaded('grid-pivot.html').includes('fs-pivot-panel'), false, 'no panel code on the pivot page');
  assert.equal(loaded('grid-pivot.html').includes('fs-grid-band'), true, 'the check sees the grid code');
  assert.equal(loaded(pageOf('vanilla')).includes('fs-pivot-panel'), true, 'the panel page holds it');
});
