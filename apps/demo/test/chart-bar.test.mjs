// The grouped bar plot on chart-bar.html: three bar series over five weeks on one band axis. Every bar must sit in its
// series' slot of its week's band and read back, through the y scale, to its row's value; the open table must hold the
// same values; arrow keys must move a cursor through the bars and announce week, series, and value; empty rows must
// name the plot and draw nothing; setters must keep one root; destroy must remove the root and the table; `?dir=rtl`
// must mirror the bars and the arrow keys; axe must find no serious or critical violation. The `?view=` plots (stacked,
// horizontal, range, many) must read back to their rows the same way, through the value axis of each. On chart-plot.html,
// whose overlay counts draws, `update` must change an axis and the series on it as one draw, or throw and change nothing.
// Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const KEYS = ['design', 'build', 'test'];
const LABELS = ['Design', 'Build', 'Test'];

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

async function open(query = '', page = 'chart-bar.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The drawn bars with the value each reads back to through the y scale, the svg width, and the band middle of each week. */
const readBars = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const layout = window.plot.layout();
    const y = layout.y();
    // y is linear: two values give its px per unit.
    const [y0, per] = [y(0), y(1) - y(0)];
    const width = Number(svg.getAttribute('width'));
    const bars = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].map((r) => {
      const [x, top, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      return { fill: r.getAttribute('fill'), x, w, top: (top - y0) / per, bottom: (top + h - y0) / per };
    });
    const texts = [...svg.querySelectorAll('text')].map((t) => {
      const b = t.getBBox();
      return { text: t.textContent, x: b.x, w: b.width };
    });
    return { bars, texts, width, mids: window.weeks.map((w) => layout.x()(w.week)), rtl: layout.rtl, rows: window.weeks };
  });

/** Asserts each series' bars at its slot of each week with a value, from 0 to the value, mirrored when `rtl`. */
function assertBars({ bars, width, mids, rows, rtl }) {
  const fills = [...new Set(bars.map((b) => b.fill))];
  assert.equal(fills.length, 3, 'one fill per series');
  const w = bars[0].w;
  const group = 3 * w + 2 * 0.1 * w;
  KEYS.forEach((key, k) => {
    const mine = bars.filter((b) => b.fill === fills[k]);
    const filled = rows.flatMap((r, i) => (r[key] === null ? [] : [i]));
    assert.equal(mine.length, filled.length, `${key}: one bar per week with a value`);
    mine.forEach((b, n) => {
      const i = filled[n];
      const left = rtl ? width - b.x - b.w : b.x;
      assert.ok(Math.abs(left - (mids[i] - group / 2 + k * w * 1.1)) <= 0.02, `${key} week ${i + 1}: x ${left} in slot ${k}`);
      assert.equal(Math.round(b.bottom * 100) / 100 || 0, 0, `${key} week ${i + 1}: stands on 0`);
      assert.equal(Math.round(b.top * 100) / 100, rows[i][key], `${key} week ${i + 1}: reads back to its value`);
    });
  });
}

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const c = document.querySelector('.fs-plot .fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: c && ['x', 'width'].map((a) => Number(c.getAttribute(a))) };
  });
};

