// The five views' own editors with `segmentedInput` (?segments): Grid and Gantt cells, the Kanban, Scheduler and
// Timeline view dialogs. Each shows the sections in place of the browser's date text and saves what they hold. In a
// cell Tab goes section by section and leaves from the last one, Shift+Tab from the first, taking digits still being
// typed along. Without the option every view keeps the browser's input, and no view's bundle holds the sections.
// Builds the fixtures and the demo. Runs in Chrome, or FLOWACT_BROWSER=firefox or webkit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { bundle } from './bundle-gzip.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const nodeOnly = browserName() === 'chromium' ? false : 'node only: runs in the Chrome pass';
const servers = {};
let browser;
before(async () => {
  if (skip) return;
  for (const view of ['grid', 'gantt', 'kanban', 'scheduler']) servers[view] = await serve(fixtureDist(`${view}-time-editor-fixture`));
  servers.timeline = await serve(demoDist());
  browser = await launch();
});
after(async () => {
  await browser?.close();
  for (const s of Object.values(servers)) s.close();
});

async function open(view, search = '?segments') {
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`http://127.0.0.1:${servers[view].address().port}/${view === 'timeline' ? 'timeline-view' : 'index'}.html${search}`);
  await tab.waitForFunction(() => window.store);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
/** The accessible name of what has focus. */
const focused = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
const editing = (tab) => tab.evaluate(() => !!document.querySelector('.fs-grid-editor'));
/** The column id of the focused cell. */
const column = (tab) => tab.evaluate(() => Number(document.activeElement.closest('[aria-colindex]')?.getAttribute('aria-colindex')));
const DUE = 1;
const CREATED = 2;
const edit = async (tab, col, row = 0) => {
  await tab.evaluate(([r, c]) => window.grid.focusCell(r, c), [row, col]);
  await tab.keyboard.press('F2');
};

test('a Grid cell: Tab goes through the sections and leaves from the last, one transaction', { skip }, async () => {
  const tab = await open('grid');
  await edit(tab, DUE);
  assert.equal(await focused(tab), 'month, Due');
  const version = await tab.evaluate(() => window.store.version);
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await tab.keyboard.press('Tab');
    seen.push(await focused(tab));
  }
  assert.deepEqual(seen, ['day, Due', 'year, Due']);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'moving inside writes nothing');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await focused(tab), 'day, Due', 'Shift+Tab goes back a section');
  await tab.keyboard.type('24');
  assert.equal(await focused(tab), 'year, Due', 'a full section moves on');
  await tab.keyboard.press('Tab');
  assert.equal(await editing(tab), false, 'Tab in the last section ends the edit');
  assert.equal(await column(tab), CREATED + 1, 'on the next cell');
  assert.equal((await record(tab, 'a')).due, '2026-12-24');
  await tab.done();
});

test('a Grid cell: Shift+Tab in the first section commits and goes to the cell before', { skip }, async () => {
  const tab = await open('grid');
  await edit(tab, CREATED);
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await editing(tab), false);
  assert.equal(await column(tab), DUE + 1);
  assert.equal((await record(tab, 'a')).created, '2026-11-05T10:12:40.118+0100', 'the month stepped, the notation kept');
  await tab.done();
});

test('a Grid cell: Tab saves the digits still being typed; Enter and Escape work from any section', { skip }, async () => {
  const tab = await open('grid');
  await edit(tab, DUE);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  // Three digits do not fill the year, so the section is still being typed when Tab leaves it.
  await tab.keyboard.type('999');
  await tab.keyboard.press('Tab');
  assert.equal(await editing(tab), false);
  assert.equal((await record(tab, 'a')).due, '0999-12-18');
  await edit(tab, DUE, 1);
  await tab.keyboard.type('11');
  await tab.keyboard.press('Escape');
  assert.equal((await record(tab, 'b')).due, '2026-12-19', 'Escape writes nothing');
  await edit(tab, DUE, 1);
  await tab.keyboard.type('11');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, 'b')).due, '2026-11-19');
  await tab.done();
});

test('a Grid cell: a partly entered date keeps the editor open on Tab', { skip }, async () => {
  const tab = await open('grid');
  await edit(tab, DUE);
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  assert.equal(await editing(tab), true);
  assert.notEqual(await tab.$eval('.fs-grid-edit-msg', (el) => el.hidden ? '' : el.textContent), '', 'the reason shows');
  assert.equal((await record(tab, 'a')).due, '2026-12-18');
  await tab.done();
});

