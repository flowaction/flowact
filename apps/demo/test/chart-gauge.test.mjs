// The gauge plot on chart-gauge.html: 72 of 0 to 100 percent on an arc from -110 to 110 degrees. The value arc must
// read back, through the hand-computed center, to the value's angle; a value outside the range must stop the arc at
// that end and say so in the meter's value text and the name; the svg must be a meter carrying the value, also in the
// browser's accessibility tree; the keyboard must reach the one point; the open table must hold the value and range;
// `?dir=rtl` must mirror the arcs; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const [START, END] = [-110, 110];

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
  await tab.goto(`${base}/chart-gauge.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The svg's size and attributes, its track and value arc paths as number lists, and its text. */
const readGauge = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const nums = (p) => p.getAttribute('d').split(' ').filter((t) => !/[A-Z]/.test(t)).map(Number);
    const paths = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')];
    const text = svg.querySelector('text');
    const attrs = Object.fromEntries(['role', 'aria-label', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((a) => [a, svg.getAttribute(a)]));
    return {
      width: Number(svg.getAttribute('width')),
      height: Number(svg.getAttribute('height')),
      fills: paths.map((p) => p.getAttribute('fill')),
      d: paths.map((p) => p.getAttribute('d')),
      paths: paths.map(nums),
      text: text && { text: text.textContent, x: Number(text.getAttribute('x')), y: Number(text.getAttribute('y')) },
      attrs,
    };
  });

/**
 * The center and outer radius by hand: the arc from -110 to 110 degrees with its center spans x -1 to 1 and y from -1
 * (12 o'clock) to cos(70 deg) radii; it is fitted into the svg less 4 px on each side and centered.
 */
function center(width, height) {
  const low = Math.cos((70 * Math.PI) / 180);
  const [w, h] = [width - 8, height - 8];
  const r = Math.min(w / 2, h / (1 + low));
  return { cx: 4 + (w - 2 * r) / 2 + r, cy: 4 + (h - (1 + low) * r) / 2 + r, r };
}

/** The angles and radii of the points a path passes through (each command's last pair), x mirrored first when `rtl`. */
function polarOf(d, width, { cx, cy }, rtl) {
  const out = [];
  let n = [];
  for (const t of [...d.split(' '), 'M']) {
    if (!/[A-Z]/.test(t)) n.push(Number(t));
    else {
      if (n.length >= 2) {
        const [x, y] = [rtl ? width - n.at(-2) : n.at(-2), n.at(-1)];
        out.push({ angle: (Math.atan2(x - cx, cy - y) * 180) / Math.PI, radius: Math.hypot(x - cx, y - cy) });
      }
      n = [];
    }
  }
  return out;
}

/** The angles the value arc spans, read back from its drawn points. */
function valueSpan(g, rtl = false) {
  const c = center(g.width, g.height);
  const pts = polarOf(g.d[1], g.width, c, rtl);
  for (const p of pts) assert.ok(p.radius >= 0.75 * c.r - 0.02 && p.radius <= c.r + 0.02, `point at ${p.radius} px in the ring 0.75 to 1 of ${c.r}`);
  return [Math.min(...pts.map((p) => p.angle)), Math.max(...pts.map((p) => p.angle))];
}

const angleOf = (value) => START + (value / 100) * (END - START);
const near = (a, b, msg, eps = 0.02) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('the value arc ends at the value angle', { skip }, async () => {
  const tab = await open();
  const g = await readGauge(tab);
  assert.deepEqual(g.fills, ['var(--fs-chart-rule,var(--fs-border,#e2e8f0))', 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))'], 'a track, then the value arc in the first slot color');
  const [from, to] = valueSpan(g);
  near(from, START, 'the arc starts at the start angle');
  near(to, angleOf(72), 'the arc ends at 72% of the span');
  const c = center(g.width, g.height);
  const trackAngles = polarOf(g.d[0], g.width, c, false).map((p) => p.angle);
  near(Math.max(...trackAngles), END, 'the track runs to the end angle');
  assert.equal(g.text.text, '72%');
  near(g.text.x, c.cx, 'the text is on the center');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('values outside min and max clamp and say so', { skip }, async () => {
  const tab = await open();
  for (const [value, now, end, said] of [
    [130, '100', END, '130%, above the maximum 100%'],
    [-20, '0', null, '-20%, below the minimum 0%'],
  ]) {
    await tab.evaluate((v) => window.plot.setSeries([window.gauge({ ...window.options, value: v })]), value);
    const g = await readGauge(tab);
    assert.equal(g.attrs['aria-valuenow'], now, `${value}: the meter value stays in the range`);
    assert.equal(g.attrs['aria-valuetext'], said, `${value}: the value text says it is outside`);
    assert.equal(g.attrs['aria-label'], `Sprint 14. Sprint completion: ${said}, from 0% to 100%`);
    assert.equal(g.text.text, `${value}%`, `${value}: the middle text keeps the value`);
    if (end === null) assert.equal(g.paths.length, 1, `${value}: only the track at the minimum`);
    else near(valueSpan(g)[1], end, `${value}: the arc stops at the end angle`);
    await tab.focus('.fs-plot svg');
    await tab.keyboard.press('ArrowRight');
    assert.equal((await tab.textContent('.fs-plot .fs-chart-live')).replaceAll('\u200B', ''), `Sprint completion: ${said}, from 0% to 100%`, `${value}: the live text says so`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the meter role carries the value', { skip }, async () => {
  const tab = await open();
  const g = await readGauge(tab);
  assert.deepEqual(g.attrs, {
    role: 'meter',
    'aria-label': 'Sprint 14. Sprint completion: 72%, from 0% to 100%',
    'aria-valuenow': '72',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuetext': '72%',
  });
  // Playwright's ARIA role and name computation.
  assert.equal(await tab.getByRole('meter', { name: 'Sprint 14. Sprint completion: 72%, from 0% to 100%' }).count(), 1);
  assert.equal(await tab.getByRole('img').count(), 0, 'not an image');
  // In Chrome, the accessibility tree a screen reader reads: the node's role and its value.
  if (browser.browserType().name() === 'chromium') {
    const cdp = await tab.context().newCDPSession(tab);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const meter = nodes.find((n) => n.role?.value === 'meter');
    assert.ok(meter, 'a meter node in the accessibility tree');
    assert.equal(meter.name.value, 'Sprint 14. Sprint completion: 72%, from 0% to 100%');
    const props = Object.fromEntries((meter.properties ?? []).map((p) => [p.name, p.value.value]));
    // Chrome's tree gives `valuetext` as empty text for every role, an ARIA slider's included, so only its presence is read.
    assert.deepEqual([meter.value?.value, props.valuemin, props.valuemax, 'valuetext' in props], [72, 0, 100, true]);
  }
  // No value: an empty plot is an image again, without meter values.
  await tab.evaluate(() => window.plot.setSeries([window.gauge({ ...window.options, value: null })]));
  const empty = await readGauge(tab);
  assert.deepEqual([empty.attrs.role, empty.attrs['aria-valuenow'], empty.attrs['aria-valuetext'], empty.attrs['aria-label'], empty.paths.length], ['img', null, null, 'Sprint 14, no values', 0]);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-plot-note').textContent), 'No data');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the keyboard reaches the one value and the cursor outlines the gauge', { skip }, async () => {
  const tab = await open();
  const g = await readGauge(tab);
  await tab.focus('.fs-plot svg');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowDown']) {
    await tab.keyboard.press(k);
    assert.equal((await tab.textContent('.fs-plot .fs-chart-live')).replaceAll('\u200B', ''), 'Sprint completion: 72%, from 0% to 100%', k);
  }
  const cursor = await tab.evaluate(() => document.querySelector('.fs-plot path.fs-chart-cursor')?.getAttribute('d'));
  assert.equal(cursor, g.d[0], 'the cursor is the track outline');
  await tab.close();
});

test('the open table holds the value and its range', { skip }, async () => {
  const tab = await open();
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const table = await tab.evaluate(() => {
    const t = document.querySelector('.fs-chart-table table');
    return { caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
  assert.deepEqual(table, {
    caption: 'Sprint completion',
    head: ['Measure', 'Sprint completion'],
    body: [
      ['Value', '72%'],
      ['Minimum', '0%'],
      ['Maximum', '100%'],
    ],
  });
  await tab.close();
});

test('rtl mirrors the arc direction', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const g = await readGauge(tab);
    await tab.close();
    return g;
  };
  const l = await read('');
  const r = await read('?dir=rtl');
  assert.equal(r.paths.length, 2);
  r.paths.forEach((p, k) => {
    const m = l.paths[k];
    assert.equal(p.length, m.length);
    // x and y alternate; each side rounds to 0.01 px after the mirror, so the two may differ by one step.
    p.forEach((v, i) => assert.ok(Math.abs(v - (i % 2 === 0 ? l.width - m[i] : m[i])) <= 0.011, `path ${k} number ${i}: ${v} mirrors ${m[i]}`));
  });
  const [from, to] = valueSpan(r, true);
  near(from, START, 'mirrored back, the arc starts at the start angle');
  near(to, angleOf(72), 'and ends at the value angle');
  const c = center(r.width, r.height);
  near(r.text.x, r.width - c.cx, 'the text stays on the mirrored center', 0.011);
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
