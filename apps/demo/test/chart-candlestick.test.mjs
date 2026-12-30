// The candlestick plot on chart-candlestick.html: ten days of one price, a holiday without values, and a day that opens
// and closes alike. Every wick must sit at its day's band middle and read back, through the y scale, to its high and
// low, every body to its open and close; falling days take the fall color and rising days a hollow body; a row outside
// its min and max is refused with the plot kept; the open table must hold the drawn values, four per day; arrow keys
// must announce each day's four named values; `?dir=rtl` must mirror the candles; `?n=10000` must draw at most one
// rect per px column per direction and still let the keyboard and table reach every day; axe must find no serious or
// critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const RISE = 'var(--fs-chart-rise,var(--fs-success,#008a17))';
const FALL = 'var(--fs-chart-fall,var(--fs-danger,#ec4647))';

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-candlestick.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The drawn wicks and bodies with the values they read back to through the y scale, the svg width, and each day's band middle. */
const readCandles = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const layout = window.plot.layout();
    const y = layout.y();
    const [y0, per] = [y(0), y(1) - y(0)];
    const v = (px) => Math.round(((px - y0) / per) * 100) / 100;
    const num = (e, k) => Number(e.getAttribute(k));
    const candle = (e) => /fs-chart-(rise|fall)/.test(e.getAttribute('stroke') ?? e.getAttribute('fill') ?? '');
    const wicks = [...svg.querySelectorAll('line')].filter(candle).map((l) => ({ x: num(l, 'x1'), stroke: l.getAttribute('stroke'), high: v(num(l, 'y1')), low: v(num(l, 'y2')) }));
    const bodies = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].filter(candle).map((r) => ({
      x: num(r, 'x'),
      w: num(r, 'width'),
      top: v(num(r, 'y')),
      bottom: v(num(r, 'y') + num(r, 'height')),
      h: num(r, 'height'),
      fill: r.getAttribute('fill'),
      stroke: r.getAttribute('stroke'),
      computed: getComputedStyle(r).fill,
    }));
    return { wicks, bodies, width: Number(svg.getAttribute('width')), area: layout.area, mids: window.days.map((d) => layout.x()(d.day)), rtl: layout.rtl, rows: window.days };
  });

/** Asserts a wick and a body per day with values, at the band middle (mirrored when `rtl`), reading back to the row. */
function assertCandles({ wicks, bodies, width, mids, rows, rtl }) {
  const filled = rows.flatMap((r, i) => (r.open === null ? [] : [i]));
  assert.equal(wicks.length, filled.length, 'one wick per day with values');
  assert.equal(bodies.length, filled.length, 'one body per day with values');
  filled.forEach((i, n) => {
    const r = rows[i];
    const [w, b] = [wicks[n], bodies[n]];
    const x = (px) => (rtl ? width - px : px);
    assert.ok(Math.abs(x(w.x) - mids[i]) <= 0.02, `${r.day}: wick at the band middle`);
    assert.ok(Math.abs(x(b.x + (rtl ? b.w : 0)) + b.w / 2 - mids[i]) <= 0.02, `${r.day}: body centred on the band`);
    assert.deepEqual([w.high, w.low], [r.high, r.low], `${r.day}: the wick spans min and max`);
    if (r.open === r.close) {
      assert.equal(b.h, 1, `${r.day}: equal open and close draw a 1 px body`);
      assert.ok(Math.abs((b.top + b.bottom) / 2 - r.open) < 0.05, `${r.day}: centred on the value`);
    } else assert.deepEqual([b.top, b.bottom].sort((p, q) => p - q), [r.open, r.close].sort((p, q) => p - q), `${r.day}: the body spans start and end`);
    const down = r.close < r.open;
    assert.deepEqual([w.stroke, b.stroke, b.fill], down ? [FALL, FALL, FALL] : [RISE, RISE, 'var(--fs-chart-surface,var(--fs-bg,#fff))'], `${r.day}: ${down ? 'falling' : 'rising'} colors`);
  });
}

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const c = document.querySelector('.fs-plot .fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: c && ['x', 'width'].map((a) => Number(c.getAttribute(a))) };
  });
};

