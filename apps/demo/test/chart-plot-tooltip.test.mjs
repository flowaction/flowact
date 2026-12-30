// The plot tooltip on chart-plot-tooltip.html. The axis trigger must list every series at the category under
// the pointer as the data table row holds it, beside the pointer, and report the highlighted item to the page, which a
// second plot follows at the top of its area, sorted and without an excluded series; the item trigger must show the hit
// bar only, beside it; the keyboard's point must show its tooltip and Escape hide it; a template node must replace the
// content; near the right edge, or the left in `?dir=rtl`, the tooltip must open toward the middle, and near the bottom
// upward; the tooltip must stay open under the pointer, close when the pointer leaves, and close on Escape wherever the
// focus is; a polar plot must open at the angle's category; each tooltip text must keep its first letter at its own
// start edge, "3 reviews" on a right-to-left page and "3 סקירות" on a left-to-right one, as `dir=auto` does; axe must
// find no serious or critical violation with tooltips open. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

async function open(query = '') {
  // Tall enough for all six plots, so every pointer px is in the viewport.
  const tab = await browser.newPage({ viewport: { width: 1000, height: 1700 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-tooltip.html${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** The page px of svg px (x, y) of the plot in section `id`, where x is left to right and mirrored in rtl. */
const at = (tab, id, x, y) =>
  tab.evaluate(
    ([id, x, y]) => {
      const svg = document.querySelector(`#${id} svg`);
      const r = svg.getBoundingClientRect();
      const rtl = window.plots[id].layout().rtl;
      return { x: r.x + (rtl ? r.width - x : x), y: r.y + y };
    },
    [id, x, y],
  );
/** Page px over the plot in section `id` at the middle of band `value` and `fraction` down its area. */
async function overBand(tab, id, value, fraction = 0.5) {
  const { x, y } = await tab.evaluate(
    ([id, value, fraction]) => {
      const l = window.plots[id].layout();
      return { x: l.x()(value), y: l.area.y + l.area.height * fraction };
    },
    [id, value, fraction],
  );
  return at(tab, id, x, y);
}
/** The tooltip of the plot in section `id`: hidden, its page box, and its title and row texts (or its whole text). */
const tip = (tab, id) =>
  tab.$eval(`#${id} .fs-chart-tooltip`, (e) => {
    const r = e.getBoundingClientRect();
    const rows = [...e.querySelectorAll('.fs-chart-tooltip-row')].map((row) => [...row.querySelectorAll('span:not(.fs-chart-swatch)')].map((s) => s.textContent).join(' '));
    return {
      hidden: e.hidden,
      box: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
      title: e.querySelector('.fs-chart-tooltip-title')?.textContent ?? null,
      rows,
      text: e.textContent,
      swatches: [...e.querySelectorAll('.fs-chart-swatch')].map((s) => s.style.background !== ''),
      parentBox: e.parentElement.getBoundingClientRect().toJSON(),
    };
  });
/** The data table row of `label` in section `id`, as `head value` per column. Opens the table without moving the pointer. */
async function tableRow(tab, id, label) {
  await tab.$eval(`#${id} .fs-chart-table`, (d) => (d.open = true));
  await tab.waitForSelector(`#${id} .fs-chart-table table`);
  return tab.$eval(
    `#${id} .fs-chart-table table`,
    (table, label) => {
      const heads = [...table.querySelectorAll('thead th')].slice(1).map((h) => h.textContent);
      const row = [...table.querySelectorAll('tbody tr')].find((r) => r.querySelector('th').textContent === label);
      return [...row.querySelectorAll('td')].map((td, i) => `${heads[i]} ${td.textContent}`);
    },
    label,
  );
}

for (const query of ['', '?dir=rtl'])
  test(`${query || 'ltr'}: the axis trigger lists every series value at the hovered category, beside the pointer, and the follower shows it at the top of its plot`, { skip }, async () => {
    const tab = await open(query);
    const p = await overBand(tab, 'axis', 'Week 3', 0.4);
    await tab.mouse.move(p.x, p.y);
    const t = await tip(tab, 'axis');
    assert.equal(t.hidden, false);
    assert.equal(t.title, 'Week 3');
    assert.deepEqual(t.rows, await tableRow(tab, 'axis', 'Week 3'), 'the rows are the data table row');
    assert.deepEqual(t.rows, ['Design 15', 'Build 28', 'Test No value']);
    assert.deepEqual(t.swatches, [true, true, true]);
    if (query) assert.ok(t.box.right <= p.x, `rtl: the tooltip (right ${t.box.right}) opens before the pointer (${p.x})`);
    else assert.ok(t.box.left >= p.x, `the tooltip (left ${t.box.left}) opens after the pointer (${p.x})`);
    // The pointer is on Build, the middle bar: the tooltip names the point the highlight outlines.
    assert.deepEqual(await tab.evaluate(() => window.changes), [{ series: 'build', index: 2 }], 'the change event brings the hit point');
    assert.deepEqual(await tab.evaluate(() => window.lit), [{ series: 'build', index: 2 }], 'the highlight plug names the same point');
    assert.ok((await tab.$$('#axis .fs-plot-highlight')).length > 0, 'the highlight outlines the same bar');

    const f = await tip(tab, 'follow');
    assert.equal(f.hidden, false);
    assert.equal(f.title, 'Week 3');
    assert.deepEqual(f.rows, ['Build 28', 'Design 15'], 'sorted by hours, Test excluded');
    // The anchor is the middle of the bars the follower lists, Design and Build at Week 3, from the top of the area.
    const a = await tab.evaluate(() => {
      const l = window.plots.follow.layout();
      const svg = document.querySelector('#follow svg');
      const r = svg.getBoundingClientRect();
      const mid = r.x + (l.rtl ? r.width - l.x()('Week 3') : l.x()('Week 3'));
      const bars = [...svg.querySelectorAll('rect')]
        .filter((e) => /^var\(--fs-chart-series-[12],/.test(e.getAttribute('fill') ?? ''))
        .map((e) => e.getBoundingClientRect())
        .filter((b) => Math.abs(b.x + b.width / 2 - mid) < 40);
      return { bars: bars.length, x: (Math.min(...bars.map((b) => b.left)) + Math.max(...bars.map((b) => b.right))) / 2, y: r.y + l.area.y };
    });
    assert.equal(a.bars, 2);
    assert.ok(Math.abs(f.box.top - a.y) <= 1, `the follower's top (${f.box.top}) is the area's top (${a.y})`);
    if (query) assert.ok(Math.abs(f.box.right - (a.x - 8)) <= 1, `rtl: the follower (right ${f.box.right}) opens before its bars' middle (${a.x})`);
    else assert.ok(Math.abs(f.box.left - (a.x + 8)) <= 1, `the follower (left ${f.box.left}) opens after its bars' middle (${a.x})`);

    // Over the same week the tooltip only moves; outside the plot it closes, and the follower with it.
    await tab.mouse.move(p.x + 2, p.y + 10);
    assert.equal((await tab.evaluate(() => window.changes)).length, 1, 'no new change over the same week');
    // Escape dismisses the hover tooltip with the focus elsewhere; it stays closed over that week only.
    await tab.keyboard.press('Escape');
    assert.equal((await tip(tab, 'axis')).hidden, true, 'Escape closes the hover tooltip');
    await tab.mouse.move(p.x - 2, p.y);
    assert.equal((await tip(tab, 'axis')).hidden, true, 'over the same week it stays closed');
    const w4 = await overBand(tab, 'axis', 'Week 4', 0.4);
    await tab.mouse.move(w4.x, w4.y);
    assert.equal((await tip(tab, 'axis')).title, 'Week 4', 'another week opens it again');
    await tab.mouse.move(p.x, 2);
    assert.deepEqual([(await tip(tab, 'axis')).hidden, (await tip(tab, 'follow')).hidden], [true, true]);
    assert.deepEqual(await tab.evaluate(() => window.changes.at(-1)), null);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const query of ['', '?dir=rtl'])
  test(`${query || 'ltr'}: the item trigger shows the hit mark only, beside it`, { skip }, async () => {
    const tab = await open(query);
    // Build is the middle bar of three in the band.
    const { bar, empty } = await tab.evaluate(() => {
      const l = window.plots.item.layout();
      const y = l.y()(34 / 2);
      return { bar: { x: l.x()('Week 2'), y }, empty: { x: l.x()('Week 2'), y: l.area.y + 2 } };
    });
    const p = await at(tab, 'item', bar.x, bar.y);
    await tab.mouse.move(p.x, p.y);
    const t = await tip(tab, 'item');
    assert.deepEqual([t.hidden, t.title, t.rows], [false, 'Week 2', ['Build 34']]);
    const rect = await tab.evaluate(
      ([x, y]) =>
        [...document.querySelectorAll('#item svg rect')]
          .map((r) => r.getBoundingClientRect())
          .find((r) => r.left <= x && x <= r.right && r.top <= y && y <= r.bottom)
          ?.toJSON(),
      [p.x, p.y],
    );
    assert.ok(rect, 'a bar is under the pointer');
    if (query) assert.ok(t.box.right <= rect.left, 'rtl: the tooltip opens before the bar');
    else assert.ok(t.box.left >= rect.right, 'the tooltip opens after the bar');
    const q = await at(tab, 'item', empty.x, empty.y);
    await tab.mouse.move(q.x, q.y);
    assert.equal((await tip(tab, 'item')).hidden, true, 'above the bars no mark is hit');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the focused point shows its tooltip and Escape hides it', { skip }, async () => {
  const tab = await open();
  await tab.focus('#axis svg');
  await tab.keyboard.press('ArrowRight');
  const live = () => tab.$eval('#axis .fs-chart-live', (e) => e.textContent);
  let t = await tip(tab, 'axis');
  assert.equal(t.hidden, false);
  assert.ok((await live()).includes(t.title), `the live region (${await live()}) says the tooltip's point (${t.title})`);
  await tab.keyboard.press('ArrowRight');
  const second = await tip(tab, 'axis');
  assert.notEqual(second.title, t.title, 'the next key moves the tooltip');
  assert.ok((await live()).includes(second.title));
  const before = (await tab.evaluate(() => window.changes)).length;
  assert.equal(await tab.evaluate(() => window.plots.follow && document.querySelector('#follow .fs-chart-tooltip-title').textContent), second.title, 'the follower follows the keyboard');

  const escape = await tab.evaluate(() => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.querySelector('#axis svg').dispatchEvent(e);
    return e.defaultPrevented;
  });
  t = await tip(tab, 'axis');
  assert.deepEqual([escape, t.hidden], [true, true], 'Escape hides the tooltip and takes the key');
  assert.deepEqual(await tab.evaluate(() => window.changes.slice(-1)), [null]);
  assert.equal((await tab.evaluate(() => window.changes)).length, before + 1);
  const again = await tab.evaluate(() => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.querySelector('#axis svg').dispatchEvent(e);
    return e.defaultPrevented;
  });
  assert.equal(again, false, 'with no tooltip open Escape is left to the page');

  // The item trigger shows the keyboard's point alone; leaving the plot by Tab closes it.
  await tab.focus('#item svg');
  await tab.keyboard.press('ArrowRight');
  t = await tip(tab, 'item');
  assert.deepEqual([t.hidden, t.rows.length], [false, 1]);
  await tab.keyboard.press('Tab');
  assert.equal((await tip(tab, 'item')).hidden, true, 'blur hides the keyboard tooltip');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a template node replaces the content', { skip }, async () => {
  const tab = await open();
  const p = await overBand(tab, 'template', 'Week 4');
  await tab.mouse.move(p.x, p.y);
  const t = await tip(tab, 'template');
  assert.deepEqual([t.hidden, t.title, t.rows, t.text], [false, null, [], 'Week 4: 52 hours in all']);
  assert.equal(await tab.$$eval('#template .fs-chart-tooltip .tip-card', (els) => els.length), 1);
  await tab.focus('#template svg');
  await tab.keyboard.press('ArrowRight');
  assert.equal((await tip(tab, 'template')).text, 'Week 1: 36 hours in all', 'the keyboard point gets the template too');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const query of ['', '?dir=rtl'])
  test(`${query || 'ltr'}: a tooltip near the right edge opens to the left, and near the bottom upward`, { skip }, async () => {
    const tab = await open(query);
    // In rtl the reading end is the left edge: the tooltip opens after the pointer, to the left, unless it would cross it.
    const end = await tab.evaluate(() => {
      const l = window.plots.axis.layout();
      return { x: l.area.x + l.area.width - 3, top: l.area.y + 4, bottom: l.area.y + l.area.height - 3 };
    });
    const p = await at(tab, 'axis', end.x, end.top);
    await tab.mouse.move(p.x, p.y);
    let t = await tip(tab, 'axis');
    assert.equal(t.title, 'Week 5');
    if (query) assert.ok(t.box.left >= p.x, `rtl: near the left edge the tooltip (left ${t.box.left}) opens to the right of ${p.x}`);
    else assert.ok(t.box.right <= p.x, `near the right edge the tooltip (right ${t.box.right}) opens to the left of ${p.x}`);
    assert.ok(t.box.left >= t.parentBox.left && t.box.right <= t.parentBox.right, 'inside the plot');
    assert.ok(t.box.top >= p.y, 'near the top it opens downward');
    const q = await at(tab, 'axis', end.x, end.bottom);
    await tab.mouse.move(q.x, q.y);
    t = await tip(tab, 'axis');
    assert.ok(t.box.bottom <= q.y + 0.5, `near the bottom the tooltip (bottom ${t.box.bottom}) opens upward from ${q.y}`);

    // Hoverable: the pointer on the tooltip keeps it; a pointer leaving the plot closes it.
    await tab.mouse.move((t.box.left + t.box.right) / 2, (t.box.top + t.box.bottom) / 2);
    assert.equal((await tip(tab, 'axis')).hidden, false, 'the pointer over the tooltip keeps it open');
    await tab.mouse.move(t.parentBox.left + 2, t.parentBox.bottom + 40);
    assert.equal((await tip(tab, 'axis')).hidden, true, 'the pointer leaving the plot closes it');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const query of ['', '?dir=rtl'])
  test(`${query || 'ltr'}: a polar plot opens at the category of the angle under the pointer`, { skip }, async () => {
    const tab = await open(query);
    const point = await tab.evaluate(() => {
      const l = window.plots.radar.layout();
      // Halfway out along the category's spoke: the angle alone picks the category.
      const a = (l.rotation()('Throughput') * Math.PI) / 180;
      const r = l.area.width / 4;
      return { x: l.center.x + r * Math.sin(a), y: l.center.y - r * Math.cos(a) };
    });
    const p = await at(tab, 'radar', point.x, point.y);
    await tab.mouse.move(p.x, p.y);
    const t = await tip(tab, 'radar');
    assert.deepEqual([t.hidden, t.title, t.rows], [false, 'Throughput', ['Quarter 1 24', 'Quarter 2 31']]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const query of ['', '?dir=rtl'])
  test(`${query || 'ltr'}: each tooltip text keeps its first letter at its own start edge`, { skip }, async () => {
    const tab = await open(query);
    const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u;
    const seen = [];
    for (const stage of ['3 reviews', '3 סקירות']) {
      const p = await overBand(tab, 'bidi', stage, 0.9);
      await tab.mouse.move(p.x, p.y);
      // The title, each series name, and each value: how far the first letter is from the left and right of the text.
      const texts = await tab.$$eval('#bidi .fs-chart-tooltip-title, #bidi .fs-chart-tooltip-row span:not(.fs-chart-swatch)', (els) =>
        els.map((e) => {
          const node = e.firstChild;
          const r = document.createRange();
          r.setStart(node, 0);
          r.setEnd(node, node.length);
          const b = r.getBoundingClientRect();
          r.setEnd(node, 1);
          const c = r.getBoundingClientRect();
          return { text: node.data, fromLeft: c.left - b.left, fromRight: b.right - c.right };
        }),
      );
      for (const t of texts.filter((t) => /\p{L}/u.test(t.text))) {
        const rtl = RTL.test(t.text);
        const [start, end] = rtl ? [t.fromRight, t.fromLeft] : [t.fromLeft, t.fromRight];
        assert.ok(start > -2 && start <= 2 && start < end, `"${t.text}" starts at its ${rtl ? 'right' : 'left'} edge: ${JSON.stringify(t)}`);
        seen.push(t.text);
      }
    }
    assert.deepEqual([...new Set(seen)].sort(), ['2 فريق', '2nd team', '3 reviews', '3 סקירות'].sort());
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('axe finds no serious or critical violation with tooltips open; a hover redraws the tooltip within a frame', { skip }, async (t) => {
  const tab = await open();
  const p = await overBand(tab, 'axis', 'Week 2');
  await tab.mouse.move(p.x, p.y);
  const q = await overBand(tab, 'template', 'Week 2');
  await tab.mouse.move(q.x, q.y);
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  assert.deepEqual(await tab.$$eval('.fs-chart-tooltip', (els) => els.map((e) => e.getAttribute('aria-hidden'))), Array(6).fill('true'), 'the live region speaks; the tooltip repeats the screen');

  // Each move to another week makes new content and places it, with the follower updated through the change event.
  const ms = await tab.evaluate(() => {
    const plot = window.plots.axis;
    const svg = document.querySelector('#axis svg');
    const r = svg.getBoundingClientRect();
    const l = plot.layout();
    const times = [];
    for (let k = 0; k < 40; k++) {
      const x = r.x + l.x()(window.weeks[k % 5].week);
      const t0 = performance.now();
      svg.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: r.y + l.area.y + l.area.height / 2, pointerType: 'mouse' }));
      document.querySelector('#axis .fs-chart-tooltip').getBoundingClientRect();
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    return { median: times[20], max: times.at(-1) };
  });
  t.diagnostic(`hover to placed tooltip: median ${ms.median.toFixed(2)} ms, max ${ms.max.toFixed(2)} ms`);
  assert.ok(ms.median < 16, `median ${ms.median} ms within a frame`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the tooltip is a popover surface: a bold title, then rows of a round color dot, a muted name and a tabular value', { skip }, async () => {
  for (const query of ['', '?theme=dense&density=compact', '?theme=touch', '?ui=crisp']) {
    const tab = await open(query);
    const { x, y } = await overBand(tab, 'axis', await tab.evaluate(() => window.weeks[1].week));
    await tab.mouse.move(x, y);
    await frames(tab);
    const look = await tab.$eval('#axis .fs-chart-tooltip', (e) => {
      const cs = getComputedStyle(e);
      const box = e.getBoundingClientRect();
      const rows = [...e.querySelectorAll('.fs-chart-tooltip-row')].map((row) => {
        const [dot, name, value] = row.children;
        const [d, n, v] = [dot, name, value].map((c) => getComputedStyle(c));
        const r = row.getBoundingClientRect();
        return { dot: [dot.offsetWidth, dot.offsetHeight, d.borderRadius], muted: n.color !== v.color, numeric: v.fontVariantNumeric, inside: r.left >= box.left && r.right <= box.right + 0.5 && value.scrollWidth <= value.clientWidth };
      });
      return { border: parseFloat(cs.borderTopWidth) === (cs.getPropertyValue('--fs-pop-border-width') ? parseFloat(cs.getPropertyValue('--fs-pop-border-width')) : 1), shadow: cs.boxShadow !== 'none', title: getComputedStyle(e.querySelector('.fs-chart-tooltip-title')).fontWeight, rows };
    });
    assert.ok(look.border && look.shadow, `${query}: a raised surface with the popover border ${JSON.stringify(look)}`);
    assert.equal(look.title, '600', `${query}: the title is bold`);
    assert.equal(look.rows.length, 3);
    for (const r of look.rows) assert.deepEqual(r, { dot: [8, 8, '50%'], muted: true, numeric: 'tabular-nums', inside: true }, `${query}: ${JSON.stringify(r)}`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});
