// Keyboard entry of each time representation in the Gantt task grid (test/gantt-time-editor-fixture, a
// Berlin Gantt under autoSchedule in a Seoul browser). Each time cell opens the shared editor of @flowact/time-editor
// in the Gantt's zone, notes the days off of the task's calendar, and writes in the notation the field read; scheduling
// then moves the successor. A commit that keeps the value writes nothing. A split task's cells move, resize or clear its
// segments. axe finds no serious violation in the editor's day-off and refused states.
// Real keyboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { HOSTS, shownGrid } from './host-date-grid.mjs';
import { BROWSER, sectionKeys, sections } from './native-sections.mjs';

const skip = browserSkip();
const COL = { start: 2, end: 3, duration: 4 };
/** The time columns of each representation (scenario.js). */
const REPS = { minute: ['start', 'end', 'duration'], split: ['start', 'end', 'duration'], date: ['start', 'end'], offset: ['start', 'end', 'duration'], epoch: ['start', 'end', 'duration'], floating: ['start', 'end'], zone: ['start', 'end'] };

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-time-editor-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 500 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${query}`);
  await tab.waitForFunction(() => window.gantt);
  tab.errors = errors;
  tab.start = await records(tab);
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
const version = (tab) => tab.evaluate(() => window.store.version);
/** The open editor's input: type, value, accessible name, whether it has focus, and its full description. */
const editor = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    if (!el) return null;
    const ids = (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    const description = ids.map((id) => document.getElementById(id)?.textContent ?? '').filter(Boolean).join(' ');
    return { type: el.type, value: el.value, label: el.getAttribute('aria-label'), focused: document.activeElement === el, description };
  });
/** Opens the editor on a task's cell with F2 and types `keys` (a string is typed, an array of strings pressed one by one). */
async function type(tab, task, col, ...keys) {
  await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${task}")) [aria-colindex="${COL[col]}"]`).click();
  await tab.keyboard.press('F2');
  for (const k of keys) {
    if (Array.isArray(k)) for (const p of k) await tab.keyboard.press(p);
    else await tab.keyboard.type(k);
  }
  return editor(tab);
}
/** `type`, then Enter. Returns the editor as it was before the commit. */
async function enter(tab, task, col, ...keys) {
  const shown = await type(tab, task, col, ...keys);
  await tab.keyboard.press('Enter');
  await frames(tab);
  return shown;
}
/** The fixture records with `patches` (by task id) applied. */
const patched = (tab, patches) => tab.start.map((r) => ({ ...r, ...patches[r.id] }));

