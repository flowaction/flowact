// The cumulative flow recipe on chart-flow.html, which uses
// chart-setup.ts and chart-flow.ts: the Jira contract fixture's issues by status at the end of each bucket,
// a stacked area. The vanilla page must draw the counts of the hand count below, read off the drawn bands, in weeks and in
// `persian` months, keep the chart for new data, and give one new chart for a new zone. There Gregorian
// months and day buckets must follow the zone's wall clock, a sprint button must narrow the buckets and the image's
// name to the sprint, and a unit the calendar has no cells of or an `at` that is not a time must throw. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'chart-flow.html' : `chart-flow-${fw}.html`);
const WIDTH = 1280;
const SERIES = ['To Do', 'In Progress', 'In Review', 'Done'];

// Hand count from fixtures/contracts/jira: each issue exists from `created` (issues.json) in the status its changelog
// starts from, or the status it holds now; ORB-2's changelog (changelog.json) moves it from To Do to In Progress on
// 2026-11-16 04:30 in New York. Created, New York wall clock:
//   ORB-6 Sep 28 To Do, ORB-5 Oct 2 Done, ORB-1 Oct 5 In Progress, ORB-2 Oct 5 21:01 To Do (Oct 6 01:01 UTC),
//   ORB-8, ORB-3, ORB-4 Oct 6 To Do, ORB-9 Oct 8 To Do, ORB-7 Nov 3 In Review, ORB-10 Nov 4 Done.
// Counts are [To Do, In Progress, In Review, Done] at each bucket's end.
const WEEKS = [
  [1, 0, 0, 1], // Sep 28
  [6, 1, 0, 1], // Oct 5
  [6, 1, 0, 1],
  [6, 1, 0, 1],
  [6, 1, 0, 1],
  [6, 1, 1, 2], // Nov 2
  [6, 1, 1, 2],
  [5, 2, 1, 2], // Nov 16: ORB-2 to In Progress
];
/**
 * After `record()` (ORB-3 to In Progress on Nov 17 09:00 in New York) on the Honolulu wall clock (UTC-10): ORB-6 and
 * ORB-1 were created on a Sunday there, Sep 27 and Oct 4, and ORB-2 moved on Sunday Nov 15, each a week earlier.
 */
const HONOLULU_WEEKS = [
  [1, 0, 0, 0], // Sep 21
  [1, 1, 0, 1], // Sep 28
  [6, 1, 0, 1], // Oct 5
  [6, 1, 0, 1],
  [6, 1, 0, 1],
  [6, 1, 0, 1],
  [6, 1, 1, 2], // Nov 2
  [5, 2, 1, 2], // Nov 9
  [4, 3, 1, 2], // Nov 16
];
/** 1 Mehr to 1 Aban 1405 (Sep 23 to Oct 23, 2026) and 1 Aban to 1 Azar (Nov 22). */
const PERSIAN_MONTHS = [
  [6, 1, 0, 1],
  [5, 2, 1, 2],
];
const MONTHS = [
  [1, 0, 0, 0],
  [6, 1, 0, 1],
  [5, 2, 1, 2],
];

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
 * The image's name, the legend, and the count of each band at each x of `xs`: how many count steps up the stack the
 * band's fill holds there, a step being the px between the base line and the top gridline over its value.
 */
const read = (tab, xs) =>
  tab.evaluate((xs) => {
    const svg = document.querySelector('.fs-chart svg');
    const base = Number(svg.querySelector('.fs-chart-base')?.getAttribute('y1'));
    const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
    const step = top ? (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent) : 0;
    const bands = [...svg.querySelectorAll('.fs-chart-band')];
    const counts = xs.map((x) =>
      bands.map((b) => {
        let n = 0;
        for (let y = base - step / 2; y > 0; y -= step) if (b.isPointInFill(new DOMPoint(x, y))) n++;
        return n;
      }),
    );
    return { name: svg.getAttribute('aria-label'), legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent), counts, same: document.querySelector('.fs-chart') === window.firstRoot };
  }, xs);

