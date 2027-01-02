// Keyboard entry of every time representation in Grid cells (test/grid-time-editor-fixture, a Berlin
// Grid in a Seoul browser). Each cell opens the shared editor of @flowact/time-editor; a typed value is written in
// the notation the field read, and a commit that keeps the value writes nothing. axe finds no serious violation in the
// editor's error and day-off states.
// Real keyboard and clipboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { HOSTS, shownGrid } from './host-date-grid.mjs';
import { BROWSER, sectionKeys, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
const ORDER = ['name', 'due', 'created', 'start', 'meet', 'local', 'estimate', 'spent'];
const START = [
  { id: 'a', name: 'Alpha', due: '2026-12-18', created: '2026-10-05T09:12:40.118+0100', start: 1791187200000, meet: '2026-11-10T12:00', local: '2026-03-10T09:00', zone: 'America/New_York', estimate: '1d 4h', spent: 5400 },
  { id: 'b', name: 'Beta', due: '2026-12-19', created: '2026-10-06T16:30:00+01:00', start: '1791187200000', meet: '2026-11-10T12:00:00', local: '2026-03-10T09:00', zone: 'America/New_York', estimate: '1.5h', spent: '5400' },
];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-time-editor-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1400, height: 600 }, locale: 'en-US', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + search);
  await tab.waitForFunction(() => window.grid);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
const version = (tab) => tab.evaluate(() => window.store.version);
const focusOn = async (tab, row, col) => {
  await tab.evaluate(([r, d]) => window.grid.focusCell(r, d), [row, ORDER.indexOf(col)]);
  await frames(tab);
};
/** The open editor's input: type, value, accessible name, whether it has focus, and its full description. */
const editor = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    if (!el) return null;
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    const description = ids.map((id) => document.getElementById(id)?.textContent ?? '').filter(Boolean).join(' ');
    return { type: el.type, value: el.value, label: el.getAttribute('aria-label'), focused: document.activeElement === el, description };
  });
/** Opens the editor on a cell with F2, types `keys` (a string is typed, an array of strings pressed one by one), and commits with Enter. */
async function enter(tab, row, col, ...keys) {
  await focusOn(tab, row, col);
  await tab.keyboard.press('F2');
  for (const k of keys) {
    if (Array.isArray(k)) for (const p of k) await tab.keyboard.press(p);
    else await tab.keyboard.type(k);
  }
  const shown = await editor(tab);
  await tab.keyboard.press('Enter');
  await frames(tab);
  return shown;
}
const changed = (i, patch) => ({ ...START[i], ...patch });

test('a commit that keeps the shown value writes nothing for any representation', { skip }, async () => {
  const tab = await open();
  const v0 = await version(tab);
  for (const row of [0, 1]) for (const col of ORDER.slice(1)) await enter(tab, row, col);
  assert.equal(await version(tab), v0, 'no write');
  assert.deepEqual(await records(tab), START, 'every raw value as read, 1.5h included');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('date only: typed by section, written as YYYY-MM-DD; a day off is noted, not refused', { skip }, async () => {
  const tab = await open();
  const shown = await enter(tab, 0, 'due', ...sectionKeys(sections('12242026'), 'ArrowRight'));
  assert.deepEqual([shown.type, shown.value, shown.label, shown.focused], ['date', '2026-12-24', 'Due', true]);
  assert.deepEqual((await records(tab))[0], changed(0, { due: '2026-12-24' }));
  const off = await enter(tab, 0, 'due', ...sectionKeys(sections('12262026'), 'ArrowRight'));
  assert.equal(off.description, 'Non-working day', 'Saturday in the grid calendar');
  assert.deepEqual((await records(tab))[0], changed(0, { due: '2026-12-26' }), 'display only');
  await tab.done();
});

test('time with offset: written as an instant in the grid zone, in the offset form and fraction the record had', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'created', ...sectionKeys(sections('10062026', '111240A'), 'ArrowRight'));
  assert.equal(a.type, 'datetime-local');
  assert.equal(a.value, '2026-10-06T11:12:40');
  assert.equal(a.description, 'Europe/Berlin (UTC+02:00)');
  const b = await enter(tab, 1, 'created', ...sectionKeys(sections('10262026', '1730'), 'ArrowRight'));
  assert.equal(b.description, 'Europe/Berlin (UTC+01:00)', 'after the DST change');
  assert.deepEqual(await records(tab), [changed(0, { created: '2026-10-06T11:12:40.118+0200' }), changed(1, { created: '2026-10-26T17:30:00+01:00' })]);
  await tab.done();
});

