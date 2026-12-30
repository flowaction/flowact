// Keyboard entry of the time representations in the Kanban card editor (test/kanban-time-editor-fixture,
// a Berlin board in a Seoul browser). Each time field opens the shared editor of @flowact/time-editor; a typed value
// is saved in the notation the field read, and a save that keeps the value writes nothing. Tab alone reaches a time
// input, and clearing it writes null under that key only.
// Real keyboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { HOSTS, shownGrid } from './host-date-grid.mjs';
import { ENTER_IN_HALF_SUBMITS, sectionKeys, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
const INPUTS = ['Due', 'Created', 'Start', 'Meet', 'Local', 'Timeline start', 'Timeline end', 'Estimate', 'Spent', 'Call'];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('kanban-time-editor-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

let start;
async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + search);
  await tab.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  start ??= await records(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
const version = (tab) => tab.evaluate(() => window.store.version);
const dialog = (tab) => tab.$('dialog[open]').then((h) => h !== null);
const alert = (tab) => tab.$eval('dialog[open] [role=alert]', (e) => e.textContent);
/** The editor's input named `label`: type, value, whether it has focus, its invalid mark, and its full description. */
const input = (tab, label) =>
  tab.evaluate((label) => {
    const el = document.querySelector(`dialog[open] input[aria-label="${label}"]`);
    if (!el) return null;
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    const description = ids.map((id) => document.getElementById(id)?.textContent ?? '').filter(Boolean).join(' ');
    return { type: el.type, value: el.value, focused: document.activeElement === el, invalid: el.getAttribute('aria-invalid'), description };
  }, label);
/** Opens card `id`'s editor with Enter and focuses the input named `label`. */
async function openOn(tab, id, label) {
  await tab.evaluate((id) => window.kanban.focusCard(id), id);
  await tab.keyboard.press('Enter');
  await tab.focus(`dialog[open] input[aria-label="${label}"]`);
}
/** Types `keys` into card `id`'s input named `label` (a string is typed, an array pressed key by key) and saves with Enter. */
async function enter(tab, id, label, ...keys) {
  await openOn(tab, id, label);
  for (const k of keys) {
    if (Array.isArray(k)) for (const p of k) await tab.keyboard.press(p);
    else await tab.keyboard.type(k);
  }
  const shown = await input(tab, label);
  if (!ENTER_IN_HALF_SUBMITS) await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.equal(await dialog(tab), false, `${label} saved`);
  return shown;
}
const changed = (i, patch) => ({ ...start[i], ...patch });

test('a save that keeps every shown time writes nothing, from any input', { skip }, async () => {
  const tab = await open();
  const v0 = await version(tab);
  await openOn(tab, 'a', 'Due');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const axe = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id));
  assert.deepEqual(axe, [], 'axe with the time fields open');
  assert.equal(await tab.$eval('dialog[open] [role=group]', (g) => g.getAttribute('aria-label')), 'Timeline');
  await tab.keyboard.press('Escape');
  for (const id of ['a', 'b']) for (const label of INPUTS) await enter(tab, id, label);
  assert.equal(await version(tab), v0, 'no write');
  assert.deepEqual(await records(tab), start, 'every raw value as read, 1.5h and the fraction of a second included');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('date only: typed by section, saved as YYYY-MM-DD; a day off is noted, not refused', { skip }, async () => {
  const tab = await open();
  const shown = await enter(tab, 'a', 'Due', ...sectionKeys(sections('12242026'), 'ArrowRight'));
  assert.deepEqual([shown.type, shown.value, shown.focused], ['date', '2026-12-24', true]);
  assert.deepEqual((await records(tab))[0], changed(0, { due: '2026-12-24' }));
  const off = await enter(tab, 'a', 'Due', ...sectionKeys(sections('12262026'), 'ArrowRight'));
  assert.equal(off.description, 'Non-working day', 'Saturday in the board calendar');
  assert.deepEqual((await records(tab))[0], changed(0, { due: '2026-12-26' }), 'display only');
  await tab.done();
});

test('time with offset: saved as an instant in the board zone, in the offset form and fraction the record had', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 'a', 'Created', ...sectionKeys(sections('10062026', '111240A'), 'ArrowRight'));
  assert.deepEqual([a.type, a.value, a.description], ['datetime-local', '2026-10-06T11:12:40.118', 'Europe/Berlin (UTC+02:00)'], 'the fraction stays from the record');
  const b = await enter(tab, 'b', 'Created', ...sectionKeys(sections('10262026', '1730'), 'ArrowRight'));
  assert.equal(b.description, 'Europe/Berlin (UTC+01:00)', 'after the DST change');
  assert.deepEqual(await records(tab), [changed(0, { created: '2026-10-06T11:12:40.118+0200' }), changed(1, { created: '2026-10-26T17:30:00+01:00' })]);
  await tab.done();
});

