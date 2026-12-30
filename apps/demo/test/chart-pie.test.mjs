// The pie and donut plot on chart-pie.html: two donut rings of hours by work type, last sprint inside and this sprint
// outside, with a 2 degree pad, rounded corners, and share labels. Each slice's angle, read back from the drawn path,
// must be its value's share of the span; labels under 10 degrees must be hidden and still in the table; each ring must
// keep its inner radius, also after a resize; the open tables must hold the drawn shares; arrow keys must move through
// slices and rings and announce category, ring, value, and share; `?dir=rtl` must mirror the slices; axe must find no
// serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PAD = 2;
/** Each ring's values in row order (null draws no slice), its share of the largest radius, and its label. */
const RINGS = [
  { key: 'last', label: 'Last sprint', inner: 0.35, outer: 0.62 },
  { key: 'now', label: 'This sprint', inner: 0.66, outer: 1 },
];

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

async function open(query = '', viewport = { width: 1280, height: 900 }) {
  const tab = await browser.newPage({ viewport });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-pie.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The drawn slices as on-curve points, left to right (an rtl drawing mirrored back), with the center, the largest radius, and the labels. */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const width = Number(svg.getAttribute('width'));
    const { area, rtl } = window.plot.layout();
    const back = (x) => (rtl ? width - x : x);
    const points = (d) => {
      const t = d.split(' ');
      const out = [];
      for (let i = 0; i < t.length; ) {
        const n = t[i] === 'C' ? 6 : t[i] === 'Z' ? 0 : 2;
        if (n) out.push([back(Number(t[i + n - 1])), Number(t[i + n])]);
        i += n + 1;
      }
      return out;
    };
    const slices = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')].map((p) => ({ d: p.getAttribute('d'), fill: p.getAttribute('fill'), points: points(p.getAttribute('d')) }));
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent, x: back(Number(t.getAttribute('x'))), y: Number(t.getAttribute('y')), raw: Number(t.getAttribute('x')) }));
    return { slices, texts, width, rtl, cx: area.x + area.width / 2, cy: area.y + area.height / 2, max: Math.min(area.width, area.height) / 2 - 4, rows: window.rows };
  });

const angleOf = (cx, cy, [x, y]) => ((Math.atan2(x - cx, cy - y) * 180) / Math.PI + 360) % 360;

/**
 * Each ring's slices with the angle each takes, padding included, read back from where its outer arc sits: the arc is
 * centered in its angle, so the first width is twice the first middle and each next one follows from the middles.
 */
function ringsOf({ slices, cx, cy, max, rows }, start = 0) {
  let at = 0;
  return RINGS.map((ring) => {
    const values = rows.map((r) => r[ring.key]);
    const mine = slices.slice(at, (at += values.filter((v) => v !== null && v > 0).length));
    const mids = mine.map((s) => {
      const outer = s.points.filter((p) => Math.abs(Math.hypot(p[0] - cx, p[1] - cy) - ring.outer * max) <= 0.05);
      const rel = outer.map((p) => (angleOf(cx, cy, p) - start + 360) % 360);
      return (Math.min(...rel) + Math.max(...rel)) / 2;
    });
    const widths = [];
    mids.forEach((m, i) => widths.push(i === 0 ? 2 * m : 2 * (m - mids[i - 1]) - widths[i - 1]));
    return { ...ring, values, slices: mine, mids, widths };
  });
}

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => ({ live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: document.querySelector('.fs-plot path.fs-chart-cursor')?.getAttribute('d') ?? null }));
};

async function tables(tab) {
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  return tab.evaluate(() =>
    [...document.querySelectorAll('.fs-chart-table table')].map((t) => ({
      caption: t.caption.textContent,
      head: [...t.tHead.rows[0].cells].map((c) => c.textContent),
      body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)),
    })),
  );
}