/** The middle x of each of `n` equal buckets across the plot. */
const middles = (n) => Array.from({ length: n }, (_, i) => ((i + 0.5) * WIDTH) / n);

test('the vanilla page draws the hand-counted weeks, takes new data without a new chart, and makes one new chart for a new zone', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    const run = { start: await read(tab, middles(8)) };
    await tab.evaluate(() => window.demo.record());
    await frames(tab);
    run.recorded = await read(tab, middles(8));
    await tab.evaluate(() => window.demo.setZone('Pacific/Honolulu'));
    await frames(tab);
    run.zoned = await read(tab, middles(9));
    await tab.evaluate(() => window.demo.unmount());
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${fw}: unmount removed the chart`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(v.start.legend, SERIES, 'the board columns, Backlog first, top of the stack first');
  assert.deepEqual(v.start.counts, WEEKS);
  assert.equal(v.start.name, 'Issues by status, Sep 28, 2026 to Nov 22, 2026, ending with To Do 5, In Progress 2, In Review 1, Done 2. ORB cycle 7: Oct 12, 2026 to Oct 23, 2026. ORB cycle 8: Oct 26, 2026 to Nov 13, 2026. ORB cycle 9: Nov 16, 2026 to Nov 27, 2026');
  assert.deepEqual([v.recorded.same, v.recorded.counts], [true, [...WEEKS.slice(0, 7), [4, 3, 1, 2]]], 'ORB-3 to In Progress on Nov 17, through the data setter');
  assert.deepEqual([v.zoned.same, v.zoned.counts], [false, HONOLULU_WEEKS], 'a new chart counts on the new wall clock');
});

test('the vanilla page starts persian month buckets on 1 Mehr and 1 Aban and counts them by hand', { skip }, async () => {
  const shots = [];
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?unit=month&calendarSystem=persian');
    // The axis is the buckets: 1 Mehr (Sep 23) to 1 Azar (Nov 22), 60 days, the first month 30 of them.
    const shot = await read(tab, [WIDTH / 4, (3 * WIDTH) / 4]);
    shot.edge = await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-band')].map((b) => b.getAttribute('points').split(' ').map((p) => Number(p.split(',')[0]))));
    // The axis spans the svg: the page width less the count numbers' gutter.
    shot.width = await tab.evaluate(() => Number(document.querySelector('.fs-chart svg').getAttribute('width')));
    assert.deepEqual(tab.errors, [], fw);
    shots.push(shot);
    await tab.close();
  }
  for (const shot of shots.slice(1)) assert.deepEqual(shot, shots[0]);
  assert.deepEqual(shots[0].counts, PERSIAN_MONTHS);
  assert.match(shots[0].name, /^Issues by status, Mehr 1, 1405 AP to Aban 30, 1405 AP, ending with To Do 5/);
  for (const xs of shots[0].edge) assert.deepEqual([...new Set(xs)].sort((a, b) => a - b), [0, Math.round((shots[0].width / 2) * 100) / 100, shots[0].width], 'the bucket edges are 1 Mehr, 1 Aban, 1 Azar');
});

test('Gregorian months and day buckets follow the zone wall clock', { skip }, async () => {
  const months = await open('vanilla', '?unit=month');
  assert.deepEqual((await read(months, [(15 / 91) * WIDTH, (45.5 / 91) * WIDTH, (76 / 91) * WIDTH])).counts, MONTHS, 'September, October, November');
  await months.close();
  // Sep 28 to Nov 17: 50 days. ORB-2 was created on Oct 5 in New York and on Oct 6 in UTC.
  const oct5 = [(7.5 / 50) * WIDTH];
  for (const [zone, counts] of [
    ['America/New_York', [[2, 1, 0, 1]]],
    ['UTC', [[1, 1, 0, 1]]],
  ]) {
    const tab = await open('vanilla', `?unit=day&zone=${zone}`);
    assert.deepEqual((await read(tab, oct5)).counts, counts, zone);
    await tab.close();
  }
});

test('a sprint button narrows the buckets and the name to the sprint; a unit the calendar has no cells of throws', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.getByRole('button', { name: 'ORB cycle 8' }).click();
  await frames(tab);
  // The axis is the sprint, Oct 26 to Nov 14 (19 days); the week buckets run on to Nov 16.
  const pressed = await read(tab, [(3.5 / 19) * WIDTH, (10.5 / 19) * WIDTH, (16.5 / 19) * WIDTH]);
  assert.deepEqual(pressed.counts, [WEEKS[4], WEEKS[5], WEEKS[6]]);
  assert.equal(pressed.name, 'Issues by status, Oct 26, 2026 to Nov 15, 2026, ending with To Do 6, In Progress 1, In Review 1, Done 2. ORB cycle 8: Oct 26, 2026 to Nov 13, 2026');
  await tab.getByRole('button', { name: 'ORB cycle 8' }).click();
  await frames(tab);
  assert.deepEqual((await read(tab, middles(8))).counts, WEEKS, 'pressed again: all weeks');

  const error = await tab.evaluate(() => {
    try {
      window.chart.setData({ kind: 'changes', changes: [], field: 'status', unit: 'quarter' });
    } catch (e) {
      return e.constructor.name;
    }
  });
  assert.equal(error, undefined, 'Gregorian has quarters');
  const kept = await read(tab, middles(8));
  const bad = await tab.evaluate(() => {
    try {
      window.chart.setData({ kind: 'changes', changes: [{ id: 'x', field: 'status', at: Number.NaN, after: 'To Do' }], field: 'status' });
    } catch (e) {
      return e.constructor.name;
    }
  });
  assert.equal(bad, 'RangeError', 'an at that is not a time');
  assert.deepEqual(await read(tab, middles(8)), kept, 'rejected data leaves the chart as it was');
  const far = await tab.evaluate(() => {
    try {
      window.chart.setRangeButtons([{ from: Date.UTC(9999, 11, 1), to: 253402300800000 + 86400000, label: 'far' }]);
    } catch (e) {
      return e.constructor.name;
    }
  });
  assert.equal(far, 'RangeError', 'a range button past year 9999');
  await tab.evaluate(() => window.chart.setData({ kind: 'changes', changes: [{ id: 'x', field: 'status', at: Date.UTC(2026, 10, 2), after: null }], field: 'status', order: ['1'] }));
  assert.equal((await read(tab, [])).name, 'Issues by status, no values', 'an order series no record holds draws nothing');
  await tab.evaluate(() => window.chart.setData({ kind: 'changes', changes: [], field: 'status' }));
  assert.deepEqual(await read(tab, []), { name: 'Issues by status, no values', legend: [], counts: [], same: true });
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-legend').hidden), true);
  await tab.evaluate(() => {
    const m = new Map([['x', 2]]);
    window.chart.setData({ kind: 'changes', changes: [{ id: 'x', field: 'status', at: Date.UTC(2026, 10, 2, 12), after: '1' }], field: 'status', amount: (id) => m.get(id) });
    m.set('x', Number.NaN);
    window.chart.setRangeButtons([{ from: Date.UTC(2026, 10, 1), to: Date.UTC(2026, 10, 8), label: 'Week of Nov 1' }]);
  });
  await tab.getByRole('button', { name: 'Week of Nov 1' }).click();
  await frames(tab);
  assert.match((await read(tab, [])).name, /To Do 2\b/, 'a redraw uses the amount setData read, not what amount returns later');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  const page = await browser.newPage();
  const thrown = page.waitForEvent('pageerror');
  await page.goto(`${base}/chart-flow.html?calendarSystem=hebrew&unit=quarter`);
  assert.match((await thrown).message, /quarters/);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, 'nothing left mounted');
  await page.close();
});
