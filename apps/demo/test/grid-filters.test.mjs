// The header filters beyond contains and two bounds, on grid-filters-fixture: the list of a set column with its search,
// its checkbox over what the search shows and only the rows in sight drawn; the operators of a text, a number and a
// date column; ranges that move with the day, across a midnight and out of a saved state; and a filter panel that holds
// its changes until Apply. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('grid-filters-fixture'));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** The fixture page on Wednesday, 2026-07-01 at noon UTC, or at `now`. */
async function open(query = '', now = '2026-07-01T12:00:00Z') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'America/New_York' });
  context.setDefaultTimeout(8000);
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.clock.install({ time: new Date(now) });
  await tab.goto(`${base}/index.html${query}`);
  await tab.waitForFunction(() => window.grid && window.panel && document.querySelector('.fs-grid [role=gridcell]'));
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}
const rows = (tab) => tab.evaluate(() => window.rows());
const filters = (tab) => tab.evaluate(() => window.grid.getColumnState().filters);
const live = (tab) => tab.textContent('.fs-grid-live');
const focused = (tab) => tab.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.closest('label')?.textContent ?? document.activeElement?.textContent);
/** The list: its select-all label with the checkbox's state, then the drawn values, ticked ones starred. */
const list = (tab) =>
  tab.evaluate(() => {
    const mark = (l) => `${l.textContent}${l.querySelector('input').indeterminate ? '~' : l.querySelector('input').checked ? '*' : ''}`;
    const all = document.querySelector('.fs-grid-values > label');
    return [all.hidden ? '-' : mark(all), ...[...document.querySelectorAll('.fs-grid-values [role=listitem]:not([hidden]) label')].map(mark)];
  });
const openList = async (tab) => {
  await tab.click('.fs-grid [aria-label^="City filter"]');
  await tab.waitForSelector('.fs-grid-values [role=list]');
};
/** Opens the column menu of `header` and presses its item for the operators. */
const choose = async (tab, header) => {
  await tab.evaluate((h) => window.grid.focusCell(-2, ['Name', 'City', 'Cost', 'Due'].indexOf(h)), header);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.getByRole('menuitem', { name: 'Filter by condition' }).click();
};

test('the list searches, and its first checkbox ticks what the search shows', { skip }, async () => {
  const tab = await open();
  await openList(tab);
  assert.equal(await focused(tab), 'Search City values', 'the search has focus');
  assert.deepEqual(await list(tab), ['Select all*', '(empty)*', 'Lima*', 'Osaka*', 'Oslo*', 'Paris*', 'Porto*', 'Quito*', 'Turin*'].sort((a, b) => (a.startsWith('Select') ? -1 : b.startsWith('Select') ? 1 : 0)));
  await tab.click('.fs-grid-values > label');
  assert.deepEqual(await rows(tab), [], 'nothing chosen, nothing shown');
  assert.equal((await list(tab))[0], 'Select all');

  await tab.fill('.fs-grid-values [type=text]', ' OS');
  assert.deepEqual(await list(tab), ['Select all found', 'Osaka', 'Oslo'], 'any case, and spaces around it are ignored');
  assert.match(await live(tab), /2 values found/);
  await tab.click('.fs-grid-values > label');
  assert.deepEqual(await list(tab), ['Select all found*', 'Osaka*', 'Oslo*']);
  assert.deepEqual(await rows(tab), ['Alpha', 'Charlie']);
  assert.deepEqual(await filters(tab), { city: { kind: 'set', values: ['Osaka', 'Oslo'] } }, 'the values the search hides keep their state');
  await tab.click('.fs-grid-values [role=listitem] >> nth=0');
  assert.deepEqual(await list(tab), ['Select all found~', 'Osaka', 'Oslo*'], 'some of them: neither ticked nor not');

  await tab.fill('.fs-grid-values [type=text]', 'zzz');
  assert.deepEqual(await list(tab), ['-'], 'no values, and no checkbox over none');
  assert.ok(await tab.isVisible('.fs-grid-values >> text=No values found'));
  assert.match(await live(tab), /No values found/);
  await tab.fill('.fs-grid-values [type=text]', '');
  assert.equal((await list(tab))[0], 'Select all~');
  await tab.click('.fs-grid-values > label');
  assert.deepEqual(await filters(tab), {}, 'every value chosen is no filter');
  await tab.keyboard.press('Escape');
  assert.match(await focused(tab), /^City filter: All/, 'Escape closes it and gives focus back');
  await tab.done();
});

