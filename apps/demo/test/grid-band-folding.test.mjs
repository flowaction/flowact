// Header bands a user collapses and moves: by keys, by pointer and by the band's menu, what is announced, what a saved
// state, a sheet and a printed page hold, why a band stays, right to left, a Gantt, and every wrapper.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
const band = (tab, name) => tab.locator('.fs-grid-band[role=columnheader]').filter({ hasText: new RegExp(`^${name}$`) });
const heads = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-label')].sort((a, b) => a.closest('[aria-colindex]').ariaColIndex - b.closest('[aria-colindex]').ariaColIndex).map((e) => e.textContent).join(' '));
const active = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
const state = (tab) => tab.evaluate(() => window.grid.getColumnState());
const press = async (tab, ...keys) => {
  for (const k of keys) await tab.keyboard.press(k);
};
const closed = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const ALL = 'Id Name Start End Days Labor Parts Total Owner';
const FOLDED = 'Id Name Days Labor Parts Total Owner';

test('keys reach a band from the header under it, collapse it, and come back', { skip }, async () => {
  const tab = await open('bands');
  assert.equal(await heads(tab), ALL);
  await tab.getByRole('gridcell', { name: '2027-03-09' }).first().click();
  await press(tab, 'ArrowUp');
  assert.equal(await active(tab), 'Plan, End');
  await press(tab, 'ArrowUp', 'ArrowUp');
  assert.equal(await active(tab), 'Plan', 'past the blank level, and no further');
  assert.equal(await band(tab, 'Plan').getAttribute('aria-expanded'), 'true');
  assert.equal(await band(tab, 'Plan').getAttribute('tabindex'), '0');
  await press(tab, 'ArrowDown');
  assert.equal(await active(tab), 'Plan, End', 'back to the column it came from');
  await press(tab, 'ArrowUp', 'ArrowRight');
  assert.equal(await active(tab), 'Cost');
  await press(tab, 'ArrowDown');
  assert.equal(await active(tab), 'Actual');
  await press(tab, 'ArrowRight', 'ArrowRight');
  assert.equal(await active(tab), 'Sum');
  await press(tab, 'ArrowUp', 'Home', 'Enter');
  assert.equal(await heads(tab), FOLDED);
  assert.equal(await active(tab), 'Plan', 'the focus stays on the band');
  assert.equal(await band(tab, 'Plan').getAttribute('aria-expanded'), 'false');
  assert.match(await said(tab), /Plan collapsed, 1 column shown/);
  assert.deepEqual((await state(tab)).collapsedBands, [['Plan']]);
  assert.ok((await state(tab)).columns.every((c) => !c.hidden), 'no column is called hidden');
  assert.deepEqual(await tab.evaluate(() => window.states.length), 1);
  await press(tab, 'Space');
  assert.equal(await heads(tab), ALL);
  assert.match(await said(tab), /Plan expanded, 3 columns shown/);
  assert.equal('collapsedBands' in (await state(tab)), false);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-grid [tabindex="0"]').length), 1, 'one tab stop');
  await press(tab, 'Control+Home');
  assert.equal(await active(tab), 'Id');
  await press(tab, 'ArrowUp');
  assert.equal(await active(tab), 'Id', 'no band over it');
  await closed(tab);
});

test('a band of one look has no button, and one inside a collapsed band waits', { skip }, async () => {
  const tab = await open('bands');
  assert.equal(await band(tab, 'Sum').getAttribute('aria-expanded'), null);
  assert.equal(await band(tab, 'Sum').getByRole('button', { name: 'Collapse' }).count(), 0);
  await band(tab, 'Cost').getByRole('button', { name: 'Collapse' }).click();
  assert.equal(await heads(tab), 'Id Name Start End Days Labor Owner');
  assert.equal(await active(tab), 'Cost', 'a press leaves the focus on the band');
  assert.equal(await band(tab, 'Actual').getAttribute('aria-expanded'), null);
  await band(tab, 'Cost').getByRole('button', { name: 'Expand' }).click();
  assert.equal(await heads(tab), ALL);
  await closed(tab);
});

test('what the user hid stays hidden when the band opens', { skip }, async () => {
  const tab = await open('bands', 'closed');
  assert.equal(await heads(tab), FOLDED);
  await tab.evaluate(() => {
    const s = window.grid.getColumnState();
    window.grid.setColumnState({ ...s, columns: s.columns.map((c) => (c.id === 'end' ? { ...c, hidden: true } : c)) });
  });
  await band(tab, 'Plan').getByRole('button', { name: 'Expand' }).click();
  assert.equal(await heads(tab), 'Id Name Start Days Labor Parts Total Owner');
  await closed(tab);
});