test('a commit that keeps the shown value writes nothing, in every representation', { skip }, async () => {
  for (const rep of Object.keys(REPS)) {
    const tab = await open(`rep=${rep}`);
    const v0 = await version(tab);
    for (const task of ['A', 'B', 'C']) for (const col of REPS[rep]) await enter(tab, task, col);
    assert.equal(await version(tab), v0, `${rep}: no write`);
    assert.deepEqual(await records(tab), tab.start, `${rep}: every raw value as read`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('engine minutes: shown floating, a work length in units saved as work minutes, the successor moved; an end rewrites the length', { skip }, async () => {
  const tab = await open('rep=minute');
  const start = await type(tab, 'A', 'start');
  assert.deepEqual([start.type, start.value, start.label, start.description], ['datetime-local', '2026-11-02T09:00', 'Start', 'Same time in every time zone']);
  await tab.keyboard.press('Escape');
  const d = await enter(tab, 'A', 'duration', ['ControlOrMeta+A'], '4d');
  assert.deepEqual([d.type, d.value, d.description], ['text', '4d', '= 32 h of work at 8 h a day']);
  const M = (day, h) => Date.UTC(2026, 10, day, h) / 60_000;
  assert.deepEqual(await records(tab), patched(tab, { A: { duration: 1920, end: M(5, 17) }, B: { start: M(6, 9), end: M(6, 17) } }));
  await enter(tab, 'C', 'end', ...sectionKeys(sections('11072026', '1900'), 'ArrowRight'));
  assert.deepEqual(
    await records(tab),
    patched(tab, { A: { duration: 1920, end: M(5, 17) }, B: { start: M(6, 9), end: M(6, 17) }, C: { end: M(7, 19), duration: 600 } }),
    'a new end rewrites the length on the task calendar',
  );
  await tab.done();
});

test('date only: the inclusive end typed by section, the successor moved a day; a day off of the task calendar is noted', { skip }, async () => {
  const tab = await open('rep=date');
  const e = await enter(tab, 'A', 'end', ...sectionKeys(sections('11052026'), 'ArrowRight'));
  assert.deepEqual([e.type, e.value, e.label, e.focused], ['date', '2026-11-05', 'End', true]);
  assert.deepEqual(await records(tab), patched(tab, { A: { end: '2026-11-05' }, B: { start: '2026-11-06', end: '2026-11-06' } }));
  const off = await type(tab, 'A', 'start', ...sectionKeys(sections('11072026'), 'ArrowRight'));
  assert.equal(off.description, 'Non-working day', 'Saturday on the default calendar');
  await tab.keyboard.press('Escape');
  const on = await type(tab, 'C', 'start');
  assert.deepEqual([on.value, on.description], ['2026-11-07', ''], 'Saturday on the around-the-clock calendar');
  await tab.keyboard.press('Escape');
  await tab.done();
});

test('a date typed over a selected cell of the table is the one saved', { skip }, async () => {
  for (const query of BROWSER === 'firefox' ? ['rep=date&segments'] : ['rep=date', 'rep=date&segments']) {
    const tab = await open(query);
    await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("A")) [aria-colindex="${COL.end}"]`).click();
    await tab.keyboard.type('11/5/2026');
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.equal((await records(tab)).find((r) => r.id === 'A').end, '2026-11-05', query);
    await tab.done();
  }
});

test('time with offset: typed in the Gantt zone, written in each offset form, the successor moved', { skip }, async () => {
  const tab = await open('rep=offset');
  const s = await enter(tab, 'A', 'start', ...sectionKeys(sections('11022026', '1000'), 'ArrowRight'));
  assert.deepEqual([s.type, s.value, s.description], ['datetime-local', '2026-11-02T10:00', 'Europe/Berlin (UTC+01:00)']);
  assert.deepEqual(
    await records(tab),
    patched(tab, { A: { start: '2026-11-02T10:00:00+01:00', end: '2026-11-05T10:00:00+01:00' }, B: { start: '2026-11-05T10:00+0100', end: '2026-11-06T10:00+0100' } }),
    'the 3d estimate kept, so the end follows',
  );
  await tab.done();
});

test('epoch: a length in seconds of work, the ends in ms of the raw type each record had', { skip }, async () => {
  const tab = await open('rep=epoch');
  const s = await type(tab, 'B', 'start');
  assert.deepEqual([s.value, s.description], ['2026-11-05T09:00', 'Europe/Berlin (UTC+01:00)']);
  await tab.keyboard.press('Escape');
  const d = await enter(tab, 'A', 'duration', ['ControlOrMeta+A'], '4d');
  assert.equal(d.description, '= 32 h of work at 8 h a day');
  const ms = (day, h) => Date.UTC(2026, 10, day, h);
  assert.deepEqual(await records(tab), patched(tab, { A: { estimate: 115200, end: ms(5, 16) }, B: { start: String(ms(6, 8)), end: String(ms(6, 16)) } }));
  await tab.done();
});

test('floating: no zone shown, the wall clock written as typed; an end before the start is refused by scheduling', { skip }, async () => {
  const tab = await open('rep=floating');
  const e = await enter(tab, 'A', 'end', ...sectionKeys(sections('11052026', '1700'), 'ArrowRight'));
  assert.deepEqual([e.value, e.description], ['2026-11-05T17:00', 'Same time in every time zone']);
  const moved = patched(tab, { A: { end: '2026-11-05T17:00' }, B: { start: '2026-11-06T09:00:00', end: '2026-11-06T17:00:00' } });
  assert.deepEqual(await records(tab), moved);
  const v = await version(tab);
  await enter(tab, 'A', 'end', ...sectionKeys(sections('11012026'), 'ArrowRight'));
  const open_ = await editor(tab);
  assert.equal(open_?.focused, true, 'still editing');
  assert.match(open_.description, /Not saved: A would end before it starts/);
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v);
  assert.deepEqual(await records(tab), moved);
  await tab.done();
});

test('a childless summary: an end before its start, or a start past its end, is refused by scheduling as an end before the start of a task', { skip }, async () => {
  const tab = await open('rep=minute&summary');
  const v = await version(tab);
  for (const [col, keys] of [['end', sectionKeys(sections('11062026', '1700'), 'ArrowRight')], ['start', sectionKeys(sections('11122026', '0900'), 'ArrowRight')]]) {
    await enter(tab, 'S', col, ...keys);
    const e = await editor(tab);
    assert.equal(e?.focused, true, `${col}: still editing`);
    assert.match(e.description, /Not saved: S would end before it starts/);
    await tab.keyboard.press('Escape');
  }
  assert.equal(await version(tab), v);
  assert.deepEqual(await records(tab), tab.start);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('named zone: Berlin wall clock typed, the record zone shown and its wall clock written', { skip }, async () => {
  const tab = await open('rep=zone');
  const s = await enter(tab, 'A', 'start', ...sectionKeys(sections('11022026', '1000'), 'ArrowRight'));
  assert.equal(s.value, '2026-11-02T10:00');
  assert.deepEqual(await records(tab), patched(tab, { A: { start: '2026-11-02T04:00' } }), 'New York, six hours behind; the end stays');
  assert.equal(s.description, 'Europe/Berlin (UTC+01:00) Saved in America/New_York (UTC-05:00)');
  await tab.done();
});

test('named zone: a keyboard move onto the second New York 01:00 is refused with the reason and writes nothing', { skip }, async () => {
  // C works around the clock. Berlin 07:00 on 2026-11-01 is the second New York 01:00 (EST), which a wall clock alone cannot name.
  const tab = await open('rep=zone');
  await tab.evaluate(() => window.store.transact((d) => d.update('C', (r) => ({ ...r, start: '2026-11-01T00:00', end: '2026-11-01T02:00' })), { origin: 'load' }));
  const loaded = await records(tab);
  const v = await version(tab);
  await tab.evaluate(() => window.gantt.setZoom('hour'));
  await frames(tab);
  await tab.evaluate(() => window.gantt.focusBar('C'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal((await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', ''), 'This time occurs twice in America/New_York and this field can save only the earlier one');
  assert.equal(await version(tab), v, 'no write');
  assert.deepEqual(await records(tab), loaded);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/** A Berlin wall clock in November as engine minutes. */
const M = (day, h) => Date.UTC(2026, 10, day, h) / 60_000;
/** The segment bars of task `id` sit within 1px of `segments` by the page's own scale. */
async function assertBars(tab, id, segments, why) {
  const { drawn, want } = await tab.evaluate(([id, segments]) => ({
    drawn: [...document.querySelectorAll(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`)].map((e) => [parseFloat(e.style.left), parseFloat(e.style.left) + parseFloat(e.style.width)]),
    want: segments.map((s) => [window.gantt.xOf(s.start), window.gantt.xOf(s.end)]),
  }), [id, segments]);
  assert.equal(drawn.length, want.length, `${why}: segment count`);
  drawn.forEach(([a, b], k) => assert.ok(Math.abs(a - want[k][0]) <= 1 && Math.abs(b - want[k][1]) <= 1, `${why}: segment ${k + 1} at ${a}..${b}, want ${want[k]}`));
}

