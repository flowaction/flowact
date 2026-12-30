// Server-computed buckets on chart-server.html and its React, Vue, Angular, and Svelte pages (chart-server-<fw>.html),
// which share chart-setup.ts and chart-server.ts. For each of the
// five 1,000-record server-computed fixtures the chart must draw the server's answer as sent, in its bars, its data table
// and its keyboard points, while the page reads no record and changes none. The values must stay the sent ones through
// zoom, the range buttons, an rtl host, keyboard brushing, and a new answer through the data setter on every wrapper. A
// null answer makes the page compute the buckets itself, which the read count sees. Buckets out of order and values
// below 0 must throw and leave the chart as it was. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { assertAsSent, load, VARIANTS } from '../../../fixtures/server-computed/harness.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FRAMEWORKS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'chart-server.html' : `chart-server-${fw}.html`);
const WIDTH = 1280;
/** Weeks from Mon 2026-10-26 to Mon 2027-04-12, the range the page asks for. */
const WEEKS = 24;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(search = '', fw = 'vanilla') {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.chart && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.evaluate(() => {
    window.firstRoot = document.querySelector('.fs-chart');
    document.querySelector('.fs-chart-table').open = true;
  });
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const press = async (tab, key) => {
  await tab.keyboard.press(key);
  await frames(tab);
};

/**
 * What the chart shows, next to what the server sent last: the table rows, the bars as the value each one's height
 * stands for against the top gridline's number (to 0.01 px of height), and, for each sent bucket keyed by the table's
 * text for it, the sent value as the table writes it. Also the page's record reads and the server's requests.
 */
const shot = (tab) =>
  tab.evaluate(() => {
    const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
    const number = new Intl.NumberFormat('en-US');
    const value = new URLSearchParams(location.search).get('value') ?? 'minutes';
    const valueOf = (b) => (value === 'count' ? b.count : (b.aggregates[value] ?? null));
    const sent = window.server.sent.at(-1);
    const svg = document.querySelector('.fs-chart svg');
    const base = Number(svg.querySelector('.fs-chart-base').getAttribute('y1'));
    const top = [...svg.querySelectorAll('.fs-chart-grid')].at(-1);
    const unit = (base - Number(top.getAttribute('y1'))) / Number([...svg.querySelectorAll('.fs-chart-value')].at(-1).textContent.replaceAll(',', ''));
    return {
      name: svg.getAttribute('aria-label'),
      rows: [...document.querySelectorAll('.fs-chart-table tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent)),
      bars: [...svg.querySelectorAll('.fs-chart-band')].map((r) => ({ x: Number(r.getAttribute('x')), width: Number(r.getAttribute('width')), height: Number(r.getAttribute('height')) })),
      unit,
      sent: sent && sent.buckets.map((b) => [`${day.format(b.from)} to ${day.format(b.to - 86_400_000)}`, valueOf(b) === null ? 'No value' : number.format(valueOf(b)), valueOf(b)]),
      reads: window.reads(),
      requests: window.server.requests.length,
      same: document.querySelector('.fs-chart') === window.firstRoot,
    };
  });

/** Every table row is the sent bucket of its text with the sent value, and each bar's height is a sent value's, in row order. */
function assertAsSentDrawn(s, message) {
  const sent = new Map(s.sent.map(([text, written]) => [text, written]));
  for (const [text, written] of s.rows) assert.equal(written, sent.get(text), `${message}: ${text}`);
  const values = s.sent.filter(([text]) => s.rows.some(([t]) => t === text)).map(([, , v]) => v).filter((v) => v);
  assert.equal(s.bars.length, values.length, `${message}: a bar per bucket with a value above 0`);
  const bars = [...s.bars].sort((a, b) => a.x - b.x);
  if (s.rtl) bars.reverse();
  bars.forEach((b, i) => assert.ok(Math.abs(b.height - values[i] * s.unit) <= 0.02, `${message}: bar ${i} is ${b.height / s.unit}, sent ${values[i]}`));
}

for (const variant of VARIANTS) {
  test(`${variant}: the server's buckets are drawn, tabled and read out as sent, and the page reads and changes no record`, { skip }, async () => {
    const tab = await open(`?variant=${variant}`);
    const s = await shot(tab);
    assert.deepEqual([s.reads, s.requests, s.rows.length, s.sent.length], [0, 1, WEEKS, WEEKS]);
    assert.deepEqual(s.rows, s.sent.map(([text, written]) => [text, written]), 'the table is the answer');
    assertAsSentDrawn(s, variant);
    const counts = await tab.evaluate(() => window.server.sent[0].buckets.reduce((n, b) => n + b.count, 0));
    assert.equal(counts, 1000, 'every record starts in one of the weeks asked for');
    assert.deepEqual(await tab.evaluate(() => window.server.requests[0]), {
      kind: 'bucket',
      time: 'start',
      by: { unit: 'week', weekStart: 1, range: { from: Date.parse('2026-10-26T00:00Z'), to: Date.parse('2027-04-12T00:00Z') } },
      zone: 'America/New_York',
      aggregates: [
        { key: 'minutes', field: 'duration', fn: 'sum' },
        { key: 'average', field: 'duration', fn: 'avg' },
      ],
    });
    await tab.focus('.fs-chart svg');
    await press(tab, 'End');
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', '')), `${s.sent.at(-1)[0]}: Value ${s.sent.at(-1)[1]}`, 'the last point says the sent value');
    const stored = new Map(await tab.evaluate(() => window.records.ids().map((id) => [id, window.records.get(id)])));
    assertAsSent(load(variant), (id) => stored.get(id), `${variant} after the chart`);
    assert.deepEqual([(await shot(tab)).reads, tab.errors], [0, []]);
    await tab.close();
  });
}

/** Buckets other than the chart's Monday weeks (`?ask=`), with what each request's `by` must be. */
const RANGE = { from: Date.parse('2026-10-26T00:00Z'), to: Date.parse('2027-04-12T00:00Z') };
const ASKS = {
  'sunday-weeks': [{ unit: 'week', weekStart: 0, range: RANGE }, 25],
  months: [{ unit: 'month', range: RANGE }, 7],
  '3-days': [{ ranges: Array.from({ length: 56 }, (_, i) => ({ from: RANGE.from + i * 3 * 86_400_000, to: RANGE.from + (i + 1) * 3 * 86_400_000 })) }, 56],
};

for (const variant of VARIANTS) {
  test(`${variant}: buckets off the chart's own Monday weeks (Sunday weeks, months, 3 days) are drawn, tabled and read out as sent`, { skip }, async () => {
    for (const [ask, [by, length]] of Object.entries(ASKS)) {
      const tab = await open(`?variant=${variant}&ask=${ask}`);
      const s = await shot(tab);
      const [request, starts] = await tab.evaluate(() => [window.server.requests[0], window.server.sent[0].buckets.map((b) => new Date(b.from).getUTCDay())]);
      assert.deepEqual(request.by, by, `${ask}: asked with other buckets than the chart's weekStart 1 weeks`);
      if (ask === 'sunday-weeks') assert.ok(starts.every((d) => d === 0), 'every sent bucket starts on a Sunday');
      assert.deepEqual([s.reads, s.requests, s.sent.length], [0, 1, length], ask);
      assert.deepEqual(s.rows, s.sent.map(([text, written]) => [text, written]), `${ask}: the table is the answer, bucket for bucket`);
      assertAsSentDrawn(s, `${variant} ${ask}`);
      assert.equal(await tab.evaluate(() => window.server.sent[0].buckets.reduce((n, b) => n + b.count, 0)), 1000, ask);
      await tab.focus('.fs-chart svg');
      for (const [key, i] of [['Home', 0], ['End', -1]]) {
        await press(tab, key);
        assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', '')), `${s.sent.at(i)[0]}: Value ${s.sent.at(i)[1]}`, `${ask} ${key}`);
      }
      await press(tab, 'ArrowRight');
      assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', '')), `${s.sent.at(-1)[0]}: Value ${s.sent.at(-1)[1]}`, `${ask}: End is the last sent bucket`);
      assert.deepEqual(tab.errors, [], ask);
      await tab.close();
    }
  });
}

test('count and average: the default count and another aggregate are drawn as sent too', { skip }, async () => {
  for (const value of ['count', 'average']) {
    const tab = await open(`?value=${value}`);
    const s = await shot(tab);
    assert.deepEqual(s.rows, s.sent.map(([text, written]) => [text, written]), value);
    assertAsSentDrawn(s, value);
    assert.equal(s.reads, 0);
    await tab.close();
  }
});

for (const dir of ['ltr', 'rtl']) {
  test(`${dir}: zoom, the range buttons, and keyboard points and brushing keep the sent values and ask nothing again`, { skip }, async () => {
    const tab = await open(`?zoom&brush${dir === 'rtl' ? '&dir=rtl' : ''}`);
    const look = async (message) => {
      const s = { ...(await shot(tab)), rtl: dir === 'rtl' };
      assertAsSentDrawn(s, `${dir} ${message}`);
      assert.deepEqual([s.reads, s.requests], [0, 1], `${dir} ${message}: no record read, no new request`);
      return s;
    };
    const all = await look('at first');
    await tab.focus('.fs-chart svg');
    await press(tab, '+');
    await press(tab, '+');
    const zoomed = await look('zoomed in twice');
    assert.ok(zoomed.rows.length > 0 && zoomed.rows.length < all.rows.length, `zoomed to ${zoomed.rows.length} of ${all.rows.length} weeks`);
    await press(tab, '-');
    await press(tab, '-');
    assert.deepEqual((await look('zoomed out')).rows, all.rows);

    await tab.getByRole('button', { name: 'November 2026' }).click();
    await frames(tab);
    const november = await look('November pressed');
    assert.deepEqual(november.rows.map(([t]) => t), all.rows.slice(0, 6).map(([t]) => t), 'the six weeks that meet November, from Oct 26 to Dec 6');
    await tab.getByRole('button', { name: 'November 2026' }).click();
    await frames(tab);

    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    await tab.focus('.fs-chart svg');
    await press(tab, forward);
    await press(tab, forward);
    const live = await tab.evaluate(() => document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''));
    assert.equal(live, `${all.sent[1][0]}: Value ${all.sent[1][1]}`, 'the second point, the visible way forward');
    await press(tab, `Shift+${forward}`);
    const brush = await tab.evaluate(() => window.brushes.at(-1));
    const edges = await tab.evaluate(() => window.server.sent[0].buckets.slice(1, 3).map((b) => [b.from, b.to]));
    assert.deepEqual(brush, { from: edges[0][0], to: edges[1][1] }, 'the brush is the second and third sent buckets');
    await look('after keyboard brushing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('the bars of an rtl host mirror the ltr bars', { skip }, async () => {
  const [ltr, rtl] = [[], []];
  for (const search of ['', '?dir=rtl']) {
    const tab = await open(search);
    (search ? rtl : ltr).push(await tab.evaluate(() => document.querySelector('.fs-chart svg').clientWidth), ...(await shot(tab)).bars);
    await tab.close();
  }
  const [width, ...bars] = ltr;
  const at = (xs) => xs.map((x) => Math.round(x * 10) / 10).sort((a, b) => a - b);
  assert.deepEqual(at(rtl.slice(1).map((b) => width - b.x - b.width)), at(bars.map((b) => b.x)));
});

test('every wrapper page draws the sent buckets and takes the next answer through the data setter, as vanilla does', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open('', fw);
    const start = await shot(tab);
    assertAsSentDrawn(start, `${fw} start`);
    await tab.evaluate(() => window.demo.record());
    await tab.waitForFunction(() => window.server.sent.length === 2);
    await frames(tab);
    const next = await shot(tab);
    assertAsSentDrawn(next, `${fw} after record`);
    assert.notDeepEqual(next.rows, start.rows, `${fw}: r0001's 600 more minutes show in its week`);
    assert.deepEqual([next.same, next.reads, next.requests], [true, 0, 2], `${fw}: same chart, no read, one more request`);
    await tab.evaluate(() => window.demo.unmount());
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-chart').length), 0, `${fw}: unmount removed the chart`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = [start.rows, start.bars, next.rows, next.bars];
    await tab.close();
  }
  for (const fw of FRAMEWORKS.slice(1)) assert.deepEqual(runs[fw], runs.vanilla, fw);
});

test('with a null answer the page computes the buckets from its store, which the read count sees, to the same values', { skip }, async () => {
  const served = await open();
  const expected = (await shot(served)).rows;
  await served.close();
  const tab = await open('?server=null');
  const s = await shot(tab);
  assert.equal(s.sent, null, 'the server answered null');
  assert.ok(s.reads >= 1000, `the page read ${s.reads} records`);
  assert.deepEqual(s.rows, expected);
  await tab.close();
});

test('buckets shorter than a day zoom in to an hour, as records with a time of day do', { skip }, async () => {
  const tab = await open('?zoom');
  const HOUR = 3_600_000;
  await tab.evaluate((HOUR) => {
    const at = Date.parse('2026-11-02T09:00Z');
    window.chart.setData({ kind: 'bucket', buckets: Array.from({ length: 6 }, (_, i) => ({ from: at + i * HOUR, to: at + (i + 1) * HOUR, count: i + 1, aggregates: {} })) });
  }, HOUR);
  await frames(tab);
  const rows = () => tab.evaluate(() => [...document.querySelectorAll('.fs-chart-table tbody tr')].map((tr) => tr.cells[1].textContent));
  assert.deepEqual(await rows(), ['1', '2', '3', '4', '5', '6']);
  await tab.focus('.fs-chart svg');
  await press(tab, '+');
  const zoomed = await rows();
  assert.deepEqual(zoomed, ['2', '3', '4', '5'], '+ halves the six hours around their middle');
  for (let i = 0; i < 8; i++) await press(tab, '+');
  const [live, hour] = await tab.evaluate(() => {
    const f = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
    return [document.querySelector('.fs-chart-live').textContent.replaceAll('\u200B', ''), `${f.format(Date.parse('2026-11-02T11:30Z'))} to ${f.format(Date.parse('2026-11-02T12:30Z'))}`];
  });
  assert.equal(live, hour, 'the narrowest zoom is an hour, Nov 2, 2026 from 11:30 AM to 12:30 PM in the browser\'s Intl text');
  assert.deepEqual(await rows(), ['3', '4']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('buckets out of order or overlapping, and values below 0, throw RangeError and leave the chart as it was', { skip }, async () => {
  const tab = await open();
  const kept = await shot(tab);
  const thrown = await tab.evaluate(() => {
    const DAY = 86_400_000;
    const b = (from, to, count) => ({ from: from * DAY, to: to * DAY, count, aggregates: {} });
    return [[b(1, 2, 1), b(0, 1, 1)], [b(0, 2, 1), b(1, 3, 1)], [b(0, 1, -1)], [b(1, 0, 1)]].map((buckets) => {
      try {
        window.chart.setData({ kind: 'bucket', buckets });
      } catch (e) {
        return e.constructor.name;
      }
    });
  });
  assert.deepEqual(thrown, ['RangeError', 'RangeError', 'RangeError', 'RangeError']);
  assert.deepEqual(await shot(tab), kept, 'rejected data leaves the chart as it was');
  const gaps = await tab.evaluate(async () => {
    const DAY = 86_400_000;
    const b = (n, aggregates) => ({ from: n * DAY, to: (n + 1) * DAY, count: 1, aggregates });
    window.chart.setData({ kind: 'bucket', buckets: [b(0, { x: 3 }), b(1, {}), b(3, { x: null })], aggregate: 'x' });
    await new Promise((r) => requestAnimationFrame(r));
    return {
      rows: [...document.querySelectorAll('.fs-chart-table tbody tr')].map((tr) => tr.cells[1].textContent),
      bars: document.querySelectorAll('.fs-chart-band').length,
      name: document.querySelector('.fs-chart svg').getAttribute('aria-label'),
    };
  });
  assert.deepEqual(gaps, { rows: ['3', 'No value', 'No value'], bars: 1, name: 'Planned minutes, 1 value from Jan 1, 1970 to Jan 4, 1970' }, 'a missing key and a null are no value, not 0');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
