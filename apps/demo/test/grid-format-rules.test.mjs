// Formatting rules in a grid: looks by value and what a cell says of them, the contrast of its text in light and dark,
// the dialog by key and by pointer, what a saved state, a sheet, a picture and a pivot hold, rows of a server, right to
// left, cells drawn again for another row, and every wrapper.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
/** By the text of its first cell, what the cell of a column says of its rules, and whether it is marked. */
const looks = (tab, header) =>
  tab.evaluate((header) => {
    const at = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.textContent.trim().startsWith(header)).ariaColIndex;
    return [...document.querySelectorAll('.fs-grid-body [role=row]')].filter((r) => r.getClientRects().length).map((r) => r.querySelector(`[role=gridcell][aria-colindex="${at}"]`)).filter((c) => c?.hasAttribute('data-format')).map((c) => `${c.textContent}|${c.dataset.format}|${c.getAttribute('aria-description')}`);
  }, header);
const state = (tab) => tab.evaluate(() => window.grid.getColumnState());
const closed = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const dialog = (tab) => tab.getByRole('dialog');
const openRules = async (tab, header) => {
  await tab.getByRole('columnheader', { name: header }).first().getByRole('button').last().click();
  await tab.getByRole('menuitem', { name: 'Formatting rules' }).click();
};

test('cells get the looks of their rules, and say them in words', { skip }, async () => {
  const tab = await open('formatRules');
  await tab.setViewportSize({ width: 1000, height: 1400 });
  await tab.evaluate(() => (document.querySelector('.fs-grid').style.height = '1350px'));
  await frames(tab);
  const cost = await looks(tab, 'Cost');
  assert.equal(cost.length, 39, 'no look for the empty one');
  assert.deepEqual(cost.slice(0, 2), ['0|strong|Good: Less than 50; 0% of the largest', '10|strong|Good: Less than 50; 3% of the largest']);
  assert.deepEqual(cost.slice(-3), ['370|strong|Over budget; 95% of the largest', '380|strong|Over budget; 97% of the largest', '390|strong|Over budget; 100% of the largest']);
  assert.equal((await looks(tab, 'Share'))[20], '50||51% of the way from the smallest to the largest');
  assert.deepEqual([...new Set(await looks(tab, 'State'))], ['Late|strong|Warning: Late']);
  assert.deepEqual([...new Set(await looks(tab, 'Name'))].slice(0, 2), ['Task 5|strong|ends with 5', 'Task 15|strong|ends with 5']);
  assert.match((await looks(tab, 'Due'))[0], /\|strong\|Notable: from .*2026$/);
  // The bar of a number below zero ends where zero is, and the one above starts there.
  const bars = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]')].slice(0, 9).map((r) => getComputedStyle(r.querySelectorAll('[role=gridcell]')[2]).backgroundImage.match(/[\d.]+%/g)?.slice(0, 3)));
  assert.deepEqual([bars[0], bars[8]], [['0%', '0%', '37.5%'], ['37.5%', '37.5%', '100%']]);
  // The largest are those of the records a filter leaves.
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { cost: { kind: 'number', max: 100 } } }));
  await frames(tab);
  assert.deepEqual((await looks(tab, 'Cost')).slice(-3).map((l) => l.split(';')[0]), ['80|strong|Over budget', '90|strong|Over budget', '100|strong|Over budget']);
  await closed(tab);
});

test('a record that changes changes its look, and a cell drawn again for another row keeps none', { skip }, async () => {
  const tab = await open('formatRules');
  await tab.evaluate(() => window.store.transact((d) => d.update('s9', (r) => ({ ...r, cost: 5000 }))));
  await frames(tab);
  const cost = await looks(tab, 'Cost');
  assert.ok(cost.includes('5,000|strong|Over budget; 100% of the largest') || cost.includes('5000|strong|Over budget; 100% of the largest'), cost.join());
  assert.ok(cost.includes('80||2% of the largest'), 'and the bars of the others');
  // A class of the app's goes over the look.
  const own = await tab.evaluate(() => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.own{--fs-grid-cell-bg:rgb(1, 2, 3)}' }));
    window.grid.setColumns(window.options.columns.map((c) => (c.id === 'state' ? { ...c, cellClass: () => 'own' } : c)));
    return getComputedStyle([...document.querySelectorAll('.fs-grid-body [data-format]')].find((c) => c.textContent === 'Late')).backgroundColor;
  });
  assert.equal(own, 'rgb(1, 2, 3)');
  await tab.evaluate(() => document.querySelector('.fs-grid').scrollBy(0, 600));
  await frames(tab);
  const wrong = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]')].filter((r) => r.getClientRects().length).filter((r) => (r.children[4].textContent === 'Late') !== r.children[4].hasAttribute('data-format') || r.children[4].hasAttribute('aria-description') !== r.children[4].hasAttribute('data-format')).length);
  assert.equal(wrong, 0);
  await closed(tab);
});

