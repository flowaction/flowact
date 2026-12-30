// The Scheduler grid view on @flowact/grid. On test/icalendar-fixture (a Scheduler in UTC while the browser
// runs in Pacific/Kiritimati) a keyed cell edit writes only the edited line of `exportIcs()`, in the form the line had:
// a TZID time, a UTC time, a floating time, a DATE end. A series refuses new times and an exception record takes them.
// On scheduler.html with `?groups` a hidden group lists no row and a read-only group refuses every write; rows follow the
// month as [first day, next first day), keep the sort across months, re-sort on a store change while focus stays on the
// same cell, move by the APG grid keys, and do not move on a row drag. Both pages turn the view on with `?grid`.
// Builds the fixture and the demo. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';
import { sectionKeys, sections } from './native-sections.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

let dists, servers, browser, ics, demo;
before(async () => {
  if (skip) return;
  dists = [fixtureDist('icalendar-fixture')];
  servers = await Promise.all([...dists, demoDist()].map((d) => serve(d)));
  [ics, demo] = servers.map((s, i) => `http://127.0.0.1:${s.address().port}/${i === 0 ? 'index' : 'scheduler'}.html?grid`);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  for (const s of servers ?? []) s.close();
});

async function open(url) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1500 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(url);
  await tab.waitForFunction(() => window.scheduler);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const showGrid = async (tab) => {
  await tab.click('.fs-sched-bar [data-view=grid]');
  await frames(tab);
};
const SCOPE = '.fs-sched [role=grid]';
/** Shown record rows as `title | start | end`. */
const rows = (tab) =>
  tab.$$eval(`${SCOPE} [role=row]`, (rs) =>
    rs
      .slice(1)
      .map((r) => [...r.querySelectorAll('[role=gridcell]')].map((c) => c.textContent).join(' | '))
      .filter((t) => t.replace(/[ |]/g, '')),
  );
const cell = (tab, title, col) => tab.locator(`${SCOPE} [role=row]`).filter({ has: tab.getByRole('gridcell', { name: title, exact: true }) }).getByRole('gridcell').nth(col);
/** Opens the cell's editor with F2, types `keys` (a string typed, an array pressed key by key), and commits with Enter. */
async function enter(tab, title, col, ...keys) {
  await cell(tab, title, col).click();
  await tab.keyboard.press('F2');
  for (const k of keys) {
    if (Array.isArray(k)) for (const p of k) await tab.keyboard.press(p);
    else await tab.keyboard.type(k);
  }
  await tab.keyboard.press('Enter');
  await frames(tab);
}
const editError = (tab) => tab.evaluate(() => document.querySelector('.fs-sched .fs-grid-edit-msg')?.textContent ?? null);
const version = (tab) => tab.evaluate(() => window.store.version);
async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