test('epoch: saved as ms in the raw type the record had, number or digit string', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 'a', 'Start', ...sectionKeys(sections('10072026', '1430'), 'ArrowRight'));
  assert.deepEqual([a.type, a.value], ['datetime-local', '2026-10-07T14:30']);
  await enter(tab, 'b', 'Start', ...sectionKeys(sections('10072026', '1430'), 'ArrowRight'));
  const ms = Date.UTC(2026, 9, 7, 12, 30);
  assert.deepEqual(await records(tab), [changed(0, { start: ms }), changed(1, { start: String(ms) })]);
  await tab.done();
});

test('floating: no zone shown, the wall clock saved as typed with the seconds the record had', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 'a', 'Meet', ...sectionKeys(sections('11102026', '1300'), 'ArrowRight'));
  assert.deepEqual([a.type, a.description], ['datetime-local', 'Same time in every time zone']);
  await enter(tab, 'b', 'Meet', ...sectionKeys(sections('11102026', '1300'), 'ArrowRight'));
  assert.deepEqual(await records(tab), [changed(0, { meet: '2026-11-10T13:00' }), changed(1, { meet: '2026-11-10T13:00:00' })]);
  await tab.done();
});

test('named zone: Berlin wall clock typed, the record zone shown and its wall clock saved', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 'a', 'Local', ...sectionKeys(sections('03102026', '1500'), 'ArrowRight'));
  assert.equal(a.value, '2026-03-10T15:00');
  assert.deepEqual((await records(tab))[0], changed(0, { local: '2026-03-10T10:00' }), 'New York is already on daylight time');
  assert.equal(a.description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)');
  await tab.done();
});

