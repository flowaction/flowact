// The burndown and burnup recipe on chart-burn.html, which uses
// chart-setup.ts and chart-burn.ts: the estimated hours left and done in the ClickUp contract fixture's
// sprint at each day's end, two lines. The vanilla page must draw the hand-counted values below, read off the drawn lines, in
// days and in a `persian` month, keep the chart for new data, and give one new chart for a new zone. There
// a week bucket must end its line past the sprint, and an amount below 0 or a range past year 9999 must throw and leave
// the chart as it was. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'chart-burn.html' : `chart-burn-${fw}.html`);
const WIDTH = 1280;

// Hand count from fixtures/contracts/clickup. The sprint is list.json "Sprint 7 (11/2 - 11/13)": start_date and
// due_date are 03:00 UTC, 04:00 in the user's Europe/Berlin (user.json), so Nov 2 to Nov 13 and 12 day buckets, a point
// at each 00:00 from Nov 2 to Nov 14. All ten tasks (tasks.json) are in the list and were created on Oct 20, before the
// sprint. time_estimate in hours: 16, 2 (Write changelog), 0.5 (Tag build), 0.25, 3, 1.5, none, 4, none, 1; 28.25 in all.
// Only Write changelog has a date_closed: 2026-11-06 10:41:30 UTC, 05:41 in New York, so the Nov 7 00:00 point is the
// first without it. `record()` closes Tag build on Nov 10 15:00 in Berlin, 09:00 in New York.
const times = (value, n) => Array(n).fill(value);
const DAYS = { remaining: [...times(28.25, 5), ...times(26.25, 8)], done: [...times(0, 5), ...times(2, 8)] };
const RECORDED = { remaining: [...times(28.25, 5), ...times(26.25, 4), ...times(25.75, 4)], done: [...times(0, 5), ...times(2, 4), ...times(2.5, 4)] };
/** On the Kiritimati wall clock (UTC+14) Write changelog closes on Nov 7 00:41 and Tag build on Nov 11 04:00, each a day later. */
const KIRITIMATI = { remaining: [...times(28.25, 6), ...times(26.25, 4), ...times(25.75, 3)], done: [...times(0, 6), ...times(2, 4), ...times(2.5, 3)] };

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
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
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
 * The image's name, the legend, and each line's points as x and the value its y stands for: the px up from the base
 * line over the px per unit of the top gridline, to 0.01.
 */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const base = Number(svg.querySelector('.fs-chart-base')?.getAttribute('y1'));
    const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
    const unit = top ? (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent) : 0;
    const lines = [...svg.querySelectorAll('.fs-chart-line')].map((l) =>
      l
        .getAttribute('points')
        .split(' ')
        .map((p) => p.split(',').map(Number)),
    );
    return {
      width: Number(svg.getAttribute('width')),
      name: svg.getAttribute('aria-label'),
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent),
      xs: lines.map((l) => l.map(([x]) => x)),
      values: lines.map((l) => l.map(([, y]) => Math.round(((base - y) / unit) * 100) / 100)),
      same: document.querySelector('.fs-chart') === window.firstRoot,
    };
  });

const lines = ({ remaining, done }) => [remaining, done];
/** `n` equal parts of the svg `width`: the page width less the count numbers' gutter left of the svg. */
const edges = (n, width) => Array.from({ length: n + 1 }, (_, i) => Math.round(((i * width) / n) * 100) / 100);

test('the vanilla page draws the hand-counted remaining and done hours, takes new data without a new chart, and makes one new chart for a new zone', { skip }, async () => {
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
  assert.deepEqual(v.start.legend, ['Remaining', 'Done']);
  assert.deepEqual(v.start.values, lines(DAYS));
  assert.ok(v.start.width > WIDTH - 40 && v.start.width < WIDTH, `the count numbers take a gutter of ${WIDTH - v.start.width} px`);
  assert.deepEqual(v.start.xs, [edges(12, v.start.width), edges(12, v.start.width)], 'a point on each day edge of the sprint, Nov 2 00:00 at x 0 and Nov 14 00:00 at the width');
  assert.equal(v.start.name, 'Sprint hours, Nov 2, 2026 to Nov 13, 2026, ending with Remaining 26.25, Done 2');
  assert.deepEqual([v.recorded.same, v.recorded.values], [true, lines(RECORDED)], 'Tag build closed on Nov 10, through the data setter');
  assert.deepEqual([v.zoned.same, v.zoned.values], [false, lines(KIRITIMATI)], 'a new chart reads the days on the new wall clock');
});

test('the vanilla page draws a persian month bucket from 1 Aban to 1 Azar with the hours at both edges', { skip }, async () => {
  const shots = [];
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?unit=month&calendarSystem=persian');
    shots.push(await read(tab));
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
  for (const shot of shots.slice(1)) assert.deepEqual(shot, shots[0]);
  // The sprint lies in Aban 1405 (Oct 23 to Nov 22, 2026): the bucket is the whole month, and the axis with it.
  assert.deepEqual(shots[0].xs, [edges(1, shots[0].width), edges(1, shots[0].width)]);
  assert.deepEqual(shots[0].values, [
    [28.25, 26.25],
    [0, 2],
  ]);
  assert.equal(shots[0].name, 'Sprint hours, Aban 1, 1405 AP to Aban 30, 1405 AP, ending with Remaining 26.25, Done 2');
});

test('a week bucket runs past the sprint; a bad amount or range throws and leaves the chart as it was', { skip }, async () => {
  const weeks = await open('vanilla', '?unit=week');
  // Weeks from Monday Nov 2: the second week covers the sprint's end on Nov 14 and runs on to Nov 16.
  assert.deepEqual((await read(weeks)).values, [
    [28.25, 26.25, 26.25],
    [0, 2, 2],
  ]);
  await weeks.close();

  const tab = await open('vanilla');
  const kept = await read(tab);
  const thrown = await tab.evaluate(() =>
    [
      { amount: () => -1 },
      { amount: () => Number.NaN },
      { range: { from: Date.UTC(9999, 11, 1), to: 253402300800000 + 86400000 } },
      { range: { from: Date.UTC(2026, 10, 14), to: Date.UTC(2026, 10, 2) } },
    ].map((more) => {
      try {
        window.chart.setData({ kind: 'changes', changes: [{ id: 'x', field: 'f', at: Date.UTC(2026, 10, 3), after: 'a' }], field: 'f', shape: 'line', ...more });
      } catch (e) {
        return e.constructor.name;
      }
    }),
  );
  assert.deepEqual(thrown, ['RangeError', 'RangeError', 'RangeError', 'RangeError'], 'amount -1, amount NaN, a range past 9999, from >= to');
  assert.deepEqual(await read(tab), kept, 'rejected data leaves the chart as it was');
  await tab.evaluate(() => window.chart.setData({ kind: 'changes', changes: [{ id: 'x', field: 'f', at: Date.UTC(2026, 10, 3), after: 'a' }], field: 'f', shape: 'line', amount: () => 0 }));
  assert.deepEqual(await read(tab), { width: WIDTH, name: 'Sprint hours, no values', legend: [], xs: [], values: [], same: true }, 'a line of zeros draws nothing, and keeps no gutter');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