test('arc angles are proportional to values and fill the span', { skip }, async () => {
  const tab = await open();
  for (const [start, span] of [[0, 360], [-90, 180]]) {
    if (start !== 0) await tab.evaluate(() => window.plot.setSeries(window.rings.map((r) => window.pie({ ...r, startAngle: -90, endAngle: 90 }))));
    const drawn = await read(tab);
    assert.equal(drawn.slices.length, 9, 'four inner slices, Review has none, and five outer');
    for (const ring of ringsOf(drawn, start)) {
      const filled = ring.values.filter((v) => v !== null && v > 0);
      const total = filled.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(ring.widths.reduce((a, b) => a + b, 0) - span) <= 0.05, `${ring.label}: the slices fill ${span} degrees`);
      ring.widths.forEach((w, i) => {
        const share = (w - PAD) / (span - filled.length * PAD);
        assert.ok(Math.abs(share - filled[i] / total) <= 1e-3, `${ring.label} slice ${i}: share ${share} reads back to ${filled[i]} of ${total}`);
      });
    }
  }
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Hours by work type. Last sprint: 4 slices, total 64, largest Build at 46.9%. This sprint: 5 slices, total 72, largest Build at 47.2%');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent)), ['Design', 'Build', 'Test', 'Review', 'Ops'], 'each category once, in row and ring order');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('labels under the minimum angle are hidden and still in the table', { skip }, async () => {
  const tab = await open();
  const drawn = await read(tab);
  // Ops this sprint is 2 of 72 hours: 2 / 72 x (360 - 5 x 2) = 9.7 degrees, under 10.
  assert.deepEqual(drawn.texts.map((t) => t.text), ['28.1%', '46.9%', '18.8%', '6.3%', '16.7%', '47.2%', '22.2%', '11.1%']);
  const rings = ringsOf(drawn);
  const labelled = rings.flatMap((r) => r.mids.map((m, i) => ({ mid: m, r: ((r.inner + r.outer) / 2) * drawn.max, ring: r.label, i }))).filter((_, k) => k !== 8);
  drawn.texts.forEach((t, k) => {
    const want = labelled[k];
    assert.ok(Math.abs(angleOf(drawn.cx, drawn.cy, [t.x, t.y]) - want.mid) <= 0.05, `${t.text}: at its slice's middle angle`);
    assert.ok(Math.abs(Math.hypot(t.x - drawn.cx, t.y - drawn.cy) - want.r) <= 0.05, `${t.text}: mid ring`);
  });
  const [, now] = await tables(tab);
  assert.deepEqual(now.body.at(-1), ['Ops', '2', '2.8%'], 'the unlabelled slice keeps its row');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a donut ring keeps its inner radius', { skip }, async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 420, height: 700 }]) {
    const tab = await open('', viewport);
    const drawn = await read(tab);
    for (const ring of ringsOf(drawn)) {
      const r = ring.slices.flatMap((s) => s.points.map((p) => Math.hypot(p[0] - drawn.cx, p[1] - drawn.cy)));
      const inner = ring.inner * drawn.max;
      assert.ok(Math.min(...r) >= inner - 0.02, `${viewport.width}: ${ring.label} has nothing inside ${inner} px`);
      assert.ok(r.some((x) => Math.abs(x - inner) <= 0.02), `${viewport.width}: ${ring.label}'s inner arc lies on ${inner} px`);
      assert.ok(Math.max(...r) <= ring.outer * drawn.max + 0.02, `${viewport.width}: ${ring.label} stays inside its outer radius`);
    }
    await tab.close();
  }
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const drawn = await read(tab);
  const rings = ringsOf(drawn);
  const got = await tables(tab);
  assert.deepEqual(got.map((t) => [t.caption, t.head]), RINGS.map((r) => [r.label, ['Category', r.label, 'Share']]));
  rings.forEach((ring, k) => {
    const filled = ring.values.filter((v) => v !== null && v > 0);
    let n = 0;
    ring.values.forEach((v, i) => {
      const [type, value, share] = got[k].body[i];
      assert.equal(type, drawn.rows[i].type);
      if (v === null) return assert.deepEqual([value, share], ['No value', 'No value'], `${ring.label} ${type}`);
      const drawnShare = (ring.widths[n++] - PAD) / (360 - filled.length * PAD);
      assert.equal(value, String(v), `${ring.label} ${type}`);
      // The table rounds to 0.1%; the drawing reads back within 0.01%.
      assert.ok(Math.abs(Number.parseFloat(share) / 100 - drawnShare) <= 0.0006, `${ring.label} ${type}: ${share} is the drawn ${drawnShare}`);
    });
    assert.equal(got[k].body.length, ring.values.length, ring.label);
  });
  await tab.close();
});

test('arrow keys move through slices and rings and announce category, ring, value, and share', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { slices } = await read(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Design, Last sprint: 18, 28.1%', query);
    assert.equal(first.cursor, slices[0].d, `${query}: the cursor outlines the first slice`);
    assert.equal((await key(tab, forward)).live, 'Build, Last sprint: 30, 46.9%', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Build, This sprint: 34, 47.2%', `${query}: the same category in the outer ring`);
    assert.equal((await key(tab, 'End')).live, 'Ops, This sprint: 2, 2.8%', query);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Ops, Last sprint: 4, 6.3%', query);
    const review = await key(tab, back);
    assert.equal(review.live, 'Review, Last sprint: No value, No value', `${query}: a row without a value is a stop`);
    assert.equal(review.cursor.split(' ').filter((t) => t === 'M' || t === 'L').length, 2, `${query}: its cursor is a spoke`);
    assert.equal((await key(tab, 'Home')).live, 'Design, Last sprint: 18, 28.1%', query);
    assert.equal((await key(tab, back)).live, 'Design, Last sprint: 18, 28.1%', `${query}: the first slice stays`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every slice and label', { skip }, async () => {
  const ltrTab = await open();
  const l = await read(ltrTab);
  await ltrTab.close();
  const rtlTab = await open('?dir=rtl');
  const r = await read(rtlTab);
  await rtlTab.close();
  assert.equal(r.rtl, true);
  assert.equal(r.slices.length, l.slices.length);
  // `read` mirrors an rtl drawing back, so a mirror image reads as the same points.
  r.slices.forEach((s, i) => {
    assert.equal(s.fill, l.slices[i].fill);
    s.points.forEach((p, k) => assert.ok(Math.abs(p[0] - l.slices[i].points[k][0]) <= 0.011 && p[1] === l.slices[i].points[k][1], `slice ${i} point ${k}`));
  });
  r.texts.forEach((t, i) => assert.ok(Math.abs(t.x - l.texts[i].x) <= 0.011 && t.y === l.texts[i].y && Math.abs(t.raw - (r.width - l.texts[i].raw)) <= 0.011, `${t.text} mirrored`));
});

test('a negative value is refused and the plot stays', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const count = () => document.querySelectorAll('.fs-plot path:not(.fs-chart-cursor)').length;
    let error;
    try {
      window.plot.setDataset([...window.rows.slice(1), { type: 'Design', now: 1, last: -1 }]);
    } catch (e) {
      error = e.message;
    }
    return { error, count: count() };
  });
  assert.deepEqual(state, { error: 'pie pie-1 has a negative value for category Design', count: 9 });
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tables(tab);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
