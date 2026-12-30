// References and the toolbar on chart-plot-reference.html: twelve months of orders as bars, returns as a line, a target
// band 60 to 80, a goal line at 85, a release line at June, and a peak point at December 92. The drawn lines, band, and
// point must read back through the plot's scales to their values within 1 px, the band must stop at the plot area, and
// labels must stay in the svg and off the bars and line points; the toolbar must be one tab stop whose arrow keys move between its buttons in visible
// order, wrapping, with Home and End; a range button must redraw the plot with fewer months and drop the June line
// with June; the export button must download the svg; `?dir=rtl` must mirror the references and the arrow keys; axe
// must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const BUTTONS = ['3 months', '6 months', 'All', 'Download SVG'];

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
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-reference.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The reference marks as drawn, the plot area and scale px of each reference value (left to right, before any mirror), and the label boxes. */
const readRefs = (tab) =>
  tab.evaluate((TEXT) => {
    const svg = document.querySelector('.fs-plot svg');
    const n = (e, a) => Number(e.getAttribute(a));
    const l = window.plot.layout();
    const width = n(svg, 'width');
    return {
      width,
      area: l.area,
      px: { goal: l.y()(85), jun: l.x()('Jun'), dec: l.x()('Dec'), peak: l.y()(92), lo: l.y()(60), hi: l.y()(80) },
      lines: [...svg.querySelectorAll(`line[stroke="${TEXT}"]`)].map((e) => ({ x1: n(e, 'x1'), y1: n(e, 'y1'), x2: n(e, 'x2'), y2: n(e, 'y2'), dash: e.getAttribute('stroke-dasharray') })),
      bands: [...svg.querySelectorAll('rect[fill="var(--fs-chart-area,var(--fs-muted,#eef2ff))"]')].map((e) => ({ x: n(e, 'x'), y: n(e, 'y'), width: n(e, 'width'), height: n(e, 'height') })),
      points: [...svg.querySelectorAll(`circle[r="4"][fill="${TEXT}"]`)].map((e) => ({ cx: n(e, 'cx'), cy: n(e, 'cy') })),
      labels: [...svg.querySelectorAll('text[font-size="12"]')].map((e) => {
        const b = e.getBBox();
        return { text: e.textContent, x: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height };
      }),
      height: n(svg, 'height'),
      firstBand: svg.firstElementChild?.getAttribute('fill'),
    };
  }, TEXT);