test('a band moves with its columns by key, and says why it stays', { skip }, async () => {
  const tab = await open('bands');
  await band(tab, 'Plan').click();
  await press(tab, 'Control+Shift+ArrowRight');
  assert.equal(await heads(tab), 'Id Name Labor Parts Total Start End Days Owner', 'past the whole band beside it');
  assert.match(await said(tab), /Plan moved after Cost/);
  assert.equal(await active(tab), 'Plan');
  await press(tab, 'Control+Shift+ArrowRight');
  assert.match(await said(tab), /Plan moved after Owner/);
  await press(tab, 'Control+Shift+ArrowRight');
  assert.match(await said(tab), /Plan has no column to pass on that side/);
  await band(tab, 'Actual').click();
  await press(tab, 'Control+Shift+ArrowRight');
  assert.match(await said(tab), /Actual moved after Sum/);
  assert.equal(await heads(tab), 'Id Name Total Labor Parts Owner Start End Days');
  await press(tab, 'Control+Shift+ArrowRight');
  assert.match(await said(tab), /Actual cannot leave Cost/);
  await band(tab, 'Cost').click();
  await press(tab, 'Control+Shift+ArrowLeft', 'Control+Shift+ArrowLeft');
  assert.match(await said(tab), /Cost cannot leave its pinned side/);
  assert.equal(await heads(tab), 'Id Total Labor Parts Name Owner Start End Days');
  const saved = await state(tab);
  await tab.evaluate((s) => window.grid.setColumnState({ ...s, columns: [] }), saved);
  await tab.evaluate((s) => window.grid.setColumnState(JSON.parse(JSON.stringify(s))), saved);
  assert.equal(await heads(tab), 'Id Total Labor Parts Name Owner Start End Days');
  await closed(tab);
});

test('the menu of a band does what the keys and a drag do', { skip }, async () => {
  const tab = await open('bands');
  await band(tab, 'Plan').getByRole('button', { name: 'Plan band menu' }).click();
  assert.equal(await tab.getByRole('menu').getAttribute('aria-label'), 'Plan band menu');
  assert.deepEqual(await tab.getByRole('menuitem').allTextContents(), ['Collapse', 'Move left', 'Move right']);
  await tab.getByRole('menuitem', { name: 'Move left' }).click();
  assert.equal(await heads(tab), 'Id Start End Days Name Labor Parts Total Owner');
  assert.equal(await active(tab), 'Plan');
  await press(tab, 'Alt+ArrowDown');
  assert.deepEqual(await tab.getByRole('menuitem').allTextContents(), ['Collapse', 'Move right'], 'what it cannot do is not offered');
  await press(tab, 'Enter');
  assert.equal(await heads(tab), 'Id Days Name Labor Parts Total Owner');
  await press(tab, 'Alt+ArrowDown', 'Escape');
  assert.equal(await active(tab), 'Plan');
  // A column goes past the whole collapsed band, not into it.
  await tab.getByRole('columnheader', { name: 'Name', exact: true }).click();
  await press(tab, 'Control+Shift+ArrowLeft');
  await band(tab, 'Plan').getByRole('button', { name: 'Expand' }).click();
  assert.equal(await heads(tab), ALL);
  await closed(tab);
});

const middle = async (locator) => {
  const b = await locator.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2, b];
};
for (const rtl of [false, true])
  test(`a band is dragged${rtl ? ', right to left' : ''}`, { skip }, async () => {
    const tab = await open('bands', rtl ? 'rtl' : '');
    const end = rtl ? -1 : 1;
    const head = (name) => tab.getByRole('columnheader', { name, exact: true });
    const drag = async (name, to, off) => {
      const [x, y, b] = await middle(band(tab, name));
      const from = x + end * (b.width / 2 - 12);
      const [tx, ty] = await middle(to);
      await tab.mouse.move(from, y);
      await tab.mouse.down();
      await tab.mouse.move(from + 10, y);
      await tab.mouse.move(tx + off * end, ty, { steps: 4 });
    };
    // The far half of Cost starts in its second column of three.
    await drag('Plan', head('Cost, Actual, Parts'), 20);
    assert.equal(await tab.evaluate(() => document.querySelector('[data-drop=after] .fs-grid-label').textContent), 'Total');
    await tab.mouse.up();
    assert.equal(await heads(tab), 'Id Name Labor Parts Total Start End Days Owner');
    assert.match(await said(tab), /Plan moved after Cost/);
    await drag('Actual', head('Owner'), 0);
    assert.equal(await tab.locator('.fs-grid[data-no-drop]').count(), 1);
    await tab.mouse.up();
    assert.equal(await tab.locator('.fs-grid[data-no-drop], [data-drop]').count(), 0);
    assert.match(await said(tab), /Actual cannot leave Cost/);
    await drag('Plan', head('Id'), 0);
    await tab.mouse.up();
    assert.match(await said(tab), /Plan cannot leave its pinned side/);
    assert.equal(await tab.evaluate(() => window.states.length), 1);
    await band(tab, 'Plan').click();
    await press(tab, rtl ? 'ArrowRight' : 'ArrowLeft');
    assert.equal(await active(tab), 'Cost', 'the arrow goes the way it points');
    await press(tab, rtl ? 'ArrowLeft' : 'ArrowRight', `Control+Shift+${rtl ? 'ArrowRight' : 'ArrowLeft'}`);
    assert.equal(await heads(tab), ALL);
    await closed(tab);
  });

