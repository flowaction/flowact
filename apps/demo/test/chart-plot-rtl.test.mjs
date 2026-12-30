// Plot right to left sweep: chart-plot-rtl.html draws every plot kind, and `?dir=rtl` must draw each one as the
// mirror image of its left-to-right page, svg and legend alike, with English labels and with Hebrew and Arabic ones.
// Each label takes the direction of its own first strong letter, as `dir=auto` does: "3 reviews" on a right-to-left
// page and "3 סקירות" on a left-to-right page keep their first letter at their own start edge, in the svg, the legend,
// and the open table. A y label wider than its axis is cut to it and keeps its first letter inside the plot. axe must
// find no serious or critical violation. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const KINDS = ['bar', 'rangeBar', 'line', 'scatter', 'candlestick', 'heatmap', 'pie', 'funnel', 'gauge', 'radar', 'radialBar', 'radialLine', 'sankey', 'treemap'];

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

async function open(query) {
  const tab = await browser.newPage({ viewport: { width: 760, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-rtl.html?${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** Per kind: the plot's width, every drawn svg shape and text as [left, right, top, bottom] from the plot's left edge, and the legend entries' boxes. */
const drawn = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('section')].map((sec) => {
        const plot = sec.querySelector('.fs-plot').getBoundingClientRect();
        const box = (e) => {
          const b = e.getBoundingClientRect();
          return [b.left - plot.left, b.right - plot.left, b.top - plot.top, b.bottom - plot.top];
        };
        const svg = sec.querySelector('svg.fs-chart-svg');
        const shapes = [...svg.querySelectorAll('rect, line, path, circle, text')].filter((e) => getComputedStyle(e).display !== 'none' && !e.classList.contains('fs-chart-cursor'));
        return [sec.dataset.kind, { width: plot.width, svg: shapes.map((e) => ({ tag: e.tagName, text: e.tagName === 'text' ? e.textContent : '', box: box(e) })), legend: [...sec.querySelectorAll('.fs-chart-legend li')].map((e) => ({ text: e.textContent, box: box(e) })) }];
      }),
    ),
  );

const near = (a, b) => Math.abs(a - b) < 0.75;
/** Asserts each element of `rtl` sits where its LTR twin would after a left-right flip of a plot `width` px wide. */
function assertMirrored(ltr, rtl, width, what) {
  assert.equal(rtl.length, ltr.length, `${what}: as many elements as ltr`);
  ltr.forEach((l, i) => {
    const r = rtl[i];
    const where = `${what} ${i} ${l.tag ?? ''} "${l.text}": ltr ${l.box.map(Math.round)}, rtl ${r.box.map(Math.round)}`;
    assert.equal(r.text, l.text, where);
    assert.ok(near(r.box[0], width - l.box[1]) && near(r.box[1], width - l.box[0]) && near(r.box[2], l.box[2]) && near(r.box[3], l.box[3]), where);
  });
}
for (const text of ['ltr', 'rtl']) {
  test(`every kind mirrors under rtl, ${text} labels`, { skip }, async () => {
    const [ltrTab, rtlTab] = await Promise.all([open(`text=${text}`), open(`text=${text}&dir=rtl`)]);
    const [ltr, rtl] = [await drawn(ltrTab), await drawn(rtlTab)];
    assert.deepEqual(Object.keys(ltr), KINDS, 'one section per kind');
    for (const kind of KINDS) {
      const { width } = ltr[kind];
      assert.ok(ltr[kind].svg.length > 0, `${kind} draws`);
      assert.ok(ltr[kind].svg.some((e) => e.tag === 'text'), `${kind} draws text`);
      assertMirrored(ltr[kind].svg, rtl[kind].svg, width, `${kind} svg`);
      assertMirrored(ltr[kind].legend, rtl[kind].legend, width, `${kind} legend`);
    }
    assert.deepEqual([...ltrTab.errors, ...rtlTab.errors], []);
    await Promise.all([ltrTab.close(), rtlTab.close()]);
  });
}

/**
 * Every svg text, legend label, and table cell of the page, open: its text, the direction of its first strong letter,
 * how far its first letter is drawn from the left and the right of the whole text, and whether that letter is inside the plot.
 */
const letters = (tab) =>
  tab.evaluate(async () => {
    const tables = [...document.querySelectorAll('details')];
    for (const d of tables) d.open = true;
    // A table fills on its toggle event, a task after `open` is set.
    while (!tables.every((d) => d.querySelector('table'))) await new Promise((r) => setTimeout(r, 10));
    const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u;
    const strong = (s) => {
      for (const ch of s) {
        if (RTL.test(ch)) return 'rtl';
        if (/\p{L}/u.test(ch)) return 'ltr';
      }
      return null;
    };
    return [...document.querySelectorAll('section')].flatMap((sec) => {
      const plot = sec.querySelector('.fs-plot').getBoundingClientRect();
      const els = [...sec.querySelectorAll('svg text, .fs-chart-legend li, .fs-chart-table caption, .fs-chart-table th, .fs-chart-table td')];
      return els.flatMap((e) => {
        const node = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode();
        const dir = node && node.length > 1 ? strong(node.data) : null;
        if (!dir) return [];
        const r = document.createRange();
        r.setStart(node, 0);
        r.setEnd(node, node.length);
        const b = r.getBoundingClientRect();
        r.setEnd(node, 1);
        const c = r.getBoundingClientRect();
        const inPlot = !e.closest('svg') || (c.left >= plot.left - 0.5 && c.right <= plot.right + 0.5);
        return [{ kind: sec.dataset.kind, text: node.data, dir, fromLeft: c.left - b.left, fromRight: b.right - c.right, width: c.width, inPlot }];
      });
    });
  });

for (const [dir, text] of [['rtl', 'ltr'], ['ltr', 'rtl'], ['rtl', 'rtl'], ['ltr', 'ltr']]) {
  test(`each label keeps its first letter at its own start edge: ${text} labels on a ${dir} page`, { skip }, async () => {
    const tab = await open(`text=${text}&dir=${dir}`);
    const all = await letters(tab);
    assert.ok(all.length > 100, `${all.length} labels read`);
    assert.ok(all.some((l) => l.dir === text && /^\d/.test(l.text)), `${text} labels that start with a digit`);
    for (const l of all) {
      const [start, end] = l.dir === 'ltr' ? [l.fromLeft, l.fromRight] : [l.fromRight, l.fromLeft];
      const where = `${l.kind} "${l.text}" (${l.dir}): ${JSON.stringify(l)}`;
      // A bold glyph overhangs its run by up to about 1 px (WebKit).
      assert.ok(l.width > 0 && start > -2 && start <= 2 && start < end, `${where}: the first letter is at the ${l.dir === 'ltr' ? 'left' : 'right'} edge`);
      assert.ok(l.inPlot, `${where}: the first letter is inside the plot`);
    }
    if (text === 'ltr') assert.ok(all.some((l) => l.text === '2nd t…'), 'the heatmap row label wider than its axis is cut');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('axe finds no serious or critical violation, every kind, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', 'dir=rtl', 'text=rtl', 'text=rtl&dir=rtl']) {
    const tab = await open(query);
    await tab.evaluate(() => {
      for (const d of document.querySelectorAll('details')) d.open = true;
    });
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], `chart-plot-rtl.html?${query}`);
    await tab.close();
  }
});
