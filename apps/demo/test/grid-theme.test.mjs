// Grid theme tokens on grid-pivot.html, which exposes createGrid, and grid-output.html, which exposes gridScene.
// With no theme the grid takes the @flowact/ui-css default tokens and 32 px rows. Shared tokens on an ancestor plus a `fs-themechange`
// event re-colour it, change its font and popup corners, and re-lay rows at 32 px times `--fs-density`, while an
// explicit `rowHeight` keeps its height; PageDown still lands on a row drawn at the new height; gridScene takes the
// token colours. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 500])), name: 'GridThemeTest' })];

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

async function open(page, ready) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(ready);
  return { tab, context };
}

/** In the page: the computed colours, font, corner, and row height of the grid in `host`. */
const LOOK = () => {
  window.look = (host) => {
    const g = host.querySelector('.fs-grid');
    const css = (el, p) => getComputedStyle(el).getPropertyValue(p);
    const row = g.querySelector('.fs-grid-body [role=row]:not([hidden])');
    return {
      bg: css(g, 'background-color'),
      head: css(g.querySelector('.fs-grid-head'), 'background-color'),
      line: css(g.querySelector('.fs-grid-body .fs-grid-cell'), 'border-bottom-color'),
      font: css(g, 'font-family'),
      popRadius: css(host.querySelector('.fs-grid-pop'), 'border-top-left-radius'),
      numeric: css(g.querySelector('.fs-grid-body .fs-grid-cell[data-numeric]'), 'font-variant-numeric'),
      rh: row.getBoundingClientRect().height,
    };
  };
};

test('shared tokens and a theme change re-colour the grid and re-lay rows at the density height', { skip, timeout: 120_000 }, async () => {
  const { tab, context } = await open('grid-pivot.html', () => window.createGrid && window.store);
  try {
    await tab.evaluate(LOOK);
    await tab.evaluate(() => {
      document.getElementById('root').hidden = true;
      const wrap = document.createElement('div');
      wrap.id = 'wrap';
      document.body.append(wrap);
      const host = (id) => {
        const el = document.createElement('div');
        el.id = id;
        el.style.cssText = 'width:900px;height:300px';
        wrap.append(el);
        return el;
      };
      const columns = [...window.options.columns, { id: 'num', header: 'Num', type: 'number', value: (r) => String(r.id).length }];
      const base = { source: window.store, columns, label: 'Tasks' };
      window.free = window.createGrid(host('free'), base);
      window.fixed = window.createGrid(host('fixed'), { ...base, rowHeight: 40 });
    });
    const plain = await tab.evaluate(() => [window.look(document.getElementById('free')), window.look(document.getElementById('fixed'))]);
    assert.deepEqual(
      { bg: plain[0].bg, head: plain[0].head, line: plain[0].line, popRadius: plain[0].popRadius, numeric: plain[0].numeric, rh: plain[0].rh },
      { bg: 'rgb(253, 253, 253)', head: 'rgb(244, 244, 245)', line: 'rgb(217, 217, 217)', popRadius: '8px', numeric: 'normal', rh: 32 },
      'no theme: the @flowact/ui-css default tokens, the old literal for a token they leave out, and 32 px rows',
    );
    assert.equal(plain[1].rh, 40, 'rowHeight 40 without a theme');

    const themed = await tab.evaluate(() => {
      const wrap = document.getElementById('wrap');
      for (const [k, v] of Object.entries({ '--fs-bg': '#101820', '--fs-surface-1': '#202830', '--fs-border': '#405060', '--fs-primary': '#ff8800', '--fs-radius-popover': '9px', '--fs-font': 'GridThemeFont, monospace', '--fs-numeric': 'tabular-nums', '--fs-density': '0.8' })) wrap.style.setProperty(k, v);
      wrap.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
      return [window.look(document.getElementById('free')), window.look(document.getElementById('fixed'))];
    });
    assert.deepEqual(themed[0], { bg: 'rgb(16, 24, 32)', head: 'rgb(32, 40, 48)', line: 'rgb(64, 80, 96)', font: 'GridThemeFont, monospace', popRadius: '9px', numeric: 'tabular-nums', rh: 26 }, 'tokens and density 0.8 (round(32 x 0.8) = 26)');
    assert.equal(themed[1].rh, 40, 'an explicit rowHeight wins over density');
    assert.equal(themed[1].bg, 'rgb(16, 24, 32)', 'the explicit grid still takes the colours');

    const page = await tab.evaluate(() => {
      const g = document.querySelector('#free .fs-grid');
      g.querySelector('.fs-grid-body [role=gridcell]').focus();
      return g.querySelector('.fs-grid-body [role=gridcell]').closest('[role=row]').getAttribute('aria-rowindex');
    });
    await tab.keyboard.press('PageDown');
    const landed = await tab.evaluate(() => {
      const g = document.querySelector('#free .fs-grid');
      const cell = document.activeElement;
      const row = cell.closest('[role=row]');
      const box = cell.getBoundingClientRect();
      const view = g.getBoundingClientRect();
      const headBottom = g.querySelector('.fs-grid-head').getBoundingClientRect().bottom;
      return { index: Number(row.getAttribute('aria-rowindex')), top: parseFloat(row.style.top), height: box.height, inView: box.top >= headBottom - 0.5 && box.bottom <= view.bottom + 0.5 };
    });
    assert.ok(landed.index > Number(page), `PageDown moves down: ${page} -> ${landed.index}`);
    // Body row i sits at i x 26 px; one header row above the body.
    assert.equal(landed.top, (landed.index - 2) * 26, 'the focused row is laid out at the density height');
    assert.equal(landed.height, 26);
    assert.ok(landed.inView, 'the focused row is scrolled into view');
  } finally {
    await context.close();
  }
});

test('gridScene reads the shared tokens when the grid variables are unset', { skip, timeout: 120_000 }, async () => {
  const { tab, context } = await open('grid-output.html?rows=20&cols=3', () => window.grid && window.output);
  try {
    const fills = await tab.evaluate((bytes) => {
      const fonts = [window.output.readFont(new Uint8Array(bytes))];
      const scene = () => window.output.gridScene(window.grid, { fonts, rows: { from: 0, to: 3 } }).items[0].items;
      const before = scene();
      const root = document.getElementById('root');
      root.style.setProperty('--fs-bg', '#101820');
      root.style.setProperty('--fs-surface-1', '#202830');
      const after = scene();
      root.style.setProperty('--fs-grid-bg', '#000000');
      return { before: [before[0].fill, before[1].fill], after: [after[0].fill, after[1].fill], own: scene()[0].fill };
    }, FONT);
    assert.deepEqual(fills.before, ['#fdfdfd', '#f4f4f5'], 'no theme: the @flowact/ui-css default bg, the stylesheet default surface');
    assert.deepEqual(fills.after, ['#101820', '#202830'], 'the tokens');
    assert.equal(fills.own, '#000000', 'a set grid variable wins over the token');
  } finally {
    await context.close();
  }
});
