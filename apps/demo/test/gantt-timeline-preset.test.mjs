// Gantt and Timeline view details that must hold under every preset: at 1280 px no Gantt grid
// header is cut with an ellipsis; a Timeline view item, band, and undated entry shows its own color as a bar, ring, dot,
// or tonal fill over a fill of the same hue; no Timeline view link runs behind a box where its x span leaves a column free of boxes over
// the rows it crosses; and without a theme the toolbar wraps between groups, never inside one, its title on one line.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PRESETS = [
  ['none', ''],
  ['soft', 'theme=soft'],
  ['terminal', 'theme=terminal&mode=dark'],
  ['touch', 'theme=touch&density=spacious'],
  ['high-contrast', 'theme=high-contrast'],
];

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

async function open(page, query, ready) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${query ? `${page.includes('?') ? '&' : '?'}${query}` : ''}`);
  await tab.waitForSelector(ready);
  if (query) await tab.waitForFunction(() => document.documentElement.hasAttribute('data-fs-mode'));
  await tab.evaluate(() => document.fonts.ready);
  tab.done = async () => {
    assert.deepEqual(errors, []);
    await tab.close();
  };
  return tab;
}

for (const [name, query] of PRESETS.slice(0, 4)) {
  test(`${name}: no Gantt grid header is cut at 1280 px on the README Gantt pages`, { skip }, async () => {
    for (const page of ['gantt.html?tasks=40&resources=4', 'gantt.html?tasks=40&group&split&rollup&wbs', 'gantt.html?tasks=40&alternative', 'gantt-rtl.html?tasks=40&resources=4']) {
      const tab = await open(page, query, '.fs-gantt-bar');
      const cut = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt .fs-grid-label')].filter((l) => l.scrollWidth > l.clientWidth).map((l) => `${l.textContent} ${l.clientWidth}/${l.scrollWidth}`));
      assert.deepEqual(cut, [], `${page}: headers cut`);
      await tab.done();
    }
  });
}

for (const [name, query] of PRESETS) {
  test(`${name}: Timeline view items, bands, and undated entries carry their own color as a bar, ring, dot, or tonal fill, in the fill's hue`, { skip }, async () => {
    const tab = await open('timeline-view.html', query, '.fs-tl-item');
    const got = await tab.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = (c) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      };
      const hsl = ([r, g, b]) => {
        const [mx, mn] = [Math.max(r, g, b), Math.min(r, g, b)];
        const d = mx - mn;
        const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return { h: h * 60, l: (mx + mn) / 510, s: d / 255 };
      };
      const sel = ['.fs-tl-item:not([data-shape=milestone]):not([data-shape=point])', '.fs-tl-band', '.fs-tl-ud'];
      return sel.map((s) => {
        const e = document.querySelector(s);
        const cs = getComputedStyle(e);
        const px = (v) => parseFloat(cs.getPropertyValue(v)) || 0;
        // Tonal draws no bar, ring, or dot: its color is a fill of at least a fifth.
        const shown = px('--_bar') > 0 || px('--fs-event-outline') > 0 || getComputedStyle(e, '::before').display !== 'none' || px('--fs-event-mix') >= 20;
        return { s, shown, fill: hsl(rgb(cs.backgroundColor)), own: hsl(rgb(cs.getPropertyValue('--_c').trim())) };
      });
    });
    for (const { s, shown, fill, own } of got) {
      assert.ok(shown, `${s}: its color shows as a leading bar, a ring, a dot, or a tonal fill`);
      const dh = Math.abs(((fill.h - own.h + 540) % 360) - 180);
      assert.ok(fill.s < 0.1 || dh <= 20, `${s}: fill hue ${Math.round(fill.h)} is its color's hue ${Math.round(own.h)}`);
    }
    await tab.done();
  });
}

