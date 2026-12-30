// Gantt RTL page (gantt-rtl.html): the gantt.html scenario in a dir="rtl" host. The grid pane sits on the
// right and time runs right to left. With the RTL timeline scrolled as far from its start as the LTR one, every drawn
// box (scale cells, grid lines, shading, today line, markers, bars, segments, rollups, group bars, baselines,
// deadlines, slack, load buckets, a custom layer) and every link route is the LTR one mirrored in the scale width,
// and a screenshot with text hidden is the LTR screenshot mirrored. Link routes leave and enter the bar ends their type
// names. Horizontal scroll, the virtualized window, zoom, focusBar, and the load panel follow the RTL scroll; the
// arrow keys between the grid and the bars and on the splitter go the way they point; axe finds no serious or critical
// violation; the 4x CPU wheel scroll has no long task. Bar drag and keyboard moves are in gantt-rtl-edit.test.mjs. Builds the demo into a
// temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const WIDTH = 1280;
const ROW = 32;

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

async function open(page, search = '') {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.done = () => context.close();
  return tab;
}
const pair = async (search = '') => [await open('gantt.html', search), await open('gantt-rtl.html', search)];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/**
 * Scrolls the LTR timeline to `top` and to 200 px before the earliest task start in the grid rows in view (`left` 0
 * stays at the start), and the RTL one as far from its start: CSSOM `scrollLeft` is negative there.
 */
async function scrollBoth(ltr, rtl, top, left) {
  if (left) {
    left = await ltr.evaluate(async (top) => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollTop = top;
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const ids = new Set(window.store.ids());
      const box = r.getBoundingClientRect();
      const starts = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
        .filter((e) => e.getBoundingClientRect().top > box.top + 100 && e.getBoundingClientRect().bottom < box.bottom)
        .map((e) => e.querySelector('.fs-grid-toggle')?.nextSibling?.textContent)
        .map((name) => [...ids].find((id) => window.store.get(id).name === name))
        .map((id) => window.store.get(id)?.start)
        .filter((t) => t !== undefined);
      return Math.max(0, Math.round(window.gantt.xOf(Math.min(...starts)) - 200));
    }, top);
  }
  for (const [tab, x] of [[ltr, left], [rtl, -left]]) {
    await tab.evaluate(([top, x]) => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollTop = top;
      r.scrollLeft = x;
    }, [top, x]);
    await frames(tab);
  }
  return left;
}

const BOXES = ['.fs-gantt-cell', '.fs-gantt-vline', '.fs-gantt-shade', '.fs-gantt-today', '.fs-gantt-marker', '.fs-gantt-baseline', '.fs-gantt-deadline', '.fs-gantt-bar', '.fs-gantt-segment', '.fs-gantt-rollup', '.fs-gantt-group[data-group]', '.fs-gantt-slack', '.fs-gantt-bucket', '.demo-layer-box'];

/** Every drawn box in timeline content px as its style places it, the link routes, and the scroll state. */
const drawn = (tab) =>
  tab.evaluate((selectors) => {
    const px = (v) => parseFloat(v) || 0;
    const root = document.querySelector('.fs-gantt');
    const right = document.querySelector('.fs-gantt-right');
    const boxes = selectors.flatMap((sel) =>
      [...document.querySelectorAll(sel)].map((e) => ({
        key: `${sel}|${e.dataset.id ?? e.dataset.group ?? e.dataset.resource ?? ''}|${e.dataset.start ?? ''}|${px(e.style.top)}|${sel === '.fs-gantt-cell' ? e.textContent : ''}`,
        left: px(e.style.left),
        width: px(e.style.width),
        height: px(e.style.height),
      })),
    );
    const svg = document.querySelector('.fs-gantt-links svg');
    const links = [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => ({
      id: p.dataset.id,
      points: p.getAttribute('d').slice(1).split('L').flatMap((pt) => pt.split(',').map(Number)).map((v, k) => v + (k % 2 ? px(svg.style.top) : px(svg.style.left))),
    }));
    return { w: px(root.style.getPropertyValue('--fs-gantt-w')), sl: right.scrollLeft, cw: right.clientWidth, boxes, links };
  }, BOXES);

/** CSS serializes lengths to six significant digits, so an x mirrored in scale width `w` is as close as `w` allows. */
const near = (a, b, w) => Math.abs(a - b) <= 0.02 + w * 1e-5;

