// The calendar heatmap recipe on chart-heatmap.html, which uses
// chart-setup.ts and chart-heatmap.ts over the Jira contract fixture. The vanilla page
// must draw the hand-counted cells below, read off the drawn rects, keep the chart for new data, and keep every
// date-only cell for a new zone. A date-only due date must land in the same cell in three zones while created instants
// move with the zone. There a sprint button must narrow the days, weekStart must move the rows, persian
// months must label the columns, and bad data must throw and leave the chart as it was. Builds the demo into a temp
// dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'chart-heatmap.html' : `chart-heatmap-${fw}.html`);

// Hand count from fixtures/contracts/jira/issues.json. Due dates (date-only) with the original estimate in hours:
// ORB-5 Fri Oct 30 2.5, ORB-7 Fri Nov 13 8, ORB-2 Fri Nov 27 24, ORB-9 Wed Dec 2 0.75, ORB-8 Fri Dec 4 40, and ORB-1 Fri
// Dec 18 with no estimate, so 0. ORB-3, ORB-4, ORB-6 and ORB-10 have no due date. Weeks start on Monday Oct 26, so
// column = days since Oct 26 / 7 and row = days since Monday. The largest sum is 40: levels of 10, ramp slots 1 to 4.
// `record()` makes ORB-3 (4 hours) due on Nov 13: 12 hours, level 2.
const DUE = ['Oct 30, 2026: 2.5 h due 0,4 1', 'Nov 13, 2026: 8 h due 2,4 1', 'Nov 27, 2026: 24 h due 4,4 3', 'Dec 2, 2026: 0.75 h due 5,2 1', 'Dec 4, 2026: 40 h due 5,4 4', 'Dec 18, 2026: 0 h due 7,4 1'];
const DUE_RECORDED = DUE.map((c) => (c.startsWith('Nov 13') ? 'Nov 13, 2026: 12 h due 2,4 2' : c));
// Created instants on each zone's wall clock. ORB-2 is 01:01 UTC on Oct 6, ORB-3 and ORB-4 23:30 and 23:41 UTC on Oct 6,
// ORB-7 00:48 UTC on Nov 4, ORB-10 06:05 UTC on Nov 4, ORB-1 08:12 UTC on Oct 5, ORB-6 07:55 UTC on Sep 28, ORB-5 14:20
// UTC on Oct 2, ORB-9 15:00 UTC on Oct 8, ORB-8 09:20 UTC on Oct 6. Each ends with its ramp slot: a largest count of 2
// gives 2 levels of 1 on slots 2 and 4; a largest count of 4 gives 4 levels on slots 1 to 4.
const CREATED = {
  'Pacific/Honolulu': ['Sep 27, 2026: 1 2', 'Oct 2, 2026: 1 2', 'Oct 4, 2026: 1 2', 'Oct 5, 2026: 2 4', 'Oct 6, 2026: 2 4', 'Oct 8, 2026: 1 2', 'Nov 3, 2026: 2 4'],
  UTC: ['Sep 28, 2026: 1 1', 'Oct 2, 2026: 1 1', 'Oct 5, 2026: 1 1', 'Oct 6, 2026: 4 4', 'Oct 8, 2026: 1 1', 'Nov 4, 2026: 2 2'],
  'Pacific/Kiritimati': ['Sep 28, 2026: 1 2', 'Oct 3, 2026: 1 2', 'Oct 5, 2026: 1 2', 'Oct 6, 2026: 2 4', 'Oct 7, 2026: 2 4', 'Oct 9, 2026: 1 2', 'Nov 4, 2026: 2 4'],
};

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.chart && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.evaluate(() => (window.firstRoot = document.querySelector('.fs-chart')));
  tab.errors = errors;
  return tab;
}