/** Vertical link runs that pass through a box from top to bottom, and those of them with a free column in the link's span. */
async function runsThroughBoxes(tab) {
  const got = await tab.evaluate(() => {
    const boxes = [...document.querySelectorAll('.fs-tl-item, .fs-tl-more')].map((e) => e.getBoundingClientRect()).map((b) => [b.left, b.top, b.right, b.bottom]);
    const lines = [...document.querySelectorAll('.fs-tl-links path[data-link]')].map((p) => {
      const m = p.getScreenCTM();
      const n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      const pts = [];
      for (let k = 0; k < n.length; k += 2) pts.push(new DOMPoint(n[k], n[k + 1]).matrixTransform(m));
      return { id: p.dataset.link, pts: pts.map((q) => [q.x, q.y]) };
    });
    return { boxes, lines };
  });
  const PAD = 3;
  const bad = [];
  let through = 0;
  for (const { id, pts } of got.lines) {
    // The link's own x span: from its stub run to its target approach (the anchors are box edges).
    const inner = pts.slice(1, -1).map(([x]) => x);
    const [l, r] = [Math.min(...inner), Math.max(...inner)];
    for (let k = 0; k + 1 < pts.length; k++) {
      const [[x, y0], [x1, y1]] = [pts[k], pts[k + 1]];
      if (Math.abs(x - x1) > 0.5) continue;
      const [lo, hi] = [Math.min(y0, y1), Math.max(y0, y1)];
      // A box the run passes through from top to bottom, not one beside an anchor that it only reaches into.
      if (!got.boxes.some(([bl, bt, br, bb]) => x > bl + 0.5 && x < br - 0.5 && lo <= bt + 0.5 && hi >= bb - 0.5)) continue;
      through++;
      const near = got.boxes.filter(([, bt, , bb]) => bt < hi - 0.5 && bb > lo + 0.5);
      for (let c = Math.ceil(l); c <= r; c++) {
        if (near.every(([bl, , br]) => c <= bl - PAD || c >= br + PAD)) {
          bad.push(`${id}: run at x ${x.toFixed(1)} over y ${lo.toFixed(1)}..${hi.toFixed(1)} has a free column at ${c}`);
          break;
        }
      }
    }
  }
  return { lines: got.lines.length, through, bad };
}

for (const [name, query] of [PRESETS[0], PRESETS[1], PRESETS[3]]) {
  test(`${name}: no Timeline view link runs through a box where its x span has a column free of the boxes it crosses`, { skip }, async () => {
    const tab = await open('timeline-view.html', query, '.fs-tl-links path[data-link]');
    const month = await runsThroughBoxes(tab);
    assert.ok(month.lines > 3, `${month.lines} lines`);
    assert.deepEqual(month.bad, [], `demo month: ${month.through} runs pass through a box with no free column in their span`);
    await tab.done();

    // a ends where x starts, so the run off a's end stub would pass down through x on its way to b.
    const seeded = await open('timeline-view.html?tasks=0&people=4', query, '.fs-tl-lane');
    const task = (id, start, end, who, preds) => ({ id, title: `Task ${id}`, start, end, who: [{ resource: who }], ...(preds && { preds: preds.map((source) => ({ source })) }) });
    await seeded.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [
      task('a', '2026-03-02', '2026-03-03', 'p0'),
      task('x', '2026-03-04', '2026-03-07', 'p1'),
      task('y', '2026-03-03', '2026-03-05', 'p2'),
      task('b', '2026-03-12', '2026-03-13', 'p3', ['a']),
    ]);
    await seeded.waitForSelector('.fs-tl-links path[data-link]');
    assert.deepEqual(await runsThroughBoxes(seeded), { lines: 1, through: 0, bad: [] }, 'the run moves to the free column after x and y');
    await seeded.done();
  });
}

test('without a theme a narrow Timeline view toolbar wraps between groups only, its buttons and title on one line', { skip }, async () => {
  const tab = await open('timeline-view.html', '', '.fs-tl-item');
  for (const width of [640, 480, 360]) {
    const got = await tab.evaluate((w) => {
      document.querySelector('.fs-tl').style.width = `${w}px`;
      const bar = document.querySelector('.fs-tl-bar');
      // One line: the text's line boxes share one top (a control of fixed height does not grow when its text wraps).
      const line = (e) => {
        const tops = new Set();
        for (const n of e.childNodes) {
          if (n.nodeType !== 3 || !n.textContent.trim()) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          for (const b of r.getClientRects()) tops.add(Math.round(b.top));
        }
        return tops.size <= 1;
      };
      const group = bar.querySelector('[role=radiogroup]');
      return {
        tops: new Set([...group.children].map((b) => Math.round(b.getBoundingClientRect().top))).size,
        wrapped: [...bar.querySelectorAll('button')].filter((b) => !line(b)).map((b) => b.textContent),
        title: line(bar.querySelector('h2')),
        over: bar.scrollWidth > bar.clientWidth,
      };
    }, width);
    assert.equal(got.tops, 1, `${width}px: the preset group stays on one row`);
    assert.deepEqual(got.wrapped, [], `${width}px: buttons with wrapped text`);
    assert.ok(got.title, `${width}px: the title is one line`);
    assert.equal(got.over, false, `${width}px: nothing overflows the toolbar`);
  }
  await tab.done();
});