/** Asserts that the RTL drawing is the LTR one mirrored over the LTR view; returns how many boxes and links matched. */
function assertMirrored(a, b, why) {
  assert.equal(b.w, a.w, `${why}: same scale width`);
  assert.equal(b.cw, a.cw, `${why}: same viewport width`);
  const [lo, hi] = [a.sl - 0.5, a.sl + a.cw + 0.5];
  const byKey = (boxes) => {
    const m = new Map();
    for (const x of boxes) if (x.left >= lo && x.left + x.width <= hi) m.set(x.key, [...(m.get(x.key) ?? []), x]);
    for (const list of m.values()) list.sort((p, q) => p.left - q.left);
    return m;
  };
  const want = byKey(a.boxes);
  const got = byKey(b.boxes.map((x) => ({ ...x, left: a.w - x.left - x.width })));
  assert.deepEqual([...got.keys()].sort(), [...want.keys()].sort(), `${why}: the same boxes in view`);
  for (const [k, list] of want) {
    const other = got.get(k);
    assert.equal(other.length, list.length, `${why}: ${k} count`);
    list.forEach((x, i) => assert.ok(near(other[i].left, x.left, a.w) && near(other[i].width, x.width, a.w) && other[i].height === x.height, `${why}: ${k} LTR x ${x.left} w ${x.width}, mirrored RTL x ${other[i].left} w ${other[i].width}`));
  }
  const inView = (l) => l.points.every((v, k) => k % 2 || (v >= lo && v <= hi));
  const wantLinks = new Map(a.links.filter(inView).map((l) => [l.id, l.points]));
  const gotLinks = new Map(b.links.map((l) => ({ ...l, points: l.points.map((v, k) => (k % 2 ? v : a.w - v)) })).filter(inView).map((l) => [l.id, l.points]));
  assert.deepEqual([...gotLinks.keys()].sort(), [...wantLinks.keys()].sort(), `${why}: the same links in view`);
  for (const [id, points] of wantLinks) gotLinks.get(id).forEach((v, k) => assert.ok(near(v, points[k], a.w), `${why}: link ${id} point ${k}: ${v} vs ${points[k]}`));
  return { boxes: [...want.values()].reduce((n, l) => n + l.length, 0), links: wantLinks.size };
}

for (const search of ['', '?markers', '?split', '?rollup', '?group', '?hide', '?resources=50', '?slack', '?layer', '?alternative', '?locale=fa-IR&calendarSystem=persian&hourCycle=h23'])
test(`every box and link route of the RTL page${search && ` (${search})`} is the LTR one mirrored, at the start and scrolled`, { skip }, async (t) => {
  const [ltr, rtl] = await pair(search);
  try {
    const kinds = new Set();
    for (const [top, scrolled] of [[0, 0], [12_000, 1], [150_000, 1]]) {
      const left = await scrollBoth(ltr, rtl, top, scrolled);
      for (const k of await rtl.evaluate((sels) => sels.filter((s) => document.querySelector(s)), BOXES)) kinds.add(k);
      const n = assertMirrored(await drawn(ltr), await drawn(rtl), `${search || 'default'} at ${top}, ${left}`);
      t.diagnostic(`${search || 'default'} at ${top}, ${left}: ${n.boxes} boxes, ${n.links} links`);
      assert.ok(n.boxes > 40, `${n.boxes} boxes compared`);
    }
    t.diagnostic(`drawn on the RTL page: ${[...kinds].join(' ')}`);
    if (search === '?markers') assert.ok(kinds.has('.fs-gantt-marker'), 'markers drawn');
    if (search === '?resources=50') assert.ok(kinds.has('.fs-gantt-bucket'), 'load buckets drawn');
    if (search === '?split') assert.ok(kinds.has('.fs-gantt-segment'), 'segments drawn');
    if (search === '?layer') assert.ok(kinds.has('.demo-layer-box'), 'layer boxes drawn');
  } finally {
    await ltr.done();
    await rtl.done();
  }
});