test('epoch: written as ms in the raw type the record had, number or digit string', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'start', ...sectionKeys(sections('10072026', '1430'), 'ArrowRight'));
  assert.deepEqual([a.type, a.value], ['datetime-local', '2026-10-07T14:30']);
  await enter(tab, 1, 'start', ...sectionKeys(sections('10072026', '1430'), 'ArrowRight'));
  const ms = Date.UTC(2026, 9, 7, 12, 30);
  assert.deepEqual(await records(tab), [changed(0, { start: ms }), changed(1, { start: String(ms) })]);
  await tab.done();
});

test('floating: no zone shown, the wall clock written as typed with the seconds the record had', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'meet', ...sectionKeys(sections('11102026', '1300'), 'ArrowRight'));
  assert.deepEqual([a.type, a.description], ['datetime-local', 'Same time in every time zone']);
  await enter(tab, 1, 'meet', ...sectionKeys(sections('11102026', '1300'), 'ArrowRight'));
  assert.deepEqual(await records(tab), [changed(0, { meet: '2026-11-10T13:00' }), changed(1, { meet: '2026-11-10T13:00:00' })]);
  await focusOn(tab, 0, 'meet');
  await tab.keyboard.press('Delete');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal((await records(tab))[0].meet, null);
  const empty = await enter(tab, 0, 'meet', ...sectionKeys(sections('11112026', '0900'), 'ArrowRight'));
  assert.deepEqual([empty.type, empty.description], ['datetime-local', 'Same time in every time zone'], 'an empty cell of a floating column');
  assert.equal((await records(tab))[0].meet, '2026-11-11T09:00:00');
  await tab.done();
});

test('named zone: Berlin wall clock typed, the record zone shown and its wall clock written', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'local', ...sectionKeys(sections('03102026', '1500'), 'ArrowRight'));
  assert.equal(a.value, '2026-03-10T15:00');
  assert.deepEqual((await records(tab))[0], changed(0, { local: '2026-03-10T10:00' }), 'New York is already on daylight time');
  assert.equal(a.description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-04:00)', 'the display zone before Berlin changes clocks, then the record zone');
  await tab.done();
});

test('work duration: typed in work units, written as the field format writes them; a typed key replaces the text', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'estimate', ['ControlOrMeta+A'], '2d 1h');
  assert.deepEqual([a.type, a.value, a.description, a.label], ['text', '2d 1h', '= 17 h of work at 8 h a day', 'Estimate']);
  await focusOn(tab, 1, 'estimate');
  await tab.keyboard.press('3');
  await tab.keyboard.type('h');
  assert.equal((await editor(tab)).value, '3h');
  await tab.keyboard.press('Tab');
  await frames(tab);
  assert.deepEqual(await records(tab), [changed(0, { estimate: '2d 1h' }), changed(1, { estimate: '3h' })]);
  await tab.done();
});

test('a printable key starts the edit in every editor without a page error, and the typed value is written', { skip }, async () => {
  const tab = await open();
  const type = async (row, col, keys) => {
    await focusOn(tab, row, col);
    await tab.keyboard.press(keys[0]);
    await tab.keyboard.type(keys.slice(1));
    await tab.keyboard.press('Enter');
    await frames(tab);
  };
  await type(0, 'name', 'Zed');
  await type(0, 'due', 'x');
  await type(0, 'created', 'x');
  await type(0, 'estimate', '3h');
  await type(0, 'spent', '2h');
  await type(1, 'spent', '4h');
  assert.deepEqual(tab.errors, []);
  assert.deepEqual(await records(tab), [changed(0, { name: 'Zed', estimate: '3h', spent: 7200 }), changed(1, { spent: '14400' })], 'a letter is no part of a date');
  await tab.done();
});

test('a date typed over a selected cell is the one saved, and a year of two digits is refused', { skip }, async () => {
  for (const search of ['', '?segments']) {
    const tab = await open(search);
    const native = search === '' && BROWSER === 'firefox';
    const type = async (text) => {
      await focusOn(tab, 0, 'due');
      // Firefox drops the key that opens its own date input, so the cell opens with F2 only.
      if (native) {
        await tab.keyboard.type(text);
        assert.equal(await editor(tab), null);
        await tab.keyboard.press('F2');
      }
      await tab.keyboard.type(text);
      await tab.keyboard.press('Enter');
      await frames(tab);
    };
    await type('2/15/2027');
    assert.deepEqual(await records(tab), [changed(0, { due: '2027-02-15' }), START[1]], search);
    await type('3/16/27');
    if (native) assert.equal((await records(tab))[0].due, '2027-03-16', 'Firefox reads the century itself');
    else {
      assert.equal((await records(tab))[0].due, '2027-02-15');
      assert.match((await editor(tab)).description, /complete/);
    }
    await tab.done();
  }
});