test('a saved choice no record has now stays until it is taken out', { skip }, async () => {
  const tab = await open(`?state=${encodeURIComponent(JSON.stringify({ columns: [], sort: [], filters: { city: { kind: 'set', values: ['Oslo', 'Zagreb'] } } }))}`);
  const press = (name) => tab.locator('.fs-grid-values [role=listitem] label', { hasText: name }).click();
  await openList(tab);
  assert.deepEqual((await list(tab)).filter((l) => l.endsWith('*')), ['Oslo*', 'Zagreb*']);
  await press('Lima');
  assert.deepEqual(await filters(tab), { city: { kind: 'set', values: ['Lima', 'Oslo', 'Zagreb'] } });
  await press('Oslo');
  for (const name of ['Osaka', 'Oslo', 'Paris', 'Quito', 'Porto', 'Turin', '(empty)']) await press(name);
  assert.equal((await filters(tab)).city.values.length, 9, 'with every city of the data chosen it is still a filter');
  await press('Zagreb');
  assert.equal((await filters(tab)).city.values.includes('Zagreb'), false);
  await tab.click('.fs-grid-values > label');
  assert.deepEqual(await filters(tab), {}, 'all of them is no filter');
  await tab.done();
});

test('the list by keys: one tab stop, arrows, Home and End, and Space', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-grid [aria-label^="City filter"]');
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('.fs-grid-values [role=list]');
  const names = (await list(tab)).slice(1).map((n) => n.replace('*', ''));
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focused(tab), names[0]);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Space');
  assert.equal(await focused(tab), names[1], 'the row keeps focus when it is ticked');
  assert.ok(!(await list(tab)).includes(`${names[1]}*`));
  await tab.keyboard.press('End');
  assert.equal(await focused(tab), names.at(-1));
  await tab.keyboard.press('Home');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focused(tab), 'Search City values', 'up from the first row is the search');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Select all');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), names[0], 'then the one tab stop of the list');
  await tab.done();
});

test('10,000 values: the rows in sight are drawn, and the far ones are reached', { skip }, async () => {
  const tab = await open('?values=10000');
  await openList(tab);
  const drawn = () => tab.$$eval('.fs-grid-values [role=listitem]', (e) => e.length);
  assert.ok((await drawn()) < 60, `${await drawn()} rows drawn`);
  assert.deepEqual(await tab.$eval('.fs-grid-values [role=listitem]', (e) => [e.getAttribute('aria-posinset'), e.getAttribute('aria-setsize')]), ['1', '10000']);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('End');
  assert.equal(await focused(tab), 'City 009999');
  assert.ok((await drawn()) < 60);
  const seen = await tab.evaluate(() => {
    const [row, box] = [document.activeElement.closest('[role=listitem]'), document.querySelector('.fs-grid-values [role=list]')].map((e) => e.getBoundingClientRect());
    return row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
  });
  assert.ok(seen, 'the last row is in sight');
  await tab.fill('.fs-grid-values [type=text]', '00123');
  assert.match(await live(tab), /11 values found/);
  await tab.done();
});

test('a text column: ends with, does not contain, is not, and the empty ones', { skip }, async () => {
  const tab = await open();
  const op = tab.getByLabel('Name filter operator');
  const value = tab.getByLabel('Name filter', { exact: true });
  await op.selectOption('endsWith');
  await value.fill('T');
  assert.deepEqual(await rows(tab), ['Alphabet', 'Foxtrot']);
  await op.selectOption('notContains');
  await value.fill('alpha');
  assert.deepEqual(await rows(tab), ['Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', ''], 'an empty cell does not contain it either');
  await op.selectOption('notEquals');
  assert.equal((await rows(tab)).length, 7);
  await op.selectOption('blank');
  assert.deepEqual(await rows(tab), ['']);
  assert.ok(!(await value.isVisible()), 'no value to give');
  assert.deepEqual(await filters(tab), { name: { kind: 'blank', blank: true } });
  await op.selectOption('filled');
  assert.equal((await rows(tab)).length, 7);
  await tab.getByLabel('Clear Name filter').click();
  assert.deepEqual(await filters(tab), {});
  await tab.done();
});

test('a number column takes an operator from its column menu, and a saved one shows it', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.getByLabel('Cost filter operator').count(), 0, 'two bounds until it is asked for');
  await choose(tab, 'Cost');
  assert.equal(await focused(tab), 'Cost filter operator');
  await tab.getByLabel('Cost filter operator').selectOption('greaterThan');
  await tab.getByLabel('Cost filter', { exact: true }).fill('100');
  assert.deepEqual(await rows(tab), ['Charlie', 'Foxtrot']);
  assert.ok(!(await tab.getByLabel('Cost maximum').isVisible()));
  await tab.getByLabel('Cost filter operator').selectOption('notEquals');
  assert.equal((await rows(tab)).length, 6);
  const state = await tab.evaluate(() => JSON.stringify(window.grid.getColumnState()));
  await tab.done();
  const back = await open(`?state=${encodeURIComponent(state)}`);
  assert.equal(await back.getByLabel('Cost filter operator').inputValue(), 'notEquals');
  assert.equal((await rows(back)).length, 6);
  await back.done();
});

