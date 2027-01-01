// Grid `locale`, `hourCycle`, and `calendarSystem`. grid-time.html
// and the grid page read the three options from the URL. Every date, time, and
// number cell, aggregate, and set filter label must be the `Intl` text of the text the page shows without them, and
// the same edits, copy, and paste must store the same records: the options change screen text only.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { columns as gridColumns } from '../src/grid-scenario.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const ORDER = ['key', 'summary', 'start', 'due', 'created', 'resolved'];
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-time.html' : `grid-time-${fw}.html`);
const SETS = [{ locale: 'de-DE' }, { locale: 'en-US', hourCycle: 'h23' }, { locale: 'fa-IR', calendarSystem: 'persian' }];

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

async function open(page, params = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}?${new URLSearchParams(params)}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
/** Every shown body row as its cell texts in column order, and the summary row. */
const shown = (tab) =>
  tab.evaluate(() => {
    const texts = (row) => [...row.querySelectorAll('[role=gridcell]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((c) => c.textContent);
    const body = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
    const foot = document.querySelector('.fs-grid-foot');
    return { body: body.map(texts), foot: foot ? texts(foot) : [] };
  });

/**
 * `value` with each text the page showed without options as the page's `Intl` shows it under `o`: an ISO date or date
 * and time through `Intl.DateTimeFormat`, in the column parts `f` when given (a date without its time parts), a number
 * through `Intl.NumberFormat`, also after an aggregate name (`sum 42`).
 */
const localized = (tab, o, value, f) =>
  tab.evaluate(
    ([o, value, f]) => {
      const two = ['2', 'di' + 'git'].join('-');
      const day = f ? Object.fromEntries(Object.entries(f).filter(([k]) => !['hour', 'minute', 'second', 'timeStyle'].includes(k))) : { year: 'numeric', month: two, day: two };
      const dates = (fields) => new Intl.DateTimeFormat(o.locale, { ...fields, timeZone: 'UTC', ...(o.hourCycle && { hourCycle: o.hourCycle }), ...(o.calendarSystem && { calendar: o.calendarSystem }) });
      const nf = new Intl.NumberFormat(o.locale);
      const TOKEN = '\\d{4}-\\d\\d-\\d\\d(?:[T ]\\d\\d:\\d\\d:\\d\\d)?|-?\\d+(?:\\.\\d+)?';
      const one = (t) => {
        const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d):(\d\d))?$/.exec(t);
        if (!m) return nf.format(Number(t));
        const [, y, mo, d, h, mi, s] = m.map(Number);
        return Number.isNaN(h) ? dates(day).format(Date.UTC(y, mo - 1, d)) : dates(f ?? { ...day, hour: two, minute: two, second: two }).format(Date.UTC(y, mo - 1, d, h, mi, s));
      };
      const whole = new RegExp(`^(?:${TOKEN})$`);
      const agg = new RegExp(`\\b(sum|avg|min|max|count) (${TOKEN})(?=$| ·)`, 'g');
      const cell = (t) => (whole.test(t) ? one(t) : t.replace(agg, (_, fn, n) => `${fn} ${one(n)}`));
      return JSON.parse(JSON.stringify(value), (_, v) => (typeof v === 'string' ? cell(v) : v));
    },
    [o, value, f],
  );

/** Opens the editor on a cell with Enter, fills `value`, and commits with Enter. Returns the editor's starting value. */
async function edit(tab, row, col, value) {
  await tab.evaluate(([row, d]) => window.grid.focusCell(row, d), [row, ORDER.indexOf(col)]);
  await frames(tab);
  await tab.keyboard.press('Enter');
  const input = await tab.evaluate(() => document.querySelector('.fs-grid-editor input').value);
  await tab.locator('.fs-grid-editor input').fill(value);
  await tab.keyboard.press('Enter');
  await frames(tab);
  return input;
}

/** What a time page shows, then the same two edits, a copy of one cell, and its paste on the next row. */
async function run(tab) {
  const before = await shown(tab);
  const editors = [await edit(tab, 0, 'due', '2026-12-24'), await edit(tab, 0, 'created', '2026-10-06T01:12:40')];
  await tab.evaluate((d) => window.grid.focusCell(0, d), ORDER.indexOf('created'));
  await tab.keyboard.press('ControlOrMeta+c');
  const copied = await tab.evaluate(() => navigator.clipboard.readText());
  await tab.evaluate((d) => window.grid.focusCell(1, d), ORDER.indexOf('created'));
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  return { before, after: await shown(tab), editors, copied, stored: await records(tab) };
}

