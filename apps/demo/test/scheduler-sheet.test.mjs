// schedulerSheet on scheduler-sheet.html: its rows are the occurrences the screen draws in the shown
// range (hidden groups, other members, and hidden weekdays left out), and an occurrence on a DST day keeps its wall clock
// in the display zone through toXlsx and readXlsx. Sheet options pick, order, rename, and format columns, and a style
// callback colours occurrence cells. A year past 9999 is ISO text with every digit. The page requests nothing off
// 127.0.0.1. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { dateSerial, readXlsx, toXlsx } from '@flowact/export';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const ZONE = 'America/New_York';

let server, browser, tab;
/** Every request the page makes off 127.0.0.1, aborted, as the other output tests do. */
const external = [];
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  browser = await launch();
  tab = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1' || url.startsWith('blob:')) return r.continue();
    external.push(url);
    return r.abort();
  });
  await tab.goto(`http://127.0.0.1:${server.address().port}/scheduler-sheet.html`);
  await tab.waitForFunction(() => typeof window.draw === 'function');
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** The page's scheduler drawn for `s`, its sheet for `options`, and the distinct occurrences drawn as buttons. */
const draw = (s, options) =>
  tab.evaluate(([s, options]) => {
    const { scheduler, drawn } = window.draw(s);
    return { sheet: window.schedulerSheet(scheduler, options), drawn };
  }, [s, options]);

/** A cell's value; a cell a read-back row leaves out is empty. */
const value = (c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : (c ?? null));
const cellsOf = (sheet) => sheet.rows.map((r) => [...('cells' in r ? r.cells : r)]);
const titles = (sheet) => cellsOf(sheet).slice(1).map((r) => value(r[0]));
const readBack = async (sheet) => (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0];

test('occurrence rows equal the screen count', { skip }, async () => {
  for (const s of [{ view: 'week' }, { view: 'month' }, { view: 'week', hiddenWeekdays: ['SA', 'SU'] }, { view: 'month', hiddenWeekdays: ['SA', 'SU'] }, { view: 'week', member: true }, { view: 'week', filter: true }]) {
    const { sheet, drawn } = await draw(s);
    assert.equal(sheet.rows.length - 1, drawn, JSON.stringify(s));
    assert.ok(!titles(sheet).includes('Private'), 'a hidden group is left out');
  }
  assert.equal(titles((await draw({ view: 'week' })).sheet).filter((t) => t === 'Standup').length, 7);
  assert.deepEqual(titles((await draw({ view: 'week', hiddenWeekdays: ['SA', 'SU'] })).sheet).filter((t) => t !== 'Standup'), ['Offsite', 'Review'], 'the Sunday night is on a hidden day');
  assert.ok(titles((await draw({ view: 'week' })).sheet).includes('Review'));
  assert.ok(!titles((await draw({ view: 'week', member: true })).sheet).includes('Review'), 'an event of another member is left out');
  assert.ok(!titles((await draw({ view: 'week', filter: true })).sheet).includes('Review'), 'an event the filter hides is left out');
});

test('a DST day occurrence keeps its zone time', { skip }, async () => {
  const { sheet } = await draw({ view: 'week' });
  const mar8 = dateSerial({ y: 2026, m: 3, d: 8 });
  const hours = (c) => Math.round((value(c) - mar8) * 24 * 60) / 60;
  for (const s of [sheet, await readBack(sheet)]) {
    const rows = cellsOf(s);
    assert.deepEqual(rows[0].map(value), ['Title', 'Start', 'End', 'Time zone', 'Repeat rule']);
    const standup = rows.find((r) => value(r[0]) === 'Standup' && Math.floor(value(r[1])) === mar8);
    assert.deepEqual([hours(standup[1]), hours(standup[2]), value(standup[3]), value(standup[4])], [9, 9.5, ZONE, 'repeats daily']);
    const night = rows.find((r) => value(r[0]) === 'Night');
    assert.deepEqual([hours(night[1]), hours(night[2]), value(night[3]), value(night[4])], [1, 4, ZONE, null], 'wall clock across the gap');
    const offsite = rows.find((r) => value(r[0]) === 'Offsite');
    assert.deepEqual([1, 2, 3, 4].map((i) => value(offsite[i])), [{ y: 2026, m: 3, d: 3 }, { y: 2026, m: 3, d: 4 }, null, null], 'all-day: first and last day, no zone');
  }
});