/**
 * The image's name, the legend, the month and year labels, the weekday labels, how many days are drawn and how many hold
 * no value, and each day with a value as `tooltip column,row slot`: the column and row are the cell's place among the
 * drawn x and y, and the slot is which default ramp color (1 lightest to 4) its computed fill is.
 */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const cells = [...svg.querySelectorAll('.fs-chart-cell')];
    const xs = [...new Set(cells.map((c) => Number(c.getAttribute('x'))))].sort((a, b) => a - b);
    const ys = [...new Set(cells.map((c) => Number(c.getAttribute('y'))))].sort((a, b) => a - b);
    const ramp = ['rgb(200, 225, 251)', 'rgb(133, 182, 233)', 'rgb(63, 131, 203)', 'rgb(19, 82, 152)'];
    const filled = cells.filter((c) => !c.classList.contains('fs-chart-empty'));
    return {
      name: svg.getAttribute('aria-label'),
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent),
      months: [...svg.querySelectorAll('.fs-chart-tick')].map((t) => t.textContent),
      years: [...svg.querySelectorAll('.fs-chart-period')].map((t) => t.textContent),
      weekdays: [...svg.querySelectorAll('.fs-chart-weekday')].map((t) => t.textContent),
      days: cells.length,
      empty: cells.length - filled.length,
      cells: filled.map((c) => `${c.querySelector('title').textContent} ${xs.indexOf(Number(c.getAttribute('x')))},${ys.indexOf(Number(c.getAttribute('y')))} ${ramp.indexOf(getComputedStyle(c).fill) + 1}`),
      same: document.querySelector('.fs-chart') === window.firstRoot,
    };
  });