test('a marker that starts before the RTL view keeps its label at the marker start, and the today line sits at today', { skip }, async () => {
  const [ltr, rtl] = await pair('?markers');
  try {
    // The scale starts before the first marker; at the start both pages show it and the today line.
    const at = (tab) =>
      tab.evaluate(() => {
        const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
        const box = (sel) => {
          const b = document.querySelector(sel).getBoundingClientRect();
          return { left: b.left - pane.left, right: b.right - pane.left, width: b.width };
        };
        return { pane: pane.width, today: box('.fs-gantt-today'), kickoff: box('.fs-gantt-marker'), label: box('.fs-gantt-marker .fs-gantt-marker-label') };
      });
    const [a, b] = [await at(ltr), await at(rtl)];
    for (const k of ['today', 'kickoff', 'label']) {
      assert.ok(Math.abs(b[k].left - (b.pane - a[k].right)) < 0.6 && Math.abs(b[k].width - a[k].width) < 0.6, `${k}: LTR ${JSON.stringify(a[k])}, RTL ${JSON.stringify(b[k])}`);
    }
    assert.ok(b.label.right <= b.kickoff.left + 0.6, 'the RTL label sits on the later (left) side of its line');
  } finally {
    await ltr.done();
    await rtl.done();
  }
});

test('a range marker narrower than its borders is the LTR one mirrored, in RTL', { skip }, async () => {
  const [ltr, rtl] = await pair();
  try {
    const at = (tab) =>
      tab.evaluate(async () => {
        const t = window.store.get('t4').start;
        window.gantt.setMarkers([{ at: t, end: t + 60 }]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
        const b = document.querySelector('.fs-gantt-marker[data-range]').getBoundingClientRect();
        return { pane: pane.width, left: b.left - pane.left, right: b.right - pane.left, width: b.width };
      });
    const [a, b] = [await at(ltr), await at(rtl)];
    const span = await ltr.evaluate(() => window.gantt.xOf(window.store.get('t4').start + 60) - window.gantt.xOf(window.store.get('t4').start));
    assert.ok(span < 3, `the range is ${span} px, under its 2 px start and 1 px end lines`);
    assert.ok(Math.abs(b.left - (b.pane - a.right)) < 0.1 && Math.abs(b.width - a.width) < 0.1, `LTR ${JSON.stringify(a)}, RTL ${JSON.stringify(b)}`);
  } finally {
    await ltr.done();
    await rtl.done();
  }
});

test('link routes leave and enter the bar ends their type names, in RTL', { skip }, async (t) => {
  const rtl = await open('gantt-rtl.html');
  try {
    let checked = 0;
    for (const [top, left] of [[0, 0], [12_000, -3000], [150_000, -9000]]) {
      await rtl.evaluate(([top, left]) => {
        const r = document.querySelector('.fs-gantt-right');
        r.scrollTop = top;
        r.scrollLeft = left;
      }, [top, left]);
      await frames(rtl);
      const bad = await rtl.evaluate(() => {
        const px = (v) => parseFloat(v);
        const svg = document.querySelector('.fs-gantt-links svg');
        const bar = (id) => document.querySelector(`.fs-gantt-bar[data-id="${CSS.escape(id)}"][data-kind=task]:not([data-single]):not([data-split])`);
        const out = { checked: 0, bad: [] };
        for (const p of document.querySelectorAll('.fs-gantt-links path[data-id]')) {
          const [target, i] = p.dataset.id.split(':');
          const pred = window.store.get(target).preds[Number(i)];
          const [s, e] = [bar(String(pred.source)), bar(target)];
          if (!s || !e || px(s.style.width) <= 2 || px(e.style.width) <= 2) continue;
          const type = pred.type ?? 'FS';
          // In RTL a bar's start is its right edge and its end its left edge.
          const edge = (b, side) => (side === 'S' ? px(b.style.left) + px(b.style.width) : px(b.style.left));
          const mid = (b) => px(b.style.top) + px(b.style.height) / 2;
          const pts = p.getAttribute('d').slice(1).split('L').map((pt) => pt.split(',').map(Number)).map(([x, y]) => [x + px(svg.style.left), y + px(svg.style.top)]);
          const [first, last] = [pts[0], pts.at(-1)];
          // Style lengths keep six significant digits.
          const tol = 0.02 + px(document.querySelector('.fs-gantt').style.getPropertyValue('--fs-gantt-w')) * 1e-5;
          const ok = Math.abs(first[0] - edge(s, type[0])) < tol && Math.abs(last[0] - edge(e, type[1])) < tol && Math.abs(first[1] - mid(s)) < 0.6 && Math.abs(last[1] - mid(e)) < 0.6;
          out.checked++;
          if (!ok) out.bad.push(`${p.dataset.id} ${type}: ${JSON.stringify([first, last])} vs ${edge(s, type[0])}, ${edge(e, type[1])}`);
        }
        return out;
      });
      assert.deepEqual(bad.bad, [], `links at ${top}, ${left}`);
      checked += bad.checked;
    }
    t.diagnostic(`${checked} link ends checked`);
    assert.ok(checked > 30, `${checked} links checked`);
  } finally {
    await rtl.done();
  }
});

// Chrome lays out a mirrored layout to the same device pixels, so the remaining differences are anti-aliasing.
for (const search of ['', '?markers', '?split', '?resources=50'])
test(`the RTL screenshot${search && ` (${search})`} with text hidden is the LTR one mirrored, at the start and scrolled`, { skip }, async (t) => {
  const [ltr, rtl] = await pair(search);
  try {
    const hide = '*,*::placeholder{color:transparent!important}select{appearance:none}';
    await ltr.addStyleTag({ content: hide });
    await rtl.addStyleTag({ content: hide });
    for (const [top, scrolled] of [[0, 0], [12_000, 1]]) {
      const left = await scrollBoth(ltr, rtl, top, scrolled);
      const shot = async (tab) => (await tab.locator('.fs-gantt').screenshot()).toString('base64');
      const [l, r] = [await shot(ltr), await shot(rtl)];
      const diff = await rtl.evaluate(async ([l, r]) => {
        const load = async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const [li, ri] = [await load(l), await load(r)];
        const pixels = (img, mirror) => {
          const c = new OffscreenCanvas(img.width, img.height);
          const x = c.getContext('2d');
          if (mirror) x.setTransform(-1, 0, 0, 1, img.width, 0);
          x.drawImage(img, 0, 0);
          return x.getImageData(0, 0, img.width, img.height).data;
        };
        const p = pixels(li, true);
        const q = pixels(ri, false);
        let off = 0;
        for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 48) off++;
        return off / (p.length / 4);
      }, [l, r]);
      t.diagnostic(`${search || 'default'} at ${top}, ${left}: ${(diff * 100).toFixed(3)}% of pixels differ from the mirrored LTR screenshot`);
      assert.ok(diff < 0.002, `${(diff * 100).toFixed(3)}% of pixels differ at ${top}, ${left}`);
    }
  } finally {
    await ltr.done();
    await rtl.done();
  }
});

