// The composition page chart-plot-combo.html: two plots, each with several kinds over one band x axis and one dataset.
// In the first, bars must read back to their amounts through the start y axis and the line to its rates through the end
// y axis. In the second, candles, amount bars, and the average line must sit at the same band middles, the candles and
// the line reading the start axis and the bars the end axis, with every bar below every wick. The axes must sit on
// their sides and swap in `?dir=rtl`; the open wide table must hold every series' drawn values; arrow keys must move
// across series; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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
  await tab.goto(`${base}/chart-plot-combo.html${query}`);
  await tab.waitForFunction(() => window.candles && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/**
 * Plot `which` ('dual' or 'candles') as drawn, unmirrored to LTR px: bar rects and line path points of the given
 * series slots, candle wicks, the band middle of each row, each y axis's px-to-value function, and the axis texts on
 * the visible left and right of the area.
 */
const read = (tab, which, bars, lineSlot) =>
  tab.evaluate(
    ({ which, bars, lineSlot }) => {
      const svg = document.querySelectorAll('.fs-plot svg')[which === 'dual' ? 0 : 1];
      const plot = window[which];
      const layout = plot.layout();
      const width = Number(svg.getAttribute('width'));
      const ltr = (x) => (layout.rtl ? width - x : x);
      const inverse = (id) => {
        const y = layout.y(id);
        const [y0, per] = [y(0), y(1) - y(0)];
        return (px) => Math.round(((px - y0) / per) * 100) / 100;
      };
      const color = (slot) => `var(--fs-chart-series-${slot + 1},`;
      const num = (e, k) => Number(e.getAttribute(k));
      const rects = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].filter((r) => (r.getAttribute('fill') ?? '').startsWith(color(bars)));
      const barList = rects.map((r) => ({ mid: ltr(num(r, 'x') + num(r, 'width') / 2), top: num(r, 'y'), bottom: num(r, 'y') + num(r, 'height') }));
      const path = [...svg.querySelectorAll('path')].find((p) => (p.getAttribute('stroke') ?? '').startsWith(color(lineSlot)) && p.getAttribute('fill') === 'none');
      const nums = (path?.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
      const linePoints = [];
      for (let i = 0; i < nums.length; i += 2) linePoints.push({ x: ltr(nums[i]), y: nums[i + 1] });
      const wicks = [...svg.querySelectorAll('line')].filter((l) => /fs-chart-(rise|fall)/.test(l.getAttribute('stroke'))).map((l) => ({ x: ltr(num(l, 'x1')), top: num(l, 'y1'), bottom: num(l, 'y2') }));
      const { area } = layout;
      const texts = [...svg.querySelectorAll('text')].map((t) => ({ x: ltr(num(t, 'x')), text: t.textContent }));
      const rows = which === 'dual' ? window.months : window.days;
      return {
        rtl: layout.rtl,
        area,
        bars: barList,
        line: linePoints,
        wicks,
        mids: rows.map((r) => layout.x()(r.month ?? r.day)),
        start: texts.filter((t) => t.x < area.x).map((t) => t.text),
        end: texts.filter((t) => t.x > area.x + area.width).map((t) => t.text),
        rows,
        name: svg.getAttribute('aria-label'),
      };
    },
    { which, bars, lineSlot },
  );

/** px-to-value through y axis `id` of plot `which`. */
const valueOf = (tab, which, id, pxs) =>
  tab.evaluate(
    ({ which, id, pxs }) => {
      const y = window[which].layout().y(id);
      const [y0, per] = [y(0), y(1) - y(0)];
      return pxs.map((px) => Math.round(((px - y0) / per) * 100) / 100);
    },
    { which, id, pxs },
  );

const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 0.02, `${what}: ${a} vs ${b}`);

