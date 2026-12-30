// Gantt `locale`, `hourCycle`, and `calendarSystem`. gantt.html reads the three options from the URL. The scale header cell must be the page's `Intl`
// text of the cell start in that locale, hour cycle, and calendar (the locale's default calendar when none is given),
// every task grid date cell the `Intl` text of the date the page shows without them, and the same keyboard edits must
// store the same records. On the `persian` calendar, given or `fa-IR`'s default, the month cells start where
// `@flowact/data` `bucketStart` says; a calendar without quarters has no quarter zoom level, and a quarter
// level given there throws at creation.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { bucketEnd, bucketStart } from '../../../packages/data/src/index.ts';
import { ZOOM_LEVELS } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`);
const SETS = [{ locale: 'de-DE' }, { locale: 'en-US', hourCycle: 'h12' }, { locale: 'en-US', hourCycle: 'h23' }, { locale: 'fa-IR', calendarSystem: 'persian' }];
const ROWS = Object.fromEntries(ZOOM_LEVELS.map((z) => [z.name, z.rows.map((r) => r.unit)]));
const TASKS = { tasks: '500' };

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
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}?${new URLSearchParams({ ...TASKS, ...params })}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
/** The calendar a Gantt under `o` draws in: `calendarSystem`, or else the locale's default. */
const calendarOf = (o) => o.calendarSystem ?? new Intl.DateTimeFormat(o.locale).resolvedOptions().calendar;
const zoom = async (tab, name) => {
  await tab.evaluate((name) => window.demo.zoom(name), name);
  await frames(tab);
};

/** The scale header cells drawn, top row first, each with its text and the minute at its left edge. */
const headCells = (tab) =>
  tab.evaluate(() => {
    const cells = [...document.querySelectorAll('.fs-gantt-scale .fs-gantt-cell')].map((el) => ({ top: parseFloat(el.style.top), left: parseFloat(el.style.left), text: el.textContent }));
    const tops = [...new Set(cells.map((c) => c.top))].sort((a, b) => a - b);
    // A cell at the scale's start is cut to it, so its left gives the scale's start, not its own.
    return cells.map((c) => ({ row: tops.indexOf(c.top), start: Math.round(window.gantt.timeAt(c.left)), cut: c.left === 0, text: c.text })).sort((a, b) => a.row - b.row || a.start - b.start);
  });

/** The text each cell should show: the page's `Intl` text of its start, by its row's unit, under `o`. */
const intlText = (tab, o, units, cells) =>
  tab.evaluate(
    ([o, calendar, units, cells]) => {
      const fmt = (fields) => new Intl.DateTimeFormat(o.locale, { ...fields, timeZone: 'UTC', calendar, ...(o.hourCycle && { hourCycle: o.hourCycle }) });
      const FIELDS = {
        year: { year: 'numeric' },
        month: { year: 'numeric', month: 'short' },
        week: { month: 'numeric', day: 'numeric' },
        day: { day: 'numeric' },
        hour: { hour: 'numeric' },
        minute: { hour: 'numeric', minute: '2-digit' },
      };
      const monthOf = (ms) => Number(new Intl.DateTimeFormat('en-US', { calendar, timeZone: 'UTC', month: 'numeric' }).format(ms));
      const nf = new Intl.NumberFormat(o.locale);
      return cells.map(({ row, start }) => {
        const ms = start * 60_000;
        const unit = units[row];
        return unit === 'quarter' ? `${fmt(FIELDS.year).format(ms)} Q${nf.format(Math.ceil(monthOf(ms) / 3))}` : fmt(FIELDS[unit]).format(ms);
      });
    },
    [o, calendarOf(o), units, cells],
  );

/** The visible task grid rows as their Task, Start, and End cell texts. Days is a number column, or a wrapper page's own cell. */
const gridRows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((row) => [...row.querySelectorAll('[role=gridcell]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).slice(0, 3).map((c) => c.textContent)),
  );

/** `rows` with each ISO date the page showed without options as the page's `Intl` shows it under `o`. */
const localDates = (tab, o, rows) =>
  tab.evaluate(
    ([o, calendar, rows]) => {
      const day = new Intl.DateTimeFormat(o.locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC', calendar });
      return rows.map((r) =>
        r.map((t) => {
          const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t);
          return m ? day.format(Date.UTC(+m[1], m[2] - 1, +m[3])) : t;
        }),
      );
    },
    [o, calendarOf(o), rows],
  );

/** A keyboard move of t14 one step later, then a keyboard resize of its end one step later, both saved. */
async function edits(tab) {
  for (const key of ['ArrowRight', 'Shift+ArrowRight']) {
    await tab.evaluate(() => window.gantt.focusBar('t14'));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press(key);
    await tab.keyboard.press('Enter');
    await frames(tab);
  }
  return records(tab);
}

const dateCells = (rows) => rows.flat().filter((t) => /^\d{4}-\d\d-\d\d$/.test(t)).length;

test('the vanilla Gantt page shows scale and task grid dates in the locale, hour cycle, and calendar, and saves what it saves without them', { skip }, async (t) => {
  const tab = await open(pageOf('vanilla'));
  const plainRows = await gridRows(tab);
  const plainHead = await headCells(tab);
  const initial = await records(tab);
  const plain = await edits(tab);
  assert.deepEqual(tab.errors, []);
  await tab.done();
  assert.ok(dateCells(plainRows) >= 20, `${dateCells(plainRows)} ISO date cells without options`);
  assert.ok(plainHead.some((c) => /^\d{4}-\d\d$/.test(c.text)), 'without options the month cells are numeric');
  assert.notDeepEqual(plain, initial, 'the edits saved');
  for (const fw of FRAMEWORKS) {
    for (const o of SETS) {
      const why = `${fw} ${JSON.stringify(o)}`;
      const tab = await open(pageOf(fw), o);
      const rows = await gridRows(tab);
      assert.deepEqual(rows, await localDates(tab, o, plainRows), `${why}: task grid date cells`);
      assert.equal(dateCells(rows), 0, `${why}: no ISO date cell left`);
      for (const name of ['hour', 'day', 'week', 'month', 'quarter', 'year']) {
        await zoom(tab, name);
        const cells = await headCells(tab);
        assert.ok(cells.length >= ROWS[name].length, `${why} ${name}: ${cells.length} header cells`);
        assert.deepEqual(cells.map((c) => c.text), await intlText(tab, o, ROWS[name], cells), `${why} ${name}: header text`);
        if (fw === 'vanilla' && (name === 'hour' || name === 'month')) t.diagnostic(`${why} ${name}: ${cells.slice(0, 2).map((c) => c.text).join(' | ')} | ${cells.filter((c) => c.row === 1).slice(0, 3).map((c) => c.text).join(' | ')}`);
      }
      await zoom(tab, 'day');
      assert.deepEqual(await edits(tab), plain, `${why}: the same keyboard edits save the same records`);
      assert.deepEqual(tab.errors, [], why);
      await tab.done();
    }
  }
});

test('h12 and h23 hour cells: the same hour reads 9 AM and 09', { skip }, async () => {
  for (const [hourCycle, want] of [['h12', '9 AM'], ['h23', '09']]) {
    const tab = await open(pageOf('vanilla'), { locale: 'en-US', hourCycle });
    await zoom(tab, 'hour');
    const hours = (await headCells(tab)).filter((c) => c.row === 1 && c.start % 1440 === 9 * 60);
    assert.ok(hours.length > 0, `${hourCycle}: a 09:00 cell is drawn`);
    for (const c of hours) assert.equal(c.text, want, hourCycle);
    await tab.done();
  }
});

test('on the persian calendar, given or fa-IR\'s default, month cells start and end where bucketStart and bucketEnd say, in persian text', { skip }, async (t) => {
  const plain = await open(pageOf('vanilla'));
  const plainRows = await gridRows(plain);
  await plain.done();
  const persian = { calendarSystem: 'persian' };
  for (const o of [{ locale: 'fa-IR', ...persian }, { locale: 'fa-IR' }]) {
    const why = JSON.stringify(o);
    const tab = await open(pageOf('vanilla'), o);
    assert.deepEqual(await gridRows(tab), await localDates(tab, { ...o, ...persian }, plainRows), `${why}: task grid date cells in persian`);
    for (const [name, row] of [['month', 1], ['day', 0]]) {
      await zoom(tab, name);
      const cells = await headCells(tab);
      assert.deepEqual(cells.map((c) => c.text), await intlText(tab, { ...o, ...persian }, ROWS[name], cells), `${why} ${name}: header text in persian`);
      const months = cells.filter((c) => c.row === row);
      const starts = months.map((c) => c.start * 60_000);
      assert.ok(starts.length >= (name === 'month' ? 6 : 2), `${why} ${name}: ${starts.length} month cells`);
      for (const [i, s] of starts.entries()) {
        if (!months[i].cut) assert.equal(bucketStart('month', s, persian), s, `${why} ${name}: ${new Date(s).toISOString()} is a Persian month start`);
        if (i > 0) assert.equal(starts[i], bucketEnd('month', starts[i - 1], persian), `${why} ${name}: cells follow one another`);
      }
      assert.ok(starts.some((s) => new Date(s).getUTCDate() !== 1), `${why} ${name}: not Gregorian month starts`);
      t.diagnostic(`${why} ${name}: ${starts.slice(0, 4).map((s) => new Date(s).toISOString().slice(0, 10)).join(', ')}`);
    }
    assert.deepEqual(tab.errors, [], why);
    await tab.done();
  }
});

test('a calendar without quarters, given or the locale\'s default, has no quarter zoom level; a quarter level or initial quarter zoom there throws RangeError at creation', { skip }, async () => {
  for (const o of [{ locale: 'he-IL', calendarSystem: 'hebrew' }, { locale: 'he-IL-u-ca-hebrew' }, { locale: 'zh-CN-u-ca-chinese' }]) {
    const why = JSON.stringify(o);
    const tab = await open(pageOf('vanilla'), { ...o, zoom: 'month' });
    assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'month', why);
    await tab.evaluate(() => window.gantt.zoomOut());
    assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'year', `${why}: month zooms out to year`);
    await tab.evaluate(() => window.gantt.zoomIn());
    assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'month', why);
    assert.equal(await tab.evaluate(() => {
      try {
        window.gantt.setZoom('quarter');
        return 'shown';
      } catch (e) {
        return e.name;
      }
    }), 'RangeError', `${why}: no quarter level to show`);
    assert.deepEqual(tab.errors, [], why);
    await tab.done();
  }
  const tab = await open(pageOf('vanilla'));
  const created = (o) =>
    tab.evaluate((o) => {
      const host = document.body.appendChild(document.createElement('div'));
      try {
        window.createGantt(host, { ...window.ganttOptions, readOnly: true, scheduler: undefined, zoom: 'month', ...o }).destroy();
        return 'created';
      } catch (e) {
        return e.name;
      } finally {
        host.remove();
      }
    }, o);
  const zoomLevels = [{ name: 'month', rows: [{ unit: 'year' }, { unit: 'month' }], pxPerDay: 4 }, { name: 'quarter', rows: [{ unit: 'year' }, { unit: 'quarter' }], pxPerDay: 1.5 }];
  for (const o of [{ calendarSystem: 'hebrew' }, { calendarSystem: 'chinese' }, { locale: 'he-IL-u-ca-hebrew' }, { locale: 'zh-CN-u-ca-chinese' }]) {
    assert.equal(await created({ ...o, zoomLevels }), 'RangeError', `${JSON.stringify(o)}: a quarter level given`);
    assert.equal(await created({ ...o, zoom: 'quarter' }), 'RangeError', `${JSON.stringify(o)}: initial quarter zoom`);
    assert.equal(await created(o), 'created', JSON.stringify(o));
  }
  for (const o of [{ calendarSystem: 'persian' }, { locale: 'fa-IR' }]) {
    assert.equal(await created({ ...o, zoomLevels }), 'created', `${JSON.stringify(o)}: a calendar with quarters takes the quarter level`);
    assert.equal(await created({ ...o, zoom: 'quarter' }), 'created', `${JSON.stringify(o)}: and starts on it`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