test('split task: the start cell moves its segments, the end cell resizes the last one, the duration cell sets its length; one undo each', { skip }, async () => {
  const tab = await open('rep=split');
  const S1 = { start: M(2, 9), end: M(3, 17) };
  const one = async (col, keys, patches) => {
    await enter(tab, 'A', col, ...keys);
    assert.deepEqual(await records(tab), patched(tab, patches), `${col}: A writes its segments and its valued fields, B follows`);
    await frames(tab);
    await assertBars(tab, 'A', patches.A.segments, `${col}: the bars follow`);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await records(tab), tab.start, `${col}: one undo restores every task`);
  };
  // Moved a day: Tuesday and Wednesday, then Friday; B to Monday.
  await one('start', sectionKeys(sections('11032026', '0900'), 'ArrowRight'), {
    A: { start: M(3, 9), end: M(6, 17), segments: [{ start: M(3, 9), end: M(4, 17) }, { start: M(6, 9), end: M(6, 17) }] },
    B: { start: M(9, 9), end: M(9, 17) },
  });
  await one('end', sectionKeys(sections('11062026', '1700'), 'ArrowRight'), {
    A: { end: M(6, 17), duration: 1920, segments: [S1, { start: M(5, 9), end: M(6, 17) }] },
    B: { start: M(9, 9), end: M(9, 17) },
  });
  // 5d of work: 3d left for the last segment, Thursday, Friday and Monday.
  await one('duration', [['ControlOrMeta+A'], '5d'], {
    A: { duration: 2400, end: M(9, 17), segments: [S1, { start: M(5, 9), end: M(9, 17) }] },
    B: { start: M(10, 9), end: M(10, 17) },
  });
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('split task: an end at or before the last segment start and a duration that leaves it none are refused, the store as it was', { skip }, async () => {
  const tab = await open('rep=split');
  const v = await version(tab);
  for (const [col, keys] of [['end', sectionKeys(sections('11052026', '0900'), 'ArrowRight')], ['duration', [['ControlOrMeta+A'], '2d']]]) {
    await enter(tab, 'A', col, ...keys);
    const e = await editor(tab);
    assert.equal(e?.focused, true, `${col}: still editing`);
    assert.match(e.description, /Not saved: A would end before it starts/);
    await tab.keyboard.press('Escape');
  }
  assert.equal(await version(tab), v);
  assert.deepEqual(await records(tab), tab.start);
  await tab.done();
});

test('a refused length is described and announced by why it is refused, not as a partly entered value', { skip }, async () => {
  const tab = await open('rep=minute');
  const v = await version(tab);
  await enter(tab, 'A', 'duration', ['ControlOrMeta+A'], 'soon');
  const e = await editor(tab);
  assert.deepEqual([e?.focused, e.description], [true, 'Enter a length such as 1d 4h']);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-live').textContent.replaceAll('\u200B', '')), 'Enter a length such as 1d 4h');
  await tab.keyboard.press('Escape');
  assert.equal(await version(tab), v);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('split task: an end cell makes no duration field where none was; clearing the start clears the segments', { skip }, async () => {
  const tab = await open('rep=split');
  await enter(tab, 'D', 'end', ...sectionKeys(sections('11132026', '1700'), 'ArrowRight'));
  const D = { end: M(13, 17), segments: [{ start: M(9, 9), end: M(9, 17) }, { start: M(11, 9), end: M(13, 17) }] };
  assert.deepEqual(await records(tab), patched(tab, { D }), 'D writes its end and segments only');
  await assertBars(tab, 'D', D.segments, 'D');
  await tab.locator('.fs-grid-body [role=row]:has(span:text-is("A")) [aria-colindex="2"]').click();
  await tab.keyboard.press('Delete');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await records(tab), patched(tab, { A: { start: null, segments: [] }, D }), 'A: start and segments cleared, end and duration kept; nothing else moves');
  assert.equal(await tab.locator('.fs-gantt-group[data-id="A"]').count(), 0, 'A is no longer drawn split');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), patched(tab, { D }), 'one undo');
  await tab.done();
});