test('bars read the left axis and the line reads the right axis', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const d = await read(tab, 'dual', 0, 1);
    assert.equal(d.bars.length, 6, `${query}: a bar per month`);
    assert.equal(d.line.length, 6, `${query}: a line point per month`);
    d.bars.forEach((b, i) => near(b.mid, d.mids[i], `${query} ${d.rows[i].month}: bar on the band middle`));
    d.line.forEach((p, i) => near(p.x, d.mids[i], `${query} ${d.rows[i].month}: line point on the band middle`));
    assert.deepEqual(await valueOf(tab, 'dual', undefined, d.bars.map((b) => b.top)), d.rows.map((r) => r.amount), `${query}: bar tops read back through the start axis`);
    assert.deepEqual(await valueOf(tab, 'dual', 'rate', d.line.map((p) => p.y)), d.rows.map((r) => r.rate), `${query}: line points read back through the end axis`);
    assert.notDeepEqual(await valueOf(tab, 'dual', undefined, d.line.map((p) => p.y)), d.rows.map((r) => r.rate), `${query}: the axes have their own scales`);
    assert.equal(d.name, 'Monthly amount and rate. Amount: 6 values, first 120, last 200, lowest 90, highest 200. Rate: 6 values, first 31%, last 45%, lowest 22%, highest 45%');
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('candles, volume bars, and the average line share one band axis', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const d = await read(tab, 'candles', 0, 2);
    assert.equal(d.bars.length, 10, `${query}: an amount bar per day`);
    assert.equal(d.wicks.length, 10, `${query}: a candle per day`);
    const averaged = d.rows.flatMap((r, i) => (r.average === null ? [] : [i]));
    assert.equal(d.line.length, averaged.length, `${query}: a line point per day with an average`);
    d.rows.forEach((r, i) => {
      near(d.bars[i].mid, d.mids[i], `${query} ${r.day}: bar on the band middle`);
      near(d.wicks[i].x, d.mids[i], `${query} ${r.day}: wick on the band middle`);
    });
    averaged.forEach((i, k) => near(d.line[k].x, d.mids[i], `${query} ${d.rows[i].day}: average on the band middle`));
    assert.deepEqual(await valueOf(tab, 'candles', 'amount', d.bars.map((b) => b.top)), d.rows.map((r) => r.amount), `${query}: bars read the end axis`);
    assert.deepEqual(await valueOf(tab, 'candles', undefined, d.wicks.flatMap((w) => [w.top, w.bottom])), d.rows.flatMap((r) => [r.max, r.min]), `${query}: wicks read the start axis`);
    assert.deepEqual(await valueOf(tab, 'candles', undefined, d.line.map((p) => p.y)), averaged.map((i) => d.rows[i].average), `${query}: the average reads the start axis`);
    const lowestWick = Math.max(...d.wicks.map((w) => w.bottom));
    const highestBar = Math.min(...d.bars.map((b) => b.top));
    assert.ok(highestBar > lowestWick, `${query}: every bar (top ${highestBar}) is below every wick (bottom ${lowestWick})`);
    near(highestBar, d.area.y + (d.area.height * 2) / 3, `${query}: the largest amount reaches a third of the height`);
    assert.equal(
      d.name,
      'Daily value, amount, and average. Amount: 10 values, first 1,200, last 1,900, lowest 1,200, highest 3,400. Value: 10 candles, first start 42, last end 47, lowest 37, highest 49. Three-day average: 8 values, first 43.67, last 45.83, lowest 39.67, highest 46',
    );
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('the start and end axes sit on their sides and swap in rtl', { skip }, async () => {
  const sides = async (query) => {
    const tab = await open(query);
    const [dual, candles] = [await read(tab, 'dual', 0, 1), await read(tab, 'candles', 0, 2)];
    await tab.close();
    return { dual, candles };
  };
  const l = await sides('');
  const r = await sides('?dir=rtl');
  assert.deepEqual(l.dual.start, ['0', '100', '200', 'Amount'], 'ltr: the amount axis is left of the area');
  assert.deepEqual(l.dual.end, ['20%', '30%', '40%', '50%', 'Rate'], 'ltr: the rate axis is right of the area');
  assert.deepEqual(l.candles.start, ['20', '30', '40', '50', 'Value'], 'ltr: the value axis is left of the area');
  assert.deepEqual(l.candles.end, ['0', '5,000', '10,000', 'Amount'], 'ltr: the amount axis is right of the area');
  // Mirrored back to ltr px, the rtl texts sit where the ltr ones do, so on screen the sides swap.
  assert.equal(r.dual.rtl, true);
  for (const k of ['dual', 'candles']) for (const side of ['start', 'end']) assert.deepEqual(r[k][side], l[k][side], `rtl ${k} ${side}: mirrored`);
});

/** The open wide table of plot `n`: caption, head, and body texts. */
async function table(tab, n) {
  await tab.locator('.fs-chart-table summary').nth(n).click();
  await tab.locator('.fs-chart-table').nth(n).locator('table').waitFor();
  return tab.evaluate((n) => {
    const t = document.querySelectorAll('.fs-chart-table')[n].querySelector('table');
    return { count: document.querySelectorAll('.fs-chart-table')[n].querySelectorAll('table').length, caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  }, n);
}

test('the open table rows are every series drawn values', { skip }, async () => {
  const tab = await open();
  const dual = await read(tab, 'dual', 0, 1);
  const amounts = await valueOf(tab, 'dual', undefined, dual.bars.map((b) => b.top));
  const rates = await valueOf(tab, 'dual', 'rate', dual.line.map((p) => p.y));
  const t1 = await table(tab, 0);
  assert.equal(t1.count, 1, 'one wide table');
  assert.equal(t1.caption, 'Monthly amount and rate');
  assert.deepEqual(t1.head, ['Month', 'Amount', 'Rate']);
  assert.deepEqual(t1.body, dual.rows.map((r, i) => [r.month, String(amounts[i]), `${Math.round(rates[i] * 100)}%`]));

  const c = await read(tab, 'candles', 0, 2);
  const units = await valueOf(tab, 'candles', 'amount', c.bars.map((b) => b.top));
  const wick = await valueOf(tab, 'candles', undefined, c.wicks.flatMap((w) => [w.top, w.bottom]));
  const avg = await valueOf(tab, 'candles', undefined, c.line.map((p) => p.y));
  const t2 = await table(tab, 1);
  assert.equal(t2.count, 1, 'one wide table');
  assert.equal(t2.caption, 'Daily value, amount, and average');
  assert.deepEqual(t2.head, ['Day', 'Amount', 'Value: Start', 'Value: Max', 'Value: Min', 'Value: End', 'Three-day average']);
  let k = 0;
  assert.deepEqual(
    t2.body,
    c.rows.map((r, i) => [
      r.day,
      units[i].toLocaleString('en-US'),
      String(r.start),
      String(wick[2 * i]),
      String(wick[2 * i + 1]),
      String(r.end),
      r.average === null ? 'No value' : String(avg[k++]),
    ]),
  );
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('arrow keys move along a series and across series', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const live = async (n, k) => {
      await tab.keyboard.press(k);
      return tab.evaluate((n) => document.querySelectorAll('.fs-plot .fs-chart-live')[n].textContent, n);
    };
    await tab.locator('.fs-plot svg').nth(0).focus();
    assert.equal(await live(0, forward), 'Jan, Amount: 120', query);
    assert.equal(await live(0, 'ArrowDown'), 'Jan, Rate: 31%', `${query}: down goes to the line`);
    assert.equal(await live(0, forward), 'Feb, Rate: 35%', query);
    assert.equal(await live(0, 'ArrowUp'), 'Feb, Amount: 150', `${query}: up goes back to the bars`);
    assert.equal(await live(0, 'End'), 'Jun, Amount: 200', query);

    await tab.locator('.fs-plot svg').nth(1).focus();
    assert.equal(await live(1, forward), 'Day 1, Amount: 1,200', query);
    assert.equal(await live(1, 'ArrowDown'), 'Day 1, Value: Start 42, Max 45, Min 41, End 44', `${query}: down goes to the candles`);
    assert.equal(await live(1, 'ArrowDown'), 'Day 3, Three-day average: 43.67', `${query}: down goes to the nearest average`);
    assert.equal(await live(1, forward), 'Day 4, Three-day average: 42', query);
    assert.equal(await live(1, 'ArrowUp'), 'Day 4, Value: Start 41, Max 43, Min 38, End 39', `${query}: up keeps the day`);
    assert.equal(await live(1, back), 'Day 3, Value: Start 46, Max 46.5, Min 40, End 41', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('axe finds no serious or critical violation, ltr and rtl, tables open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    for (const n of [0, 1]) await tab.locator('.fs-chart-table summary').nth(n).click();
    await tab.waitForFunction(() => document.querySelectorAll('.fs-chart-table table').length === 2);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