const fixtures = new URL('../../../fixtures/contracts/icalendar/', import.meta.url);
const unfolded = (bytes) => Buffer.from(bytes.toString('latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8').split('\r\n').filter(Boolean);
const ORIGINAL = ['events.ics', 'todos.ics'].flatMap((f) => unfolded(readFileSync(new URL(f, fixtures))));
const exported = (tab) => tab.evaluate(() => window.exportIcs()).then((text) => unfolded(Buffer.from(text, 'utf8')));
function swap(...pairs) {
  for (const [from] of pairs) assert.equal(ORIGINAL.filter((l) => l === from).length, 1, `${from} occurs once`);
  const to = new Map(pairs);
  return ORIGINAL.map((l) => to.get(l) ?? l);
}

test('ics: a keyed cell edit writes only the lines it changes, in the TZID, UTC, floating or DATE form they were read in; a new start keeps the length', { skip }, async () => {
  const tab = await open(ics);
  await showGrid(tab);
  assert.equal(await tab.textContent('.fs-sched-bar h2'), 'November 2026');
  assert.deepEqual(await rows(tab), [
    'Weekly design review | 10/19/2026, 07:30:00 AM | 10/19/2026, 08:30:00 AM',
    'Monthly demo | 10/30/2026, 08:00:00 PM | 10/30/2026, 09:00:00 PM',
    'Weekly design review (moved to Thursday) | 11/05/2026, 01:00:00 PM | 11/05/2026, 02:00:00 PM',
    'Submit timesheet | 11/06/2026 | 11/06/2026',
    'Focus block after lunch: no meetings or alerts, 2 hours at the café to tidy the design notes | 11/10/2026, 12:00:00 PM | 11/10/2026, 01:30:00 PM',
    'Release branch cut | 11/12/2026, 03:00:00 PM | ',
    'Draft the import spec | 11/16/2026 | 11/26/2026',
    'Collect vendor reply |  | 11/20/2026, 04:00:00 PM',
    'Planning offsite | 11/23/2026 | 11/25/2026',
    'Review pass on the spec | 11/23/2026, 08:00:00 AM | 11/25/2026, 08:00:00 AM',
    'Pack the desk before the move |  | 11/30/2026, 05:00:00 PM',
  ], 'records with an occurrence in November, a series once at its own start, an inclusive DATE end, DTEND-less times as they are');
  await enter(tab, 'Review pass on the spec', 1, ...sectionKeys(sections('11232026', '1000'), 'ArrowRight'));
  await enter(tab, 'Release branch cut', 1, ...sectionKeys(sections('11122026', '1600'), 'ArrowRight'));
  await enter(tab, 'Planning offsite', 2, ...sectionKeys(sections('11272026'), 'ArrowRight'));
  await enter(tab, 'Focus block after lunch: no meetings or alerts, 2 hours at the café to tidy the design notes', 1, ...sectionKeys(sections('11102026', '1300'), 'ArrowRight'));
  await enter(tab, 'Weekly design review (moved to Thursday)', 1, ...sectionKeys(sections('11062026', '1300'), 'ArrowRight'));
  assert.deepEqual(
    await exported(tab),
    swap(
      ['DTSTART;TZID=Europe/Berlin:20261123T090000', 'DTSTART;TZID=Europe/Berlin:20261123T110000'],
      ['DTSTART:20261112T150000Z', 'DTSTART:20261112T160000Z'],
      ['DTEND;VALUE=DATE:20261126', 'DTEND;VALUE=DATE:20261128'],
      ['DTSTART:20261110T120000', 'DTSTART:20261110T130000'],
      ['DTSTART;TZID=Europe/Berlin:20261105T140000', 'DTSTART;TZID=Europe/Berlin:20261106T140000'],
      ['DTEND;TZID=Europe/Berlin:20261105T150000', 'DTEND;TZID=Europe/Berlin:20261106T150000'],
    ),
  );
  await tab.done();
});

test('ics: a series refuses new times with the reason and writes nothing; its title still saves', { skip }, async () => {
  const tab = await open(ics);
  await showGrid(tab);
  const v = await version(tab);
  await enter(tab, 'Weekly design review', 1, ...sectionKeys(sections('10202026'), 'ArrowRight'));
  assert.equal(await editError(tab), 'Weekly design review repeats; change its times in a calendar view');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v, 'no transaction');
  assert.deepEqual(await exported(tab), ORIGINAL);
  await enter(tab, 'Weekly design review', 0, ['ControlOrMeta+a'], 'Design review');
  assert.deepEqual(await exported(tab), swap(['SUMMARY:Weekly design review', 'SUMMARY:Design review']));
  await tab.done();
});

const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * 3_600_000;

test('groups: a hidden group lists no row and a read-only group refuses every write; an end before the start is refused', { skip }, async () => {
  const tab = await open(`${demo}&events=0&groups`);
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [
    { id: 'home', title: 'Dentist', start: at(0, 9), end: at(0, 10), group: 'home' },
    { id: 'team', title: 'Standup', start: at(1, 9), end: at(1, 10), group: 'team' },
    { id: 'trip', title: 'Flight', start: at(2, 9), end: at(2, 10), group: 'trips' },
  ]);
  await showGrid(tab);
  assert.deepEqual(await rows(tab), ['Dentist | 03/16/2026, 09:00:00 AM | 03/16/2026, 10:00:00 AM', 'Standup | 03/17/2026, 09:00:00 AM | 03/17/2026, 10:00:00 AM']);
  const v = await version(tab);
  await enter(tab, 'Standup', 0, 'Sync');
  assert.equal(await editError(tab), 'Standup is read only');
  await tab.keyboard.press('Escape');
  await cell(tab, 'Standup', 1).click();
  for (const k of ['Delete', 'Enter']) await tab.keyboard.press(k);
  assert.equal(await editError(tab), 'Standup is read only', 'an emptied cell');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v, 'no transaction');
  await enter(tab, 'Dentist', 0, ['ControlOrMeta+a'], 'Doctor');
  assert.equal(await tab.evaluate(() => window.store.get('home').title), 'Doctor');
  const v2 = await version(tab);
  await enter(tab, 'Doctor', 2, ...sectionKeys(sections('03152026'), 'ArrowRight'));
  assert.equal(await editError(tab), 'End is before the start', 'an end before the start');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v2, 'no transaction');
  await tab.done();
});

