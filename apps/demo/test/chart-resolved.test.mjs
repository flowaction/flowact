// The throughput and lead time recipes on chart-throughput.html and chart-lead-time.html , which use
// chart-setup.ts and chart-resolved.ts over the Jira contract
// fixture. Each page must draw the hand-counted bars below, read off the drawn rects, keep the chart for new data, and
// give one new chart for a new zone. There a sprint button must narrow both charts, wall and elapsed
// hours must differ by the DST hour in Berlin, and bad bins must throw and leave the chart as it was. Builds the demo
// into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (recipe, fw) => (fw === 'vanilla' ? `chart-${recipe}.html` : `chart-${recipe}-${fw}.html`);
const WIDTH = 1280;

// Hand count from fixtures/contracts/jira/issues.json. Two issues are resolved: ORB-5, created Fri Oct 2 10:20:05 and
// resolved Fri Oct 30 04:15:50 on the New York wall clock (both EDT), and ORB-10, created Wed Nov 4 01:05:59 and resolved
// Thu Nov 5 10:29:58 (both EST). The earliest change is ORB-6's creation, Mon Sep 28 03:55 in New York, so the weeks run
// from Sep 28 to the week of Nov 2: six buckets, a resolution in the fifth and the sixth. `record()` resolves ORB-7
// (created Tue Nov 3 19:48:09) on Tue Nov 10 10:00, a seventh week.
//
// Working minutes on Monday to Friday 09:00 to 17:00 (config.json: 8 hours a day, 5 days a week), bins of 480:
//   ORB-5   Oct 2 10:20-17:00 400, Oct 5-23 15 days 7200, Oct 26-29 4 days 1920, Oct 30 before 09:00 0 = 9520, bin 19
//   ORB-10  Nov 4 480, Nov 5 09:00-10:29 89 = 569, bin 1
//   ORB-7   Nov 3 after 17:00 0, Nov 4, 5, 6, 9 1920, Nov 10 09:00-10:00 60 = 1980, bin 4
// On the Kiritimati wall clock (UTC+14): ORB-5 runs Sat Oct 3 04:20 to Fri Oct 30 22:15, 20 working days = 9600, bin 20;
// ORB-10 Wed Nov 4 20:05 to Fri Nov 6 05:29, Nov 5 only = 480, bin 1; ORB-7 Wed Nov 4 14:48 to Wed Nov 11 05:00,
// 132 + 4 days 1920 = 2052, bin 4.
const at = (n, entries) => Object.assign(Array(n).fill(0), Object.fromEntries(entries));
const WEEKS = at(6, [[4, 1], [5, 1]]);
const WEEKS_RECORDED = at(7, [[4, 1], [5, 1], [6, 1]]);
const WORK = at(20, [[1, 1], [19, 1]]);
const WORK_RECORDED = at(20, [[1, 1], [4, 1], [19, 1]]);
const WORK_KIRITIMATI = at(21, [[1, 1], [4, 1], [20, 1]]);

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

async function open(recipe, fw, search = '') {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${pageOf(recipe, fw)}${search}`);
  await tab.waitForFunction(() => window.chart && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.evaluate(() => (window.firstRoot = document.querySelector('.fs-chart')));
  tab.errors = errors;
  return tab;
}

/**
 * The image's name, the legend, the bin labels, and the drawn bars: which of `n` equal cells each bar's middle is in
 * (the buckets, or the bins, where `n` defaults to the plot width over a bar's width, as a histogram bar is one bin
 * wide), and the count its height stands for, read from the top gridline.
 */
const read = (tab, n) =>
  tab.evaluate((n) => {
    const svg = document.querySelector('.fs-chart svg');
    const base = Number(svg.querySelector('.fs-chart-base')?.getAttribute('y1'));
    const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
    const unit = top ? (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent) : 0;
    const bars = [...svg.querySelectorAll('.fs-chart-band')];
    const cells = n ?? (bars.length === 0 ? 0 : Math.round(svg.clientWidth / Number(bars[0].getAttribute('width'))));
    const counts = Array(cells).fill(0);
    for (const r of bars) {
      const [x, w, h] = ['x', 'width', 'height'].map((a) => Number(r.getAttribute(a)));
      counts[Math.floor(((x + w / 2) * cells) / svg.clientWidth)] += Math.round((h / unit) * 100) / 100;
    }
    return {
      name: svg.getAttribute('aria-label'),
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent),
      labels: [...svg.querySelectorAll('.fs-chart-tick')].map((t) => t.textContent),
      counts,
      same: document.querySelector('.fs-chart') === window.firstRoot,
    };
  }, n);

/** Runs the record, zone and unmount steps on every page of `recipe`, checks every page in FRAMEWORKS draws what vanilla draws, and returns vanilla's shots. */
async function everyPage(recipe, cells) {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(recipe, fw);
    const run = { start: await read(tab, cells?.[0]) };
    await tab.evaluate(() => window.demo.record());
    await frames(tab);
    run.recorded = await read(tab, cells?.[1]);
    await tab.evaluate(() => window.demo.setZone('Pacific/Kiritimati'));
    await frames(tab);
    run.zoned = await read(tab, cells?.[2]);
    await tab.evaluate(() => window.demo.unmount());
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${fw}: unmount removed the chart`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  return runs.vanilla;
}

