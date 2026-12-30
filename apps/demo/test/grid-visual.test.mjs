// Rendered text the Grid must not clip, measured in the browser at default column widths: summary values under their
// column alignment, group labels, filter labels and placeholders, and one time precision per column.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

async function open(path, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${path}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
  return tab;
}

test('summary values show in full at their column alignment, and group labels carry their full text', { skip }, async () => {
  const tab = await open('grid.html?aggregate');
  const cells = await tab.evaluate(() => {
    const labels = new Map([...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.textContent.replace('⋮', '')]));
    return [...document.querySelectorAll('.fs-grid-foot [role=gridcell]')].filter((c) => /^\w+ \S+$/.test(c.textContent)).map((c) => {
      const text = c.textContent;
      const value = text.split(' ')[1];
      // Glyph boxes of the value, wherever its text nodes are: overflowing glyphs keep their boxes past the cell edge.
      const at = text.lastIndexOf(value);
      const range = document.createRange();
      const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      for (let n, i = 0; (n = walk.nextNode()); i += n.data.length) {
        if (at >= i && at < i + n.data.length) range.setStart(n, at - i);
        if (at + value.length <= i + n.data.length) { range.setEnd(n, at + value.length - i); break; }
      }
      const v = range.getBoundingClientRect();
      const box = c.getBoundingClientRect();
      const cs = getComputedStyle(c);
      // Any element between the value and the cell that is narrower than the value cuts it, by a fraction of a pixel too.
      const cut = [];
      for (let e = range.startContainer.parentElement; e !== c; e = e.parentElement) {
        const r = e.getBoundingClientRect();
        if (v.left < r.left - 0.01 || v.right > r.right + 0.01) cut.push(`${e.className || e.tagName} ${r.width.toFixed(2)}px < ${v.width.toFixed(2)}px`);
      }
      return {
        col: labels.get(c.getAttribute('aria-colindex')),
        text,
        title: c.title,
        align: c.style.textAlign || 'start',
        cut,
        left: v.left - box.left - parseFloat(cs.paddingLeft),
        right: box.right - parseFloat(cs.paddingRight) - v.right,
      };
    });
  });
  assert.deepEqual(cells.map((c) => c.col), ['Region', 'Estimate h', 'Spent h'], 'aggregate cells in view');
  for (const c of cells) {
    assert.ok(c.left > -0.01 && c.right > -0.01, `${c.col} "${c.text}" value inside the cell: ${c.left}px from the start, ${c.right}px from the end`);
    assert.deepEqual(c.cut, [], `${c.col} "${c.text}" value not cut`);
    if (c.align === 'end') assert.ok(c.right < 1, `${c.col} "${c.text}" value at the end edge, ${c.right}px from it`);
  }
  for (const c of cells) assert.equal(c.title, c.text, `${c.col} summary title is the full text`);
  await tab.done();

  const narrow = await open('grid.html?aggregate', 640);
  const groups = await narrow.evaluate(() => [...document.querySelectorAll('.fs-grid-body .fs-grid-group')].map((g) => ({ text: g.lastChild.textContent, title: g.title, clipped: g.lastChild.scrollWidth > g.lastChild.clientWidth })));
  assert.ok(groups.some((g) => g.clipped), 'a group label is wider than a 640px grid');
  for (const g of groups) assert.equal(g.title, g.text, 'group title is the full label');
  await narrow.done();
});

test('filter editors show their label and placeholder in full at default column widths', { skip }, async () => {
  const tab = await open('grid.html');
  const clipped = await tab.evaluate(() => {
    const out = [];
    const ctx = document.createElement('canvas').getContext('2d');
    for (const e of document.querySelectorAll('.fs-grid-fedit')) {
      const name = e.getAttribute('aria-label');
      if (e.tagName === 'BUTTON') {
        if (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight) out.push(`${name}: ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
        continue;
      }
      if (!e.placeholder) continue;
      // A placeholder has no box to measure. An overflowing value gives the editor's own width (padding, spin buttons)
      // as its scroll width less the value's text width; the placeholder needs its text width plus that.
      ctx.font = getComputedStyle(e).font;
      const probe = '8'.repeat(30);
      e.value = probe;
      const need = Math.ceil(ctx.measureText(e.placeholder).width + e.scrollWidth - ctx.measureText(probe).width);
      e.value = '';
      if (need > e.clientWidth) out.push(`${name} "${e.placeholder}": ${need} in ${e.clientWidth}`);
    }
    return out;
  });
  assert.deepEqual(clipped, []);
  await tab.done();
});

test('every time cell in a column shows the same precision', { skip }, async () => {
  const tab = await open('grid-time.html');
  const shapes = await tab.evaluate(() => {
    const out = {};
    for (const h of document.querySelectorAll('.fs-grid-head [role=columnheader]')) {
      const label = h.textContent.replace('⋮', '');
      if (!['Start', 'Due', 'Created', 'Resolved'].includes(label)) continue;
      const cells = document.querySelectorAll(`.fs-grid-body [role=gridcell][aria-colindex="${h.getAttribute('aria-colindex')}"]`);
      out[label] = [...new Set([...cells].map((c) => c.textContent.replace(/\d/g, '9')).filter(Boolean))];
    }
    return out;
  });
  assert.deepEqual(shapes, {
    Start: ['9999-99-99'],
    Due: ['9999-99-99'],
    Created: ['9999-99-99 99:99:99'],
    Resolved: ['9999-99-99 99:99:99'],
  });
  await tab.done();
});