for (const mode of ['light', 'dark'])
  test(`${mode}: the text of every look keeps its contrast, and a selected row keeps its own colors`, { skip }, async () => {
    const tab = await open('formatRules', `mode=${mode}`);
    const ratios = () =>
      tab.evaluate(() => {
        const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
        const light = (colors) => {
          c.clearRect(0, 0, 1, 1);
          for (const color of colors) (c.fillStyle = color), c.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        return [...document.querySelectorAll('.fs-grid-body [data-format]')].flatMap((cell) => {
          const s = getComputedStyle(cell);
          const under = [getComputedStyle(document.querySelector('.fs-grid')).backgroundColor, s.backgroundColor];
          const bar = s.backgroundImage.match(/color\([^)]*\)/)?.[0];
          const text = light([s.color]);
          return [under, ...(bar ? [[...under, bar]] : [])].map((l) => light(l)).map((b) => (Math.max(text, b) + 0.05) / (Math.min(text, b) + 0.05));
        });
      });
    const all = await ratios();
    assert.ok(all.length > 60 && Math.min(...all) >= 4.5, `${all.length} looks, the least ${Math.min(...all)}`);
    const late = tab.locator('.fs-grid-body [data-format]').filter({ hasText: /^Late$/ }).first();
    const before = await late.evaluate((e) => getComputedStyle(e).backgroundColor);
    await late.evaluate((e) => window.grid.setSelection([`s${e.parentElement.firstElementChild.textContent.split(' ')[1]}`]));
    await frames(tab);
    assert.notEqual(await late.evaluate((e) => getComputedStyle(e).backgroundColor), before);
    await closed(tab);
  });

test('the dialog adds, orders and deletes rules by key, and says each change', { skip }, async () => {
  const tab = await open('formatRules', 'none');
  assert.equal((await state(tab)).formatRules, undefined);
  await openRules(tab, 'Cost');
  const d = dialog(tab);
  assert.equal(await d.getAttribute('aria-label'), 'Formatting rules of Cost');
  assert.match(await d.innerText(), /No rules/);
  const kind = d.getByLabel('Cells');
  assert.ok(await kind.evaluate((e) => e === document.activeElement));
  // Nothing to look for yet.
  await d.getByRole('button', { name: 'Add rule' }).focus();
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /Enter a value to look for\./);
  assert.match(await d.innerText(), /Enter a value to look for\./);
  await d.getByLabel('Cost filter operator').selectOption('Greater than');
  await d.locator('input[inputmode=decimal]').first().fill('350');
  await d.getByLabel('Meaning').selectOption('Warning');
  await d.getByLabel('Name (optional)').focus();
  await tab.keyboard.type('High');
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /Rule added: High\. Rule 1 of 1\./);
  await kind.selectOption('Largest numbers');
  await d.getByLabel('How many').fill('0');
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /Enter a number from 1 to 1000\./);
  await d.getByLabel('How many').fill('2');
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /Rule added: Critical: one of the 2 largest\. Rule 2 of 2\./);
  const first = { col: 'cost', name: 'High', kind: 'match', filter: { kind: 'compare', op: 'greaterThan', value: 350 }, color: 'warning' };
  const second = { col: 'cost', kind: 'rank', count: 2, color: 'danger' };
  assert.deepEqual((await state(tab)).formatRules, [first, second]);
  await d.getByRole('button', { name: 'Apply earlier: Critical' }).focus();
  await tab.keyboard.press('Enter');
  assert.deepEqual((await state(tab)).formatRules, [second, first]);
  assert.match(await said(tab), /Rule moved: Critical: one of the 2 largest\. Rule 1 of 2\./);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Apply earlier: Critical: one of the 2 largest', 'the focus goes with the rule');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await state(tab)).formatRules, [second, first], 'it is the first already');
  await d.getByRole('button', { name: 'Delete rule: Critical' }).focus();
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /Rule deleted: Critical: one of the 2 largest\. 1 rule\./);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Delete rule: High');
  await tab.keyboard.press('Enter');
  assert.equal((await state(tab)).formatRules, undefined, 'none left leaves no trace');
  assert.ok(await kind.evaluate((e) => e === document.activeElement));
  assert.equal(await tab.evaluate(() => window.states.length), 5, 'each change is told once');
  await tab.keyboard.press('Escape');
  assert.ok(await tab.evaluate(() => document.activeElement.closest('.fs-grid') !== null));
  await closed(tab);
});

