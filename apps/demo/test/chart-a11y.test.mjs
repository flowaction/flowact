// Keyboard points and the data table. On chart-burn.html the image
// must be a Tab stop whose arrow, Home and End keys move a cursor over the line points and announce each point's values
// in the live region, and the data table under the chart must list the values the lines draw. On chart-flow.html
// (`?brush`) Shift with an arrow key must brush whole weeks through `onBrush`, and the table must list the values the bands draw. The calendar heatmap must
// move by day and by week and list each day's tooltip value, the histogram must list its bars, records must list their
// times, the 100,000-point page must announce the data's last value and build no table rows while closed, and axe must
// find no serious or critical violation with the table open and the cursor shown. Builds the demo into a temp dir.
// Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { DAYS, perfChanges, RANGE } from '../src/chart-perf-data.ts';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (recipe, fw) => (fw === 'vanilla' ? `${recipe}.html` : `${recipe}-${fw}.html`);
const WIDTH = 1280;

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

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.chart && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const press = async (tab, key) => {
  await tab.keyboard.press(key);
  await frames(tab);
};

/** Opens the data table from the keyboard: its summary is a disclosure button. */
const openTable = async (tab) => {
  await tab.focus('.fs-chart-table summary');
  await press(tab, 'Enter');
};

/** The live text, the keyboard cursor's box (null when not drawn or hidden), and the table's caption, head and rows. */
const a11y = (tab) =>
  tab.evaluate(() => {
    const c = document.querySelector('.fs-chart-cursor');
    const num = (a) => Math.round(Number(c.getAttribute(a)) * 100) / 100;
    const table = document.querySelector('.fs-chart-table table');
    return {
      live: document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''),
      cursor: c && getComputedStyle(c).display !== 'none' ? { x: num('x'), y: num('y'), width: num('width'), height: num('height') } : null,
      caption: table.caption?.textContent ?? null,
      head: [...table.querySelectorAll('thead th')].map((e) => e.textContent),
      rows: [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((e) => e.textContent)),
    };
  });

/** The px per unit of the count axis: px up from the base line to the top gridline over that gridline's number. */
const UNIT = `(() => {
  const svg = document.querySelector('.fs-chart svg');
  const base = Number(svg.querySelector('.fs-chart-base').getAttribute('y1'));
  const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
  return { base, unit: (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent) };
})()`;

/** Each line's points as x and the value its y stands for, to 0.01. */
const linePoints = (tab) =>
  tab.evaluate((UNIT) => {
    const { base, unit } = eval(UNIT);
    return [...document.querySelectorAll('.fs-chart-line')].map((l) => [...l.points].map((p) => [Math.round(p.x * 100) / 100, Math.round(((base - p.y) / unit) * 100) / 100]));
  }, UNIT);

/** Each band's height in each bucket, to 0.01: the upper edge is two points a bucket, the lower edge the same reversed. */
const bandValues = (tab) =>
  tab.evaluate((UNIT) => {
    const { unit } = eval(UNIT);
    return [...document.querySelectorAll('polygon.fs-chart-band')].map((band) => {
      const ps = [...band.points];
      const upper = ps.slice(0, ps.length / 2);
      const lower = ps.slice(ps.length / 2).reverse();
      return upper.filter((_, i) => i % 2 === 0).map((p, i) => Math.round(((lower[2 * i].y - p.y) / unit) * 100) / 100);
    });
  }, UNIT);

// Hand count of chart-burn.test.mjs: the ClickUp sprint's estimated hours left and done at each 00:00 from Nov 2 to Nov 14.
const REMAINING = [...Array(5).fill(28.25), ...Array(8).fill(26.25)];
const DONE = [...Array(5).fill(0), ...Array(8).fill(2)];