test('the vanilla throughput page draws the hand-counted resolutions per week, takes new data without a new chart, and makes one new chart for a new zone', { skip }, async () => {
  const v = await everyPage('throughput', [6, 7, 7]);
  assert.deepEqual(v.start.legend, ['Resolved']);
  assert.deepEqual(v.start.counts, WEEKS);
  assert.equal(v.start.name, 'Issues resolved, Sep 28, 2026 to Nov 8, 2026, in all Resolved 2. ORB cycle 7: Oct 12, 2026 to Oct 23, 2026. ORB cycle 8: Oct 26, 2026 to Nov 13, 2026');
  assert.deepEqual([v.recorded.same, v.recorded.counts], [true, WEEKS_RECORDED], 'ORB-7 resolved in the week of Nov 9, through the data setter');
  assert.deepEqual([v.zoned.same, v.zoned.counts], [false, WEEKS_RECORDED], 'on the Kiritimati wall clock every change stays in its week');
});

test('the vanilla lead time page draws the hand-counted working days, takes new data without a new chart, and makes one new chart for a new zone', { skip }, async () => {
  const v = await everyPage('lead-time');
  assert.deepEqual(v.start.legend, []);
  assert.deepEqual(v.start.counts, WORK);
  assert.deepEqual(v.start.labels.slice(0, 3), ['0 hr', '8 hr', '16 hr'], 'a bin is labelled by its lower edge, in hours since a working day is not 24 hours');
  assert.equal(v.start.name, 'Lead time, 2 values in bins of 8 hours up to 160 hours');
  assert.deepEqual([v.recorded.same, v.recorded.counts], [true, WORK_RECORDED], 'ORB-7 resolved, through the data setter');
  assert.deepEqual([v.zoned.same, v.zoned.counts], [false, WORK_KIRITIMATI], 'working hours on the Kiritimati wall clock');
});

test('a sprint button keeps the throughput buckets and the lead times of the issues resolved in that sprint', { skip }, async () => {
  for (const recipe of ['throughput', 'lead-time']) {
    const tab = await open(recipe, 'vanilla');
    const press = async (label) => {
      await tab.getByRole('button', { name: label }).click();
      await frames(tab);
    };
    await press('ORB cycle 8');
    const eight = await read(tab, recipe === 'throughput' ? 3 : undefined);
    await press('ORB cycle 7');
    const seven = await read(tab);
    if (recipe === 'throughput') {
      assert.deepEqual(eight.counts, [1, 1, 0], 'weeks of Oct 26, Nov 2 and Nov 9');
      assert.equal(eight.name, 'Issues resolved, Oct 26, 2026 to Nov 15, 2026, in all Resolved 2. ORB cycle 8: Oct 26, 2026 to Nov 13, 2026');
    } else {
      assert.deepEqual(eight.counts, WORK, 'both resolved in cycle 8');
      assert.deepEqual([seven.name, seven.counts, seven.labels.at(-1)], ['Lead time, no values', [], '152 hr'], 'none resolved in cycle 7; the bins stay');
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('wall and elapsed hours differ by the DST hour in Berlin; a bad bin throws and leaves the chart as it was', { skip }, async () => {
  // In Berlin ORB-5 runs from 16:20:05.777 CEST on Oct 2 to 09:15:50.988 CET on Oct 30, after the clocks went back on
  // Oct 25: 39,955.75 elapsed minutes, hour bin 665, but 39,895.75 on the wall clock, bin 664. ORB-10 has no DST change
  // in it: 2,003.98 minutes, bin 33, either way.
  const bins = async (measure, n) => {
    const tab = await open('lead-time', 'vanilla', `?zone=Europe/Berlin&measure=${measure}&bin=60`);
    const { counts, labels } = await read(tab, n);
    const rules = await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-rule')].map((r) => Number(r.getAttribute('x1'))));
    const width = await tab.evaluate(() => Number(document.querySelector('.fs-chart svg').getAttribute('width')));
    await tab.close();
    return [counts.flatMap((c, i) => (c > 0 ? [i] : [])), labels.slice(0, 3), rules.length, rules.at(-1) === Math.round(((650 * width) / n) * 100) / 100];
  };
  // The svg, the page's 1280 px less the count numbers' gutter, over 666 or 665 bins is under 2 px a bin, so a labelled
  // cell is 50 bins: 14 cells, 13 rules between them. The last rule, 650 bins in, is at 650 * width / 666 or
  // 650 * width / 665 px, which tells the bin counts apart.
  assert.deepEqual(await bins('elapsed', 666), [[33, 665], ['0 hr', '50 hr', '100 hr'], 13, true]);
  assert.deepEqual(await bins('wall', 665), [[33, 664], ['0 hr', '50 hr', '100 hr'], 13, true]);

  const days = await open('lead-time', 'vanilla', '?measure=wall');
  const kept = await read(days);
  assert.deepEqual(
    [kept.counts.length, kept.labels, kept.name],
    [28, Array.from({ length: 14 }, (_, i) => `${2 * i} days`), 'Lead time, 2 values in bins of 1 day up to 28 days'],
    '28 bins of 45.7 px: a labelled cell is 2 bins',
  );
  const thrown = await days.evaluate(() =>
    [0, -1, Number.NaN, 0.001].map((bin) => {
      try {
        window.chart.setData({ kind: 'durations', records: [{ s: 0, e: 86_400_000 }], start: { read: (r) => ({ wall: r.s, dateOnly: false }) }, end: { read: (r) => ({ wall: r.e, dateOnly: false }) }, bin });
      } catch (e) {
        return e.constructor.name;
      }
    }),
  );
  assert.deepEqual(thrown, ['RangeError', 'RangeError', 'RangeError', 'RangeError'], 'bin 0, -1, NaN, and 1,440,001 bins');
  assert.deepEqual(await read(days), kept, 'rejected data leaves the chart as it was');
  assert.deepEqual(days.errors, []);
  await days.close();
});