test('the dialog by pointer: a set of choices, a scale, and the rules of other columns stay where they are', { skip }, async () => {
  const tab = await open('formatRules');
  const before = (await state(tab)).formatRules;
  await openRules(tab, 'State');
  assert.deepEqual(await dialog(tab).getByLabel('Cells').locator('option').allTextContents(), ['Condition'], 'a text has no largest');
  await dialog(tab).getByLabel('State filter').selectOption(['Open', 'Done']);
  await dialog(tab).getByLabel('Meaning').selectOption('Good');
  await dialog(tab).getByRole('button', { name: 'Add rule' }).click();
  await dialog(tab).getByRole('button', { name: 'Apply earlier: Good: Open, Done' }).click();
  await dialog(tab).getByRole('button', { name: 'Done', exact: true }).click();
  const now = (await state(tab)).formatRules;
  const at = before.findIndex((r) => r.col === 'state');
  assert.deepEqual(now, [...before.slice(0, at), { col: 'state', kind: 'match', filter: { kind: 'set', values: ['Open', 'Done'] }, color: 'success' }, ...before.slice(at + 1), before[at]]);
  assert.equal((await looks(tab, 'State'))[0], 'Open|strong|Good: Open, Done');
  await openRules(tab, 'Share');
  await dialog(tab).getByRole('button', { name: /^Delete rule/ }).click();
  await dialog(tab).getByLabel('Cells').selectOption('Shade by value');
  await dialog(tab).getByLabel('Meaning of the largest').selectOption('Critical');
  await dialog(tab).getByRole('button', { name: 'Add rule' }).click();
  assert.deepEqual((await state(tab)).formatRules.at(-1), { col: 'share', kind: 'scale', colors: ['none', 'danger'] });
  await closed(tab);
});

test('a saved view has the rules, another state has its own, and a grid without the option none', { skip }, async () => {
  const tab = await open('formatRules', 'locked');
  const { view, rules, again, bare, junk } = await tab.evaluate(() => {
    const view = JSON.parse(JSON.stringify(window.grid.getView()));
    const mount = (options) => {
      const el = document.body.appendChild(document.createElement('div'));
      const grid = window.lib.createGrid(el, { ...window.options, columnState: undefined, ...options });
      const out = [grid.getColumnState().formatRules, el.querySelectorAll('[data-format]').length];
      grid.destroy();
      el.remove();
      return out;
    };
    return { view, rules: window.rules, again: mount({ view }), bare: mount({ view, formatRules: undefined }), junk: mount({ columnState: { columns: [], sort: [], filters: {}, formatRules: [{ col: 'cost', kind: 'x' }, { col: 'gone', kind: 'bar', color: 'info' }] } }) };
  });
  assert.deepEqual(view.state.formatRules, rules);
  assert.deepEqual(again[0], rules);
  assert.ok(again[1] > 20);
  assert.deepEqual(bare, [undefined, 0]);
  assert.equal(junk[1], 0);
  await tab.getByRole('columnheader', { name: 'Cost' }).getByRole('button').last().click();
  assert.equal(await tab.getByRole('menuitem', { name: 'Formatting rules' }).count(), 0, 'no dialog was given');
  await tab.keyboard.press('Escape');
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), formatRules: undefined }));
  await frames(tab);
  assert.equal(await tab.locator('[data-format]').count(), 0);
  assert.equal(await tab.locator('[aria-description]').count(), 0);
  await closed(tab);
});

