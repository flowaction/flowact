// Gantt `decimalDuration` on gantt.html?decimal=d: the Work column on the
// duration field shows decimal days, a typed length is saved as work minutes and shown back as decimals in the cell and
// the bar's accessible name, and typing the shown text back writes nothing. `?decimal=h` shows hours; the WBS column
// and grouping keep working beside it. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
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

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const TASK = 'Pick vent supplier';
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?${query}&tasks=200`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  tab.col = await tab.evaluate(() => [...document.querySelectorAll('[role=columnheader]')].find((h) => h.textContent.startsWith('Work'))?.getAttribute('aria-colindex'));
  tab.id = await tab.evaluate((name) => window.store.ids().find((id) => window.store.get(id).name === name), TASK);
  return tab;
}

const row = (tab, name) => `.fs-grid-body [role=row]:has(.fs-grid-toggle + span:text-is("${name}"))`;
/** Each shown task row's `[name, Work cell text, stored duration]`. */
const shown = (tab) =>
  tab.evaluate((col) =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .filter((r) => !r.querySelector('.fs-grid-group'))
      .map((r) => {
        const name = r.querySelector('.fs-grid-toggle + span').textContent;
        const id = window.store.ids().find((i) => window.store.get(i).name === name);
        return [name, r.querySelector(`[aria-colindex="${col}"]`).textContent, window.store.get(id).duration ?? null];
      }),
    tab.col,
  );
const cell = (tab) => tab.locator(`${row(tab, TASK)} [aria-colindex="${tab.col}"]`).textContent();
const bar = (tab) => tab.evaluate((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('aria-label'), tab.id);
const duration = (tab) => tab.evaluate((id) => window.store.get(id).duration, tab.id);
const version = (tab) => tab.evaluate(() => window.store.version);

/** Opens the Work editor on the task with F2, replaces its text with `text` and commits. Returns the text it opened on. */
async function enter(tab, text) {
  await tab.locator(`${row(tab, TASK)} [aria-colindex="${tab.col}"]`).click();
  await tab.keyboard.press('F2');
  const opened = await tab.evaluate(() => document.querySelector('.fs-grid-editor input').value);
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type(text);
  await tab.keyboard.press('Enter');
  await frames(tab);
  return opened;
}

for (const fw of FRAMEWORKS)
  test(`${fw}: decimal days in the Work cell and the bar name; typed lengths saved as work minutes; the shown text reads back unchanged`, { skip }, async () => {
    const tab = await open(fw, 'decimal=d');
    const rows = (await shown(tab)).filter(([, , d]) => d !== null);
    assert.ok(rows.length >= 10, `${rows.length} rows with a duration`);
    for (const [name, text, d] of rows) assert.equal(text, `${d / 480}d`, `${name}: whole work days`);
    assert.match(await bar(tab), new RegExp(`, duration ${(await duration(tab)) / 480}d`));

    for (const [typed, minutes, text] of [
      ['1.5d', 720, '1.5d'],
      ['0.4d', 192, '0.4d'],
      ['2.25h', 135, '0.281d'],
      ['1d 7m', 487, '1.015d'],
      ['3d', 1440, '3d'],
    ]) {
      await enter(tab, typed);
      assert.deepEqual([await duration(tab), await cell(tab)], [minutes, text], `${typed}: saved as work minutes, shown as decimal days`);
      assert.match(await bar(tab), new RegExp(`, duration ${text.replace('.', '\\.')}(,|$)`), `${typed}: the bar name says ${text}`);
      const v = await version(tab);
      const opened = await enter(tab, text);
      assert.equal(await version(tab), v, `${text} typed back writes nothing`);
      assert.equal(await duration(tab), minutes);
      if (typed !== '3d') assert.notEqual(opened, text, 'the editor opens on unit parts');
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('vanilla: decimal hours; the WBS column and grouping keep working beside the Work column', { skip }, async () => {
  let tab = await open('vanilla', 'decimal=h');
  for (const [name, text, d] of (await shown(tab)).filter(([, , d]) => d !== null)) assert.equal(text, `${d / 60}h`, name);
  await enter(tab, '1.5d');
  assert.deepEqual([await duration(tab), await cell(tab)], [720, '12h']);
  await enter(tab, '0.4d');
  assert.deepEqual([await duration(tab), await cell(tab)], [192, '3.2h']);
  assert.match(await bar(tab), /, duration 3\.2h(,|$)/);
  await tab.close();

  tab = await open('vanilla', 'decimal=d&wbs&group');
  const groups = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body .fs-grid-group')].map((g) => g.title));
  assert.ok(groups.some((g) => g.startsWith('Team 0')), 'group rows drawn');
  const wbs = await tab.locator(`${row(tab, TASK)} [aria-colindex="1"]`).textContent();
  assert.match(wbs, /^\d+(\.\d+)*$/, 'the WBS cell holds a code');
  for (const [name, text, d] of (await shown(tab)).filter(([, , d]) => d !== null)) assert.equal(text, `${d / 480}d`, name);
  await enter(tab, '1.5d');
  assert.deepEqual([await duration(tab), await cell(tab)], [720, '1.5d']);
  assert.equal(await tab.locator(`${row(tab, TASK)} [aria-colindex="1"]`).textContent(), wbs, 'an edit of the length renumbers nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('vanilla: `workDay` is the day the names count with, in unit parts and in decimals; the Work column keeps its own', { skip }, async () => {
  for (const [query, before, after] of [['decimal=d', '0.75d', '1d'], ['decimal=d&workday=6', '1d', '1.333d']]) {
    const tab = await open('vanilla', query);
    const col = query.includes('workday') ? ['0.75d', '1d'] : [before, after];
    await enter(tab, '360m');
    assert.deepEqual([await cell(tab), (await bar(tab)).match(/, duration ([^,]+)/)[1]], [col[0], before], `${query}: 360 minutes`);
    await enter(tab, '480m');
    assert.equal((await bar(tab)).match(/, duration ([^,]+)/)[1], after, `${query}: 480 minutes`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
  const tab = await open('vanilla', 'workday=6');
  await tab.evaluate((id) => window.store.transact((d) => d.update(id, (r) => ({ ...r, duration: 360 }))), tab.id);
  await frames(tab);
  assert.match(await bar(tab), /, duration 1d(,|$)/, 'unit parts');
  await tab.close();
});