test('the body spans start and end and the wick spans min and max', { skip }, async () => {
  const tab = await open();
  const drawn = await readCandles(tab);
  assertCandles(drawn);
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Daily price. Price: 9 candles, first start 42, last end 45.5, lowest 37, highest 49');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent)), ['Price, rising', 'Price, falling']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a falling candle takes the fall color', { skip }, async () => {
  const tab = await open();
  const { bodies, rows } = await readCandles(tab);
  const filled = rows.filter((r) => r.open !== null);
  const fall = bodies.filter((_, n) => filled[n].close < filled[n].open);
  assert.equal(fall.length, 3, 'days 3, 5, and 9 fall');
  assert.ok(fall.every((b) => b.computed === 'rgb(236, 70, 71)'), 'the fall variable resolves to its default');
  const recolored = await tab.evaluate(() => {
    document.documentElement.style.setProperty('--fs-chart-fall', 'rgb(1, 2, 3)');
    return getComputedStyle([...document.querySelectorAll('.fs-plot rect')].find((r) => r.getAttribute('fill').includes('fs-chart-fall'))).fill;
  });
  assert.equal(recolored, 'rgb(1, 2, 3)', 'setting --fs-chart-fall recolors falling candles');
  await tab.close();
});

test('a value outside min and max is refused', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const count = () => document.querySelectorAll('.fs-plot rect:not(.fs-chart-cursor)').length;
    const before = count();
    let error;
    try {
      window.plot.setDataset([...window.days.slice(0, 2), { day: 'Day 3', open: 50, high: 46, low: 40, close: 41 }]);
    } catch (e) {
      error = [e.name, e.message];
    }
    return { before, after: count(), error, roots: document.querySelectorAll('.fs-plot').length };
  });
  assert.deepEqual(state, { before: 9, after: 9, error: ['RangeError', 'candlestick candlestick-1 category Day 3 has a start or end outside min and max'], roots: 1 });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const { wicks, bodies, rows } = await readCandles(tab);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const table = await tab.evaluate(() => {
    const t = document.querySelector('.fs-chart-table table');
    return { caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
  assert.equal(table.caption, 'Daily price');
  assert.deepEqual(table.head, ['Day', 'Price: Open', 'Price: High', 'Price: Low', 'Price: Close']);
  let n = 0;
  const want = rows.map((r) => {
    if (r.open === null) return [r.day, 'No value', 'No value', 'No value', 'No value'];
    const [w, b] = [wicks[n], bodies[n++]];
    // A falling body's top is its open; a rising body's bottom is. A 1 px body is the value it centres on.
    const flat = b.h === 1 ? Math.round(((b.top + b.bottom) / 2) * 10) / 10 : null;
    const [open, close] = flat !== null ? [flat, flat] : b.fill.includes('fall') ? [b.top, b.bottom] : [b.bottom, b.top];
    return [r.day, ...[open, w.high, w.low, close].map(String)];
  });
  assert.deepEqual(table.body, want);
  await tab.close();
});

test('arrow keys move through candles and announce all four values', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { bodies } = await readCandles(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Day 1, Price: Open 42, High 45, Low 41, Close 44', query);
    assert.deepEqual(first.cursor, [bodies[0].x, bodies[0].w], `${query}: the cursor outlines the first candle`);
    assert.equal((await key(tab, forward)).live, 'Day 2, Price: Open 44, High 47, Low 43, Close 46', query);
    assert.equal((await key(tab, forward)).live, 'Day 3, Price: Open 46, High 46.5, Low 40, Close 41', query);
    assert.equal((await key(tab, forward)).live, 'Day 5, Price: Open 41, High 43, Low 38, Close 39', `${query}: day 4 has no candle`);
    assert.equal((await key(tab, 'End')).live, 'Day 10, Price: Open 45, High 46, Low 43, Close 45.5', query);
    assert.equal((await key(tab, forward)).live, 'Day 10, Price: Open 45, High 46, Low 43, Close 45.5', `${query}: the last candle stays`);
    assert.equal((await key(tab, back)).live, 'Day 9, Price: Open 47.5, High 49, Low 44, Close 45', query);
    assert.equal((await key(tab, 'Home')).live, 'Day 1, Price: Open 42, High 45, Low 41, Close 44', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every candle', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const r = await readCandles(tab);
    await tab.close();
    return r;
  };
  const l = await read('');
  const r = await read('?dir=rtl');
  assert.equal(r.rtl, true);
  assertCandles(r);
  r.bodies.forEach((b, i) => {
    const m = l.bodies[i];
    assert.ok(Math.abs(b.x - (l.width - m.x - m.w)) <= 0.011 && b.w === m.w && b.top === m.top && b.bottom === m.bottom, `body ${i}: ${b.x} mirrors ${m.x}`);
  });
  r.wicks.forEach((w, i) => assert.ok(Math.abs(w.x - (l.width - l.wicks[i].x)) <= 0.011, `wick ${i} mirrors`));
});

test('10,000 candles draw at most one rect per px column per direction', { skip }, async () => {
  const tab = await open('?n=10000');
  const { wicks, bodies, area } = await readCandles(tab);
  assert.equal(wicks.length, 0, 'no per-candle wick');
  for (const color of ['rise', 'fall']) {
    const mine = bodies.filter((b) => b.fill.includes(color));
    assert.ok(mine.length > 0 && mine.length <= Math.floor(area.width), `${color}: ${mine.length} columns in ${area.width} px`);
    assert.ok(mine.every((b) => b.w === 1), `${color}: 1 px columns`);
    assert.equal(new Set(mine.map((b) => b.x)).size, mine.length, `${color}: one rect per column`);
  }
  await tab.focus('.fs-plot svg');
  assert.match((await key(tab, 'End')).live, /^Day 10000, Price: Open /, 'the keyboard reaches the last candle');
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-table tbody').rows.length), 10000, 'the table has every candle');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