test('a pivot: a rule is for every cell of a value on the innermost levels, and its dialog makes one', { skip }, async () => {
  const tab = await open('formatRules', 'pivot');
  await tab.setViewportSize({ width: 1000, height: 900 });
  const rows = () => tab.evaluate(() => [...document.querySelectorAll('.fs-grid [data-format=strong]')].map((c) => `${c.parentElement.firstElementChild.textContent} ${c.textContent} ${c.getAttribute('aria-description')}`));
  assert.deepEqual(await rows(), ['Jan 2026 840 Critical: one of the 2 largest', 'Mar 2026 800 Critical: one of the 2 largest'], 'neither a subtotal nor a total');
  assert.ok(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid [data-format]')].every((c) => c.parentElement.getAttribute('aria-level') === '2')));
  await openRules(tab, /Load sum/);
  assert.equal(await dialog(tab).getByRole('button', { name: /^Delete/ }).count(), 1);
  await dialog(tab).getByLabel('Cells').selectOption('Over the average');
  await dialog(tab).getByRole('button', { name: 'Add rule' }).click();
  assert.deepEqual((await state(tab)).formatRules.at(-1), { col: 'value:1', kind: 'average', side: 'over', color: 'danger' });
  const made = await tab.evaluate(() => {
    const sheet = window.gridSheet(window.grid, { formatRules: window.sheetFormatRules });
    return window.toXlsx({ sheets: [sheet] }).then(async (b) => new TextDecoder().decode(await (await window.unzip(b)).read('xl/worksheets/sheet1.xml')));
  });
  assert.deepEqual([...made.matchAll(/<conditionalFormatting sqref="([^"]*)"><cfRule type="(\w+)"/g)].map((m) => [m[2], m[1].split(' ')[0]]), [['top10', 'B4:B6'], ['dataBar', 'C4:C6'], ['aboveAverage', 'C4:C6']]);
  await closed(tab);
});

test('a sheet has a conditional format where the spreadsheet has the rule, and else the fill of now', { skip }, async () => {
  const tab = await open('formatRules');
  const read = (options, css) =>
    tab.evaluate(
      async ([options, css]) => {
        if (css) window.grid.setColumnState({ ...window.grid.getColumnState(), ...css });
        const sheet = window.gridSheet(window.grid, { ...options, ...(options.looks && { formatRules: window.sheetFormatRules }) });
        const zip = await window.unzip(await window.toXlsx({ sheets: [sheet] }));
        const xml = new TextDecoder().decode(await zip.read('xl/worksheets/sheet1.xml'));
        return { rules: [...xml.matchAll(/<conditionalFormatting sqref="([^"]*)"><cfRule type="(\w+)"/g)].map((m) => `${m[2]} ${m[1]}`), fills: sheet.rows.map((r) => (r.cells ?? r).map((c) => c?.style?.fill ?? '')) };
      },
      [options, css],
    );
  const none = await read({});
  assert.deepEqual([none.rules, none.fills.flat().filter(Boolean)], [[], []], 'no looks unless asked for');
  const all = await read({ looks: true });
  // A comparison would take the empty cost for 0, so the cost has the fills of now, and its bar as a rule.
  assert.deepEqual(all.rules, ['endsWith A2:A41', 'dataBar B2:B41', 'dataBar C2:C41', 'colorScale D2:D41', 'cellIs F2:F41']);
  assert.ok(all.fills.slice(1, 6).every((r) => /^#[0-9a-f]{6}$/.test(r[1])) && all.fills[8][1] === '');
  assert.deepEqual([...new Set(all.fills.slice(1).map((r) => r[4]))].length, 2, 'a set is not a rule of the spreadsheet');
  assert.deepEqual((await read({ looks: true, rows: 'selected' })).rules, [], 'no row, no rule');
  // Some rows alone have another largest one: no rule then, but the look of now.
  await tab.evaluate(() => window.grid.setSelection(['s38', 's1']));
  const two = await read({ looks: true, rows: 'selected' });
  assert.deepEqual(two.rules, ['endsWith A2:A3', 'cellIs F2:F3']);
  assert.ok(two.fills[2][1] && two.fills[2][3]);
  await closed(tab);
});

test('a text longer than a formula takes is a plain look in a sheet', { skip }, async () => {
  const tab = await open('formatRules');
  const made = (length) =>
    tab.evaluate((length) => {
      const col = window.grid.getColumnState().formatRules.find((r) => r.filter?.kind === 'text').col;
      window.grid.setColumnState({ ...window.grid.getColumnState(), formatRules: [{ col, kind: 'match', filter: { kind: 'text', op: 'notContains', value: 'x'.repeat(length) }, color: 'info' }] });
      const sheet = window.gridSheet(window.grid, { formatRules: window.sheetFormatRules });
      return [!!sheet.conditionalFormats, !!(sheet.rows[1].cells ?? sheet.rows[1])[0]?.style?.fill];
    }, length);
  assert.deepEqual(await made(255), [true, false]);
  assert.deepEqual(await made(256), [false, true]);
  await closed(tab);
});

test('a rule on today moves on at midnight', { skip }, async () => {
  const tab = await open('formatRules');
  await tab.clock.install({ time: new Date('2026-05-10T12:00:00Z') });
  const marked = () => looks(tab, 'Due').then((all) => all.map((l) => l.split('|')[0]));
  await tab.evaluate(() => {
    window.store.transact((d) => ['s0', 's1'].forEach((id, i) => d.update(id, (r) => ({ ...r, due: `2026-05-1${i}` }))));
    window.grid.setColumnState({ ...window.grid.getColumnState(), formatRules: [{ col: 'due', kind: 'match', filter: { kind: 'relative', unit: 'day', from: 0, to: 0 }, color: 'info' }] });
  });
  await tab.clock.runFor(1000);
  const first = await marked();
  await tab.clock.runFor(16 * 3_600_000);
  const next = await marked();
  assert.deepEqual([first.length, next.length], [1, 1]);
  assert.match(first[0], /\b10\b/);
  assert.match(next[0], /\b11\b/);
  await closed(tab);
});

test('a picture has the looks, in the colors of the screen', { skip }, async () => {
  const tab = await open('formatRules', 'mode=dark');
  const got = await tab.evaluate((font) => {
    const scene = window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] });
    const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
    const items = flat(scene.items);
    const late = items.find((i) => i.kind === 'text' && i.text === 'Late');
    const cell = [...document.querySelectorAll('.fs-grid-body [data-format]')].find((c) => c.textContent === 'Late');
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
    c.fillStyle = getComputedStyle(cell).backgroundColor;
    c.fillRect(0, 0, 1, 1);
    const box = cell.getBoundingClientRect();
    const under = items.filter((i) => i.kind === 'rect' && Math.abs(i.width - box.width) < 1 && i.y < late.y && i.y + i.height > late.y && i.x <= late.x && i.x + i.width > late.x);
    return { weight: late.weight, fill: under.at(-1)?.fill, screen: [...c.getImageData(0, 0, 1, 1).data].slice(0, 3), plain: items.find((i) => i.text === 'Open').weight };
  }, FONT);
  assert.deepEqual([got.weight, got.plain], [600, 400]);
  const rgb = [1, 3, 5].map((i) => parseInt(got.fill.slice(i, i + 2), 16));
  assert.ok(rgb.every((v, i) => Math.abs(v - got.screen[i]) <= 2), `${rgb} in the picture, ${got.screen} on the screen`);
  await closed(tab);
});

test('right to left, a bar starts at the right', { skip }, async () => {
  const tab = await open('formatRules', 'rtl');
  const [image, bars] = await tab.evaluate((font) => {
    const scene = window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] });
    const flat = (items) => items.flatMap((i) => (i.items ? flat(i.items) : [i]));
    // The bars of the cost column, which is the second from the right.
    const bars = flat(scene.items).filter((i) => i.kind === 'rect' && i.height === 25 && i.x + i.width === scene.width - 142 && i.width > 0);
    return [getComputedStyle([...document.querySelectorAll('.fs-grid-body [data-format]')].find((c) => c.textContent === '60')).backgroundImage, bars.length];
  }, FONT);
  assert.match(image, /^linear-gradient\(to left/);
  assert.ok(bars > 30, `${bars} bars end at the right edge of the column`);
  await closed(tab);
});