const near = (a, b, msg, eps = 1) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('a reference line sits at its value within 1 px', { skip }, async () => {
  const tab = await open();
  const r = await readRefs(tab);
  const [goal, release] = r.lines;
  assert.equal(r.lines.length, 2);
  near(goal.y1, r.px.goal, 'the goal line is at 85 on the y scale');
  assert.deepEqual([goal.y2, goal.x1, goal.x2, goal.dash], [goal.y1, r.area.x, r.area.x + r.area.width, '4 3'], 'dashed, across the area');
  near(release.x1, r.px.jun, 'the release line is at the middle of the June band');
  assert.deepEqual([release.x2, release.y1, release.y2], [release.x1, r.area.y, r.area.y + r.area.height]);
  const [peak] = r.points;
  near(peak.cx, r.px.dec, 'the peak point is at December');
  near(peak.cy, r.px.peak, 'and at 92');
  assert.deepEqual(r.labels.map((l) => l.text), ['Target band', 'Goal', 'Release', 'Peak']);
  for (const l of r.labels) assert.ok(l.x >= 0 && l.right <= r.width && l.top >= 0 && l.bottom <= r.height, `${l.text} is inside the svg`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('no reference label covers a bar or a line point', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const got = await tab.evaluate(() => {
      const svg = document.querySelector('.fs-plot svg');
      const box = (e) => { const b = e.getBBox(); return { x: b.x, y: b.y, right: b.x + b.width, bottom: b.y + b.height }; };
      // The series marks: the bars, and the line's point markers, filled with the surface color.
      const marks = [...svg.querySelectorAll('rect[fill^="var(--fs-chart-series"], path[fill^="var(--fs-chart-surface"]')].map(box);
      return { marks: marks.length, hits: [...svg.querySelectorAll('text[font-size="12"]')].flatMap((t) => { const l = box(t); return marks.filter((m) => l.x < m.right && m.x < l.right && l.y < m.bottom && m.y < l.bottom).map((m) => `${t.textContent} over ${JSON.stringify(m)}`); }) };
    });
    assert.equal(got.marks, 24, `${query}: bars and points read: ${got.marks}`);
    assert.deepEqual(got.hits, [], `${query}: labels clear of the series`);
    await tab.close();
  }
});

test('a reference area clips to the plot', { skip }, async () => {
  const tab = await open();
  const r = await readRefs(tab);
  assert.equal(r.firstBand, 'var(--fs-chart-area,var(--fs-muted,#eef2ff))', 'the band is the first mark, under the grid and bars');
  const [band] = r.bands;
  assert.deepEqual([band.x, band.width], [r.area.x, r.area.width]);
  near(band.y, r.px.hi, 'from 80');
  near(band.y + band.height, r.px.lo, 'to 60');
  // A band past the top of the value axis is cut at the area's top.
  await tab.evaluate(() => window.plot.setAxes({ y: [{ max: 70, domainLimit: 'strict' }] }));
  const cut = await readRefs(tab);
  assert.ok(cut.px.hi < cut.area.y, `80 is above the area of a 0 to 70 axis (${cut.px.hi} < ${cut.area.y})`);
  assert.equal(cut.bands[0].y, cut.area.y, 'cut at the top of the area');
  near(cut.bands[0].y + cut.bands[0].height, cut.px.lo, 'still from 60');
  assert.deepEqual([cut.lines.length, cut.points.length], [1, 0], 'the goal and the peak are above the axis and not drawn; the release line stays');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('update replaces the references and refuses an axis not there', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.plot.update({ references: [window.referenceLine({ y: 40, label: 'Floor' })] }));
  const r = await readRefs(tab);
  assert.deepEqual([r.lines.length, r.bands.length, r.points.length, r.labels.map((l) => l.text)], [1, 0, 0, ['Floor']], 'only the new line');
  near(r.lines[0].y1, (await tab.evaluate(() => window.plot.layout().y()(40))), 'at 40');
  const error = await tab.evaluate(() => {
    try {
      window.plot.update({ references: [window.referenceLine({ y: 1, axis: 'right' })] });
    } catch (e) {
      return `${e.name}: ${e.message}`;
    }
  });
  assert.equal(error, 'RangeError: no y axis right for a reference');
  assert.deepEqual((await readRefs(tab)).labels.map((l) => l.text), ['Floor'], 'the plot keeps the last references');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The focused element's text and every button's tab index. */
const focusState = (tab) =>
  tab.evaluate(() => ({ focused: document.activeElement?.textContent, stops: [...document.querySelectorAll('.fs-plot-toolbar button')].map((b) => b.tabIndex) }));

test('arrow keys move between toolbar buttons', { skip }, async () => {
  for (const [query, next, back] of [
    ['', 'ArrowRight', 'ArrowLeft'],
    ['?dir=rtl', 'ArrowLeft', 'ArrowRight'],
  ]) {
    const tab = await open(query);
    const bar = await tab.evaluate(() => {
      const t = document.querySelector('.fs-plot-toolbar');
      return { role: t.getAttribute('role'), name: t.getAttribute('aria-label'), buttons: [...t.querySelectorAll('button')].map((b) => b.textContent), first: t.parentElement.firstElementChild === t };
    });
    assert.deepEqual(bar, { role: 'toolbar', name: 'Orders in 2026 tools', buttons: BUTTONS, first: true }, `${query} a named toolbar first in the plot`);
    assert.equal(await tab.getByRole('toolbar', { name: 'Orders in 2026 tools' }).getByRole('button').count(), 4);
    await tab.keyboard.press('Tab');
    assert.deepEqual(await focusState(tab), { focused: '3 months', stops: [0, -1, -1, -1] }, `${query} Tab reaches the first button only`);
    const path = [];
    for (const k of [next, next, next, next, back, 'End', 'Home', back]) {
      await tab.keyboard.press(k);
      path.push((await focusState(tab)).focused);
    }
    assert.deepEqual(path, ['6 months', 'All', 'Download SVG', '3 months', 'Download SVG', 'Download SVG', '3 months', 'Download SVG'], `${query} visible order, wrapping`);
    assert.deepEqual((await focusState(tab)).stops, [-1, -1, -1, 0], `${query} the tab stop moves with the focus`);
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement?.classList.contains('fs-chart-svg')), true, `${query} the next Tab leaves the toolbar for the plot`);
    await tab.keyboard.press('Shift+Tab');
    assert.equal((await focusState(tab)).focused, 'Download SVG', `${query} Shift+Tab comes back to the last button`);
    if (query === '') {
      const order = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot-toolbar button')].map((b) => Math.round(b.getBoundingClientRect().left)));
      assert.deepEqual(order, [...order].sort((a, b) => a - b), 'buttons run left to right');
    } else {
      const order = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot-toolbar button')].map((b) => Math.round(b.getBoundingClientRect().left)));
      assert.deepEqual(order, [...order].sort((a, b) => b - a), 'buttons run right to left');
    }
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('range buttons redraw the plot and the export button downloads the svg', { skip }, async () => {
  const tab = await open();
  const bars = () => tab.evaluate(() => document.querySelectorAll('.fs-plot svg rect[fill="var(--fs-chart-series-1,var(--fs-chart-1,#257de0))"]').length);
  assert.equal(await bars(), 12);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.equal(await bars(), 3, 'Enter on 3 months draws three bars');
  assert.equal((await readRefs(tab)).lines.length, 1, 'June is gone and its line with it');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Space');
  assert.equal(await bars(), 6, 'Space on 6 months draws six bars');
  await tab.getByRole('button', { name: 'All' }).click();
  assert.equal(await bars(), 12);
  assert.equal((await readRefs(tab)).lines.length, 2, 'June is back');
  assert.equal((await focusState(tab)).focused, 'All', 'a click leaves the focus and the tab stop on its button');
  const [download] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name: 'Download SVG' }).click()]);
  assert.equal(download.suggestedFilename(), 'orders.svg');
  const text = await new Promise((resolve, reject) => {
    download.createReadStream().then((s) => {
      let out = '';
      s.on('data', (c) => (out += c));
      s.on('end', () => resolve(out));
      s.on('error', reject);
    }, reject);
  });
  assert.match(text, /^<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/, 'an svg document');
  assert.match(text, />Goal</, 'with the reference labels');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('rtl mirrors the references', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const r = await readRefs(tab);
    await tab.close();
    return r;
  };
  const [l, r] = [await read(''), await read('?dir=rtl')];
  const w = l.width;
  assert.equal(r.width, w);
  const eps = 0.011;
  l.lines.forEach((m, i) => {
    near(r.lines[i].x1, w - m.x1, `line ${i} x1`, eps);
    near(r.lines[i].x2, w - m.x2, `line ${i} x2`, eps);
    assert.equal(r.lines[i].y1, m.y1);
  });
  near(r.bands[0].x, w - l.bands[0].x - l.bands[0].width, 'the band', eps);
  near(r.points[0].cx, w - l.points[0].cx, 'the point', eps);
  l.labels.forEach((m, i) => {
    near(r.labels[i].x, w - m.right, `${m.text} left edge mirrors its right edge`, 1);
    near(r.labels[i].top, m.top, `${m.text} keeps its height`, 1);
    assert.ok(r.labels[i].x >= 0 && r.labels[i].right <= w, `${m.text} stays in the svg`);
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