// 2026-11-01 01:00 to 01:59 occurs twice in New York. Berlin is already on standard time, so its wall clock tells
// them apart: 06:30 is the first 01:30 (EDT) and 07:30 the second (EST).
test('DST overlap in the record zone: an offset saves the second 01:30, a wall clock alone saves the first and refuses the second', { skip }, async () => {
  const tab = await open();
  const first = await enter(tab, 'a', 'Call', ...sectionKeys(sections('11012026', '0630A'), 'ArrowRight'));
  assert.equal(first.description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00) Non-working day', 'a Sunday');
  assert.equal((await records(tab))[0].call, '2026-11-01T01:30-04:00');
  const second = await enter(tab, 'a', 'Call', ...sectionKeys(sections('11012026', '0730A'), 'ArrowRight'));
  assert.equal(second.description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-05:00) Non-working day', 'a Sunday');
  assert.equal((await records(tab))[0].call, '2026-11-01T01:30-05:00');
  await openOn(tab, 'a', 'Call');
  assert.equal((await input(tab, 'Call')).value, '2026-11-01T07:30', 'reopened on the second 01:30');
  await tab.keyboard.press('Escape');

  await enter(tab, 'a', 'Local', ...sectionKeys(sections('11012026', '0630A'), 'ArrowRight'));
  assert.equal((await records(tab))[0].local, '2026-11-01T01:30', 'the first 01:30 is the one a wall clock names');
  const saved = await records(tab);
  const v = await version(tab);
  await openOn(tab, 'a', 'Local');
  await typeSections(tab, sections('11012026', '0730A'), 'ArrowRight');
  if (!ENTER_IN_HALF_SUBMITS) await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.equal(await dialog(tab), true, 'the second 01:30 is not saved: the editor stays open');
  assert.equal(await alert(tab), 'This time occurs twice in America/New_York and this field can save only the earlier one');
  assert.equal((await input(tab, 'Local')).value, '2026-11-01T07:30', 'the typed value stays');
  assert.equal(await version(tab), v, 'no write');
  assert.deepEqual(await records(tab), saved);
  await tab.keyboard.press('Escape');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('range: each end shows the zone its own field saves in, one zone per input where both are the same', { skip }, async () => {
  const tab = await open();
  await openOn(tab, 'a', 'Trip start');
  assert.equal((await input(tab, 'Trip start')).description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)');
  assert.equal((await input(tab, 'Trip end')).description, 'Europe/Berlin (UTC+01:00) Saved in Europe/London (UTC+00:00)', 'the end field keeps London');
  await tab.keyboard.press('Escape');
  const end = await enter(tab, 'a', 'Trip end', ...sectionKeys(sections('03122026', '1900'), 'ArrowRight'));
  assert.equal(end.value, '2026-03-12T19:00');
  assert.deepEqual((await records(tab))[0], changed(0, { back: '2026-03-12T18:00' }), '19:00 in Berlin is 18:00 in London');
  await openOn(tab, 'b', 'Trip start');
  assert.equal((await input(tab, 'Trip start')).description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)');
  assert.equal((await input(tab, 'Trip end')).description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)');
  await tab.keyboard.press('Escape');
  await tab.done();
});

test('range: a zoned start beside a floating end; a gap time on the floating end is typed as is', { skip }, async () => {
  const tab = await open();
  const update = (patch) => tab.evaluate((p) => window.store.transact((d) => d.update('a', p)), patch);
  await update({ backZone: undefined });
  await openOn(tab, 'a', 'Trip end');
  assert.equal((await input(tab, 'Trip start')).description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)', 'a zoned start beside a floating end');
  await tab.keyboard.press('Escape');
  const floatingEnd = await enter(tab, 'a', 'Trip end', ...sectionKeys(sections('03292026', '0230A'), 'ArrowRight'));
  assert.deepEqual([floatingEnd.type, floatingEnd.description], ['datetime-local', 'Same time in every time zone Non-working day'], 'no zone and no gap note on the floating end, a Sunday');
  assert.equal((await records(tab))[0].back, '2026-03-29T02:30', 'the floating wall clock as typed');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('range: a floating start beside a zoned end; a gap time on the zoned end is noted and orders by its saved instant', { skip }, async () => {
  const tab = await open();
  const update = (patch) => tab.evaluate((p) => window.store.transact((d) => d.update('a', p)), patch);
  // Berlin skips 02:00 to 03:00 on 2026-03-29: a typed 02:30 saves as 03:30 CEST, 01:30 UTC, 02:30 in London (BST).
  await update({ zone: undefined, backZone: 'Europe/London', leave: '2026-03-29T03:00', back: '2026-03-29T09:00' });
  await openOn(tab, 'a', 'Trip start');
  assert.equal((await input(tab, 'Trip start')).description, 'Same time in every time zone Non-working day', 'a floating start beside a zoned end, a Sunday');
  await tab.keyboard.press('Escape');
  const zonedEnd = await enter(tab, 'a', 'Trip end', ...sectionKeys(sections('03292026', '0230A'), 'ArrowRight'));
  assert.equal(zonedEnd.description, 'Europe/Berlin (UTC+02:00) Saved in Europe/London (UTC+01:00) Skipped by a clock change, taken as 03:30 Non-working day');
  assert.equal(zonedEnd.invalid, null, '03:30 CEST is after the floating 03:00 in Berlin');
  assert.equal((await records(tab))[0].back, '2026-03-29T02:30', 'the London wall clock of the saved instant');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('range: start and end in one group, saved into the one value; an end before the start keeps the editor open', { skip }, async () => {
  const tab = await open();
  const end = await enter(tab, 'a', 'Timeline end', ...sectionKeys(sections('12112026'), 'ArrowRight'));
  assert.deepEqual([end.type, end.value], ['date', '2026-12-11']);
  await openOn(tab, 'b', 'Timeline start');
  await typeSections(tab, sections('12082026'), 'ArrowRight');
  await tab.focus('dialog[open] input[aria-label="Timeline end"]');
  await typeSections(tab, sections('12092026'), 'ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await dialog(tab), false, 'both ends saved at once');
  assert.deepEqual(await records(tab), [changed(0, { timeline: { from: '2026-12-01', to: '2026-12-11' } }), changed(1, { timeline: { from: '2026-12-08', to: '2026-12-09' } })]);

  const v0 = await version(tab);
  await openOn(tab, 'a', 'Timeline end');
  await typeSections(tab, sections('11202026'), 'ArrowRight');
  await tab.keyboard.press('Enter');
  assert.ok(await dialog(tab), 'a reversed range keeps the editor open');
  assert.equal(await alert(tab), 'End is before the start');
  const e = await input(tab, 'Timeline end');
  assert.deepEqual([e.focused, e.invalid, e.description], [true, 'true', 'End is before the start']);
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v0, 'no write');
  await tab.done();
});

test('work and elapsed durations: typed in their units, saved as the field format writes them', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 'a', 'Estimate', ['ControlOrMeta+A'], '2d 1h');
  assert.deepEqual([a.type, a.value, a.description], ['text', '2d 1h', '= 17 h of work at 8 h a day']);
  await enter(tab, 'b', 'Estimate', ['ControlOrMeta+A'], '3h');
  const s = await enter(tab, 'a', 'Spent', ['ControlOrMeta+A'], '2h 15m');
  assert.deepEqual([s.value, s.description], ['2h 15m', '= 2 h 15 min of clock time']);
  await enter(tab, 'b', 'Spent', ['ControlOrMeta+A'], '2h 15m');
  assert.deepEqual(await records(tab), [changed(0, { estimate: '2d 1h', spent: 8100 }), changed(1, { estimate: '3h', spent: '8100' })]);

  const v0 = await version(tab);
  await openOn(tab, 'a', 'Spent');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1d');
  await tab.keyboard.press('Enter');
  assert.ok(await dialog(tab), 'a day of clock time is refused');
  assert.equal(await alert(tab), 'Enter hours and minutes such as 12h 30m');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v0);
  await tab.done();
});

test('a partly entered time keeps the editor open with its message and writes nothing; Escape leaves the record as it was', { skip }, async () => {
  const tab = await open();
  const v0 = await version(tab);
  await openOn(tab, 'a', 'Created');
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Enter');
  assert.ok(await dialog(tab), 'still editing');
  assert.equal(await alert(tab), 'Enter a complete value');
  const c = await input(tab, 'Created');
  assert.deepEqual([c.focused, c.invalid], [true, 'true']);
  assert.match(c.description, /Enter a complete value/);
  await tab.keyboard.press('Escape');
  assert.equal(await dialog(tab), false);
  assert.equal(await version(tab), v0);
  assert.deepEqual(await records(tab), start);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/** Records each patch the next saves write, as [id, patch]. */
const spyPatches = (tab) =>
  tab.evaluate(() => {
    const transact = window.store.transact;
    window.patches = [];
    window.store.transact = (write, o) => transact((d) => write({ ...d, update: (id, p) => (window.patches.push([id, p]), d.update(id, p)) }), o);
  });
/**
 * Opens card `id`'s editor with Enter and presses Tab until the input named `label` has focus. Up to 80 presses: in
 * Firefox each date part of an input is a stop and each group has its picker toggle, 42 stops to Timeline end.
 */
async function tabTo(tab, id, label) {
  await tab.evaluate((id) => window.kanban.focusCard(id), id);
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 80 && !(await input(tab, label))?.focused; i++) await tab.keyboard.press('Tab');
  assert.equal((await input(tab, label))?.focused, true, `Tab reaches ${label}`);
}
const CLEAR = ['Backspace', 'ArrowRight', 'Backspace', 'ArrowRight', 'Backspace'];

test('Tab alone reaches a time input; its sections cleared save null, the patch holding only that key', { skip }, async () => {
  const tab = await open();
  await spyPatches(tab);
  await tabTo(tab, 'a', 'Due');
  for (const k of CLEAR) await tab.keyboard.press(k);
  assert.deepEqual(await input(tab, 'Due'), { type: 'date', value: '', focused: true, invalid: null, description: '' }, 'empty, not partly entered');
  await tab.keyboard.press('Enter');
  assert.equal(await dialog(tab), false, 'saved');
  assert.deepEqual(await tab.evaluate(() => window.patches), [['a', { due: null }]]);

  await tabTo(tab, 'b', 'Timeline end');
  for (const k of CLEAR) await tab.keyboard.press(k);
  await tab.keyboard.press('Enter');
  assert.equal(await dialog(tab), false, 'a range with one end saved');
  assert.deepEqual(await tab.evaluate(() => window.patches.slice(1)), [['b', { timeline: { from: '2026-12-07', to: null } }]]);
  assert.deepEqual(await records(tab), [changed(0, { due: null }), changed(1, { timeline: { from: '2026-12-07', to: null } })]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test("the default editor's date grid shows the board's locale, calendarSystem and weekStart, and a pick saves the same ISO date in any of them", { skip }, async () => {
  for (const [weekStart, { search, locale, calendar }] of HOSTS.entries()) {
    const name = `${search}&weekStart=${weekStart + 1}`;
    const tab = await open(name);
    await openOn(tab, 'a', 'Due');
    await tab.keyboard.press('Alt+ArrowDown');
    const shown = await shownGrid(tab, locale, calendar);
    assert.equal(shown.calendar, calendar, name);
    assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
    assert.deepEqual(shown.starts, [weekStart + 1], `${name}: rows start on the board's weekStart`);
    assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the board's locale from weekStart`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    assert.equal(await dialog(tab), false, `${name}: saved`);
    assert.deepEqual(await records(tab), [changed(0, { due: '2026-12-25' }), start[1]], `${name}: the same saved diff`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});
