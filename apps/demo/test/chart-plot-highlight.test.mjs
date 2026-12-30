// Highlight and fade on chart-plot-highlight.html. A pointer over a bar must fade every other series of the bar plot,
// shade its week, and name the week on the axis; the line plot must follow through the bar plot's onHighlightChange,
// and the bar plot the line plot's. setHighlight must draw without a pointer and call no onHighlightChange. The
// keyboard cursor must highlight its point and leaving the plot must clear it. The radar must highlight the hovered
// metric's spoke. The canvas plot must draw its outline and band in svg and leave the canvas pixels as they were.
// Each in ltr and rtl; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const QUERIES = ['', '?dir=rtl'];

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
  const context = await browser.newContext({ viewport: { width: 900, height: 1200 } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-highlight.html${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

/** Moves the mouse to layout px (`x`, `y`) of the plot in section `id`, mirrored as drawn. */
async function hover(tab, id, x, y) {
  const at = await tab.evaluate(
    ([id, x, y]) => {
      const svg = document.querySelector(`#${id} .fs-chart-svg`).getBoundingClientRect();
      const rtl = window.plots[id].layout().rtl;
      return [svg.left + (rtl ? svg.width - x : x), svg.top + y];
    },
    [id, x, y],
  );
  await tab.mouse.move(at[0], at[1]);
}

/** Layout px of the middle of team `team`'s bar (0 to 2) in `week` of the bar plot in section `id`. */
const barMiddle = (tab, id, team, week) =>
  tab.evaluate(
    ([id, team, week]) => {
      const rects = [...document.querySelectorAll(`#${id} .fs-chart-svg rect:not(.fs-chart-cursor):not(.fs-plot-highlight)`)];
      const r = rects[team * window.weeks.length + week];
      const box = r.getBoundingClientRect();
      const svg = document.querySelector(`#${id} .fs-chart-svg`).getBoundingClientRect();
      const x = box.left + box.width / 2 - svg.left;
      return [window.plots[id].layout().rtl ? svg.width - x : x, box.top + box.height / 2 - svg.top];
    },
    [id, team, week],
  );

/** The opacity attribute of each bar of section `id`, per team. */
const barOpacity = (tab, id) =>
  tab.evaluate((id) => {
    const rects = [...document.querySelectorAll(`#${id} .fs-chart-svg rect:not(.fs-chart-cursor):not(.fs-plot-highlight)`)];
    const n = window.weeks.length;
    return [0, 1, 2].map((t) => rects.slice(t * n, (t + 1) * n).map((r) => r.getAttribute('opacity')));
  }, id);

/** The highlight elements of section `id`: tag, class-free attributes that place them, and text. */
const decor = (tab, id) =>
  tab.evaluate((id) => [...document.querySelectorAll(`#${id} .fs-plot-highlight`)].map((e) => ({ tag: e.tagName, text: e.textContent, x: Number(e.getAttribute('x')), width: Number(e.getAttribute('width')), x1: Number(e.getAttribute('x1')), fill: e.getAttribute('fill') })), id);

test('series scope fades every other series', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    const [x, y] = await barMiddle(tab, 'bars', 1, 1);
    await hover(tab, 'bars', x, y);
    const five = (v) => Array(5).fill(v);
    assert.deepEqual(await barOpacity(tab, 'bars'), [five('0.3'), five(null), five('0.3')], `${query}: Build keeps its bars, Design and Test fade`);
    assert.deepEqual(await tab.evaluate(() => window.changes), [['bars', { series: 'build', index: 1 }]], `${query}: one change, Build in Week 2`);
    await tab.mouse.move(1, 1);
    assert.deepEqual(await barOpacity(tab, 'bars'), [five(null), five(null), five(null)], `${query}: leaving puts every opacity back`);
    assert.deepEqual(await tab.evaluate(() => window.changes.at(-1)), ['bars', null]);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('the axis band highlight covers the hovered category', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    const [x, y] = await barMiddle(tab, 'bars', 0, 3);
    await hover(tab, 'bars', x, y);
    const want = await tab.evaluate(() => {
      const l = window.plots.bars.layout();
      const at = l.x();
      const step = at('Week 2') - at('Week 1');
      const width = document.querySelector('#bars .fs-chart-svg').getBoundingClientRect().width;
      const left = at('Week 4') - step / 2;
      return { x: l.rtl ? width - left - step : left, width: step, mid: l.rtl ? width - at('Week 4') : at('Week 4') };
    });
    const [band, ...rest] = await decor(tab, 'bars');
    assert.equal(band.tag, 'rect', 'the band is drawn first, under the grid');
    assert.equal(band.fill, 'var(--fs-chart-area,var(--fs-muted,#eef2ff))');
    assert.ok(Math.abs(band.x - want.x) <= 0.01 && Math.abs(band.width - want.width) <= 0.01, `${query}: band ${band.x}+${band.width}, want ${want.x}+${want.width}`);
    const first = await tab.evaluate(() => document.querySelector('#bars .fs-chart-svg').firstElementChild.getAttribute('class'));
    assert.equal(first, 'fs-plot-highlight', 'the band is the svg first child');
    const label = rest.find((e) => e.tag === 'text');
    assert.equal(label.text, 'Week 4', `${query}: the axis names the week`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('setting the highlight state draws it without a pointer', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    const drawn = await tab.evaluate(() => {
      window.plots.radar.setHighlight({ series: 'test', index: 2 });
      const l = window.plots.radar.layout();
      const spoke = document.querySelector('#radar line.fs-plot-highlight');
      const [x2, y2] = [Number(spoke.getAttribute('x2')), Number(spoke.getAttribute('y2'))];
      const angle = (Math.atan2((l.rtl ? -1 : 1) * (x2 - l.center.x), l.center.y - y2) * 180) / Math.PI;
      const paths = [...document.querySelectorAll('#radar .fs-chart-svg path:not(.fs-plot-highlight)')];
      return { angle: Math.round(((angle % 360) + 360) % 360), want: Math.round(l.rotation()('Quality')), faded: paths.filter((p) => p.getAttribute('opacity') === '0.3').length, changes: window.changes.length };
    });
    assert.equal(drawn.angle, drawn.want, `${query}: the spoke points at Quality`);
    assert.ok(drawn.faded > 0, 'the other teams fade');
    assert.equal(drawn.changes, 0, 'setHighlight calls no onHighlightChange');
    const cleared = await tab.evaluate(() => {
      window.plots.radar.setHighlight(null);
      return document.querySelectorAll('#radar .fs-plot-highlight').length;
    });
    assert.equal(cleared, 0, 'null clears it');

    const l = await tab.evaluate(() => {
      const l = window.plots.radar.layout();
      return { cx: l.center.x, cy: l.center.y, angle: l.rotation()('Speed') };
    });
    const r = (l.angle * Math.PI) / 180;
    await hover(tab, 'radar', l.cx + 40 * Math.sin(r), l.cy - 40 * Math.cos(r));
    const [, item] = await tab.evaluate(() => window.changes.at(-1));
    assert.equal(item.index, 1, `${query}: the pointer at the Speed spoke highlights a Speed point`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('two charts follow each other through events', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    const [x, y] = await barMiddle(tab, 'bars', 1, 1);
    await hover(tab, 'bars', x, y);
    const lines = await decor(tab, 'lines');
    assert.deepEqual(lines.map((e) => e.tag).sort(), ['line', 'path', 'rect', 'text'], `${query}: the line plot draws its axis line, the point outline, and the axis value`);
    assert.equal(lines.find((e) => e.tag === 'text').text, 'Week 2');
    const markers = await tab.evaluate(() => [...document.querySelectorAll('#lines .fs-chart-svg path:not(.fs-plot-highlight)')].map((p) => p.getAttribute('opacity')).filter((o) => o === '0.3').length);
    assert.equal(markers, 4, `${query}: the other four Build markers fade`);

    const p = await tab.evaluate(() => {
      const l = window.plots.lines.layout();
      return [l.x()('Week 5'), l.y()(window.weeks[4].test)];
    });
    await hover(tab, 'lines', p[0], p[1]);
    assert.deepEqual(await barOpacity(tab, 'bars'), [Array(5).fill('0.3'), Array(5).fill('0.3'), Array(5).fill(null)], `${query}: hovering Test in the lines lights Test in the bars`);
    await tab.mouse.move(1, 1);
    assert.deepEqual(await tab.evaluate(() => window.changes), [
      ['bars', { series: 'build', index: 1 }],
      ['bars', null],
      ['lines', { series: 'test', index: 4 }],
      ['lines', null],
    ], `${query}: each plot reports only its own pointer, so the pair does not echo`);
    assert.equal((await decor(tab, 'bars')).length + (await decor(tab, 'lines')).length, 0, 'both cleared');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('the keyboard cursor highlights its point and leaving the plot clears it', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    await tab.focus('#bars .fs-chart-svg');
    await tab.keyboard.press(query ? 'ArrowLeft' : 'ArrowRight');
    await tab.keyboard.press('ArrowDown');
    assert.deepEqual(await tab.evaluate(() => window.changes), [['bars', { series: 'design', index: 0 }], ['bars', { series: 'build', index: 0 }]], query);
    assert.deepEqual((await barOpacity(tab, 'bars'))[1], Array(5).fill(null));
    await tab.evaluate(() => document.activeElement.blur());
    assert.deepEqual(await tab.evaluate(() => window.changes.at(-1)), ['bars', null], `${query}: blur clears`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('on a canvas the outline and band are svg and the canvas is not painted again', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    const pixels = () =>
      tab.evaluate(() => {
        const c = document.querySelector('#canvas canvas');
        const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        let painted = 0;
        for (let i = 0; i < px.length; i++) sum = (sum * 31 + px[i]) % 2147483647;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 0) painted++;
        return { sum, painted };
      });
    // Once the canvas is settled: the page paints it again soon after load (fonts, styles), highlight or not.
    let before = await pixels();
    for (let last = null; JSON.stringify(last) !== JSON.stringify(before); ) {
      last = before;
      await tab.waitForTimeout(200);
      before = await pixels();
    }
    assert.ok(before.painted > 1000, `${query}: the bars are on the canvas`);
    const p = await tab.evaluate(() => {
      const l = window.plots.canvas.layout();
      return [l.x()('Week 3'), l.y()(window.weeks[2].build / 2)];
    });
    await hover(tab, 'canvas', p[0], p[1]);
    assert.deepEqual(await tab.evaluate(() => window.changes.at(-1)), ['canvas', { series: 'build', index: 2 }]);
    assert.deepEqual(await pixels(), before, `${query}: the canvas pixels read back unchanged`);
    const where = await tab.evaluate(() => ({
      band: document.querySelectorAll('#canvas .fs-plot-under rect.fs-plot-highlight').length,
      outline: [...document.querySelectorAll('#canvas .fs-chart-svg rect.fs-plot-highlight')].filter((r) => r.getAttribute('stroke') && r.getAttribute('fill') === 'none').length,
    }));
    assert.deepEqual(where, { band: 1, outline: 1 }, `${query}: the band under the canvas, the outline above it`);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('highlight and fade play no animation: they change attributes of the drawn elements', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    // The first draw fades in; wait it out.
    await tab.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const [x, y] = await barMiddle(tab, 'bars', 1, 1);
    await hover(tab, 'bars', x, y);
    const running = () => tab.evaluate(() => document.getAnimations().length);
    assert.equal(await running(), 0, `${query}: hovering a bar animates nothing, in the bars or the lines that follow`);
    await tab.focus('#lines .fs-chart-svg');
    await tab.keyboard.press('End');
    await tab.evaluate(() => window.plots.radar.update({ highlighted: { series: 'build', index: 3 } }));
    assert.equal(await running(), 0, `${query}: the keyboard and update({ highlighted }) animate nothing`);
    await tab.mouse.move(1, 1);
    assert.equal(await running(), 0);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  }
});

test('axe finds no serious or critical violation with a highlight drawn, ltr and rtl', { skip }, async () => {
  for (const query of QUERIES) {
    const tab = await open(query);
    await tab.evaluate(() => {
      window.plots.bars.setHighlight({ series: 'build', index: 1 });
      window.plots.lines.setHighlight({ series: 'build', index: 1 });
    });
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    await tab.done();
  }
});
