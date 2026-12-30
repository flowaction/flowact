// The treemap plot on chart-treemap.html: hours by phase and task. Each task's area, read back from the drawn rect,
// must be its share of its phase and each phase its share of the plot; each phase must head its box; the open table
// must hold every node's path and value, the zero and missing tasks included; arrow keys must move to siblings, the
// parent, and the first child and announce the path and value; `?dir=rtl` must mirror the plot; `?rows=10000` must
// draw 10,000 leaves; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';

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
  await tab.goto(`${base}/chart-treemap.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The drawn rects and texts, left to right (an rtl drawing mirrored back), and each node's path and value from the rows. */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const width = Number(svg.getAttribute('width'));
    const rtl = window.plot.layout().rtl;
    const back = (x, w = 0) => (rtl ? width - x - w : x);
    const rects = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].map((r) => {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      return { x: back(x, w), y, width: w, height: h, raw: x, fill: r.getAttribute('fill') };
    });
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent, x: back(Number(t.getAttribute('x'))), raw: Number(t.getAttribute('x')), y: Number(t.getAttribute('y')), anchor: t.getAttribute('text-anchor') }));
    return { rects, texts, width, rtl, rows: window.rows };
  });

/** The rows' nodes in drawing order: phases largest first, each followed by its tasks largest first, empty ones last. */
function nodes(rows) {
  const tasks = (phase) => rows.filter((r) => r.phase === phase).map((r) => ({ path: `${phase} / ${r.name}`, value: r.hours ?? null })).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const phases = rows.filter((r) => !r.phase).map((r) => ({ path: r.name, kids: tasks(r.id) })).map((p) => ({ ...p, value: p.kids.reduce((s, k) => s + (k.value ?? 0), 0) }));
  return phases.sort((a, b) => b.value - a.value);
}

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

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const c = document.querySelector('.fs-plot rect.fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: c && ['x', 'y', 'width', 'height'].map((a) => Number(c.getAttribute(a))) };
  });
};

const area = (r) => r.width * r.height;

test('leaf areas are proportional to values and tile their parent', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.plot.setSeries([window.treemap({ ...window.options, padding: 0, labels: false })]));
  const { rects, rows } = await read(tab);
  const phases = nodes(rows);
  const drawn = phases.flatMap((p) => [p, ...p.kids.filter((k) => k.value > 0)]);
  assert.equal(rects.length, drawn.length, 'a rect per phase and per task with hours');
  const total = phases.reduce((s, p) => s + p.value, 0);
  const plotArea = phases.reduce((s, p) => s + area(rects[drawn.indexOf(p)]), 0);
  for (const p of phases) {
    const box = rects[drawn.indexOf(p)];
    assert.ok(Math.abs(area(box) / plotArea - p.value / total) <= 2e-4, `${p.path}: ${area(box) / plotArea} of the plot for ${p.value} of ${total}`);
    assert.equal(box.fill, SURFACE, `${p.path} is an outline`);
    let covered = 0;
    for (const k of p.kids.filter((k) => k.value > 0)) {
      const r = rects[drawn.indexOf(k)];
      covered += area(r);
      assert.ok(Math.abs(area(r) / area(box) - k.value / p.value) <= 2e-4, `${k.path}: its share of ${p.path}`);
      assert.ok(r.x >= box.x - 0.01 && r.y >= box.y - 0.01 && r.x + r.width <= box.x + box.width + 0.01 && r.y + r.height <= box.y + box.height + 0.01, `${k.path} inside ${p.path}`);
    }
    // Coordinates are rounded to 0.01 px, so areas read back to about 1e-3 of a box.
    assert.ok(Math.abs(covered / area(box) - 1) <= 1e-3, `${p.path}: its tasks cover it`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('each phase heads its box and leaf names fit or are left out', { skip }, async () => {
  const tab = await open();
  const { rects, texts, rows } = await read(tab);
  const phases = nodes(rows);
  const drawn = phases.flatMap((p) => [p, ...p.kids.filter((k) => k.value > 0)]);
  for (const p of phases.filter((p) => p.path !== 'Release')) {
    const box = rects[drawn.indexOf(p)];
    const head = texts.find((t) => t.text === p.path);
    assert.ok(head && Math.abs(head.x - (box.x + 4)) <= 0.01 && Math.abs(head.y - (box.y + 12)) <= 0.01, `${p.path} heads its box`);
    for (const k of p.kids.filter((k) => k.value > 0)) assert.ok(rects[drawn.indexOf(k)].y >= box.y + 16 - 0.01, `${k.path} sits under the head`);
  }
  const widths = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot svg text')].map((t) => [t.textContent, t.getComputedTextLength()]));
  for (const [text, w] of widths) {
    const t = texts.find((x) => x.text === text);
    const box = rects.findLast((r) => t.x >= r.x - 0.01 && t.x <= r.x + r.width && t.y >= r.y && t.y <= r.y + r.height);
    assert.ok(t.x + w <= box.x + box.width + 0.5, `${text} (${w} px) fits its box`);
  }
  assert.ok(!texts.some((t) => t.text === 'Triage' || t.text === 'Notes'), 'empty tasks have no text');
  await tab.close();
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const { rows } = await read(tab);
  const [table, more] = await tables(tab);
  assert.equal(more, undefined, 'one table');
  assert.deepEqual([table.caption, table.head], ['Hours', ['Path', 'Hours']]);
  const want = nodes(rows).flatMap((p) => [[p.path, String(p.value)], ...p.kids.map((k) => [k.path, k.value === null ? 'No value' : String(k.value)])]);
  assert.deepEqual(table.body, want);
  await tab.close();
});

test('arrow keys move to siblings, the parent, and the first child', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { rects, rows, width } = await read(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Build, Hours: 112', query);
    assert.deepEqual(first.cursor && first.cursor.map((v, i) => (i === 0 && query ? width - v - first.cursor[2] : v)).map(Math.round), [rects[0].x, rects[0].y, rects[0].width, rects[0].height].map(Math.round), `${query}: the cursor outlines Build`);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Build / API, Hours: 48', query);
    assert.equal((await key(tab, forward)).live, 'Build / UI, Hours: 36', query);
    assert.equal((await key(tab, back)).live, 'Build / API, Hours: 48', query);
    assert.equal((await key(tab, back)).live, 'Build / API, Hours: 48', `${query}: the first sibling stays`);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Build, Hours: 112', query);
    assert.equal((await key(tab, forward)).live, 'Design, Hours: 42', query);
    assert.equal((await key(tab, 'End')).live, 'Release / Notes, Hours: No value', `${query}: a task without a value is a stop`);
    assert.equal((await key(tab, back)).live, 'Release / Deploy, Hours: 6', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Release / Deploy, Hours: 6', `${query}: a leaf stays`);
    assert.equal(nodes(rows).length, 4);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every rect and label', { skip }, async () => {
  const ltrTab = await open();
  const l = await read(ltrTab);
  await ltrTab.close();
  const rtlTab = await open('?dir=rtl');
  const r = await read(rtlTab);
  await rtlTab.close();
  assert.equal(r.rtl, true);
  assert.equal(r.rects.length, l.rects.length);
  r.rects.forEach((b, i) => assert.ok(Math.abs(b.raw - (r.width - l.rects[i].raw - l.rects[i].width)) <= 0.011 && b.y === l.rects[i].y && b.width === l.rects[i].width, `rect ${i} mirrored`));
  assert.equal(r.texts.length, l.texts.length);
  r.texts.forEach((t, i) => assert.ok(Math.abs(t.raw - (r.width - l.texts[i].raw)) <= 0.011 && t.y === l.texts[i].y && t.text === l.texts[i].text, `${t.text} mirrored`));
});

test('10,000 leaves draw and keep their table and name', { skip }, async () => {
  const tab = await open('?rows=10000');
  const state = await tab.evaluate(() => ({
    name: document.querySelector('.fs-plot svg').getAttribute('aria-label'),
    marks: document.querySelectorAll('.fs-plot svg rect:not(.fs-chart-cursor)').length + document.querySelectorAll('.fs-plot canvas').length,
  }));
  assert.match(state.name, /^Hours by phase and task\. Hours: 10000 leaves, total [\d,]+, largest Group \d+$/);
  assert.ok(state.marks > 0, 'drawn as svg rects or on a canvas');
  await tab.focus('.fs-plot svg');
  assert.match((await key(tab, 'End')).live, /^Group \d+ \/ Leaf \d+, Hours: \d+$/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a cycle of parents is refused and the plot stays', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const count = () => document.querySelectorAll('.fs-plot rect:not(.fs-chart-cursor)').length;
    const before = count();
    let error;
    try {
      window.plot.setDataset([...window.rows, { id: 'a', phase: 'b', name: 'A', hours: 1 }, { id: 'b', phase: 'a', name: 'B' }]);
    } catch (e) {
      error = e.message;
    }
    return { error, same: count() === before };
  });
  assert.deepEqual(state, { error: 'treemap treemap-1 node a has no top-level ancestor: its parents form a cycle', same: true });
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