/** The pane and the bar of task `id` in viewport px. */
const rects = (tab, id) =>
  tab.evaluate((id) => {
    const r = document.querySelector('.fs-gantt-right');
    const p = r.getBoundingClientRect();
    const b = document.querySelector(`.fs-gantt-bar[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    return { pane: { left: p.left + r.clientLeft, right: p.left + r.clientLeft + r.clientWidth, top: p.top, bottom: p.bottom }, bar: b && { left: b.left, right: b.right, top: b.top, bottom: b.bottom } };
  }, id);

/** In the page: the boxes of the bottom scale row's cells, which start at the scale start. */
const bottomCellsSource = `window.bottomCells = () => {
  const cells = [...document.querySelectorAll('.fs-gantt-cell')];
  const top = Math.max(...cells.map((c) => parseFloat(c.style.top)));
  return cells.filter((c) => parseFloat(c.style.top) === top).map((c) => c.getBoundingClientRect());
};`;

test('RTL scroll: the timeline opens at its start on the right; the far end, wheel, zoom, focusBar, and the load panel follow the scroll', { skip }, async () => {
  const tab = await open('gantt-rtl.html', '?resources=50');
  try {
    await tab.addScriptTag({ content: bottomCellsSource });
    const start = await tab.evaluate(() => {
      const r = document.querySelector('.fs-gantt-right');
      const p = r.getBoundingClientRect();
      const cells = bottomCells();
      return { sl: r.scrollLeft, paneRight: p.right, rightmost: Math.max(...cells.map((c) => c.right)), gridLeft: document.querySelector('.fs-gantt-left').getBoundingClientRect().left };
    });
    assert.equal(start.sl, 0, 'opens at the inline start');
    assert.ok(Math.abs(start.rightmost - start.paneRight) < 1, `the scale starts at the pane's right edge: ${start.rightmost} vs ${start.paneRight}`);
    assert.ok(start.gridLeft > start.paneRight, 'the grid pane is right of the timeline');

    // The far end: the scale's last cell reaches the pane's left edge and bars there are drawn beside their rows.
    const end = await tab.evaluate(async () => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollLeft = -(r.scrollWidth - r.clientWidth);
      r.scrollTop = r.scrollHeight;
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const p = r.getBoundingClientRect();
      const cells = bottomCells();
      const bars = [...document.querySelectorAll('.fs-gantt-bar')].filter((b) => {
        const x = b.getBoundingClientRect();
        return x.right > p.left + r.clientLeft && x.left < p.right && x.bottom > p.top && x.top < p.bottom;
      });
      return { leftmost: Math.min(...cells.map((c) => c.left)), paneLeft: p.left + r.clientLeft, bars: bars.length };
    });
    assert.ok(Math.abs(end.leftmost - end.paneLeft) < 1, `the scale ends at the pane's left edge: ${end.leftmost} vs ${end.paneLeft}`);
    assert.ok(end.bars > 0, 'bars drawn at the far end');

    // A sideways wheel scrolls toward later times on the left; the load panel keeps the same scroll.
    await tab.evaluate(() => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollTop = 0;
      r.scrollLeft = 0;
    });
    await frames(tab);
    await tab.mouse.move(400, 300);
    for (let i = 0; i < 5; i++) await tab.mouse.wheel(-400, 0);
    await frames(tab);
    const wheel = await tab.evaluate(() => [document.querySelector('.fs-gantt-right').scrollLeft, document.querySelector('.fs-gantt-load').scrollLeft]);
    assert.ok(wheel[0] <= -1500, `wheeled left ${wheel[0]}`);
    assert.equal(wheel[1], wheel[0], 'the load panel follows');
    const buckets = await tab.evaluate(() => {
      const p = document.querySelector('.fs-gantt-load').getBoundingClientRect();
      return [...document.querySelectorAll('.fs-gantt-bucket')].filter((b) => {
        const x = b.getBoundingClientRect();
        return x.right > p.left && x.left < p.right;
      }).length;
    });
    assert.ok(buckets > 0, 'load buckets in view after the scroll');

    // focusBar scrolls a task far from the view in with its start two rows' height inside the pane's right edge, as LTR does on the left.
    const far = await tab.evaluate(() => {
      const ids = window.store.ids().filter((id) => window.store.get(id).kind === 'task');
      return ids[ids.length >> 1];
    });
    assert.ok(await tab.evaluate((id) => window.gantt.focusBar(id), far));
    await frames(tab);
    const f = await rects(tab, far);
    assert.ok(f.bar.left >= f.pane.left && f.bar.right <= f.pane.right && f.bar.top >= f.pane.top && f.bar.bottom <= f.pane.bottom, `focused bar in view: ${JSON.stringify(f)}`);
    assert.ok(Math.abs(f.pane.right - f.bar.right - 2 * ROW) < 1, `start ${f.pane.right - f.bar.right} px inside the right edge`);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), far);
    // Zoom keeps the start edge (the right edge in RTL) of the focused bar under the pointer, in and back out.
    for (const step of ['zoomIn', 'zoomOut']) {
      const before = await rects(tab, far);
      await tab.evaluate(([step, x]) => window.gantt[step](x), [step, before.bar.right]);
      await frames(tab);
      const zoomed = await rects(tab, far);
      assert.ok(Math.abs(zoomed.bar.right - before.bar.right) < 1, `${step} kept the bar start: ${before.bar.right} -> ${zoomed.bar.right}`);
    }
  } finally {
    await tab.done();
  }
});

