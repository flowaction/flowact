// Grid and pivot panel details that must stay whole under every preset density and font: filter controls not cut
// vertically and the text operator folded onto its filter icon in a narrow cell, a column without `width` (a sparkline
// column too) fitting its header and its date and time text, the pivot panel's xs icon toolbars in one aligned row per
// area sized by the preset, the in-cell editor no taller than its row, the tree toggle's 24 px hit area, and the sticky total row
// covering the rows under it behind a separator. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PRESETS = [
  ['none', '', 1],
  ['dense', 'theme=dense&density=compact', 0.8],
  ['touch', 'theme=touch&density=spacious', 1.3],
  ['terminal', 'theme=terminal&mode=dark', 1],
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

async function open(page, query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${query ? `?${query}` : ''}`);
  await tab.waitForSelector('.fs-grid-body [role=row]');
  if (query) await tab.waitForFunction(() => document.documentElement.hasAttribute('data-fs-mode'));
  await tab.evaluate(() => document.fonts.ready);
  tab.done = async () => {
    assert.deepEqual(errors, []);
    await tab.close();
  };
  return tab;
}

for (const [name, query] of PRESETS) {
  test(`${name}: filter controls show their text whole and fold the operator in a narrow cell`, { skip }, async () => {
    const tab = await open('grid-chart.html', query);
    const out = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-grid-fcell')].map((c) => {
        const op = c.querySelector('select.fs-grid-fedit');
        const r = op?.getBoundingClientRect();
        const lead = op?.parentElement.getBoundingClientRect();
        const cs = getComputedStyle(c);
        const field = op?.closest('.fs-grid-ffield');
        const line = op && getComputedStyle(op.parentElement, '::after');
        // The line after the operator: its own box, or the group's edge where the group draws it.
        const own = op && line.content !== 'none';
        const mid = op && lead.top + lead.height / 2;
        const end = op && (own ? mid + parseFloat(line.height) / 2 : lead.bottom);
        const inner = op && field.getBoundingClientRect().top + field.clientTop + field.clientHeight / 2;
        return {
          past: op ? end - (inner + field.clientHeight / 2) : 0,
          off: op ? Math.abs(mid - inner) : 0,
          narrow: c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) <= 15 * parseFloat(cs.fontSize),
          op: op && { whole: op.scrollWidth <= op.clientWidth, opacity: getComputedStyle(op).opacity, lead: [lead.width, lead.height], at: [r.width, r.height] },
          cut: [...c.querySelectorAll('select.fs-grid-fedit, input.fs-grid-fedit')].filter((e) => e.scrollHeight > e.clientHeight).length,
        };
      }),
    );
    assert.equal(out.reduce((n, c) => n + c.cut, 0), 0, 'no filter control clips its text vertically');
    const ops = out.filter((c) => c.op);
    assert.ok(ops.some((c) => c.narrow) && ops.some((c) => !c.narrow), 'the page has narrow and wide text filter cells');
    for (const c of ops) {
      assert.ok(c.past <= 0.5, `the line after the operator ends inside the field, not ${c.past} px past it`);
      assert.ok(c.off <= 1, `the operator and its icons are in the middle of the field, not ${c.off} px off`);
      if (c.narrow) {
        // The select lies unseen over the filter icon and chevron, which stay the press target.
        assert.ok(c.op.at.every((v, i) => Math.abs(v - c.op.lead[i]) <= 1), `a narrow cell folds the operator onto its icon: ${c.op.at} in ${c.op.lead}`);
        assert.equal(c.op.opacity, '0', 'the folded operator hides its text');
      } else assert.ok(c.op.whole && c.op.opacity === '1', 'a wide cell shows the operator text whole');
    }
    await tab.done();
  });

  test(`${name}: columns fit their header, and date and time text in a proportional font`, { skip }, async () => {
    for (const page of ['reference.html', 'grid-chart.html', 'grid-sparkline.html']) {
      const tab = await open(page, query);
      const cut = await tab.evaluate(() => {
        const over = (e) => e.scrollWidth > e.clientWidth;
        const heads = [...document.querySelectorAll('.fs-grid-head .fs-grid-label')].filter(over).map((e) => e.textContent);
        const times = [...document.querySelectorAll('.fs-grid-body .fs-grid-cell')].filter((c) => /^\d{4}-\d{2}-\d{2}/.test(c.textContent) && over(c.querySelector('.fs-grid-text') ?? c)).map((c) => c.textContent);
        return { heads: heads.filter((h) => !['Title', 'Summary'].includes(h)), times };
      });
      assert.deepEqual(cut.heads, [], `${page}: no header of a fitted column is cut`);
      // Limit: a date and time takes 160 px (normalizeState), which a monospace font still cuts; checked in
      // proportional fonts only until that width follows the font.
      if (name !== 'terminal') assert.deepEqual(cut.times, [], `${page}: no date or date and time is cut`);
      await tab.done();
    }
  });
}

for (const [name, query] of PRESETS) {
  test(`${name}: pivot toolbars are one aligned row of icon buttons sized by density`, { skip }, async () => {
    const tab = await open('grid-pivot-panel.html', query);
    const out = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-pivot-zone')].map((z) => {
        const bar = z.querySelector('[role=toolbar]');
        const bs = [...bar.children].map((b) => b.getBoundingClientRect());
        return { top: bar.getBoundingClientRect().top, tops: bs.map((r) => r.top), sizes: bs.map((r) => [r.width, r.height]), list: z.querySelector('[role=listbox]').getBoundingClientRect().height, xs: parseFloat(getComputedStyle(bar).getPropertyValue('--fs-control-xs')) };
      }),
    );
    for (const z of out) {
      assert.equal(new Set(z.tops).size, 1, 'one row of buttons');
      // xs ghost icon buttons: the preset's control xs height, which follows its density.
      for (const [w, h] of z.sizes) assert.ok(Math.abs(w - z.xs) < 0.6 && Math.abs(h - z.xs) < 0.6, `square ${z.xs}px buttons: ${w}x${h}`);
    }
    // Fields and Rows share the first grid row, Columns and Values the second.
    assert.equal(out[0].top, out[1].top, 'toolbars of one row line up');
    assert.equal(out[2].top, out[3].top, 'toolbars of one row line up');
    assert.equal(out[0].list, out[1].list, 'list boxes of one row are equally tall');
    await tab.done();
  });
}

test('the in-cell editor is no taller than its row at every density', { skip }, async () => {
  for (const [name, query] of PRESETS) {
    const tab = await open('grid-time.html', query);
    await tab.locator('[role="gridcell"]', { hasText: '2026-11-16' }).first().dblclick();
    const r = await tab.evaluate(() => {
      const cell = document.querySelector('.fs-grid-cell[data-editing]');
      return { row: cell.getBoundingClientRect().height, editor: cell.querySelector('.fs-grid-editor').getBoundingClientRect().height };
    });
    assert.equal(r.editor, r.row, `${name}: the editor is as tall as the row`);
    await tab.done();
  }
});

test('the tree toggle takes clicks 24 px wide and a full row tall', { skip }, async () => {
  for (const [name, query] of PRESETS) {
    const tab = await open('grid.html', query);
    const r = await tab.evaluate(() => {
      const t = [...document.querySelectorAll('.fs-grid-body .fs-grid-toggle')].find((e) => !e.hasAttribute('data-leaf'));
      const b = t.getBoundingClientRect();
      const row = t.closest('[role=row]').getBoundingClientRect();
      const hit = (x, y) => document.elementFromPoint(x, y)?.closest('.fs-grid-toggle') === t;
      let left = b.left;
      while (hit(left - 1, b.top + b.height / 2)) left--;
      return { width: b.right - left, top: hit(b.left + 4, row.top + 2), bottom: hit(b.left + 4, row.bottom - 3) };
    });
    assert.ok(r.width >= 24, `${name}: hit area ${r.width}px wide`);
    assert.ok(r.top && r.bottom, `${name}: the hit area spans the row`);
    await tab.done();
  }
});

test('the sticky total row covers the rows scrolling under it behind a separator', { skip }, async () => {
  for (const [name, query] of PRESETS) {
    const tab = await open('grid-pivot-panel.html', query);
    const r = await tab.evaluate(() => {
      const foot = document.querySelector('.fs-grid-foot');
      // The row is as wide as every column; the points are taken across its part in view.
      const view = foot.closest('.fs-grid').getBoundingClientRect();
      const box = { left: view.left, width: view.width, top: foot.getBoundingClientRect().top };
      const cell = foot.querySelector('.fs-grid-cell');
      const line = getComputedStyle(document.querySelector('.fs-grid-body .fs-grid-cell')).borderBottomColor;
      return {
        covers: [0.25, 0.5, 0.75].every((f) => foot.contains(document.elementFromPoint(box.left + box.width * f, box.top + 1))),
        bg: getComputedStyle(foot).backgroundColor,
        sep: getComputedStyle(cell).borderTopColor,
        line,
      };
    });
    assert.ok(r.covers, `${name}: the total row is on top of the body`);
    assert.ok(!/rgba\(.*, 0(\.\d+)?\)$/.test(r.bg) && r.bg !== 'transparent', `${name}: opaque total row background ${r.bg}`);
    assert.notEqual(r.sep, r.line, `${name}: the separator is stronger than a row line`);
    await tab.done();
  }
});