test('this week is saved as such, and moves on at midnight of the zone', { skip }, async () => {
  const tab = await open('?zone=Asia/Seoul', '2026-07-05T14:58:00Z');
  await choose(tab, 'Due');
  await tab.getByLabel('Due filter operator').selectOption({ label: 'This week' });
  assert.deepEqual(await rows(tab), ['Alpha', 'Bravo', 'Charlie'], 'Sunday evening: 29 June to 5 July');
  assert.deepEqual(await filters(tab), { due: { kind: 'relative', unit: 'week', from: 0, to: 0 } });
  await tab.clock.runFor(180_000);
  assert.deepEqual(await rows(tab), ['Delta', 'Echo'], 'Monday: 6 to 12 July, with no press and no edit');
  const state = await tab.evaluate(() => JSON.stringify(window.states.at(-1)));
  await tab.done();

  const back = await open(`?zone=Asia/Seoul&state=${encodeURIComponent(state)}`, '2026-07-14T00:00:00Z');
  assert.deepEqual(await rows(back), ['Alphabet'], 'a week later the saved view is that week');
  assert.equal(await back.$eval('[aria-label="Due filter operator"]', (s) => s.selectedOptions[0].text), 'This week');
  await back.getByLabel('Due filter operator').selectOption({ label: 'Last 30 days' });
  assert.deepEqual(await rows(back), ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Alphabet']);
  await back.getByLabel('Due filter operator').selectOption({ label: 'No date' });
  assert.deepEqual(await rows(back), ['']);
  await back.done();
});

test('a range no choice offers keeps its place in the list, and weekStart moves the week', { skip }, async () => {
  const state = { columns: [], sort: [], filters: { due: { kind: 'relative', unit: 'day', from: -3, to: 5 } } };
  const tab = await open(`?state=${encodeURIComponent(JSON.stringify(state))}`);
  assert.equal(await tab.$eval('[aria-label="Due filter operator"]', (s) => s.selectedOptions[0].text), 'From 3 days ago to in 5 days');
  await tab.done();
  const week = { ...state, filters: { due: { kind: 'relative', unit: 'week', from: 0, to: 0 } } };
  const sunday = await open(`?weekStart=0&state=${encodeURIComponent(JSON.stringify(week))}`);
  assert.deepEqual(await rows(sunday), ['Alpha', 'Bravo'], '28 June to 4 July');
  await sunday.done();
});

test('the filter panel with apply holds its changes until the button or Enter', { skip }, async () => {
  const tab = await open();
  const apply = tab.locator('.fs-filter-apply');
  const sent = () => tab.evaluate(() => window.sent);
  assert.equal(await apply.getAttribute('aria-disabled'), 'true', 'nothing to apply');
  await apply.click({ force: true });
  assert.deepEqual(await sent(), [], 'and nothing sent');
  await tab.getByRole('button', { name: 'Add condition' }).click();
  await tab.locator('#panel').getByLabel('Name filter', { exact: true }).fill('alpha');
  assert.deepEqual(await sent(), []);
  assert.equal((await rows(tab)).length, 8, 'the rows wait');
  assert.equal(await apply.getAttribute('aria-disabled'), 'false');
  await apply.click();
  assert.deepEqual(await rows(tab), ['Alpha', 'Alphabet']);
  assert.equal(await tab.textContent('.fs-filter-live'), 'Filter applied.');
  assert.equal(await apply.getAttribute('aria-disabled'), 'true');
  await tab.locator('#panel').getByLabel('Name filter', { exact: true }).fill('o');
  await tab.keyboard.press('Enter');
  assert.equal((await sent()).length, 2);
  assert.deepEqual(await rows(tab), ['Bravo', 'Echo', 'Foxtrot']);
  await tab.done();
});

test('right to left, the list and the operators keep inside their cells', { skip }, async () => {
  const tab = await open('?rtl');
  await openList(tab);
  const boxes = await tab.evaluate(() => {
    const pop = document.querySelector('.fs-grid-pop:popover-open').getBoundingClientRect();
    return [...document.querySelectorAll('.fs-grid-values [role=listitem]:not([hidden]) label')].map((l) => {
      const [box, text] = [l.querySelector('input'), l.querySelector('span')].map((e) => e.getBoundingClientRect());
      return box.left >= text.right - 1 && box.right <= pop.right && text.left >= pop.left;
    });
  });
  assert.ok(boxes.length > 0 && boxes.every(Boolean), 'the checkbox is at the right, inside the popover');
  await tab.addScriptTag({ content: readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8') });
  assert.deepEqual(await tab.evaluate(async () => (await window.axe.run('.fs-grid-pop', { resultTypes: ['violations'] })).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)), [], 'axe finds nothing in the open list');
  await tab.keyboard.press('Escape');
  await choose(tab, 'Due');
  await tab.getByLabel('Due filter operator').selectOption({ label: 'This month' });
  const inside = await tab.$eval('[aria-label="Due filter operator"]', (s) => {
    const [a, b] = [s, s.closest('.fs-grid-ffield')].map((e) => e.getBoundingClientRect());
    return a.left >= b.left && a.right <= b.right;
  });
  assert.ok(inside);
  await tab.done();
});
