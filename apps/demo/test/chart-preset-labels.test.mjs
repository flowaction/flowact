// Chart labels under a theme preset: no label sits on data, a mark, or another label, in every
// preset the audit shot. Count numbers of a time chart sit in a gutter beside the plot, not over its bands; sankey node
// labels and radial range values carry a surface halo; a narrow treemap box keeps the start of its name; a radial bar at
// the axis end leaves the outer circle whole; chart spacing follows `--fs-density`. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PRESETS = ['', 'theme=soft', 'theme=terminal&mode=dark', 'theme=dense&density=compact', 'theme=touch&density=spacious', 'theme=high-contrast'];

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

/** `page` with `query` added, open and drawn, its root's preset applied. */
async function open(page, query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${query ? (page.includes('?') ? '&' : '?') + query : ''}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  if (query.includes('theme=')) await tab.waitForFunction(() => document.documentElement.hasAttribute('data-fs-mode'));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.errors = errors;
  return tab;
}

const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

test('time chart count numbers sit in the gutter beside the plot, off every band, with no halo', { skip }, async () => {
  for (const page of ['chart-flow.html?generate=300', 'chart-lead-time.html?generate=300', 'chart-perf.html', 'chart-burn.html']) {
    for (const query of [...PRESETS, 'dir=rtl']) {
      const tab = await open(page, query);
      const got = await tab.evaluate(() => {
        const svg = document.querySelector('.fs-chart svg');
        const plot = svg.getBoundingClientRect();
        const rtl = getComputedStyle(svg).direction === 'rtl';
        const numbers = [...svg.querySelectorAll('.fs-chart-value')];
        // Each mark's painted x span, to 0.01 px: its geometry plus half its stroke. Firefox's client rect also counts
        // the miter a join could reach (up to 4 stroke widths), which a band's square corner at the plot edge does not
        // paint.
        const px = (v) => Math.round(v * 100) / 100;
        const marks = [...svg.querySelectorAll('.fs-chart-band, .fs-chart-line, .fs-chart-dot')].map((e) => {
          const b = e.getBBox();
          const c = e.getScreenCTM();
          const w = parseFloat(getComputedStyle(e).strokeWidth) / 2 || 0;
          const [x0, x1] = [c.e + (b.x - w) * c.a, c.e + (b.x + b.width + w) * c.a];
          return { left: px(Math.min(x0, x1)), right: px(Math.max(x0, x1)) };
        });
        return {
          count: numbers.length,
          outside: numbers.every((n) => {
            const b = n.getBoundingClientRect();
            return (rtl ? b.left >= plot.right : b.right <= plot.left) && b.left >= svg.parentElement.getBoundingClientRect().left - 0.5;
          }),
          onMarks: numbers.filter((n) => marks.some((m) => !(n.getBoundingClientRect().right <= m.left || m.right <= n.getBoundingClientRect().left))).length,
          halo: numbers.map((n) => getComputedStyle(n).stroke).filter((s) => s !== 'none'),
        };
      });
      const what = `${page} ${query || 'no theme'}`;
      assert.ok(got.count > 0, `${what}: count numbers drawn`);
      assert.ok(got.outside, `${what}: every number left of the svg, inside the chart (right of it in rtl)`);
      assert.equal(got.onMarks, 0, `${what}: no number over a band, line or dot`);
      assert.deepEqual(got.halo, [], `${what}: no halo stroke, so no dark pill in a dark preset`);
      assert.deepEqual(tab.errors, [], what);
      await tab.close();
    }
  }
});

test('sankey node labels and polar radius values carry a surface halo under their glyphs', { skip }, async () => {
  for (const query of PRESETS) {
    for (const [page, sel] of [
      ['chart-sankey.html', '.fs-plot svg text'],
      ['chart-radial.html', '#bars svg text[text-anchor]'],
    ]) {
      const tab = await open(page, query);
      const got = await tab.evaluate((sel) => {
        const bg = getComputedStyle(document.documentElement).backgroundColor;
        return [...document.querySelectorAll(sel)]
          .filter((t) => t.getAttribute('stroke'))
          .map((t) => {
            const cs = getComputedStyle(t);
            return { stroke: cs.stroke, order: cs.paintOrder, width: cs.strokeWidth, bg };
          });
      }, sel);
      const what = `${page} ${query || 'no theme'}`;
      assert.ok(got.length > 0, `${what}: haloed labels`);
      for (const h of got) assert.deepEqual(h, { stroke: h.bg, order: 'stroke', width: '3px', bg: h.bg }, `${what}: a 3px halo in the page background, under the fill`);
      await tab.close();
    }
  }
});

test('a treemap box too narrow for its name keeps its first letters and an ellipsis', { skip }, async () => {
  for (const query of PRESETS) {
    const tab = await open('chart-treemap.html', query);
    const texts = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot svg text')].map((t) => t.textContent));
    const what = query || 'no theme';
    assert.ok(texts.some((t) => /^Rel.*…$|^Release$/.test(t)), `${what}: Release heads its box: ${texts}`);
    assert.ok(texts.some((t) => /^De.*…$|^Deploy$/.test(t)), `${what}: the Deploy leaf is named: ${texts}`);
    await tab.close();
  }
});

test('a radial bar at the axis end leaves the outer circle whole: a surface ring under the circle, drawn after the bars', { skip }, async () => {
  for (const query of PRESETS) {
    const tab = await open('chart-radial.html', query);
    const got = await tab.evaluate(() => {
      const svg = document.querySelector('#bars svg');
      const paths = [...svg.querySelectorAll('path')];
      const bars = paths.flatMap((p, i) => (p.getAttribute('stroke') === null && p.getAttribute('fill') !== 'none' ? [i] : []));
      const ring = paths.findIndex((p, i) => i > bars.at(-1) && p.getAttribute('stroke')?.startsWith('var(--fs-chart-surface') && p.getAttribute('stroke-width') === '3');
      const circle = paths[ring + 1];
      return { bars: bars.length, ring, circleAfter: !!circle && circle.getAttribute('d') === paths[ring].getAttribute('d') && circle.getAttribute('stroke-width') === '1' };
    });
    assert.ok(got.bars > 0 && got.ring > 0 && got.circleAfter, `${query || 'no theme'}: ${JSON.stringify(got)}`);
    await tab.close();
  }
});

test('chart legend, range button and toolbar spacing follow --fs-density', { skip }, async () => {
  const gaps = {};
  for (const query of ['theme=dense&density=compact', 'theme=default', 'theme=touch&density=spacious']) {
    const tab = await open('chart-flow.html', query);
    gaps[query] = await tab.evaluate(() => {
      const px = (sel, p) => parseFloat(getComputedStyle(document.querySelector(sel))[p]);
      return [px('.fs-chart-legend', 'columnGap'), px('.fs-chart-legend', 'paddingBottom'), px('.fs-chart-ranges', 'marginBottom')];
    });
    await tab.close();
  }
  const [compact, normal, spacious] = Object.values(gaps);
  assert.deepEqual(normal, [12, 4, 4], 'density 1: the old spacing');
  compact.forEach((v, i) => assert.ok(v < normal[i], `compact ${compact} under ${normal}`));
  spacious.forEach((v, i) => assert.ok(v > normal[i], `spacious ${spacious} over ${normal}`));
});