test('rows a server sends take the rules of their own value, and no largest of the rows at hand', { skip }, async () => {
  const tab = await open('formatRules', 'server');
  await tab.waitForFunction(() => document.querySelector('[data-format]'));
  assert.deepEqual([...new Set(await looks(tab, 'Cost'))].every((l) => l.endsWith('Good: Less than 50')), true);
  assert.deepEqual(await looks(tab, 'Share'), []);
  await openRules(tab, 'Cost');
  assert.deepEqual(await dialog(tab).getByLabel('Cells').locator('option').allTextContents(), ['Condition']);
  await closed(tab);
});

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the option passes through, and a change is told`, { skip }, async () => {
    const tab = await open('formatRules', 'none', wrapper);
    await openRules(tab, 'Load');
    await dialog(tab).getByLabel('Cells').selectOption('Length by value');
    await dialog(tab).getByRole('button', { name: 'Add rule' }).click();
    await frames(tab);
    assert.ok((await looks(tab, 'Load')).length > 5);
    assert.deepEqual(await tab.evaluate(() => window.states.at(-1).formatRules), [{ col: 'load', kind: 'bar', color: 'info' }]);
    await closed(tab);
  });

test('axe finds no serious or critical violation in the looks and the dialog', { skip }, async () => {
  const tab = await open('formatRules', 'mode=light');
  await openRules(tab, 'Share');
  await dialog(tab).getByLabel('Cells').selectOption('Shade by value');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const found = await tab.evaluate(async () => (await window.axe.run(document.querySelector('#root'), { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.map((n) => n.html.slice(0, 200)).slice(0, 2)}`));
  assert.deepEqual(found, []);
  await closed(tab);
});
