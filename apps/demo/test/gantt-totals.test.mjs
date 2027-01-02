// `totals` (`ganttTotals`) on test/gantt-plan-fixture: the values of each day and week, what a filter and a fold leave
// out, a shortage in words, the keys from the table, the bars and back in both directions, the rows as part of the
// table, the pages of an output and the sheet, and the option through each wrapper. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▾…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 400])), name: 'TotalsTest' })];
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** People at work, two needed on a day with work, and the progress made, a text. `setup` picks the plan. */
async function open({ dir = 'ltr', all = false, setup = 'make', options = {} } = {}) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 500 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(
    ([dir, all, setup, options]) => {
      document.getElementById('root').style.direction = dir;
      window.asked = 0;
      const rows = [
        { label: 'Tasks', value: (list) => (window.asked++, list.length), need: ({ start }) => (new Date(start * 60_000).getUTCDay() % 6 ? 1 : null) },
        { label: 'Names', value: (list) => list.map((r) => r.id).join(' ') || null },
      ];
      window[setup]({ totals: window.lib.ganttTotals(rows, { all }), ...options });
    },
    [dir, all, setup, options],
  );
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
/** The cells of row `i` in time order: the name, the text, and whether it is marked short. */
const cells = (tab, i) =>
  tab.evaluate((i) => {
    const rtl = document.querySelector('.fs-gantt').dir === 'rtl';
    const box = (e) => e.getBoundingClientRect().left * (rtl ? -1 : 1);
    return [...document.querySelectorAll('.fs-gantt-total')[i].querySelectorAll('[role=gridcell]')].sort((a, b) => box(a) - box(b)).map((e) => [e.getAttribute('aria-label'), e.textContent, e.hasAttribute('data-short')]);
  }, i);
const on = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
const press = async (tab, ...keys) => {
  for (const k of keys) await tab.keyboard.press(k);
  await frames(tab);
  return on(tab);
};

for (const dir of ['ltr', 'rtl']) {
  test(`a value per day under its column of the axis, and the keys there and back, ${dir}`, { skip }, async () => {
    const tab = await open({ dir });
    const tasks = await cells(tab, 0);
    // A runs from the 2nd to the 4th, B to the 6th, C on the 9th and 10th. The 31st and the 7th are no working days.
    assert.deepEqual(tasks.slice(0, 12).map((c) => c[1]), ['0', '0', '1/1', '1/1', '1/1', '1/1', '1/1', '0', '0', '1/1', '1/1', '0/1']);
    assert.deepEqual(tasks[2], ['Tasks, 2026-11-02: 1 of 1', '1/1', false]);
    assert.deepEqual(tasks[11], ['Tasks, 2026-11-11: 0 of 1, 1 short', '0/1', true]);
    assert.deepEqual((await cells(tab, 1)).slice(1, 4).map((c) => c[0]), ['Names, 2026-11-01', 'Names, 2026-11-02: A', 'Names, 2026-11-03: A']);
    const lined = await tab.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; };
      const heads = [...document.querySelectorAll('.fs-gantt-cell:not([data-upper])')].map(box).sort((a, b) => a[0] - b[0]);
      return [heads, [...document.querySelectorAll('.fs-gantt-total')[0].querySelectorAll('[role=gridcell]')].map(box).sort((a, b) => a[0] - b[0])];
    });
    assert.deepEqual(lined[0], lined[1], 'each cell is under the head of its period');

    const [next, back] = dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.evaluate(() => window.gantt.focusBar('C'));
    assert.equal(await press(tab, 'ArrowDown'), 'Tasks, 2026-11-09: 1 of 1', 'under the last bar, at its start');
    assert.equal(await press(tab, next), 'Tasks, 2026-11-10: 1 of 1');
    assert.equal(await press(tab, 'ArrowDown'), 'Names, 2026-11-10: C');
    assert.equal(await press(tab, 'ArrowDown'), 'Names, 2026-11-10: C', 'the last row of the table');
    assert.equal(await press(tab, 'Home'), 'Names');
    assert.match(await press(tab, 'End'), /^Names, 2026-11-1/);
    assert.match(await press(tab, 'ArrowUp', 'ArrowUp'), /^Cut/, 'back to the last bar');
    // From the last row of the table, which is the row of the same bar.
    assert.equal(await press(tab, back), 'Cut');
    assert.equal(await press(tab, 'ArrowDown'), 'Tasks');
    assert.match(await press(tab, next), /^Tasks, 2026-1/);
    assert.equal(await press(tab, 'Home', 'ArrowUp'), 'Cut');
    await close(tab);
  });
}