test('rows are the month [first day, next first day); the sort stays across months; a store change re-sorts with focus kept', { skip }, async () => {
  const tab = await open(`${demo}&events=0`);
  const march31 = at(15);
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [
    { id: 'a', title: 'Across', start: march31 + 22 * 3_600_000, end: march31 + 26 * 3_600_000 },
    { id: 'b', title: 'To midnight', start: march31 + 20 * 3_600_000, end: march31 + DAY },
    { id: 'c', title: 'Early', start: at(-14, 9), end: at(-14, 10) },
    { id: 'd', title: 'Point', start: at(1, 12), end: at(1, 12) },
  ]);
  await showGrid(tab);
  assert.deepEqual(await rows(tab), ['Early | 03/02/2026, 09:00:00 AM | 03/02/2026, 10:00:00 AM', 'Point | 03/17/2026, 12:00:00 PM | 03/17/2026, 12:00:00 PM', 'To midnight | 03/31/2026, 08:00:00 PM | 04/01/2026, 12:00:00 AM', 'Across | 03/31/2026, 10:00:00 PM | 04/01/2026, 02:00:00 AM']);
  await cell(tab, 'Early', 0).click();
  for (const k of ['Control+Home', 'Enter', 'Enter']) await tab.keyboard.press(k);
  assert.equal(await tab.getAttribute(`${SCOPE} [role=columnheader]:first-child`, 'aria-sort'), 'descending');
  await tab.click('.fs-sched-bar button[aria-label="Next month"]');
  await frames(tab);
  assert.equal(await tab.textContent('.fs-sched-bar h2'), 'April 2026');
  assert.deepEqual(await rows(tab), ['Across | 03/31/2026, 10:00:00 PM | 04/01/2026, 02:00:00 AM'], 'an event ending at 00:00 of the first stays in March');
  assert.equal(await tab.getAttribute(`${SCOPE} [role=columnheader]:first-child`, 'aria-sort'), 'descending', 'the sort kept');
  await tab.click('.fs-sched-bar button[aria-label="Previous month"]');
  await frames(tab);
  assert.deepEqual((await rows(tab)).map((r) => r.split(' | ')[0]), ['To midnight', 'Point', 'Early', 'Across'], 'title descending');
  await cell(tab, 'Early', 0).click();
  for (const k of ['Control+Home', 'Enter']) await tab.keyboard.press(k);
  assert.equal(await tab.getAttribute(`${SCOPE} [role=columnheader]:first-child`, 'aria-sort'), null, 'third activation clears the sort');
  await cell(tab, 'Point', 0).click();
  await tab.evaluate((t) => window.store.transact((d) => d.update('c', (r) => ({ ...r, start: t, end: t + 3_600_000 }))), at(5, 9));
  await frames(tab);
  assert.deepEqual((await rows(tab)).map((r) => r.split(' | ')[0]), ['Point', 'Early', 'To midnight', 'Across'], 'Early moved after Point');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Point', 'focus stays on the same cell');
  await tab.done();
});

test('APG grid keys move between cells with one Tab stop, a row drag writes nothing, and axe finds no serious violation', { skip }, async () => {
  const tab = await open(`${demo}&events=0`);
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [
    { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10) },
    { id: 'b', title: 'Beta', start: at(1, 9), end: at(1, 10) },
  ]);
  await showGrid(tab);
  const focused = () => tab.evaluate(() => [document.activeElement.getAttribute('role'), document.activeElement.textContent.replace('⋮', '')]);
  await cell(tab, 'Alpha', 0).click();
  const moves = [];
  for (const k of ['ArrowRight', 'ArrowDown', 'End', 'Home', 'ArrowUp', 'ArrowUp', 'Control+End', 'Control+Home']) {
    await tab.keyboard.press(k);
    moves.push([k, ...(await focused())]);
  }
  assert.deepEqual(moves, [
    ['ArrowRight', 'gridcell', '03/16/2026, 09:00:00 AM'],
    ['ArrowDown', 'gridcell', '03/17/2026, 09:00:00 AM'],
    ['End', 'gridcell', '03/17/2026, 10:00:00 AM'],
    ['Home', 'gridcell', 'Beta'],
    ['ArrowUp', 'gridcell', 'Alpha'],
    ['ArrowUp', 'columnheader', 'Title'],
    ['Control+End', 'gridcell', '03/17/2026, 10:00:00 AM'],
    ['Control+Home', 'columnheader', 'Title'],
  ]);
  assert.equal(await tab.$$eval(`${SCOPE} [tabindex="0"]`, (els) => els.length), 1, 'one Tab stop');
  const v = await version(tab);
  const box = await cell(tab, 'Alpha', 1).boundingBox();
  await tab.mouse.move(box.x + 10, box.y + 10);
  await tab.mouse.down();
  for (let i = 1; i <= 10; i++) await tab.mouse.move(box.x + 10, box.y + 10 + i * 20);
  await tab.mouse.up();
  assert.equal(await version(tab), v, 'no time drag in the list');
  assert.deepEqual(await axe(tab), []);
  await tab.done();
});