test('a grouped bar draws one rect per category and series at band positions', { skip }, async () => {
  const tab = await open();
  const drawn = await readBars(tab);
  assert.equal(drawn.bars.length, 14, '5 weeks x 3 series, less week 3 Test');
  assertBars(drawn);
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Hours logged per week. Design: 5 values, first 12, last 4, lowest 4, highest 15. Build: 5 values, first 30, last 25, lowest 25, highest 38. Test: 4 values, first 6, last 20, lowest 6, highest 20');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent)), LABELS);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const { bars, rows } = await readBars(tab);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const table = await tab.evaluate(() => {
    const t = document.querySelector('.fs-chart-table table');
    return { caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
  assert.equal(table.caption, 'Hours logged per week');
  assert.deepEqual(table.head, ['Week', ...LABELS]);
  const fills = [...new Set(bars.map((b) => b.fill))];
  const drawn = KEYS.map((_, k) => bars.filter((b) => b.fill === fills[k]).map((b) => String(Math.round(b.top * 100) / 100)));
  const next = KEYS.map(() => 0);
  const want = rows.map((r) => [r.week, ...KEYS.map((key, k) => (r[key] === null ? 'No value' : drawn[k][next[k]++]))]);
  assert.deepEqual(table.body, want);
  await tab.close();
});

test('arrow keys move through bars and announce category, series, and value', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { bars, width } = await readBars(tab);
    const rtl = query !== '';
    const [forward, back] = rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Week 1, Design: 12', query);
    assert.deepEqual(first.cursor, [bars[0].x, bars[0].w], `${query}: the cursor outlines the first bar`);
    assert.equal((await key(tab, forward)).live, 'Week 2, Design: 9', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 2, Build: 34', query);
    assert.equal((await key(tab, 'End')).live, 'Week 5, Build: 25', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 5, Test: 20', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 5, Test: 20', `${query}: the last series stays`);
    assert.equal((await key(tab, back)).live, 'Week 4, Test: 14', query);
    assert.equal((await key(tab, back)).live, 'Week 2, Test: 10', `${query}: week 3 has no Test bar`);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Week 2, Build: 34', query);
    assert.equal((await key(tab, 'Home')).live, 'Week 1, Build: 30', query);
    const left = (await key(tab, back)).cursor;
    assert.ok(left[0] >= 0 && left[0] + left[1] <= width, `${query}: the cursor stays inside`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('empty data names the chart and draws no marks', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    window.plot.setDataset([]);
    document.querySelector('.fs-chart-table').open = true;
    const svg = document.querySelector('.fs-plot svg');
    const note = document.querySelector('.fs-plot-note');
    return { name: svg.getAttribute('aria-label'), marks: svg.childElementCount, note: note.hidden ? null : note.textContent, tables: document.querySelectorAll('.fs-chart-table table').length };
  });
  assert.deepEqual(state, { name: 'Hours logged per week, no values', marks: 0, note: 'No data', tables: 0 });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a setter keeps one root and redraws', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const { plot, weeks, bar } = window;
    const count = () => document.querySelectorAll('.fs-plot rect:not(.fs-chart-cursor)').length;
    const first = () => document.querySelector('.fs-plot svg').firstChild;
    const out = {};
    plot.setSeries([bar({ value: 'design', label: 'Design' }), bar({ value: 'build', label: 'Build' })]);
    out.two = count();
    const before = first();
    plot.setSeries([bar({ value: 'design', label: 'Design' }), bar({ value: 'build', label: 'Build' })]);
    out.same = first() === before;
    plot.setDataset(weeks.slice(0, 2));
    out.rows = count();
    try {
      plot.setDataset([...weeks, weeks[0]]);
    } catch (e) {
      out.error = e.message;
    }
    out.kept = count();
    plot.setLoading(true);
    out.loading = [document.querySelector('.fs-plot svg').getAttribute('aria-label'), document.querySelector('.fs-plot-note').textContent, count()];
    plot.setLoading(false);
    out.after = count();
    out.roots = document.querySelectorAll('.fs-plot').length;
    out.tables = document.querySelectorAll('.fs-chart-table').length;
    return out;
  });
  assert.deepEqual(state, {
    two: 10,
    same: true,
    rows: 4,
    error: 'bar bar-1 has two rows for category Week 1',
    kept: 4,
    loading: ['Hours logged per week, loading', 'Loading…', 0],
    after: 4,
    roots: 1,
    tables: 1,
  });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('update adds or removes an axis with the series on it in one draw; an invalid update throws and changes nothing', { skip }, async () => {
  const tab = await open('', 'chart-plot.html');
  const state = await tab.evaluate(() => {
    const { plot, overlays, twin } = window;
    const root = document.getElementById('root');
    const draws = (f) => {
      const n = overlays.length;
      f();
      return overlays.length - n;
    };
    const share = () => [...root.querySelectorAll('.fs-plot svg text')].some((t) => t.textContent === 'Share');
    const snapshot = () => {
      const l = plot.layout();
      return JSON.stringify([root.innerHTML, l.area, l.x()('Week 3'), l.y()(30)]);
    };
    const out = {};
    out.add = [draws(() => plot.update(twin.on)), share()];
    try {
      plot.setAxes({ y: twin.off.y });
    } catch (e) {
      out.axesFirst = e.message;
    }
    out.remove = [draws(() => plot.update(twin.off)), share()];
    out.sameSeries = draws(() => plot.update({ series: [...twin.off.series] }));
    const before = snapshot();
    const n = overlays.length;
    try {
      plot.update({ series: twin.on.series, x: [{ field: 'week', label: 'Calendar week' }], dataset: [], loading: true });
    } catch (e) {
      out.invalid = e.message;
    }
    out.invalidDraws = overlays.length - n;
    out.unchanged = snapshot() === before;
    out.after = [draws(() => plot.update(twin.on)), share()];
    return out;
  });
  assert.deepEqual(state, {
    add: [1, true],
    axesFirst: 'no y axis share',
    remove: [1, false],
    sameSeries: 0,
    invalid: 'no y axis share',
    invalidDraws: 0,
    unchanged: true,
    after: [1, true],
  });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('destroy removes the root and the table', { skip }, async () => {
  const tab = await open();
  const left = await tab.evaluate(() => {
    window.plot.destroy();
    window.plot.destroy();
    return [document.querySelectorAll('.fs-plot, .fs-chart-table').length, document.getElementById('root').childElementCount];
  });
  assert.deepEqual(left, [0, 0]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('rtl mirrors every bar', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const r = await readBars(tab);
    await tab.close();
    return r;
  };
  const l = await read('');
  const r = await read('?dir=rtl');
  assert.equal(r.rtl, true);
  assertBars(r);
  assert.equal(r.bars.length, l.bars.length);
  r.bars.forEach((b, i) => {
    const m = l.bars[i];
    // Each side rounds to 0.01 px after the mirror, so the two may differ by one step.
    assert.ok(Math.abs(b.x - (l.width - m.x - m.w)) <= 0.011 && b.w === m.w && b.top === m.top, `bar ${i}: ${b.x} mirrors ${m.x}`);
  });
  // Text keeps its letters: its box moves to the mirrored place, inside the svg.
  assert.deepEqual(r.texts.map((t) => t.text), l.texts.map((t) => t.text));
  r.texts.forEach((t, i) => {
    const m = l.texts[i];
    assert.ok(t.x >= 0 && t.x + t.w <= r.width && m.x >= 0 && m.x + m.w <= l.width, `${t.text}: inside the svg`);
    assert.ok(Math.abs(t.x - (l.width - m.x - m.w)) <= 1, `${t.text}: box at ${t.x} mirrors ${m.x}`);
  });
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

const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';

/**
 * The drawn bars (rect or path) and value labels of a `?view=` page in left-to-right px, the value each bar edge reads
 * back to through the value axis, and the page's rows. Labels are the texts whose middle is inside the plot area.
 */
const readView = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const layout = window.plot.layout();
    const width = Number(svg.getAttribute('width'));
    const ltr = (b) => ({ x: layout.rtl ? width - b.x - b.width : b.x, y: b.y, width: b.width, height: b.height });
    const { area } = layout;
    const horizontal = /view=(horizontal|range)/.test(location.search);
    const scale = horizontal ? layout.x() : layout.y();
    const [v0, per] = [scale(0), scale(1) - scale(0)];
    const value = (px) => Math.round(((px - v0) / per) * 100) / 100 || 0;
    const bars = [...svg.querySelectorAll('rect:not(.fs-chart-cursor), path:not(.fs-chart-cursor)')].map((e) => {
      const b = ltr(e.getBBox());
      const [lo, hi] = horizontal ? [value(b.x), value(b.x + b.width)] : [value(b.y + b.height), value(b.y)];
      return { fill: e.getAttribute('fill'), raw: e.getBBox().x, ...b, lo, hi };
    });
    const labels = [...svg.querySelectorAll('text')].flatMap((t) => {
      const b = ltr(t.getBBox());
      const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
      const inside = cx > area.x && cx < area.x + area.width && cy > area.y && cy < area.y + area.height;
      return inside ? [{ text: t.textContent, fill: t.getAttribute('fill'), raw: t.getBBox().x, ...b }] : [];
    });
    return { bars, labels, width, area, rows: window.rows };
  });

const table = async (tab) => {
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  return tab.evaluate(() => {
    const t = document.querySelector('.fs-chart-table table');
    return { head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
};

/** The bars of each series, by fill in series order. */
const bySeries = (bars) => [...new Set(bars.map((b) => b.fill))].map((f) => bars.filter((b) => b.fill === f));

test('stacked bars follow the diverging offset', { skip }, async () => {
  for (const query of ['?view=stacked', '?view=stacked&dir=rtl']) {
    const tab = await open(query);
    const { bars, labels, rows } = await readView(tab);
    const series = bySeries(bars);
    assert.equal(series.length, 3, query);
    const [up, down] = [rows.map(() => 0), rows.map(() => 0)];
    KEYS.forEach((key, k) => {
      const want = rows.flatMap((r, i) => {
        const v = r[key];
        if (v === null) return [];
        const base = v >= 0 ? up[i] : down[i];
        if (v >= 0) up[i] += v;
        else down[i] += v;
        return [[Math.min(base, base + v), Math.max(base, base + v)]];
      });
      assert.deepEqual(series[k].map((b) => [b.lo, b.hi]), want, `${query} ${key}: positive values stack up from 0, negative values down`);
    });
    const totals = rows.map((r) => KEYS.reduce((sum, key) => sum + (r[key] ?? 0), 0));
    assert.deepEqual(labels.map((l) => l.text), totals.map(String), `${query}: one stack total per week`);
    labels.forEach((l, i) => {
      const ends = bars.filter((b) => Math.abs(b.x + b.width / 2 - (l.x + l.width / 2)) < 1);
      const [top, bottom] = [Math.min(...ends.map((b) => b.y)), Math.max(...ends.map((b) => b.y + b.height))];
      const past = totals[i] >= 0 ? l.y + l.height <= top : l.y >= bottom;
      assert.ok(past || l.fill === SURFACE, `${query} week ${i + 1}: total ${l.text} past the stack end, or inside it`);
    });
    await tab.focus('.fs-plot svg');
    const forward = query.includes('rtl') ? 'ArrowLeft' : 'ArrowRight';
    assert.equal((await key(tab, forward)).live, 'Week 1, Design: 3', `${query}: the keyboard reads the value, not the stacked end`);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 1, Build: 6', query);
    const t = await table(tab);
    assert.deepEqual(t.head, ['Week', ...LABELS], query);
    assert.deepEqual(t.body, rows.map((r) => [r.week, ...KEYS.map((key) => (r[key] === null ? 'No value' : String(r[key])))]), `${query}: the table rows are the values`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('horizontal bars swap the band and value axes', { skip }, async () => {
  for (const query of ['?view=horizontal', '?view=horizontal&dir=rtl']) {
    const tab = await open(query);
    const { bars, labels, rows, area } = await readView(tab);
    const series = bySeries(bars);
    assert.equal(series.length, 2, query);
    const mids = await tab.evaluate(() => window.rows.map((r) => window.plot.layout().y()(r.week)));
    const h = series[0][0].height;
    ['design', 'build'].forEach((key, k) => {
      assert.deepEqual(series[k].map((b) => [b.lo, b.hi]), rows.map((r) => [0, r[key]]), `${query} ${key}: each bar runs from 0 to its value along x`);
      series[k].forEach((b, i) => assert.ok(Math.abs(b.y - (mids[i] - (2.1 * h) / 2 + k * 1.1 * h)) <= 0.02, `${query} ${key} ${rows[i].week}: y in slot ${k}`));
    });
    assert.ok(mids[0] < mids[1], `${query}: the reversed band axis puts Week 1 on top`);
    const inside = labels.filter((l) => l.fill === SURFACE);
    assert.deepEqual(inside.map((l) => l.text), ['40'], `${query}: only the bar that reaches the axis end keeps its label inside`);
    const forty = series[1][3];
    assert.ok(inside[0].x >= forty.x && inside[0].x + inside[0].width <= forty.x + forty.width && forty.x + forty.width === area.x + area.width, `${query}: the label sits in the bar at the plot edge`);
    labels
      .filter((l) => l.fill !== SURFACE)
      .forEach((l) => {
        const b = bars.find((m) => Math.abs(l.y + l.height / 2 - (m.y + m.height / 2)) <= 2 && Math.abs(l.x - (m.x + m.width)) <= 6);
        assert.ok(b && String(b.hi) === l.text, `${query}: ${l.text} sits past the end of its bar`);
      });
    await tab.focus('.fs-plot svg');
    assert.equal((await key(tab, query.includes('rtl') ? 'ArrowLeft' : 'ArrowRight')).live, 'Week 1, Design: 12', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 1, Build: 30', query);
    const t = await table(tab);
    assert.deepEqual(t.head, ['Week', 'Design', 'Build'], query);
    assert.deepEqual(t.body, rows.map((r) => [r.week, String(r.design), String(r.build)]), query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('a range bar spans its start and end values', { skip }, async () => {
  for (const query of ['?view=range', '?view=range&dir=rtl']) {
    const tab = await open(query);
    const { bars, labels, rows } = await readView(tab);
    assert.deepEqual(bars.map((b) => [b.lo, b.hi]), rows.map((r) => [r.start, r.end]), `${query}: each bar spans its start and end`);
    assert.deepEqual(labels.map((l) => l.text).sort(), rows.flatMap((r) => [r.start, r.end].map(String)).sort(), `${query}: a label at each end`);
    assert.deepEqual(labels.filter((l) => l.fill === SURFACE).map((l) => l.text), ['0'], `${query}: the start at the axis start moves inside`);
    await tab.focus('.fs-plot svg');
    assert.equal((await key(tab, query.includes('rtl') ? 'ArrowLeft' : 'ArrowRight')).live, 'Design, Span: 0 to 12', query);
    assert.equal((await key(tab, 'End')).live, 'Release, Span: 40 to 41', query);
    const t = await table(tab);
    assert.deepEqual(t.head, ['Phase', 'Span: Start', 'Span: End'], query);
    assert.deepEqual(t.body, rows.map((r) => [r.phase, String(r.start), String(r.end)]), query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors the stacked, horizontal, and range bars and their labels', { skip }, async () => {
  for (const view of ['stacked', 'horizontal', 'range']) {
    const read = async (q) => {
      const tab = await open(q);
      const r = await readView(tab);
      await tab.close();
      return r;
    };
    const l = await read(`?view=${view}`);
    const r = await read(`?view=${view}&dir=rtl`);
    assert.equal(r.bars.length, l.bars.length, view);
    r.bars.forEach((b, i) => {
      const m = l.bars[i];
      assert.ok(Math.abs(b.raw - (l.width - m.raw - m.width)) <= 0.02 && Math.abs(b.y - m.y) <= 0.01 && Math.abs(b.width - m.width) <= 0.02, `${view} bar ${i}: ${b.raw} mirrors ${m.raw}`);
    });
    assert.deepEqual(r.labels.map((t) => t.text), l.labels.map((t) => t.text), view);
    r.labels.forEach((t, i) => assert.ok(Math.abs(t.raw - (l.width - l.labels[i].raw - l.labels[i].width)) <= 1, `${view} label ${t.text}: mirrored`));
  }
});

test('10,000 bars draw at most one rect per px column per series', { skip }, async () => {
  const tab = await open('?view=many');
  const state = await tab.evaluate(() => {
    const [start, end] = ['fs:render-start', 'fs:first-render'].map((n) => performance.getEntriesByName(n)[0].startTime);
    const { area } = window.plot.layout();
    const rects = [...document.querySelectorAll('.fs-plot svg rect:not(.fs-chart-cursor)')].map((r) => ({ fill: r.getAttribute('fill'), x: Number(r.getAttribute('x')), w: Number(r.getAttribute('width')) }));
    return { ms: end - start, area, rects };
  });
  const series = bySeries(state.rects);
  assert.equal(series.length, 2);
  for (const cols of series) {
    assert.ok(cols.length <= state.area.width, `${cols.length} rects in ${state.area.width} px`);
    assert.equal(new Set(cols.map((c) => c.x)).size, cols.length, 'one rect per column');
    assert.ok(cols.every((c) => c.w === 1), '1 px wide');
  }
  await tab.focus('.fs-plot svg');
  assert.equal((await key(tab, 'End')).live, '10,000, Done: 5', 'every day stays a keyboard point');
  console.log(`# many: first render ${state.ms.toFixed(1)} ms, ${state.rects.length} rects`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation in each view, ltr and rtl, table open', { skip }, async () => {
  for (const view of ['stacked', 'horizontal', 'range']) {
    for (const dir of ['', '&dir=rtl']) {
      const query = `?view=${view}${dir}`;
      const tab = await open(query);
      await tab.click('.fs-chart-table summary');
      await tab.waitForSelector('.fs-chart-table table');
      await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
      const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
      assert.deepEqual(v, [], query);
      assert.deepEqual(tab.errors, [], query);
      await tab.close();
    }
  }
});