test('the rows are the last ones of the table and no Tab stop', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(
    await tab.evaluate(() => {
      const grid = document.querySelector('.fs-grid');
      const box = document.getElementById(grid.getAttribute('aria-owns'));
      return [grid.getAttribute('aria-rowcount'), box.getAttribute('role'), box.getAttribute('aria-label'), [...box.querySelectorAll('[role=row]')].map((r) => r.getAttribute('aria-rowindex')), box.querySelectorAll('[tabindex="0"]').length];
    }),
    ['8', 'rowgroup', 'Totals', ['7', '8'], 0],
  );
  await close(tab);
});

test('a filter is counted, a fold is not, an edit is, and `all` counts every task', { skip }, async () => {
  const sum = async (tab) => (await cells(tab, 1)).map((c) => c[1]).join('');
  const filter = (tab) => tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'Cut' } } }));
  const tab = await open();
  assert.equal(await sum(tab), 'AAABBCC');
  await tab.evaluate(() => window.gantt.setCollapsed('S', true));
  await frames(tab);
  assert.equal(await sum(tab), 'AAABBCC');
  await tab.evaluate(() => window.store.transact((d) => d.update('C', (r) => ({ ...r, end: window.at(11, 17) }))));
  await frames(tab);
  assert.equal(await sum(tab), 'AAABBCCC');
  await filter(tab);
  await frames(tab);
  assert.equal(await sum(tab), 'CCC');
  await close(tab);
  const every = await open({ all: true });
  await filter(every);
  await frames(every);
  assert.equal(await sum(every), 'AAABBCC');
  await close(every);
});

test('the values follow the zoom, keep the focus on their time, and `update` counts them again', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.gantt.focusBar('C'));
  await press(tab, 'ArrowDown');
  await tab.evaluate(() => window.gantt.setZoom('week'));
  await frames(tab);
  assert.equal(await on(tab), 'Tasks, 2026-11-09 to 2026-11-15: 1 of 1');
  assert.equal((await cells(tab, 0)).find((c) => c[0].includes('2026-11-02'))[0], 'Tasks, 2026-11-02 to 2026-11-08: 2 of 1');
  await tab.evaluate(() => window.gantt.setZoom('hour'));
  await frames(tab);
  assert.match(await on(tab), /^Tasks, 2026-11-09 00:00: 0 of 1, 1 short$/);
  const asked = await tab.evaluate(() => window.asked);
  await tab.evaluate(() => window.gantt.setSelection(['A']));
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.asked), asked, 'a repaint counts nothing again');
  await tab.evaluate(() => window.gantt.update());
  await frames(tab);
  assert.ok((await tab.evaluate(() => window.asked)) > asked);
  await close(tab);
});