test('the vanilla heatmap page draws the hand-counted estimate hours per due date, takes new data without a new chart, and keeps every date-only cell in a new zone', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    const run = { start: await read(tab) };
    await tab.evaluate(() => window.demo.record());
    await frames(tab);
    run.recorded = await read(tab);
    await tab.evaluate(() => window.demo.setZone('Pacific/Kiritimati'));
    await frames(tab);
    run.zoned = await read(tab);
    await tab.evaluate(() => window.demo.unmount());
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${fw}: unmount removed the chart`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(v.start.cells, DUE);
  assert.deepEqual([v.start.days, v.start.empty], [50, 44], 'Oct 30 through Dec 18; the days nothing is due on are drawn empty');
  assert.equal(v.start.name, 'Estimate hours due, 6 values from Oct 30, 2026 to Dec 18, 2026');
  assert.deepEqual(v.start.legend, ['No value', '0–10', '10–20', '20–30', '30–40']);
  assert.deepEqual([v.start.months, v.start.years], [['Nov', 'Dec'], ['2026']], 'Nov 1 is a Sunday in the first column, so October has no room for a label');
  assert.deepEqual(v.start.weekdays, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.deepEqual([v.recorded.same, v.recorded.cells], [true, DUE_RECORDED], 'ORB-3 due on Nov 13, through the data setter');
  assert.equal(v.recorded.name, 'Estimate hours due, 7 values from Oct 30, 2026 to Dec 18, 2026');
  assert.deepEqual([v.zoned.same, v.zoned.cells], [false, DUE_RECORDED], 'a new chart for the new zone, with every date-only cell where it was');
});

test('a date-only due date lands in the same cell in three zones, while a created instant lands in its day in each zone', { skip }, async () => {
  const due = [];
  for (const zone of Object.keys(CREATED)) {
    const dated = await open('vanilla', `?zone=${zone}`);
    due.push(await read(dated));
    assert.deepEqual(dated.errors, []);
    await dated.close();
    const timed = await open('vanilla', `?zone=${zone}&time=created`);
    const shot = await read(timed);
    assert.deepEqual(shot.cells.map((c) => c.replace(/ \d+,\d+ /, ' ')), CREATED[zone], zone);
    assert.equal(shot.legend.length, zone === 'UTC' ? 5 : 3, `${zone}: levels of 1 up to the largest count`);
    assert.deepEqual(timed.errors, []);
    await timed.close();
  }
  assert.deepEqual(due[0].cells, DUE);
  assert.deepEqual(due[1], due[0], 'UTC draws what Honolulu draws');
  assert.deepEqual(due[2], due[0], 'Kiritimati draws what Honolulu draws');
});

test('a sprint button draws the days of that sprint and counts the values on them; pressed again, the values\' days come back', { skip }, async () => {
  const tab = await open('vanilla');
  const before = await read(tab);
  const press = async (label) => {
    await tab.getByRole('button', { name: label }).click();
    await frames(tab);
  };
  await press('ORB cycle 8');
  const eight = await read(tab);
  assert.deepEqual(eight.cells, ['Oct 30, 2026: 2.5 h due 0,4 2', 'Nov 13, 2026: 8 h due 2,4 4'], 'Oct 26 to Nov 13: the largest sum is 8, so levels of 2');
  assert.deepEqual([eight.days, eight.legend], [19, ['No value', '0–2', '2–4', '4–6', '6–8']]);
  assert.equal(eight.name, 'Estimate hours due, 2 values from Oct 30, 2026 to Nov 13, 2026');
  await press('ORB cycle 7');
  const seven = await read(tab);
  assert.deepEqual([seven.name, seven.days, seven.empty], ['Estimate hours due, no values', 12, 12], 'Oct 12 to 23, nothing due');
  await press('ORB cycle 7');
  assert.deepEqual(await read(tab), before);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('weekStart moves the rows, persian months label the columns, and bad data throws and leaves the chart as it was', { skip }, async () => {
  const sunday = await open('vanilla', '?weekStart=0');
  const s = await read(sunday);
  assert.deepEqual(s.weekdays, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  assert.deepEqual(s.cells.map((c) => c.split(' due ')[1]), ['0,5 1', '2,5 1', '4,5 3', '5,3 1', '5,5 4', '7,5 1'], 'weeks from Sunday Oct 25: Friday is row 5');
  await sunday.close();

  // 1 Aban 1405 is Oct 23, before the first due date, so Aban takes column 0; 1 Azar is Sunday Nov 22, 27 days after
  // Monday Oct 26, column 3. The persian year began on 1 Farvardin (Mar 21).
  const persian = await open('vanilla', '?calendarSystem=persian');
  const p = await read(persian);
  assert.deepEqual([p.months, p.years], [['Aban', 'Azar'], ['1405 AP']]);
  const monthX = await persian.evaluate(() => [...document.querySelectorAll('.fs-chart-tick')].map((t) => Number(t.getAttribute('x'))));
  const columnX = await persian.evaluate(() => [...new Set([...document.querySelectorAll('.fs-chart-cell')].map((c) => Number(c.getAttribute('x'))))].sort((a, b) => a - b));
  assert.deepEqual(monthX, [columnX[0] + 4, columnX[3] + 4], 'each label starts its column, past the label padding');
  assert.deepEqual(
    p.cells,
    ['Aban 8, 1405 AP: 2.5 h due 0,4 1', 'Aban 22, 1405 AP: 8 h due 2,4 1', 'Azar 6, 1405 AP: 24 h due 4,4 3', 'Azar 11, 1405 AP: 0.75 h due 5,2 1', 'Azar 13, 1405 AP: 40 h due 5,4 4', 'Azar 27, 1405 AP: 0 h due 7,4 1'],
    'the days stay where they are, and their tooltips are persian dates',
  );

  const kept = await read(persian);
  const thrown = await persian.evaluate(() => {
    const records = [{ d: '2026-11-02' }];
    const time = { read: (r) => ({ wall: Date.parse(`${r.d}T00:00Z`), dateOnly: true }) };
    return [
      { kind: 'records', records, time, shape: 'calendar', amount: () => -1 },
      { kind: 'records', records, time, shape: 'calendar', amount: () => Number.NaN },
      { kind: 'records', records, time, shape: 'heatmap' },
      { kind: 'records', records: [{ d: '1990-01-01' }, { d: '2026-01-01' }], time, shape: 'calendar' },
      { kind: 'records', records: [{ d: '0001-01-05' }], time, shape: 'calendar' },
    ].map((data) => {
      try {
        window.chart.setData(data);
      } catch (e) {
        return e.constructor.name;
      }
    });
  });
  assert.deepEqual(thrown, ['RangeError', 'RangeError', 'RangeError', 'RangeError', 'RangeError'], 'amount -1, NaN, an unknown shape, 13,150 days, and a persian year that began before year 1');
  assert.deepEqual(await read(persian), kept, 'rejected data leaves the chart as it was');
  for (let i = 0; i < 2; i++) await persian.getByRole('button', { name: 'ORB cycle 8' }).click();
  await frames(persian);
  assert.deepEqual(await read(persian), kept, 'and a redraw after it draws the data kept, without throwing');
  assert.deepEqual(persian.errors, []);
  await persian.close();
});