test('RTL keys between the panes and on the splitter go the way they point', { skip }, async () => {
  const tab = await open('gantt-rtl.html');
  try {
    const nameCell = tab.locator('.fs-grid-body [role=row]:not([hidden]) [role=gridcell]').first();
    await nameCell.click();
    await tab.keyboard.press('End');
    const last = await tab.evaluate(() => [document.activeElement.getAttribute('aria-colindex'), document.querySelector('.fs-grid').getAttribute('aria-colcount')]);
    assert.equal(last[0], last[1], 'End reaches the last column');
    const row = await tab.evaluate(() => document.activeElement.closest('[role=row]').getAttribute('aria-rowindex'));
    // The timeline is left of the grid, so ArrowLeft past the last column goes into the row's bar.
    await tab.keyboard.press('ArrowLeft');
    const bar = await tab.evaluate(() => document.activeElement.classList.contains('fs-gantt-bar') && document.activeElement.dataset.id);
    assert.ok(bar, 'ArrowLeft from the last column focuses the bar');
    await tab.keyboard.press('ArrowRight');
    const back = await tab.evaluate(() => [document.activeElement.getAttribute('aria-colindex'), document.activeElement.closest('[role=row]')?.getAttribute('aria-rowindex')]);
    assert.deepEqual(back, [last[1], row], 'ArrowRight from the bar returns to the last column of its row');

    const split = tab.locator('.fs-gantt-split');
    const width = () => tab.evaluate(() => Number(document.querySelector('.fs-gantt-split').getAttribute('aria-valuenow')));
    const w0 = await width();
    await split.focus();
    await tab.keyboard.press('ArrowLeft');
    assert.ok((await width()) > w0, 'ArrowLeft moves the splitter left and widens the grid on the right');
    await tab.keyboard.press('ArrowRight');
    assert.equal(await width(), w0);
    const box = await split.boundingBox();
    await tab.mouse.move(box.x + box.width / 2, box.y + 200);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width / 2 - 100, box.y + 200, { steps: 4 });
    await tab.mouse.up();
    assert.ok(Math.abs((await width()) - (w0 + 100)) <= 1, 'dragging the splitter 100 px left widens the grid by 100 px');
  } finally {
    await tab.done();
  }
});