test('elapsed duration: typed in hours and minutes, written as seconds of the raw type the record had', { skip }, async () => {
  const tab = await open();
  const a = await enter(tab, 0, 'spent', ['ControlOrMeta+A'], '2h 15m');
  assert.deepEqual([a.value, a.description], ['2h 15m', '= 2 h 15 min of clock time']);
  await enter(tab, 1, 'spent', ['ControlOrMeta+A'], '2h 15m');
  assert.deepEqual(await records(tab), [changed(0, { spent: 8100 }), changed(1, { spent: '8100' })]);
  await tab.done();
});

test('a duration cell shows its units, pastes them, and rejects text that is not a length', { skip }, async () => {
  const tab = await open();
  const text = (row, col) => tab.evaluate(([r, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${r + 2}"] [aria-colindex="${d}"]`)?.textContent, [row, ORDER.indexOf(col) + 1]);
  assert.deepEqual([await text(0, 'estimate'), await text(1, 'estimate'), await text(0, 'spent')], ['1d 4h', '1h 30m', '1h 30m']);
  const cell = (row, col) => tab.locator(`.fs-grid-body [aria-rowindex="${row + 2}"] [aria-colindex="${ORDER.indexOf(col) + 1}"]`);
  await cell(1, 'estimate').click();
  await tab.evaluate(() => navigator.clipboard.writeText('1w'));
  await tab.keyboard.press('ControlOrMeta+v');
  await cell(1, 'spent').click();
  await tab.evaluate(() => navigator.clipboard.writeText('1d'));
  await tab.keyboard.press('ControlOrMeta+v');
  await tab.waitForFunction(() => document.querySelector('.fs-grid-live').textContent.includes('"1d" is not a length'), null, { timeout: 5000 });
  assert.deepEqual(await records(tab), [START[0], changed(1, { estimate: '1w' })], 'a day of clock time is refused');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a partly entered time keeps the editor open and writes nothing; Escape leaves the record as it was', { skip }, async () => {
  const tab = await open();
  const v0 = await version(tab);
  await focusOn(tab, 0, 'created');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Enter');
  const e = await editor(tab);
  assert.equal(e?.focused, true, 'still editing');
  assert.match(e.description, /Enter a complete value/);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-editor input').getAttribute('aria-invalid')), 'true');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null);
  assert.equal(await version(tab), v0);
  assert.deepEqual(await records(tab), START);
  await tab.done();
});

const AXE = new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname;
/** axe over the page reports no serious or critical violation. */
async function noSeriousAxe(tab, why) {
  await tab.addScriptTag({ path: AXE });
  const ids = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id));
  assert.deepEqual(ids, [], `axe: ${why}`);
}

test('axe finds no serious violation with the editor open on a partly entered time, a wrong length, or a day off', { skip }, async () => {
  const tab = await open();
  await focusOn(tab, 0, 'created');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Enter');
  assert.match((await editor(tab)).description, /Enter a complete value/);
  await noSeriousAxe(tab, 'partly entered');
  await tab.keyboard.press('Escape');

  await focusOn(tab, 0, 'spent');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1d');
  await tab.keyboard.press('Enter');
  const d = await editor(tab);
  assert.equal(d?.focused, true, 'a day of clock time keeps the editor open');
  assert.match(d.description, /^Enter hours and minutes such as 12h 30m/);
  await noSeriousAxe(tab, 'wrong length');
  await tab.keyboard.press('Escape');

  await focusOn(tab, 0, 'due');
  await tab.keyboard.press('F2');
  await typeSections(tab, sections('12262026'), 'ArrowRight');
  assert.equal((await editor(tab)).description, 'Non-working day');
  await noSeriousAxe(tab, 'day off');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await records(tab), START);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a refused length is described and announced by why it is refused, not as a partly entered value', { skip }, async () => {
  const tab = await open();
  await focusOn(tab, 0, 'spent');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1d');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-live').textContent.replaceAll('\u200B', '')), 'Enter hours and minutes such as 12h 30m');
  const e = await editor(tab);
  assert.deepEqual([e.description, e.focused], ['Enter hours and minutes such as 12h 30m', true], 'said once, the editor open');
  assert.equal(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-editor :is(span, div):not(:has(*))')].filter((el) => el.checkVisibility() && el.textContent === 'Enter hours and minutes such as 12h 30m').length), 1, 'shown once');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('2h');
  assert.equal((await editor(tab)).description, '= 2 h of clock time', 'a fix clears the reason');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null);
  assert.deepEqual(await records(tab), [changed(0, { spent: 7200 }), START[1]]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test("a custom editor's read that throws keeps the editor open with the thrown message; one that returns commits", { skip }, async () => {
  const tab = await open();
  await focusOn(tab, 0, 'name');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('alpha');
  await tab.keyboard.press('Enter');
  const e = await editor(tab);
  assert.deepEqual([e?.focused, e.description], [true, 'Start with a capital letter']);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-live').textContent.replaceAll('\u200B', '')), 'Start with a capital letter');
  assert.deepEqual(await records(tab), START, 'nothing written');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('Alef');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null);
  assert.deepEqual(await records(tab), [changed(0, { name: 'Alef' }), START[1]]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test("a date cell editor's date grid shows the grid's locale, calendarSystem and weekStart, built in or built on ctx.time, and a pick saves the same ISO date in any of them", { skip }, async () => {
  for (const [weekStart, { search, locale, calendar }] of HOSTS.entries()) {
    for (const custom of ['', '&custom']) {
      const name = `${search}&weekStart=${weekStart + 1}${custom}`;
      const tab = await open(name);
      await focusOn(tab, 0, 'due');
      await tab.keyboard.press('F2');
      await tab.keyboard.press('Alt+ArrowDown');
      const shown = await shownGrid(tab, locale, calendar);
      assert.equal(shown.calendar, calendar, name);
      assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
      assert.deepEqual(shown.starts, [weekStart + 1], `${name}: rows start on the grid's weekStart`);
      assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the grid's locale from weekStart`);
      await tab.keyboard.press('ArrowDown');
      await tab.keyboard.press('Enter');
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.deepEqual(await records(tab), [changed(0, { due: '2026-12-25' }), START[1]], `${name}: the same saved diff`);
      assert.deepEqual(tab.errors, []);
      await tab.done();
    }
  }
});

test('header date filter opens the range grid; picking a week sets from and to; keyboard only', { skip }, async () => {
  const tab = await open('?dateGrid&filters');
  const where = () => tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
  await tab.evaluate((col) => window.grid.focusCell(-1, col), ORDER.indexOf('due'));
  await tab.keyboard.press('Enter');
  assert.equal(await where(), 'Due from');
  await tab.keyboard.press('Alt+ArrowDown');
  const dialog = await tab.evaluate(() => {
    const d = document.activeElement.closest('[role=dialog]');
    return { name: d?.getAttribute('aria-label'), months: d?.querySelectorAll('table').length, picks: [...d.querySelectorAll('button')].map((b) => b.textContent).filter((t) => t.startsWith('Choose all')).length };
  });
  assert.deepEqual(dialog, { name: 'Choose Due dates', months: 2, picks: 2 }, 'a range grid of two months with month and year picks');
  // Shift+Enter picks the ISO week holding the focused day, Monday to Sunday.
  await tab.keyboard.press('ArrowDown');
  const day = Number(await tab.evaluate(() => document.activeElement.dataset.day));
  await tab.keyboard.press('Shift+Enter');
  await frames(tab);
  const iso = (d) => new Date(d * 86_400_000).toISOString().slice(0, 10);
  const monday = day - ((new Date(day * 86_400_000).getUTCDay() + 6) % 7);
  assert.deepEqual(await tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getColumnState().filters))), { due: { kind: 'date', from: iso(monday), to: iso(monday + 6) } });
  assert.equal(await where(), 'Due from', 'focus back on the input that opened the grid');
  await tab.keyboard.press('Tab');
  assert.equal(await where(), 'Due to', 'Tab still cycles the cell editors');
  assert.deepEqual(tab.errors, []);
  await tab.done();
  const plain = await open('?filters');
  assert.equal(await plain.evaluate(() => document.querySelectorAll('.fs-grid-fcell .fs-time-picker-button').length), 0, 'no date grid without dateGrid');
  await plain.done();
});

test('a grid weekStart outside 0 to 6 throws RangeError as the grid is made', { skip }, async () => {
  const tab = await open();
  const errors = await tab.evaluate(() =>
    [7, -1, 1.5].map((weekStart) => {
      try {
        window.createGrid(document.createElement('div'), { source: window.store, columns: [], weekStart });
      } catch (e) {
        return e.name;
      }
    }),
  );
  assert.deepEqual(errors, ['RangeError', 'RangeError', 'RangeError']);
  await tab.done();
});