test('schedulerSheet options choose, order and rename columns', { skip }, async () => {
  const week = { view: 'week' };
  const plain = (await draw(week)).sheet;
  const ids = ['title', 'start', 'end', 'zone', 'rrule'];
  assert.deepEqual((await draw(week, {})).sheet, plain, 'empty options give the default sheet');
  assert.deepEqual((await draw(week, { columns: ids.map((id) => ({ id })) })).sheet, plain, 'every column in the default order gives the default sheet');

  const { sheet } = await draw(week, { columns: [{ id: 'rrule', header: 'Rule' }, { id: 'title' }, { id: 'end', header: 'Finish' }] });
  const all = cellsOf(plain);
  const pick = cellsOf(sheet);
  assert.deepEqual(pick[0].map(value), ['Rule', 'Title', 'Finish']);
  assert.deepEqual(pick.slice(1), all.slice(1).map((r) => [r[4], r[0], r[2]]), 'cells of the chosen columns in the chosen order');
  assert.deepEqual(sheet.columns, [plain.columns[4], plain.columns[0], plain.columns[2]], 'each column keeps its width');
  assert.deepEqual([sheet.name, sheet.freeze], [plain.name, plain.freeze]);

  const error = await tab.evaluate(() => {
    try {
      window.schedulerSheet(window.draw({ view: 'week' }).scheduler, { columns: [{ id: 'title' }, { id: 'nope' }] });
    } catch (e) {
      return `${e.name}: ${e.message}`;
    }
  });
  assert.equal(error, 'RangeError: schedulerSheet: no column "nope"');
});

test('a style callback and a column format write cells that read back', { skip }, async () => {
  const { sheet, seen } = await tab.evaluate(() => {
    const { scheduler } = window.draw({ view: 'week' });
    const seen = [];
    const style = (c) => {
      seen.push({ id: c.record.id, column: c.column, value: c.value });
      return c.column === 'start' && c.record.allDay ? { fill: '#FFC7CE', bold: true } : c.column === 'title' && c.record.rrule ? { color: '#0000FF' } : undefined;
    };
    return { sheet: window.schedulerSheet(scheduler, { columns: [{ id: 'title' }, { id: 'start' }, { id: 'end', format: 'date' }, { id: 'zone' }, { id: 'rrule' }], style }), seen };
  });
  const back = await readBack(sheet);
  const offsite = (s) => cellsOf(s).find((r) => value(r[0]) === 'Offsite');
  const standup = (s) => cellsOf(s).find((r) => value(r[0]) === 'Standup');
  for (const s of [sheet, back]) {
    assert.deepEqual(offsite(s)[1], { value: { y: 2026, m: 3, d: 3 }, style: { fill: s === back ? '#ffc7ce' : '#FFC7CE', bold: true } }, 'a fill and bold on an all-day start');
    assert.deepEqual(standup(s)[0], { value: 'Standup', style: { color: s === back ? '#0000ff' : '#0000FF' } }, 'a font colour on a series title');
    assert.ok(cellsOf(s).slice(1).every((r) => r[2]?.style?.format === 'date' || (s === back && typeof r[2]?.y === 'number')), 'the end column format is on every end cell; an all-day one reads back as a plain date');
    assert.equal(standup(s)[1].style.format, 'datetime', 'an unstyled date-time cell keeps its format');
  }
  const night = seen.filter((c) => c.id === 'night').map((c) => [c.column, c.value]);
  assert.deepEqual(night, [['title', 'Night'], ['start', '2026-03-08T01:00:00'], ['end', '2026-03-08T04:00:00'], ['zone', ZONE], ['rrule', null]], 'the callback gets the stored values, times as display-zone ISO text');
  assert.deepEqual(seen.filter((c) => c.id === 'standup' && c.column === 'rrule').map((c) => c.value), Array(7).fill('FREQ=DAILY'), 'a series occurrence gets the RRULE before the screen wording');
  assert.deepEqual(seen.filter((c) => c.id === 'offsite').map((c) => c.value), ['Offsite', '2026-03-03', '2026-03-04', null, null], 'an all-day event gets its first and last day');
});

test('a year past 9999 is ISO text with every digit', { skip }, async () => {
  const rows = cellsOf((await draw({ view: 'week', year: 10000 })).sheet);
  const review = rows.find((r) => r[0] === 'Review');
  assert.deepEqual([review[1], review[2]], ['10000-03-05T15:00:00', '10000-03-05T16:00:00'], 'timed');
  const offsite = rows.find((r) => r[0] === 'Offsite');
  assert.deepEqual([offsite[1], offsite[2]], ['10000-03-03', '10000-03-04'], 'all-day');
});

test('the page requests nothing off 127.0.0.1', { skip }, async () => {
  await draw({ view: 'week' });
  assert.deepEqual(external, []);
});
