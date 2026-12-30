// Framework parity under a preset. The wrappers have no theme component or prop:
// the preset sits on the page root and reaches each component by CSS inheritance alone. For Grid, Gantt,
// Scheduler, and Kanban, the vanilla page and the React, Vue, Angular, and Svelte pages are opened with the same
// `?theme=dense&mode=dark` (theme-query.ts). `dense` with dark mode moves colors, density (row and card heights), the
// `crisp` interface style, radius, font, and numerals at once, so a wrapper that dropped any of them would differ.
// Each wrapper page must give what the vanilla page gives:
// (1) every token on the page root resolves to the same value on the component root;
// (2) the component's parts (root, header, row, cell, bar, event, card, button) have the same computed colors, border,
// corner, font, and size.
// Colors, fonts, and corners are compared as computed strings, exactly: the same tokens give the same strings. Sizes
// are compared within 0.5 px: the vanilla page has a header above the component, so the component box (and with it
// flex and percentage widths) differs by page, and sub-pixel rounding of those boxes stays under half a pixel. A token
// or density that did not arrive moves a size by a whole pixel or more (a dense row is 26 px, a default one 32 px), so
// the root's own width and height, which follow the page, are left out. Whole-page pictures are `pnpm check:shots`'s.
// Builds the demo into a temp dir. Runs in Chrome, Firefox, and WebKit.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const QUERY = '?theme=dense&mode=dark';
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const TOLERANCE = 0.5;

/** Per component: its root, then the parts compared. The first match of each selector is read. */
const PARTS = {
  grid: ['.fs-grid', '.fs-grid-head', '.fs-grid-head .fs-grid-cell', '.fs-grid-body [role=row]', '.fs-grid-body .fs-grid-cell', '.fs-grid-head .fs-btn', '.fs-grid-head .fs-field'],
  gantt: ['.fs-gantt', '.fs-gantt-scale', '.fs-gantt-cell', '.fs-grid-body [role=row]', '.fs-gantt-bar', '.fs-gantt-progress', '.fs-gantt-deadline'],
  scheduler: ['.fs-sched', '.fs-sched-bar', '.fs-sched-bar .fs-btn', '.fs-seg-item', '.fs-sched-dayhead', '.fs-sched-hour', '.fs-sched-ev'],
  kanban: ['.fs-kb', '.fs-kb-colhead', '.fs-kb-lanehead', '.fs-kb-cell', '.fs-kb-card', '.fs-badge', '.fs-kb-toggle'],
};
const STYLE = ['color', 'background-color', 'border-top-color', 'border-top-width', 'border-top-left-radius', 'font-family', 'font-size', 'font-weight', 'font-variant-numeric'];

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

/** The page's root tokens as its component root resolves them, and the look of each part. */
async function read(component, page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}${QUERY}`);
    await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const out = await tab.evaluate(([parts, style]) => {
      const root = document.querySelector(parts[0]);
      const css = getComputedStyle(root);
      const names = [...document.documentElement.style].filter((n) => n.startsWith('--'));
      const tokens = Object.fromEntries(names.map((n) => [n, css.getPropertyValue(n).trim()]));
      const look = Object.fromEntries(
        parts.map((sel, i) => {
          const el = document.querySelector(sel);
          if (!el) return [sel, null];
          const s = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          return [sel, { ...Object.fromEntries(style.map((p) => [p, s.getPropertyValue(p)])), ...(i > 0 && { width: box.width, height: box.height }) }];
        }),
      );
      return { tokens, look };
    }, [PARTS[component], STYLE]);
    assert.deepEqual(errors, [], `${page}: no page errors`);
    return out;
  } finally {
    await tab.close();
  }
}

/** `look` with each size replaced by the reference's when within TOLERANCE, so deepEqual reports only real gaps. */
function snap(look, ref) {
  return Object.fromEntries(
    Object.entries(look).map(([sel, v]) => {
      if (!v || !ref[sel]) return [sel, v];
      const near = (k) => (typeof v[k] === 'number' && Math.abs(v[k] - ref[sel][k]) <= TOLERANCE ? ref[sel][k] : v[k]);
      return [sel, { ...v, ...(v.width !== undefined && { width: near('width'), height: near('height') }) }];
    }),
  );
}

describe('a preset reaches every wrapper as it reaches the vanilla page', { skip }, () => {
  for (const component of Object.keys(PARTS)) {
    test(component, { timeout: 180_000 }, async () => {
      const vanilla = await read(component, `${component}.html`);
      assert.ok(Object.keys(vanilla.tokens).length > 100, `${component}.html: the preset is on the page root`);
      assert.equal(vanilla.tokens['--fs-density'], '0.8', 'the dense preset applied');
      for (const [sel, v] of Object.entries(vanilla.look)) assert.ok(v, `${component}.html draws ${sel}`);
      for (const fw of WRAPPERS) {
        const page = `${component}-${fw}.html`;
        const got = await read(component, page);
        assert.deepEqual(got.tokens, vanilla.tokens, `${page}: tokens resolved on the component root`);
        assert.deepEqual(snap(got.look, vanilla.look), vanilla.look, `${page}: parts look as on ${component}.html`);
      }
    });
  }
});