test('a wheel on the rows scrolls the chart', { skip }, async () => {
  const tab = await open({ setup: 'makeDeep' });
  const before = await tab.evaluate(() => document.querySelector('.fs-gantt-right').clientHeight);
  assert.ok(before > 200);
  await tab.mouse.move(600, 490);
  await tab.mouse.wheel(0, 300);
  await tab.waitForFunction(() => document.querySelector('.fs-gantt-right').scrollTop === 300);
  await tab.mouse.wheel(120, 0);
  await frames(tab);
  const at = await tab.evaluate(() => {
    const x = (s) => Math.min(...[...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect().left));
    return [document.querySelector('.fs-gantt-right').scrollLeft, x('.fs-gantt-cell:not([data-upper])') - x('.fs-gantt-total [role=gridcell]')];
  });
  assert.ok(Math.abs(at[1]) < 1, `${at}`);
  await close(tab);
});

test('every page of an output has the rows under its own, and the sheet has a line per period', { skip }, async () => {
  const tab = await open({ setup: 'makeDeep' });
  const pages = await tab.evaluate((font) => window.pages(font, 700), FONT);
  assert.ok(pages.length > 4);
  const wrong = pages.filter((p) => {
    const total = p.filter((t) => t.text === 'Tasks' && t.weight === 600);
    const rows = p.filter((t) => t.text.startsWith('Task '));
    return total.length !== 1 || (rows.length && Math.max(...rows.map((t) => t.y)) > total[0].y) || total[0].y > 690;
  });
  assert.deepEqual(wrong, []);
  const sheet = await tab.evaluate(() => window.lib.ganttTotalsSheet(window.gantt));
  assert.equal(sheet.name, 'Totals');
  assert.deepEqual(sheet.rows[0].map((c) => c.value), ['From', 'Tasks', 'Tasks, needed', 'Names']);
  const row = sheet.rows.find((r) => r[0].y === 2026 && r[0].m === 11 && r[0].d === 2);
  assert.deepEqual(row.slice(1, 3), [36, 1]);
  assert.deepEqual(sheet.rows.at(-1)[1].style?.bold, sheet.rows.at(-1)[2] === null ? undefined : true);
  await tab.evaluate(() => window.gantt.setZoom('week'));
  await frames(tab);
  const weeks = await tab.evaluate(() => window.lib.ganttTotalsSheet(window.gantt).rows);
  assert.deepEqual(weeks[0].map((c) => c.value), ['From', 'To', 'Tasks', 'Tasks, needed', 'Names']);
  assert.ok(weeks.some((r) => r[0].d === 2 && r[1].d === 8 && r[2] === 144));
  await tab.evaluate(() => {
    window.make({ totals: window.lib.ganttTotals([{ label: 'Tasks', value: (list) => list.length, need: 1 }]) });
    window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'Cut' } } });
  });
  const one = (await tab.evaluate((font) => window.pages(font, 700), FONT)).flat().filter((t) => t.text.endsWith('/1'));
  assert.deepEqual([...new Set(one.map((t) => `${t.text} ${t.weight}`))].sort(), ['0/1 700', '1/1 400'], 'a shortage is bold');
  await close(tab);
});

test('each wrapper passes the option on, and a load panel stays over the rows', { skip }, async () => {
  const demo = await serve(demoDist());
  const load = await browser.newPage();
  await load.goto(`http://127.0.0.1:${demo.address().port}/gantt.html?tasks=40&totals&resources=3`);
  await load.waitForFunction(() => document.querySelector('.fs-gantt-total-cell'));
  const ends = await load.evaluate(() => ['.fs-gantt-right', '.fs-gantt-load', '.fs-gantt-totals', '.fs-gantt'].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.bottom)]));
  assert.deepEqual([ends[0][1], ends[1][1], ends[2][1]], [ends[1][0], ends[2][0], ends[3][1]]);
  await load.close();
  for (const page of ['gantt-react', 'gantt-vue', 'gantt-svelte', 'gantt-angular']) {
    const tab = await browser.newPage();
    await tab.goto(`http://127.0.0.1:${demo.address().port}/${page}.html?tasks=40&totals`);
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-total-cell'));
    assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-total [role=rowheader]')].map((e) => e.textContent)), ['Tasks', 'Names'], page);
    await tab.close();
  }
  demo.close();
});