test('without the option, and in a calendar the sections cannot write, a Grid cell keeps the browser input and Tab leaves it', { skip }, async () => {
  for (const search of ['', '?segments&dateGrid&locale=en-GB&calendarSystem=hebrew']) {
    const tab = await open('grid', search);
    await edit(tab, DUE);
    assert.equal(await tab.locator('.fs-segments').count(), 0);
    await tab.keyboard.press('Tab');
    assert.equal(await editing(tab), false, search);
    assert.equal(await column(tab), CREATED + 1);
    await tab.done();
  }
});

test('a Gantt task cell takes the sections and Tab leaves from the last', { skip }, async () => {
  const tab = await open('gantt', '?segments&rep=date');
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("C")) [aria-colindex="2"]').click();
  await tab.keyboard.press('F2');
  assert.equal(await focused(tab), 'month, Start');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Tab');
  assert.equal(await editing(tab), true);
  await tab.keyboard.press('Tab');
  assert.equal(await editing(tab), false);
  assert.equal((await record(tab, 'C')).start, '2026-11-06');
  await tab.done();
});

test('the Kanban dialog saves a section, and only the value store carries the field name', { skip }, async () => {
  const tab = await open('kanban');
  await tab.evaluate(() => window.kanban.focusCard('a'));
  await tab.keyboard.press('Enter');
  const names = await tab.$$eval('dialog[open] input[name=due]', (els) => els.map((e) => e.type));
  assert.deepEqual(names, ['date']);
  await tab.locator('.fs-segments[aria-label="Due"] > input').nth(1).focus();
  await tab.keyboard.type('24');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator('dialog[open]').count(), 0);
  assert.equal((await record(tab, 'a')).due, '2026-12-24');
  await tab.done();
});

test('the Scheduler dialog saves a section and refuses an emptied one', { skip }, async () => {
  const tab = await open('scheduler');
  await tab.locator('.fs-sched-ev:has-text("Open slot")').first().focus();
  await tab.keyboard.press('F2');
  const start = tab.locator('.fs-sched-editor .fs-segments').first().locator('input');
  assert.equal(await tab.locator('.fs-segments > input[required]').count(), 0, 'the value store alone is required');
  await start.nth(3).focus();
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator('.fs-sched-editor[open]').count(), 1, 'an empty hour stops the save');
  await start.nth(3).focus();
  await tab.keyboard.type('09');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator('.fs-sched-editor[open]').count(), 0);
  assert.equal(new Date((await record(tab, 'none')).start).toISOString(), '2026-03-21T09:00:00.000Z');
  await tab.done();
});

test('the Timeline view dialog takes the sections and the date grid', { skip }, async () => {
  const tab = await open('timeline', '?tasks=0&people=2&segments&dateGrid&locale=en-US');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'a', title: 'Task a', start: '2026-03-05', end: '2026-03-06', who: [{ resource: 'p0' }] })));
  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.locator('dialog[open] .fs-segments').first().locator('input').nth(1).focus();
  await tab.keyboard.type('04');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await tab.locator('dialog[open] [role=dialog] td[data-day]').first().isVisible(), true, 'the date grid opens from a section');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('dialog[open]', { state: 'detached' });
  assert.equal((await record(tab, 'a')).start, '2026-03-04');
  await tab.done();
});

test('Enter in a date input saves the Timeline view dialog without the option too', { skip }, async () => {
  const tab = await open('timeline', '?tasks=0&people=2&locale=en-US');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'a', title: 'Task a', start: '2026-03-05', end: '2026-03-06', who: [{ resource: 'p0' }] })));
  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.getByLabel('Dates start', { exact: true }).fill('2026-03-04');
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('dialog[open]', { state: 'detached' });
  assert.equal((await record(tab, 'a')).start, '2026-03-04');
  await tab.done();
});

test('no view brings the sections in unless the app imports them', { skip: nodeOnly }, async () => {
  const views = [['grid', 'createGrid'], ['gantt', 'createGantt'], ['kanban', 'createKanban'], ['scheduler', 'createScheduler'], ['timeline-view', 'createTimelineView']];
  await Promise.all(
    views.map(async ([pkg, name]) => {
      const { modules } = await bundle(`export { ${name} } from '@flowact/${pkg}';`);
      assert.deepEqual(modules.filter((m) => m.endsWith('time-editor/src/segments.ts')), [], name);
    }),
  );
});