test('the vanilla page moves a cursor over the line points with arrow, Home and End keys, announces them, and tables the drawn values', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(pageOf('chart-burn', fw));
    await press(tab, 'Tab');
    const run = { tab: await tab.evaluate(() => document.activeElement === document.querySelector('.fs-chart svg') && document.activeElement.getAttribute('role')) };
    for (const [step, keys] of [['first', ['ArrowRight']], ['sixth', Array(5).fill('ArrowRight')], ['end', ['End']], ['past end', ['ArrowRight']], ['back', ['ArrowLeft']], ['home', ['Home']], ['before start', ['ArrowLeft']]]) {
      for (const k of keys) await press(tab, k);
      const { live, cursor } = await a11y(tab);
      run[step] = { live, cursor };
    }
    run.points = await linePoints(tab);
    await openTable(tab);
    run.table = await a11y(tab);
    run.outside = await tab.evaluate(() => !document.querySelector('.fs-chart').contains(document.querySelector('.fs-chart-table')));
    await tab.evaluate(() => window.demo.unmount());
    run.unmounted = await tab.evaluate(() => document.querySelectorAll('.fs-chart, .fs-chart-table').length);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.equal(v.tab, 'img', 'Tab reaches the image');
  const xs = v.points[0].map(([x]) => x);
  const at = (i, day) => ({ live: `Nov ${day}, 2026: Remaining ${REMAINING[i]}, Done ${DONE[i]}`, cursor: { x: Math.round((xs[i] - 3) * 100) / 100, y: 0, width: 6, height: v.first.cursor.height } });
  assert.deepEqual(v.first, at(0, 2), 'the first arrow key goes to the first point');
  assert.deepEqual(v.sixth, at(5, 7), 'Nov 7 00:00 is the first point without Write changelog');
  assert.deepEqual(v.end, at(12, 14));
  assert.deepEqual(v['past end'], v.end, 'the cursor stays at the last point and announces it again');
  assert.deepEqual(v.back, at(11, 13));
  assert.deepEqual([v.home, v['before start']], [at(0, 2), at(0, 2)]);
  assert.equal(v.table.cursor, null, 'the cursor is hidden while the image is not focused');
  assert.deepEqual([v.table.caption, v.table.head], ['Sprint hours', ['Time', 'Remaining', 'Done']]);
  assert.deepEqual(v.table.rows.map(([time]) => time), Array.from({ length: 13 }, (_, i) => `Nov ${i + 2}, 2026`));
  assert.deepEqual(
    v.table.rows.map((r) => r.slice(1).map(Number)),
    v.points[0].map(([, remaining], i) => [remaining, v.points[1][i][1]]),
    'each row holds the values the two lines draw at its point',
  );
  assert.deepEqual(v.points.map((l) => l.map(([, n]) => n)), [REMAINING, DONE]);
  assert.deepEqual([v.outside, v.unmounted], [true, 0], 'the table is outside the clipped root and unmount removes it');
});

test('the vanilla page brushes whole weeks with Shift and an arrow key, and tables the drawn bands', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(`${pageOf('chart-flow', fw)}?brush`);
    await tab.focus('.fs-chart svg');
    const run = {};
    for (const [step, key] of [['home', 'Home'], ['shift', 'Shift+ArrowRight'], ['shift 2', 'Shift+ArrowRight'], ['move', 'ArrowRight'], ['back', 'Shift+ArrowLeft'], ['escape', 'Escape']]) {
      await press(tab, key);
      run[step] = await tab.evaluate(() => ({ live: document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''), brushes: window.brushes.map((r) => r && [new Date(r.from).toISOString().slice(0, 10), new Date(r.to).toISOString().slice(0, 10)]) }));
    }
    run.bands = await bandValues(tab);
    await openTable(tab);
    run.table = await a11y(tab);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  const { head, rows } = v.table;
  assert.deepEqual(head, ['Time', 'To Do', 'In Progress', 'In Review', 'Done']);
  assert.deepEqual(rows.map(([week]) => week), ['Sep 28, 2026 to Oct 4, 2026', 'Oct 5, 2026 to Oct 11, 2026', 'Oct 12, 2026 to Oct 18, 2026', 'Oct 19, 2026 to Oct 25, 2026', 'Oct 26, 2026 to Nov 1, 2026', 'Nov 2, 2026 to Nov 8, 2026', 'Nov 9, 2026 to Nov 15, 2026', 'Nov 16, 2026 to Nov 22, 2026']);
  assert.deepEqual(head.slice(1).map((_, s) => rows.map((r) => Number(r[s + 1]))), v.bands, 'each row holds the heights the bands draw in its week');
  const say = (i) => `${rows[i][0]}: ${head.slice(1).map((h, s) => `${h} ${rows[i][s + 1]}`).join(', ')}`;
  assert.deepEqual(v.home, { live: say(0), brushes: [] }, 'Home announces the first week, and moving without Shift brushes nothing');
  assert.deepEqual(v.shift, { live: `${say(1)}. Selected Sep 28, 2026 to Oct 11, 2026`, brushes: [['2026-09-28', '2026-10-12']] });
  assert.deepEqual(v['shift 2'].brushes.at(-1), ['2026-09-28', '2026-10-19'], 'the selection grows a week from where Shift started');
  assert.deepEqual(v.move, { live: say(3), brushes: v['shift 2'].brushes }, 'an arrow key without Shift keeps the selection');
  assert.deepEqual(v.back, { live: `${say(2)}. Selected Oct 12, 2026 to Oct 25, 2026`, brushes: [...v.move.brushes, ['2026-10-12', '2026-10-26']] }, 'a new Shift run starts where the cursor was');
  assert.deepEqual(v.escape.brushes.at(-1), null, 'Escape clears the selection');
});