test('timeEditorMessages replaces the zone and day-off texts', { skip }, async () => {
  const tab = await open('rep=offset&messages');
  const s = await type(tab, 'A', 'start', ...sectionKeys(sections('11072026'), 'ArrowRight'));
  assert.equal(s.description, 'Zone Europe/Berlin +01:00 Day off');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await records(tab), tab.start);
  await tab.done();
});

test('messages.units: the length cell, its editor and the bar name show the table letters; typed table letters save English work units; copy keeps English', { skip }, async () => {
  for (const query of ['rep=offset&units', 'rep=offset&units&decimal']) {
    const decimal = query.endsWith('decimal');
    const tab = await open(query);
    await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const cell = tab.locator(`.fs-grid-body [role=row]:has(span:text-is("A")) [aria-colindex="${COL.duration}"]`);
    const bar = () => tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-id="A"]').getAttribute('aria-label'));
    assert.equal(await cell.textContent(), '3day', query);
    assert.match(await bar(), /, duration 3day/, query);
    const opened = await type(tab, 'A', 'duration');
    assert.equal(opened.value, '3day', `${query}: the editor opens on the table letters`);
    await tab.keyboard.press('Escape');
    const typed = await enter(tab, 'A', 'duration', ['ControlOrMeta+A'], '1day 4hr');
    assert.deepEqual([typed.value, typed.description], ['1day 4hr', '= 12 h of work at 8 h a day'], query);
    assert.equal((await records(tab))[0].estimate, '1d 4h', `${query}: the record keeps its English work units`);
    assert.equal(await cell.textContent(), decimal ? '1.5day' : '1day 4hr', query);
    assert.match(await bar(), decimal ? /, duration 1\.5day/ : /, duration 1day 4hr/, query);
    await cell.click();
    await tab.keyboard.press('ControlOrMeta+c');
    const copied = await tab.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied.split('\t').at(-1), decimal ? '1.5d' : '1d 4h', `${query}: copy keeps the English letters`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

const AXE = new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname;
/** axe over the page reports no serious or critical violation. */
async function noSeriousAxe(tab, why) {
  await tab.addScriptTag({ path: AXE });
  const ids = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id));
  assert.deepEqual(ids, [], `axe: ${why}`);
}