test('the vanilla page shows date, time, and count cells in the locale, hour cycle, and calendar, and stores what it stores without them', { skip }, async (t) => {
  const tab = await open(pageOf('vanilla'));
  const plain = await run(tab);
  assert.deepEqual(tab.errors, []);
  await tab.done();
  assert.deepEqual(plain.before.body[0].slice(2, 5), ['2026-10-19', '2026-12-18', '2026-10-05 01:12:40'], 'no option: ISO text');
  assert.deepEqual(plain.before.foot.slice(2, 5), ['min 2026-10-19', 'max 2026-12-18', 'count 10']);
  assert.equal(plain.copied, '2026-10-06 01:12:40');
  assert.equal(plain.stored[1].fields.created, '2026-10-06T01:12:40.004-0700', 'the copy pasted on the next row');
  for (const o of SETS) {
    for (const fw of FRAMEWORKS) {
      const tab = await open(pageOf(fw), o);
      const want = await localized(tab, o, { before: plain.before, after: plain.after });
      const got = await run(tab);
      const why = `${fw} ${JSON.stringify(o)}`;
      if (fw === 'vanilla') t.diagnostic(`${why}: ${got.before.body[0].slice(2, 5).join(' | ')} | ${got.before.foot.slice(2, 5).join(' | ')}`);
      assert.deepEqual(got.before, want.before, `${why}: cells and summary before the edits`);
      assert.deepEqual(got.after, want.after, `${why}: cells and summary after the edits`);
      assert.notDeepEqual(got.before.body[0], plain.before.body[0], `${why}: the text changed`);
      assert.deepEqual(got.editors, plain.editors, `${why}: the editors start from the same values`);
      assert.equal(got.copied, plain.copied, `${why}: copy keeps the ISO text`);
      assert.deepEqual(got.stored, plain.stored, `${why}: the same records stored`);
      assert.deepEqual(tab.errors, [], why);
      await tab.done();
    }
  }
});

test('a set filter on a time column lists its values in the locale', { skip }, async (t) => {
  const labels = async (o) => {
    const tab = await open(pageOf('vanilla'), o);
    await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.id === 'start' ? { ...c, type: 'set' } : c))));
    await frames(tab);
    await tab.getByLabel('Start filter: All').click();
    const got = await tab.$$eval('.fs-grid-pop [role=listitem] label', (ls) => ls.map((l) => l.textContent));
    return { tab, got };
  };
  const plain = await labels({});
  assert.ok(plain.got.includes('2026-10-19'), plain.got.join());
  await plain.tab.done();
  for (const o of SETS) {
    const { tab, got } = await labels(o);
    t.diagnostic(`${JSON.stringify(o)}: ${got.join(' | ')}`);
    assert.deepEqual(got, await localized(tab, o, plain.got), JSON.stringify(o));
    await tab.done();
  }
});

test('number and date cells, group rows, and the summary row of the grid page show Intl text', { skip }, async (t) => {
  const keep = new Set(['name', 'id', 'region', 'm1', 'm2', 'm26', 'due']);
  const state = { columns: gridColumns.map((c) => ({ id: c.id, width: c.width ?? 120, pin: c.pin ?? null, hidden: !keep.has(c.id) })), sort: [{ col: 'id', dir: 'desc' }] };
  const params = { rows: '2000', aggregate: '', state: JSON.stringify(state) };
  const tab = await open('grid.html', params);
  const plain = await shown(tab);
  await tab.done();
  assert.match(plain.body.flat().join('|'), /\|19\d\d\|/, 'IDs of four digits');
  assert.match(plain.foot.join('|'), /avg \d+\.\d/, 'an average with decimals');
  for (const o of [{ locale: 'de-DE' }, { locale: 'fa-IR', calendarSystem: 'persian' }]) {
    const tab = await open('grid.html', { ...params, ...o });
    const got = await shown(tab);
    t.diagnostic(`${JSON.stringify(o)}: ${got.body[0]} | ${got.body[1].join(' | ')} | ${got.foot.join(' | ')}`);
    assert.notDeepEqual(got, plain, `${JSON.stringify(o)}: the text changed`);
    assert.deepEqual(got, await localized(tab, o, plain), JSON.stringify(o));
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('dateFormat shows a month name and weekday on screen; the editors, copy and stored records stay the same', { skip }, async (t) => {
  const dateFormat = { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  const formatted = async (o) => {
    const tab = await open(pageOf('vanilla'), o);
    await tab.evaluate((f) => window.grid.setColumns(window.columns.map((c) => (c.time ? { ...c, dateFormat: f } : c))), dateFormat);
    await frames(tab);
    return tab;
  };
  const tab = await open(pageOf('vanilla'));
  const plain = await run(tab);
  await tab.done();
  for (const o of [{}, ...SETS]) {
    const tab = await formatted(o);
    const want = await localized(tab, o, { before: plain.before, after: plain.after }, dateFormat);
    const got = await run(tab);
    const why = JSON.stringify(o);
    t.diagnostic(`${why}: ${got.before.body[0].slice(2, 5).join(' | ')} | ${got.before.foot.slice(2, 5).join(' | ')}`);
    if (!o.locale) assert.match(got.before.body[0][2], /^Mon, October 19, 2026$/, 'the runtime locale: weekday and month name, no time for a date');
    assert.deepEqual(got.before, want.before, `${why}: cells and summary before the edits`);
    assert.deepEqual(got.after, want.after, `${why}: cells and summary after the edits`);
    assert.deepEqual(got.editors, plain.editors, `${why}: the editors start from the same values`);
    assert.equal(got.copied, plain.copied, `${why}: copy keeps the ISO text`);
    assert.deepEqual(got.stored, plain.stored, `${why}: the same records stored`);
    assert.deepEqual(tab.errors, [], why);
    await tab.done();
  }
});