test('a band keeps the focus while the columns scroll away under it', { skip }, async () => {
  const tab = await open('bands');
  await tab.evaluate(() => {
    document.getElementById('root').style.width = '320px';
    window.grid.setColumnState({ ...window.grid.getColumnState(), columns: window.grid.getColumnState().columns.map((c) => ({ ...c, width: 400 })) });
  });
  await frames(tab);
  await tab.evaluate(() => window.grid.focusCell(-3, 2));
  assert.equal(await active(tab), 'Plan');
  await tab.evaluate(() => (document.querySelector('.fs-grid').scrollLeft = 3000));
  await frames(tab);
  assert.equal(await active(tab), 'Plan');
  await press(tab, 'ArrowRight');
  assert.equal(await active(tab), 'Cost');
  await closed(tab);
});

test('a sheet, a printed page and a new grid hold the columns on screen', { skip }, async () => {
  const tab = await open('bands', 'closed');
  const out = await tab.evaluate((font) => {
    const texts = (items) => items.flatMap((x) => (x.items ? texts(x.items) : x.kind === 'text' ? [x.text] : []));
    const sheet = window.gridSheet(window.grid);
    const view = JSON.parse(JSON.stringify(window.grid.getView()));
    return { bands: sheet.rows[0].cells.map((c) => c?.value ?? c), head: sheet.rows[2].map((c) => c.value).join(' '), scene: texts(window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items).slice(0, 12).join(' '), view: view.state.collapsedBands };
  }, FONT);
  assert.equal(out.head, FOLDED);
  assert.deepEqual(out.bands, [null, null, 'Plan', 'Cost', null, null, null]);
  assert.ok(out.scene.includes('Plan Cost') && !out.scene.includes('Start'), out.scene);
  assert.deepEqual(out.view, [['Plan']]);
  await closed(tab);
});

test('without the option the bands are as they were', { skip }, async () => {
  const tab = await open('bands', 'none&closed');
  assert.equal(await heads(tab), ALL);
  assert.equal(await tab.locator('.fs-grid-band button').count(), 0);
  assert.equal('collapsedBands' in (await state(tab)), false);
  await tab.getByRole('columnheader', { name: 'Plan, Start' }).click();
  await press(tab, 'ArrowUp');
  assert.equal(await active(tab), 'Plan, Start');
  await closed(tab);
});

test('the task table of a Gantt takes it', { skip }, async () => {
  const tab = await open('bands');
  assert.deepEqual(await tab.evaluate(() => window.gantt()), ['Name', 'Labor']);
  await frames(tab);
  assert.equal(await heads(tab), 'Name Labor');
  const width = () => tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt').style.getPropertyValue('--fs-gantt-left')));
  assert.equal(await width(), 230, 'as wide as the columns that show');
  await band(tab, 'Plan').getByRole('button', { name: 'Expand' }).click();
  assert.equal(await heads(tab), 'Name Labor Days');
  assert.equal(await tab.evaluate(() => 'collapsedBands' in window.states.at(-1)), false);
  await closed(tab);
});

for (const wrapper of WRAPPERS.slice(1))
  test(`${wrapper} passes the option and tells the page`, { skip }, async () => {
    const tab = await open('bands', 'closed', wrapper);
    assert.equal(await heads(tab), FOLDED);
    await band(tab, 'Plan').getByRole('button', { name: 'Expand' }).click();
    assert.equal(await heads(tab), ALL);
    await band(tab, 'Cost').getByRole('button', { name: 'Collapse' }).click();
    assert.deepEqual(await tab.evaluate(() => window.states.at(-1).collapsedBands), [['Cost']]);
    await closed(tab);
  });

test('axe finds no serious or critical violation with the buttons', { skip }, async () => {
  const tab = await open('bands', 'closed');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const found = await tab.evaluate(async () => (await window.axe.run(document.querySelector('.fs-grid'), { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(found, []);
  if (process.env.SHOT) await tab.screenshot({ path: process.env.SHOT });
  await closed(tab);
});
