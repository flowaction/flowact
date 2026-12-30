// The server computed bar plot on chart-plot-server.html. The page holds no records and its data provider adapter has
// no record loading method: it asks `loadComputed` for a pivot of the 1,000-record server-computed fixture, summed
// duration by board column and kind, and draws a stacked bar per kind on a band per column. Every bar, read back
// through the value axis, must be its cell as sent: the fixture's sums counted here, values no record holds when the
// server sends them, no bar for a cell the server left without the key, and the new sum after another client's edit on
// the server. A null answer and a rejection must say so and draw no bars. axe must find no serious or critical
// violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const records = JSON.parse(readFileSync(new URL('../../../fixtures/server-computed/off-calendar.json', import.meta.url), 'utf8'));
const COLUMNS = [...new Set(records.map((r) => r.column))];
const KINDS = [...new Set(records.map((r) => r.kind))].sort();
/** Summed duration per kind (a row) per column, counted here from the fixture. */
const SUMS = KINDS.map((k) => COLUMNS.map((c) => records.filter((r) => r.kind === k && r.column === c).reduce((n, r) => n + r.duration, 0)));
const REQUEST = { kind: 'pivot', rows: [{ kind: 'value', field: 'column' }], columns: [{ kind: 'value', field: 'kind' }], zone: 'UTC', aggregates: [{ key: 'minutes', field: 'duration', fn: 'sum' }] };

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

async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-server.html`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/**
 * The plot as drawn for `categories`: its legend, the status line, the px per value unit, and per series (its fill's
 * slot) the value each category's bar spans on the value axis, null where it draws none.
 */
const drawn = (tab, categories) =>
  tab.evaluate((categories) => {
    const legend = [...document.querySelectorAll('.fs-plot .fs-chart-legend li')].map((li) => li.textContent);
    const status = document.getElementById('status').textContent;
    const rects = [...document.querySelectorAll('.fs-plot svg rect:not(.fs-chart-cursor)')];
    if (!legend.length) return { legend, status, rects: rects.length, values: [], per: 1 };
    const layout = window.plot.layout();
    const per = Math.abs(layout.y()(1) - layout.y()(0));
    const mids = categories.map((c) => layout.x()(c));
    const values = legend.map(() => categories.map(() => null));
    for (const r of rects) {
      const slot = Number(/--fs-chart-series-(\d+)/.exec(r.getAttribute('fill'))?.[1]);
      const [left, w, h] = ['x', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      const i = mids.findIndex((m) => Math.abs(m - (left + w / 2)) < w / 2);
      if (i < 0 || values[slot - 1][i] !== null) throw new Error(`bar in slot ${slot} at ${left} is no category's, or a second one`);
      values[slot - 1][i] = h / per;
    }
    return { legend, status, rects: rects.length, values, per };
  }, categories);

function assertValues(got, want, what) {
  assert.equal(got.values.length, want.length, `${what}: a series per kind`);
  got.values.forEach((line, s) =>
    line.forEach((v, i) => {
      const w = want[s][i];
      assert.ok(w === null ? v === null : v !== null && Math.abs(v - w) * got.per <= 0.02, `${what}: series ${s + 1} bar ${i + 1} spans ${v}, not ${w}`);
    }),
  );
}

test('the server values are drawn as sent and no record is read', { skip }, async () => {
  const tab = await open();
  const page = await tab.evaluate(() => ({ methods: Object.keys(window.provider).sort(), requests: window.server.requests, sent: window.server.sent.length }));
  assert.deepEqual(page.methods, ['loadComputed', 'save'], 'the adapter has no way to load a record');
  assert.deepEqual(page.requests, [REQUEST], 'one pivot request');
  assert.equal(page.sent, 1);
  const got = await drawn(tab, COLUMNS);
  assert.deepEqual(got.legend, KINDS, 'a series per kind member');
  assertValues(got, SUMS, 'the fixture sums');
  assert.equal(got.status, '');

  await tab.evaluate(() => {
    window.server.edit();
    return window.ask();
  });
  const b = COLUMNS.indexOf(records.find((r) => r.id === 'r0001').column);
  const task = KINDS.indexOf('task');
  assertValues(await drawn(tab, COLUMNS), SUMS.map((line, k) => line.map((v, i) => (k === task && i === b ? v + 600 : v))), "after another client's edit on the server");
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('values no record holds are drawn as sent, and a cell without the key draws no bar', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    const m = (value) => [{ kind: 'value', value }];
    window.server.answer = () => ({
      kind: 'pivot',
      rows: [[], m('north'), m('south')],
      columns: [[], m('planned'), m('spare')],
      cells: [
        [{ count: 3, aggregates: { minutes: 1e9 } }, { count: 0, aggregates: {} }, { count: 0, aggregates: {} }],
        [{ count: 0, aggregates: { minutes: 0 } }, { count: 0, aggregates: { minutes: 12.5 } }, { count: 7, aggregates: {} }],
        [{ count: 1, aggregates: { minutes: 0 } }, { count: 0, aggregates: { minutes: 40.25 } }, { count: 0, aggregates: { minutes: 3 } }],
      ],
    });
    return window.ask();
  });
  const got = await drawn(tab, ['north', 'south']);
  assert.deepEqual(got.legend, ['planned', 'spare']);
  assertValues(got, [[12.5, 40.25], [null, 3]], 'the sent cells, the total line left out');
  await tab.close();
});

test('a null answer and a rejection say so and draw no bars', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.server.answer = () => null;
    return window.ask();
  });
  let got = await drawn(tab, []);
  assert.deepEqual([got.legend, got.rects, got.status], [[], 0, 'The server computed no pivot for this plot.']);
  await tab.evaluate(() => {
    window.server.answer = () => {
      throw new Error('server down');
    };
    return window.ask();
  });
  got = await drawn(tab, []);
  assert.deepEqual([got.legend, got.rects, got.status], [[], 0, 'The server did not answer: Error: server down']);
  await tab.close();
});

test('axe finds no serious or critical violation, table open', { skip }, async () => {
  const tab = await open();
  await tab.click('.fs-plot + details summary');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