test('the calendar heatmap moves a day with ArrowUp and ArrowDown, a week with ArrowLeft and ArrowRight, and tables each tooltip value', { skip }, async () => {
  const tab = await open('chart-heatmap.html');
  await tab.focus('.fs-chart svg');
  const steps = {};
  for (const [step, key] of [['first', 'ArrowRight'], ['down', 'ArrowDown'], ['right', 'ArrowRight'], ['up', 'ArrowUp'], ['left', 'ArrowLeft'], ['above', 'ArrowUp']]) {
    await press(tab, key);
    steps[step] = await tab.evaluate(() => {
      const c = document.querySelector('.fs-chart-cursor');
      const cell = [...document.querySelectorAll('.fs-chart-cell')].find((r) => r.getAttribute('x') === c.getAttribute('x') && r.getAttribute('y') === c.getAttribute('y'));
      return { live: document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''), title: cell?.querySelector('title').textContent, index: [...document.querySelectorAll('.fs-chart-cell')].indexOf(cell) };
    });
  }
  assert.deepEqual(Object.values(steps).map((s) => s.index), [0, 1, 8, 7, 0, 0], 'a week is 7 days on; past the first day the cursor stays');
  for (const [step, s] of Object.entries(steps)) assert.equal(s.live, s.title, `${step}: the announcement is the cell's tooltip`);
  const titles = await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-cell title')].map((t) => t.textContent));
  await openTable(tab);
  const { head, rows } = await a11y(tab);
  assert.deepEqual(head, ['Time', 'Value']);
  assert.deepEqual(
    rows.map(([date, value]) => (value === 'No value' ? `${date}: nothing due` : `${date}: ${value} h due`)),
    titles,
    'a row a day, holding the sum its cell shows (the page words its tooltips)',
  );
  assert.ok(rows.some(([, v]) => v === 'No value') && rows.some(([, v]) => v !== 'No value'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the histogram tables its bars, records table their times, and End announces the last of 100,000 values without a table built', { skip }, async () => {
  let tab = await open('chart-lead-time.html');
  const bars = await tab.evaluate((UNIT) => {
    const { unit } = eval(UNIT);
    return [...document.querySelectorAll('rect.fs-chart-band')].map((r) => Math.round((Number(r.getAttribute('height')) / unit) * 100) / 100);
  }, UNIT);
  await tab.focus('.fs-chart svg');
  await press(tab, 'End');
  const live = await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''));
  await openTable(tab);
  let t = await a11y(tab);
  assert.equal(t.head[0], 'Duration');
  assert.deepEqual(t.rows.map(([, n]) => Number(n)).filter((n) => n > 0), bars, 'the non-zero bins are the bars, in order');
  assert.equal(live, `${t.rows.at(-1)[0]}: Value ${t.rows.at(-1)[1]}`);
  assert.equal(t.rows[0][0], '0 hours to 8 hours', 'a bin is a work day of 8 hours');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  tab = await open('chart.html');
  const name = await tab.evaluate(() => document.querySelector('.fs-chart svg').getAttribute('aria-label'));
  await openTable(tab);
  t = await a11y(tab);
  const [, count, from, to] = /, (\d+) values from (.+) to (.+)$/.exec(name);
  assert.deepEqual([t.head, t.rows.length, t.rows[0][0], t.rows.at(-1)[0]], [['Time'], Number(count), from, to], 'a row a value, in time order, as the name counts them');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-table tbody td') !== null), true, 'a lone time is a data cell, not a header of nothing');
  await tab.close();

  tab = await open('chart-perf.html');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart-table tr').length), 0, 'no rows while the table is closed');
  await tab.focus('.fs-chart svg');
  await press(tab, 'End');
  const { open: counts } = perfChanges();
  const last = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(RANGE.to);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', '')), `${last}: open ${counts[DAYS]}, done ${40 - counts[DAYS]}`, 'the value at the last day edge, from the data, not the sampled line');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('chart-perf.html: opening the table alternative at 100,000 values, recorded', { skip, timeout: 300_000 }, async (t) => {
  const tab = await open('chart-perf.html');
  const r = await tab.evaluate(
    () =>
      new Promise((resolve) => {
        const details = document.querySelector('.fs-chart-table');
        const t0 = performance.now();
        details.addEventListener(
          'toggle',
          () => {
            const script = performance.now() - t0;
            requestAnimationFrame(() => requestAnimationFrame(() => resolve({ script, frames: performance.now() - t0, rows: details.querySelectorAll('tbody tr').length })));
          },
          { once: true },
        );
        details.open = true;
      }),
  );
  t.diagnostic(`chart table open: ${r.script.toFixed(0)} ms to the toggle event's end, ${r.frames.toFixed(0)} ms to the second frame after it, ${r.rows} rows`);
  assert.equal(r.rows, DAYS + 1, 'a row a day edge');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the cursor keeps its point through a zoom, a line brush takes the buckets between two points, and a calendar column does not wrap', { skip }, async () => {
  const live = (tab) => tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''));
  const brushes = (tab) => tab.evaluate(() => window.brushes.map((r) => r && [new Date(r.from).toISOString().slice(0, 16), new Date(r.to).toISOString().slice(0, 16)]));
  let tab = await open('chart-flow.html?zoom');
  await tab.focus('.fs-chart svg');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', '+', 'ArrowRight']) await press(tab, k);
  assert.match(await live(tab), /^Oct 19, 2026 to Oct 25, 2026: /, 'on the Oct 12 week before + (now the first shown), so ArrowRight goes to Oct 19');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  tab = await open('chart-burn.html?brush');
  await tab.focus('.fs-chart svg');
  await press(tab, 'Home');
  await press(tab, 'Shift+ArrowRight');
  await press(tab, 'Shift+End');
  await press(tab, 'Shift+ArrowLeft');
  assert.deepEqual(await brushes(tab), [['2026-11-02T00:00', '2026-11-03T00:00'], ['2026-11-02T00:00', '2026-11-14T00:00'], ['2026-11-02T00:00', '2026-11-13T00:00']], 'the days between the Nov 2 point and the cursor point');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  tab = await open('chart.html?zoom&brush');
  await tab.focus('.fs-chart svg');
  for (const k of ['Home', 'Shift+End', '+', 'Shift+ArrowLeft']) await press(tab, k);
  const got = await brushes(tab);
  assert.equal(got.length, 2, 'a zoom starts the next Shift run afresh, inside the zoomed axis');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  tab = await open('chart-heatmap.html');
  await tab.focus('.fs-chart svg');
  await press(tab, 'ArrowRight');
  const x = await tab.evaluate(() => document.querySelector('.fs-chart-cursor').getAttribute('x'));
  const said = [];
  for (let i = 0; i < 8; i++) {
    await press(tab, 'ArrowDown');
    said.push(await live(tab));
  }
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-cursor').getAttribute('x')), x, 'ArrowDown stays in the first week column');
  assert.equal(said.at(-1), said.at(-2), 'at the column end the cursor stays');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the table open and the cursor shown', { skip }, async () => {
  for (const page of ['chart-flow.html?brush', 'chart-burn.html', 'chart-heatmap.html', 'chart-lead-time.html', 'chart.html']) {
    const tab = await open(page);
    await openTable(tab);
    await tab.focus('.fs-chart svg');
    await press(tab, 'ArrowRight');
    await press(tab, 'Shift+ArrowRight');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], page);
    assert.deepEqual(tab.errors, [], page);
    await tab.close();
  }
});
