// Time columns on grid-time.html: Jira issues from fixtures/contracts/jira/issues.json shown in America/Los_Angeles
// while the browser runs in Asia/Seoul. An edit writes only the edited field, in Jira's notation; a commit that keeps
// the value writes nothing; every record the user did not edit stays deepEqual to the fixture.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const contract = JSON.parse(readFileSync(new URL('../../../fixtures/contracts/jira/issues.json', import.meta.url), 'utf8'));
const fixture = contract.issues;
const HEAD = 2;
const ORDER = ['key', 'summary', 'start', 'due', 'created', 'resolved'];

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

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-time.html`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
const version = (tab) => tab.evaluate(() => window.store.version);
const text = (tab, row, col) => tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`).textContent, [row + 1 + HEAD, ORDER.indexOf(col) + 1]);
/** Opens the editor on a cell with Enter and returns its input type and value. */
async function edit(tab, row, col) {
  await tab.evaluate(([row, d]) => window.grid.focusCell(row, d), [row, ORDER.indexOf(col)]);
  await frames(tab);
  await tab.keyboard.press('Enter');
  return tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    return { type: el.type, value: el.value };
  });
}
const commit = async (tab, value) => {
  if (value !== undefined) await tab.locator('.fs-grid-editor input').fill(value);
  await tab.keyboard.press('Enter');
  await frames(tab);
};

test('time cells show the grid zone, filter by its date, and an edit writes only that field in Jira notation', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await records(tab), fixture, 'reading every time field writes nothing');
  assert.equal(await text(tab, 0, 'due'), '2026-12-18', 'date-only as is');
  assert.equal(await text(tab, 0, 'created'), '2026-10-05 01:12:40', '+0100 shown in Los Angeles (PDT)');
  assert.equal(await text(tab, 2, 'created'), '2026-10-06 16:30:00', 'zero seconds shown like every other time in the column');
  assert.equal(await text(tab, 9, 'resolved'), '2026-11-05 07:29:58', 'after the DST change, PST');

  const state = await tab.evaluate(() => window.grid.getColumnState());
  await tab.evaluate((s) => window.grid.setColumnState(s), { ...state, filters: { created: { kind: 'date', from: '2026-10-06', to: '2026-10-06' } } });
  const shown = await tab.evaluate(() => window.grid.getRows().rows.map((r) => r.id));
  assert.deepEqual(shown, ['40003', '40004', '40008'], 'created on 2026-10-06 in Los Angeles, not by the raw date prefix');
  await tab.evaluate((s) => window.grid.setColumnState(s), state);

  const v0 = await version(tab);
  assert.deepEqual(await edit(tab, 1, 'due'), { type: 'date', value: '2026-11-27' });
  await commit(tab);
  assert.deepEqual(await edit(tab, 1, 'created'), { type: 'datetime-local', value: '2026-10-05T18:01:02' });
  await commit(tab);
  assert.equal(await version(tab), v0, 'committing the shown value writes nothing');

  await edit(tab, 0, 'due');
  await commit(tab, '2026-12-24');
  let after = await records(tab);
  assert.deepEqual(after[0], { ...fixture[0], fields: { ...fixture[0].fields, duedate: '2026-12-24' } }, 'only duedate changed, as YYYY-MM-DD');

  await edit(tab, 0, 'created');
  await commit(tab, '2026-10-06T01:12:40');
  after = await records(tab);
  assert.deepEqual(
    after[0],
    { ...fixture[0], fields: { ...fixture[0].fields, duedate: '2026-12-24', created: '2026-10-06T01:12:40.118-0700' } },
    'created written as an instant with the zone offset in +hhmm, keeping the fraction the cell does not show',
  );
  assert.equal(await version(tab), v0 + 2, 'one write per edit');
  assert.deepEqual(after.slice(1), fixture.slice(1), 'records not edited round-trip unchanged');
  await tab.done();
});

test('every date and select filter control gets its natural width inside its column', { skip }, async () => {
  const tab = await open();
  await tab.setViewportSize({ width: 1800, height: 720 });
  await frames(tab);
  const controls = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-fcell .fs-grid-fedit:is(select, [type=date])')].map((el) => {
      const shown = el.getBoundingClientRect().width;
      el.style.flex = 'none';
      const natural = el.getBoundingClientRect().width;
      el.style.flex = '';
      return { label: el.getAttribute('aria-label'), shown, natural };
    }),
  );
  assert.equal(controls.length, 2 + 4 * 2, 'two operator selects and a from and to date for each of the four time columns');
  assert.deepEqual(
    controls.filter((c) => c.shown < c.natural),
    [],
    'no control is squeezed below the width it needs',
  );
  await tab.done();
});

test('the summary row shows the earliest start, the latest due date, and the created count, and follows an edit', { skip }, async () => {
  const tab = await open();
  const startKey = Object.keys(contract.names).find((k) => contract.names[k] === 'Start date');
  const present = (key) => fixture.map((i) => i.fields[key]).filter((v) => v !== null && v !== undefined);
  const sum = () => tab.evaluate((order) => Object.fromEntries(order.map((id, d) => [id, document.querySelector(`.fs-grid-foot [aria-colindex="${d + 1}"]`)?.textContent])), ORDER);
  assert.deepEqual(await sum(), {
    key: 'Total',
    summary: '',
    start: `min ${present(startKey).sort()[0]}`,
    due: `max ${present('duedate').sort().at(-1)}`,
    created: `count ${present('created').length}`,
    resolved: '',
  });
  await edit(tab, 3, 'start');
  await commit(tab, '2026-09-01');
  assert.equal((await sum()).start, 'min 2026-09-01', 'an earlier start replaces the minimum');
  await tab.done();
});