test('axe finds no serious violation with the editor open on a day off, a refused end, or a split task length', { skip }, async () => {
  for (const [query, task, col, keys, note] of [
    ['rep=offset', 'A', 'start', sectionKeys(sections('11072026'), 'ArrowRight'), /Non-working day$/],
    ['rep=floating', 'A', 'end', [...sectionKeys(sections('11012026'), 'ArrowRight'), ['Enter']], /Not saved: A would end before it starts/],
    ['rep=split', 'A', 'duration', [['ControlOrMeta+A'], '2d', ['Enter']], /Not saved: A would end before it starts/],
  ]) {
    const tab = await open(query);
    await type(tab, task, col, ...keys);
    const e = await editor(tab);
    assert.equal(e?.focused, true, `${query} ${col}: still editing`);
    assert.match(e.description, note);
    await noSeriousAxe(tab, `${query} ${col}`);
    await tab.keyboard.press('Escape');
    assert.deepEqual(await records(tab), tab.start);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('the task date cell editor opens the host date grid in the gantt locale, calendarSystem, and weekStart', { skip }, async () => {
  // The Gantt default weekStart is Monday, as on its time axis, where a Grid's is Sunday.
  const cases = HOSTS.map((host, i) => ({ ...host, weekStart: [undefined, 0, 3][i] }));
  for (const rep of ['date', 'minute']) {
    let saved;
    for (const { search, locale, calendar, weekStart } of cases) {
      const name = `rep=${rep}&${search.slice(1)}${weekStart === undefined ? '' : `&weekStart=${weekStart}`}`;
      const tab = await open(name);
      await type(tab, 'A', 'end', ['Alt+ArrowDown']);
      const shown = await shownGrid(tab, locale, calendar);
      assert.equal(shown.calendar, calendar, name);
      assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
      assert.deepEqual(shown.starts, [weekStart ?? 1], `${name}: rows start on the Gantt weekStart`);
      assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the Gantt locale from weekStart`);
      await tab.keyboard.press('ArrowDown');
      await tab.keyboard.press('Enter');
      await tab.keyboard.press('Enter');
      await frames(tab);
      const now = await records(tab);
      assert.notDeepEqual(now, tab.start, `${name}: saved`);
      saved ??= now;
      assert.deepEqual(now, saved, `${name}: the same saved diff as ${cases[0].search}`);
      assert.deepEqual(tab.errors, []);
      await tab.done();
    }
    const end = rep === 'date' ? '2026-11-11' : Date.UTC(2026, 10, 11, 17) / 60_000;
    assert.equal(saved.find((r) => r.id === 'A').end, end, `${rep}: A ends a week later`);
  }
});