for (const search of ['', '?markers', '?resources=50'])
test(`axe finds no serious or critical violation on the RTL page${search && ` (${search})`}, with a bar focused`, { skip }, async () => {
  const tab = await open('gantt-rtl.html', search);
  try {
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const audit = async (why) => {
      const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
      assert.deepEqual(v, [], why);
    };
    await audit('initial');
    await tab.evaluate(() => window.gantt.focusBar('t13'));
    await audit('bar focused');
  } finally {
    await tab.done();
  }
});

test('4x CPU wheel scroll on both axes over the RTL timeline has no long task and no slow page frame', { skip }, async (t) => {
  await timingGate(t, 'gantt rtl 4x CPU scroll', async () => {
    const tab = await open('gantt-rtl.html');
    try {
      await (await tab.context().newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 380, 400);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      const down = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop);
      assert.ok(down >= 15_000, `scrolled ${down}`);
      let left = 0;
      for (let i = 0; i < 20; i++) {
        await tab.mouse.wheel(i < 10 ? -400 : 400, 0);
        await tab.waitForTimeout(16);
        if (i === 9) left = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollLeft);
      }
      // The grid pane, on the right, scrolls the same rows.
      await tab.mouse.move(1080, 400);
      for (let i = 0; i < 30; i++) {
        await tab.mouse.wheel(0, -400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const [top, gridTop] = await tab.evaluate(() => [document.querySelector('.fs-gantt-right').scrollTop, document.querySelector('.fs-grid').scrollTop]);
      t.diagnostic(`gantt rtl 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, ended ${top}px down, ${left}px across`);
      assert.ok(Math.abs(top - gridTop) < 1 && top <= down - 11_000, `grid wheel scrolled both panes: ${top}, ${gridTop}`);
      assert.ok(left <= -2000, `scrolled across ${left}`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
    } finally {
      await tab.done();
    }
  });
});

test('a pane that changes width keeps its start edge, where the reader is', { skip }, async () => {
  const tab = await open('gantt-rtl.html');
  const left = () =>
    tab.evaluate(async () => {
      for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
      return document.querySelector('.fs-gantt-right').scrollLeft;
    });
  const { width, height } = tab.viewportSize();
  for (const at of [0, -300]) {
    await tab.evaluate((x) => void (document.querySelector('.fs-gantt-right').scrollLeft = x), at);
    assert.equal(await left(), at);
    await tab.setViewportSize({ width: width - 200, height });
    assert.equal(await left(), at, `narrower, from ${at}`);
    await tab.setViewportSize({ width, height });
    assert.equal(await left(), at, `wider again, from ${at}`);
  }
  await tab.close();
});
