// Record rows as tall as their content, on grid.html?rows-tall= (see grid-scenario rowHeightsOf): `auto` measures the
// wrapping Summary column, whose text runs 1 to 8 lines, `fn` sizes every row from the record, `mixed` does both, and
// `bad` answers with mistakes. The axis is the row axis of @flowact/virtual, so after every change the rows must
// still sit edge to edge with no gap and no overlap, at the heights the content asks for, and the row the reader is
// looking at must stay under the same pixel while rows above it are measured. The correction case runs in Chrome,
// Firefox and WebKit; the rest, and the two gates, in Chrome.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default) for all but the correction case.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const notChrome = browserName() === 'chromium' ? false : 'runs in Chrome';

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

async function open(page, { width = 1280, height = 720 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  // A ResizeObserver loop is reported as an uncaught error on the window, which arrives here as a console error.
  tab.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(`console: ${m.text()}`);
  });
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector('[role=gridcell]');
  await frames(tab);
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Two frames for the measurement, then two more for the axis the measurement books. */
const settle = async (tab) => {
  await frames(tab);
  await frames(tab);
};

/** In the page: the rows on screen with where each sits, and the grid's own numbers. */
const SHAPE = `
  const g = document.querySelector('.fs-grid');
  const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
  const shape = () => {
    const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
      .filter((el) => !el.hidden)
      .map((el) => ({ i: Number(el.getAttribute('aria-rowindex')) - 1 - heads, top: el.offsetTop, h: el.offsetHeight, screen: Math.round(el.getBoundingClientRect().top * 100) / 100 }))
      .sort((a, b) => a.i - b.i);
    return { scrollTop: g.scrollTop, body: g.querySelector('.fs-grid-body').offsetHeight, rows };
  };
  /** Every row in the window butts onto the next with no gap and no overlap, and none is shorter than the plain height. */
  const seam = (s) => {
    const bad = [];
    for (let k = 1; k < s.rows.length; k++) {
      const a = s.rows[k - 1];
      const b = s.rows[k];
      if (b.i !== a.i + 1) continue;
      if (a.top + a.h !== b.top) bad.push(\`row \${a.i} ends at \${a.top + a.h}, row \${b.i} starts at \${b.top}\`);
    }
    for (const r of s.rows) if (r.h < 32) bad.push(\`row \${r.i} is \${r.h} px\`);
    return bad;
  };
`;
const read = (tab, body) => tab.evaluate(`(() => {${SHAPE}${body}})()`);

test('a measured grid lays every row out at the height its text needs, with no gap and no overlap', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=2000');
  try {
    const out = await read(
      tab,
      `
      const s = shape();
      const rows = window.grid.getRows().rows;
      // The Summary text runs 1 + (id % 8) lines, so the eight heights must rise by one line each.
      const byLines = new Map();
      for (const r of s.rows) if (rows[r.i]?.kind === 'record') byLines.set(rows[r.i].id % 8, r.h);
      const groups = s.rows.filter((r) => rows[r.i]?.kind === 'group').map((r) => r.h);
      const spread = s.rows.filter((r) => rows[r.i]?.kind === 'record').map((r) => ({ lines: 1 + (rows[r.i].id % 8), h: r.h }));
      return { seam: seam(s), heights: [...byLines.entries()].sort((a, b) => a[0] - b[0]).map(([, h]) => h), groups, spread, body: s.body };
    `,
    );
    assert.deepEqual(out.seam, [], 'rows butt onto each other');
    assert.equal(out.heights.length, 8, 'all eight line counts are on screen');
    assert.equal(out.heights[0], 32, 'a one-line row is the plain height');
    const steps = out.heights.slice(1).map((h, k) => h - out.heights[k]);
    assert.ok(Math.max(...steps) - Math.min(...steps) <= 1, `each line adds the same height: steps ${steps.join(', ')}`);
    assert.ok(steps[0] >= 14, `a line adds ${steps[0]} px`);
    assert.deepEqual(
      out.spread.filter((x) => x.h !== out.heights[x.lines - 1]),
      [],
      'every row of the same line count is the same height',
    );
    assert.deepEqual([...new Set(out.groups)], [32], 'group rows keep the plain height');
    assert.ok(out.body > 2000 * 32, `the body counts the measured rows: ${out.body} px over 2,000 rows`);
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await tab.done();
  }
});

test('scrolling up into rows never measured holds the row the reader is on still', { skip }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=100000');
  try {
    const walk = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const wait = async () => {
        for (let k = 0; k < 3; k++) await new Promise((r) => requestAnimationFrame(r));
      };
      /** The row at the top of the body, and where its top sits on screen. */
      const atTop = () => {
        const edge = g.getBoundingClientRect().top + heads * 32;
        const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden && e.getBoundingClientRect().bottom > edge + 1).sort((a, b) => a.offsetTop - b.offsetTop)[0];
        return el && { row: Number(el.getAttribute('aria-rowindex')), y: el.getBoundingClientRect().top };
      };
      g.scrollTop = 900_000;
      await wait();
      const from = g.scrollTop;
      let jump = 0;
      let worst = null;
      const seams = [];
      for (let k = 0; k < 60; k++) {
        const before = atTop();
        g.scrollTop -= 100;
        await wait();
        const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && Number(e.getAttribute('aria-rowindex')) === before.row);
        if (!el) return { failed: `the row at the top of step ${k} left the window` };
        const off = Math.abs(el.getBoundingClientRect().top - (before.y + 100));
        if (off > jump) {
          jump = off;
          worst = { step: k, row: before.row, off };
        }
        const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).sort((a, b) => a.offsetTop - b.offsetTop);
        for (let n = 1; n < rows.length; n++) {
          const a = rows[n - 1];
          const b = rows[n];
          if (Number(b.getAttribute('aria-rowindex')) === Number(a.getAttribute('aria-rowindex')) + 1 && a.offsetTop + a.offsetHeight !== b.offsetTop) seams.push(`${k}: ${b.getAttribute('aria-rowindex')}`);
        }
      }
      // Without the correction the view would have ended here; the gap is the work the correction did.
      return { jump, worst, seams, corrected: Math.abs(g.scrollTop - (from - 6000)) };
    });
    assert.equal(walk.failed, undefined, walk.failed ?? '');
    assert.ok(walk.jump <= 1, `the row at the top of the window moved ${walk.jump.toFixed(2)} px more than the 100 px scrolled, worst at ${JSON.stringify(walk.worst)}`);
    assert.deepEqual(walk.seams.slice(0, 5), [], 'rows still butt onto each other at every step');
    // Turn the correction off and this is how far the view would have slipped: the test would fail by hundreds of px.
    assert.ok(walk.corrected > 100, `the grid corrected the scroll by ${walk.corrected.toFixed(0)} px over the walk`);
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await tab.done();
  }
});

/** One change per step, run in the page by name. Each must leave the rows sound, and the top row where it was unless it reorders the rows. */
const STEPS = [
  'edit a cell so its row grows',
  'undo',
  'sort',
  'filter',
  'stop filtering',
  'collapse a group',
  'resize the wrapping column',
  'setColumns',
  'change the band levels',
  'change the theme density',
];

test('a sequence of edits, sorts, filters and layout changes leaves the rows sound and the anchor still', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=5000&bands=2&aggregate');
  try {
    // A jump lands on rows never measured, and measuring them moves the ones below: wait until that is over.
    await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      g.scrollTop = 30_000;
      for (let still = 0, was = ''; still < 5; ) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = `${g.scrollTop} ${g.scrollHeight}`;
        still = now === was ? still + 1 : 0;
        was = now;
      }
      /** The first row under the header, by its place among the rows, and how far its top is from the header. */
      window.topRow = () => {
        const heads = [...g.querySelectorAll(':scope > .fs-grid-head')];
        const edge = Math.max(...heads.map((e) => e.getBoundingClientRect().bottom));
        const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
          .filter((e) => !e.hidden && e.getBoundingClientRect().bottom > edge + 1)
          .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
        return { i: Number(el.getAttribute('aria-rowindex')) - 1 - heads.length, y: el.getBoundingClientRect().top - edge };
      };
    });
    for (const step of STEPS) {
      const out = await tab.evaluate(async (name) => {
        const g = document.querySelector('.fs-grid');
        const before = window.topRow();
        const first = () => window.grid.getRows().rows.find((r) => r.kind === 'record').id;
        if (name === 'edit a cell so its row grows') window.store.transact((d) => d.update(first(), (r) => ({ ...r, name: `${r.name} ${'and a much longer name '.repeat(8)}` })));
        else if (name === 'undo') window.store.undo();
        else if (name === 'sort') window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: 'id', dir: 'desc' }] });
        else if (name === 'filter') window.demo.filter('o');
        else if (name === 'stop filtering') window.demo.filter(null);
        else if (name === 'collapse a group') window.grid.setQuery({ ...window.query, collapsedGroups: new Set(['North']) });
        else if (name === 'resize the wrapping column') window.grid.setColumnState({ ...window.grid.getColumnState(), columns: [{ id: 'summary', width: 150 }] });
        else if (name === 'setColumns') window.demo.columns(8);
        else if (name === 'change the band levels') window.demo.columns(3);
        else if (name === 'change the theme density') document.documentElement.style.setProperty('--fs-density', '0.8');
        for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
        const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
        const rh = Math.round(parseFloat(getComputedStyle(g).getPropertyValue('--fs-grid-rh')));
        const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
          .filter((el) => !el.hidden)
          .map((el) => ({ i: Number(el.getAttribute('aria-rowindex')) - 1 - heads, top: el.offsetTop, h: el.offsetHeight }))
          .sort((a, b) => a.i - b.i);
        const bad = [];
        for (let n = 1; n < rows.length; n++) if (rows[n].i === rows[n - 1].i + 1 && rows[n - 1].top + rows[n - 1].h !== rows[n].top) bad.push(`${rows[n - 1].i} ends at ${rows[n - 1].top + rows[n - 1].h}, ${rows[n].i} starts at ${rows[n].top}`);
        return { bad, rows: window.grid.getRows().rows.length, short: rows.filter((r) => r.h < rh).length, mounted: rows.length, before, after: window.topRow(), rh };
      }, step);
      assert.deepEqual(out.bad, [], `after "${step}" no row overlaps the next or leaves a gap`);
      assert.equal(out.short, 0, `after "${step}" no row is under the row height`);
      assert.ok(out.rows > 0 && out.mounted > 0, `after "${step}" the grid still shows rows`);
      // These three put other records in the rows; every other step has to leave the reader's row under the same pixel.
      if (!['sort', 'filter', 'stop filtering'].includes(step)) {
        assert.equal(out.after.i, out.before.i, `after "${step}" the same row is at the top`);
        assert.ok(Math.abs(out.after.y - out.before.y) <= 1, `after "${step}" the top row moved ${(out.after.y - out.before.y).toFixed(2)} px`);
      }
    }
    // The axis a fresh grid would build: dropping every measurement and taking them again must give the same rows.
    const same = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      const wait = async () => {
        for (let k = 0; k < 6; k++) await new Promise((r) => requestAnimationFrame(r));
      };
      g.scrollTop = 0;
      await wait();
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const shown = () =>
        [...g.querySelectorAll('.fs-grid-body > [role=row]')]
          .filter((el) => !el.hidden)
          .map((el) => [Number(el.getAttribute('aria-rowindex')) - 1 - heads, el.offsetTop, el.offsetHeight])
          .sort((a, b) => a[0] - b[0])
          // The focused row stays mounted outside the window; a grid that has not measured the rows above it puts it elsewhere.
          .filter(([i]) => i < 100);
      const worked = shown();
      window.grid.setRowHeights(undefined);
      await wait();
      window.grid.setRowHeights('auto');
      await wait();
      return { worked, fresh: shown() };
    });
    assert.deepEqual(same.fresh, same.worked, 'the worked grid lays its rows out exactly as a grid measuring them for the first time');
    assert.ok(same.worked.length > 3, 'the comparison saw rows');
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await tab.done();
  }
});

test('focus, keys, selection, the editor and the fill handle all land on the right row', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=100000&select=all');
  try {
    // focusCell on the first, a middle and the last row shows all of each row it can.
    for (const row of [0, 50_000, 99_999]) {
      const seen = await tab.evaluate((row) => {
        window.grid.focusCell(row, 2);
        return new Promise((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const g = document.querySelector('.fs-grid');
                const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
                const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && Number(e.getAttribute('aria-rowindex')) - 1 - heads === row);
                if (!el) return done({ row, mounted: false });
                const box = el.getBoundingClientRect();
                const view = g.getBoundingClientRect();
                const topEdge = view.top + heads * 32;
                done({ row, mounted: true, above: Math.round(topEdge - box.top), below: Math.round(box.bottom - view.bottom), h: el.offsetHeight });
              }),
            ),
          ),
        );
      }, row);
      assert.ok(seen.mounted, `row ${row} is mounted after focusCell`);
      assert.ok(seen.above <= 1, `row ${row} is not cut off at the top (${seen.above} px above the first body pixel)`);
      assert.ok(seen.below <= 1, `row ${row} is not cut off at the bottom (${seen.below} px past the last body pixel)`);
    }
    // PageDown then PageUp comes back to the row it started on. Measured rows that have not been seen yet are
    // estimated at the plain height, so the pair is exact only where every row between is already known: the rows a
    // function sizes always are, and this page's rows become so once they have been on screen.
    const paged = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      const press = async (key) => {
        g.querySelector('[role=gridcell][tabindex="0"]').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
        return window.focusLog.at(-1).row;
      };
      const run = async (row) => {
        window.grid.focusCell(row, 2);
        for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
        const from = window.focusLog.at(-1).row;
        const down = await press('PageDown');
        // Walk back up through the rows the page down skipped, so every one of them has been measured.
        window.grid.focusCell(from, 2);
        for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
        for (let i = from; i <= down; i++) {
          window.grid.focusCell(i, 2);
          await new Promise((r) => requestAnimationFrame(r));
        }
        window.grid.focusCell(from, 2);
        for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
        const settled = await press('PageDown');
        const up = await press('PageUp');
        return { from, down, settled, up };
      };
      return run(400);
    });
    assert.ok(paged.down > paged.from, `PageDown moved down (${paged.from} to ${paged.down})`);
    assert.equal(paged.up, paged.from, `PageUp comes back to the row PageDown started on (down to ${paged.settled})`);
    // An open editor sits in its own cell, whatever the row's height.
    const edit = await tab.evaluate(async () => {
      window.grid.focusCell(7, 1);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cell = document.querySelector('.fs-grid [role=gridcell][tabindex="0"]');
      cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const wrap = document.querySelector('.fs-grid-editor');
      if (!wrap) return { open: false };
      const c = wrap.closest('[role=gridcell]').getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      return { open: true, inside: w.top >= c.top - 1 && w.left >= c.left - 1 };
    });
    assert.ok(edit.open, 'F2 opened the editor');
    assert.ok(edit.inside, 'the editor sits inside its cell');
    await tab.keyboard.press('Escape');
    await frames(tab);
    // A pointer drag from one row to another selects the rows between, which proves the hit test reads the axis.
    const ends = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      g.scrollTop = 0;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const derived = window.grid.getRows().rows;
      const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
        .filter((e) => !e.hidden && derived[Number(e.getAttribute('aria-rowindex')) - 1 - heads]?.kind === 'record')
        .sort((a, b) => a.offsetTop - b.offsetTop);
      // A cell well inside the window, past the pinned columns: a cell scrolled out sideways takes no pointer.
      const box = g.getBoundingClientRect();
      const pick = (el) => {
        const c = [...el.querySelectorAll('[role=gridcell]')].filter((x) => {
          const b = x.getBoundingClientRect();
          return b.left > box.left + 320 && b.right < box.right - 20;
        })[0];
        const b = c.getBoundingClientRect();
        return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), i: Number(el.getAttribute('aria-rowindex')) - 1 - heads };
      };
      return { a: pick(rows[0]), b: pick(rows[2]) };
    });
    await tab.mouse.move(ends.a.x, ends.a.y);
    await tab.mouse.down();
    await tab.mouse.move(ends.b.x, ends.b.y, { steps: 6 });
    await tab.mouse.up();
    const picked = await tab.evaluate(() => {
      const r = window.grid.getSelection().ranges.at(-1);
      return r ? r.rows.length : 0;
    });
    assert.equal(picked, ends.b.i - ends.a.i + 1, `a drag over rows ${ends.a.i} to ${ends.b.i}, which are not all the same height, selected them all`);
    // The fill handle hangs off the bottom right of that range: dragging it two rows down fills them.
    const handle = await tab.evaluate(() => {
      const r = document.querySelector('.fs-grid-fill')?.getBoundingClientRect();
      return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });
    assert.ok(handle, 'the range shows a fill handle');
    // The furthest row still wholly on screen: a point past the bottom edge would auto-scroll and fill past it.
    const below = await tab.evaluate((i) => {
      const g = document.querySelector('.fs-grid');
      const box = g.getBoundingClientRect();
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
        .filter((e) => !e.hidden && Number(e.getAttribute('aria-rowindex')) - 1 - heads > i && e.getBoundingClientRect().bottom < box.bottom - 40)
        .sort((a, b) => b.offsetTop - a.offsetTop)[0];
      const b = el.getBoundingClientRect();
      return { y: Math.round(b.top + b.height / 2), i: Number(el.getAttribute('aria-rowindex')) - 1 - heads };
    }, ends.b.i);
    assert.ok(below.i > ends.b.i, `there is a row under the range to fill into (${below.i})`);
    await tab.mouse.move(handle.x, handle.y);
    await tab.mouse.down();
    await tab.mouse.move(handle.x, below.y, { steps: 5 });
    await tab.mouse.up();
    await frames(tab);
    const filled = await tab.evaluate(() => {
      const rows = window.grid.getRows().rows;
      const last = window.grid.getSelection().ranges.at(-1)?.rows.at(-1);
      return rows.findIndex((r) => r.kind === 'record' && r.id === last);
    });
    assert.equal(filled, below.i, 'the fill stopped at the row the pointer was over, which is taller than the one it started on');
    // findNext shows the row it found whole, however tall it is.
    const found = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      g.scrollTop = 0;
      window.grid.setSearch({ text: 'quick brown', filter: false });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const hit = window.grid.findNext();
      for (let k = 0; k < 4; k++) await new Promise((r) => requestAnimationFrame(r));
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const row = window.focusLog.at(-1).row;
      const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && Number(e.getAttribute('aria-rowindex')) - 1 - heads === row);
      const b = el?.getBoundingClientRect();
      const box = g.getBoundingClientRect();
      return { hit, row, mounted: !!el, above: b && Math.round(box.top + heads * 32 - b.top), below: b && Math.round(b.bottom - box.bottom) };
    });
    assert.ok(found.hit, 'findNext found a row');
    assert.ok(found.mounted, `the row findNext found (${found.row}) is mounted`);
    assert.ok(found.above <= 1 && found.below <= 1, `and shown whole (${found.above} px above, ${found.below} px below)`);
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await tab.done();
  }
});

test('a row that moved to another place shrinks with its text', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=400');
  try {
    const id = await tab.evaluate(() => window.grid.getRows().rows.filter((r) => r.kind === 'record')[6].id);
    const height = () => read(tab, `const rows = window.grid.getRows().rows; return shape().rows.find((r) => rows[r.i]?.kind === 'record' && rows[r.i].id === ${id})?.h;`);
    await tab.evaluate((x) => window.store.transact((d) => d.update(x, (r) => ({ ...r, name: 'a much longer name '.repeat(30) }))), id);
    await settle(tab);
    const tall = await height();
    assert.ok(tall > 100, `the row grew with its text: ${tall}`);
    // The filter draws the record in the first row and puts the row it was drawn in aside, still holding the tall text.
    await tab.evaluate((x) => window.grid.setQuery({ filter: (r) => r.id === x }), id);
    await settle(tab);
    assert.equal(await height(), tall, 'the row is as tall in its new place');
    await tab.evaluate((x) => window.store.transact((d) => d.update(x, (r) => ({ ...r, name: 'short' }))), id);
    await settle(tab);
    const short = await height();
    assert.ok(short < tall / 2, `the row shrank with its text: ${tall} -> ${short}`);
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await tab.done();
  }
});

test('a height function sizes every row, and an answer that is a mistake leaves the row at the plain height', { skip: skip || notChrome }, async () => {
  const sized = await open('grid.html?rows-tall=fn&rows=400');
  try {
    const out = await read(
      sized,
      `
      const rows = window.grid.getRows().rows;
      const got = shape().rows.filter((r) => rows[r.i]?.kind === 'record').map((r) => ({ h: r.h, want: 32 + (rows[r.i].id % 8) * 24 }));
      return { seam: seam(shape()), bad: got.filter((x) => x.h !== x.want) };
    `,
    );
    assert.deepEqual(out.bad, [], 'every row is the height the function gave');
    assert.deepEqual(out.seam, [], 'rows butt onto each other');
  } finally {
    await sized.done();
  }
  const bad = await open('grid.html?rows-tall=bad&rows=400');
  try {
    const out = await read(bad, 'const rows = window.grid.getRows().rows; return { heights: [...new Set(shape().rows.filter((r) => rows[r.i]?.kind === "record").map((r) => r.h))], seam: seam(shape()), body: shape().body };');
    assert.deepEqual(out.heights, [32], 'NaN, zero, a negative height and an infinite one all fall back to rowHeight');
    assert.deepEqual(out.seam, [], 'rows butt onto each other');
    // A finite height too large to lay out is capped instead, so one mistaken row cannot take the rows under it past
    // the height a browser can place.
    const capped = await bad.evaluate(async () => {
      window.grid.setRowHeights(() => 1e9);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const g = document.querySelector('.fs-grid');
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const rows = window.grid.getRows().rows;
      const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && rows[Number(e.getAttribute('aria-rowindex')) - 1 - heads]?.kind === 'record');
      return { row: el.style.height, group: [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && rows[Number(e.getAttribute('aria-rowindex')) - 1 - heads]?.kind === 'group')?.style.height };
    });
    assert.equal(capped.row, '100000px', 'a height of 1e9 is capped at 100,000 px');
    assert.equal(capped.group, '32px', 'and a group row keeps the plain height');
    assert.deepEqual(bad.errors, [], 'page errors');
  } finally {
    await bad.done();
  }
  const mixed = await open('grid.html?rows-tall=mixed&rows=400');
  try {
    const out = await read(
      mixed,
      `
      const rows = window.grid.getRows().rows;
      const got = shape().rows.filter((r) => rows[r.i]?.kind === 'record').map((r) => ({ id: rows[r.i].id, h: r.h }));
      return { seam: seam(shape()), fn: got.filter((x) => x.id % 2 === 0), measured: got.filter((x) => x.id % 2 === 1) };
    `,
    );
    assert.deepEqual(out.seam, [], 'rows butt onto each other');
    assert.deepEqual(out.fn.filter((x) => x.h !== 32 + (x.id % 8) * 24), [], 'the records the function sizes are its heights');
    assert.ok(new Set(out.measured.map((x) => x.h)).size > 2, 'the records it answers auto for take several measured heights');
    assert.deepEqual(out.measured.filter((x) => x.h === 32 + (x.id % 8) * 24 && x.id % 8 !== 0), [], 'and none of them took the function\'s height');
  } finally {
    await mixed.done();
  }
});

test('content that arrives late, a hidden container and a browser zoom all leave the rows right', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=1000');
  try {
    // An image that loads after the first measurement grows its row, as a late font or picture does.
    const late = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      const cell = [...g.querySelectorAll('.fs-grid-body [role=gridcell][data-wrap]')][1];
      const row = cell.closest('[role=row]');
      const before = row.offsetHeight;
      const img = document.createElement('img');
      img.decoding = 'sync';
      img.src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2290%22%3E%3C/svg%3E';
      cell.querySelector('.fs-grid-text').append(img);
      await img.decode().catch(() => {});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      return { before, after: row.offsetHeight };
    });
    assert.ok(late.after > late.before, `a picture that loaded late grew its row from ${late.before} to ${late.after} px`);

    // A container hidden and shown again keeps its layout: a hidden row reports no size and its height stands.
    const hidden = await read(
      tab,
      `
      const before = shape();
      const root = g.parentElement;
      root.style.display = 'none';
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
        root.style.display = '';
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done({ before: before.rows.map((r) => r.h), after: shape().rows.map((r) => r.h), seam: seam(shape()) }))));
      })));
    `,
    );
    assert.deepEqual(hidden.after, hidden.before, 'hiding the container and showing it again leaves every row its height');
    assert.deepEqual(hidden.seam, [], 'rows butt onto each other');

    // A zoomed page lays rows out on fractional pixels; they must still butt onto each other.
    const zoomed = await read(
      tab,
      `
      document.documentElement.style.zoom = '1.1';
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        const s = shape();
        const bad = [];
        for (let k = 1; k < s.rows.length; k++) if (s.rows[k].i === s.rows[k - 1].i + 1 && Math.abs(s.rows[k - 1].top + s.rows[k - 1].h - s.rows[k].top) > 1) bad.push(s.rows[k].i);
        done({ bad, rows: s.rows.length });
      }))));
    `,
    );
    assert.ok(zoomed.rows > 3, 'the zoomed grid still shows rows');
    assert.deepEqual(zoomed.bad, [], 'at 110% zoom the rows still butt onto each other');
    assert.deepEqual(tab.errors, [], 'page errors, a ResizeObserver loop among them');
  } finally {
    await tab.done();
  }
});

test('measuring settles: no ResizeObserver loop error and no endless relayout', { skip: skip || notChrome }, async () => {
  const tab = await open('grid.html?rows-tall=auto&rows=100000');
  try {
    const quiet = await tab.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      g.scrollTop = 123_456;
      await new Promise((r) => setTimeout(r, 300));
      // Count how many frames change the body height once the view has stopped: a loop would never stop changing it.
      const body = g.querySelector('.fs-grid-body');
      let changes = 0;
      let last = body.offsetHeight;
      for (let k = 0; k < 60; k++) {
        await new Promise((r) => requestAnimationFrame(r));
        if (body.offsetHeight !== last) changes++;
        last = body.offsetHeight;
      }
      return changes;
    });
    assert.equal(quiet, 0, 'the body height stops changing once the view does');
    assert.deepEqual(tab.errors, [], 'page errors, a ResizeObserver loop among them');
  } finally {
    await tab.done();
  }
});

test('right to left, a tree, a sticky summary row and range mode rows that have not arrived', { skip: skip || notChrome }, async () => {
  const rtl = await open('grid-rtl.html?rows-tall=auto&rows=2000&aggregate');
  try {
    const out = await read(
      rtl,
      `
      const rows = window.grid.getRows().rows;
      const foot = g.querySelector('.fs-grid-foot');
      return {
        seam: seam(shape()),
        dir: g.dir,
        levels: [...new Set(shape().rows.map((r) => rows[r.i] && rows[r.i].kind === 'record' ? rows[r.i].level : -1))].sort(),
        tall: shape().rows.filter((r) => r.h > 32).length,
        footSticky: foot && !foot.hidden && getComputedStyle(foot).position,
        footHeight: foot && foot.offsetHeight,
      };
    `,
    );
    assert.equal(out.dir, 'rtl', 'the grid is right to left');
    assert.deepEqual(out.seam, [], 'rows butt onto each other');
    assert.ok(out.tall > 0, 'rows grew in a right-to-left grid too');
    assert.ok(out.levels.length > 1, 'the tree still shows rows at several levels');
    assert.equal(out.footSticky, 'sticky', 'the summary row is still stuck to the bottom');
    assert.equal(out.footHeight, 32, 'the summary row keeps the plain height');
    assert.deepEqual(rtl.errors, [], 'page errors');
  } finally {
    await rtl.done();
  }

  const range = await open('grid-range.html?rows-tall=auto&delay=60');
  try {
    await range.waitForFunction(() => document.querySelectorAll('.fs-grid-body [role=gridcell]').length > 0 && !document.querySelector('.fs-grid-body [role=row][aria-busy]'));
    const out = await range.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      g.scrollTop = 40_000;
      await new Promise((r) => setTimeout(r, 400));
      const heads = g.querySelectorAll(':scope > .fs-grid-head').length;
      const el = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden && e.getBoundingClientRect().top > 300)[0];
      const index = Number(el.getAttribute('aria-rowindex'));
      const y0 = el.getBoundingClientRect().top;
      let drift = 0;
      for (let k = 0; k < 20; k++) {
        g.scrollTop -= 100;
        await new Promise((r) => setTimeout(r, 60));
        const now = [...g.querySelectorAll('.fs-grid-body > [role=row]')].find((e) => !e.hidden && Number(e.getAttribute('aria-rowindex')) === index);
        if (!now) break;
        drift = Math.max(drift, Math.abs(now.getBoundingClientRect().top - (y0 + 100 * (k + 1))));
      }
      const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).sort((a, b) => a.offsetTop - b.offsetTop);
      const bad = [];
      for (let k = 1; k < rows.length; k++) {
        const a = rows[k - 1];
        const b = rows[k];
        if (Number(b.getAttribute('aria-rowindex')) === Number(a.getAttribute('aria-rowindex')) + 1 && a.offsetTop + a.offsetHeight !== b.offsetTop) bad.push(b.getAttribute('aria-rowindex'));
      }
      return { drift, bad, pending: rows.filter((e) => e.hasAttribute('aria-busy')).length, heads };
    });
    assert.ok(out.drift <= 1, `in range mode the anchor row drifted ${out.drift.toFixed(2)} px while blocks arrived`);
    assert.deepEqual(out.bad, [], 'rows butt onto each other while blocks arrive');
    assert.deepEqual(range.errors, [], 'page errors');
  } finally {
    await range.done();
  }
});

test('a pivot refuses row heights, and the Gantt keeps its fixed rows', { skip: skip || notChrome }, async () => {
  const pivot = await open('grid-pivot.html');
  try {
    const out = await pivot.evaluate(async () => {
      const g = document.querySelector('.fs-grid');
      const before = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).map((e) => e.offsetHeight);
      window.grid.setRowHeights('auto');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { before, after: [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).map((e) => e.offsetHeight) };
    });
    assert.deepEqual(out.after, out.before, 'a pivot ignores rowHeights');
    assert.deepEqual(pivot.errors, [], 'page errors');
  } finally {
    await pivot.done();
  }
  const gantt = await open('gantt.html');
  try {
    const out = await gantt.evaluate(() => {
      const g = document.querySelector('.fs-grid');
      const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden);
      return { heights: [...new Set(rows.map((e) => e.offsetHeight))], styled: rows.filter((e) => e.style.height !== '').length, rowHeights: typeof window.gantt.setRowHeights };
    });
    assert.deepEqual(out.heights, [32], 'every Gantt task row is the fixed height');
    assert.equal(out.styled, 0, 'no Gantt row carries a height of its own');
    assert.equal(out.rowHeights, 'undefined', 'the Gantt has no rowHeights setter');
    assert.deepEqual(gantt.errors, [], 'page errors');
  } finally {
    await gantt.done();
  }
});

for (const framework of ['react', 'vue', 'angular', 'svelte'])
  test(`the ${framework} wrapper passes rowHeights through, and a new function on every render changes nothing else`, { skip: skip || notChrome }, async () => {
    const tab = await open(`grid-${framework}.html`);
    try {
      const out = await tab.evaluate(async () => {
        const g = document.querySelector('.fs-grid');
        const shown = () => [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).sort((a, b) => a.offsetTop - b.offsetTop).map((e) => e.offsetHeight);
        const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const before = shown();
        window.demo.rowHeights((r) => 32 + (r.id % 8) * 24);
        await wait();
        g.scrollTop = 600;
        await wait();
        const sized = shown();
        const top = g.scrollTop;
        // A wrapper that builds its function in render passes a new one every time; the rows must not move.
        window.demo.rowHeights((r) => 32 + (r.id % 8) * 24);
        await wait();
        return { before, sized, top, again: shown(), scroll: g.scrollTop, offsets: [...g.querySelectorAll('.fs-grid-body > [role=row]')].filter((e) => !e.hidden).sort((a, b) => a.offsetTop - b.offsetTop).map((e) => e.offsetTop) };
      });
      assert.deepEqual([...new Set(out.before)], [32], 'the rows start at the plain height');
      assert.ok(out.sized.some((h) => h > 32), 'the setter reached the grid');
      assert.deepEqual(out.again, out.sized, 'an equal function passed again leaves every row its height');
      assert.equal(out.scroll, out.top, 'and leaves the scroll position alone');
      assert.deepEqual(
        out.offsets,
        out.offsets.map((_, k) => (k ? out.offsets[0] + out.again.slice(0, k).reduce((n, h) => n + h, 0) : out.offsets[0])),
        'the rows sit edge to edge',
      );
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await tab.done();
    }
  });

test('100,000 measured rows: the axis rebuild and a 4x CPU scroll', { skip }, async (t) => {
  await timingGate(t, 'grid row heights', async () => {
    const tab = await open('grid.html?rows-tall=auto&rows=100000');
    const cdp = await tab.context().newCDPSession(tab);
    try {
      // The axis rebuild: the grid's own path, driven by changing the heights the records ask for.
      const build = await tab.evaluate(() => {
        const runs = [];
        for (let k = 0; k < 40; k++) {
          const n = k + 1;
          const t0 = performance.now();
          window.grid.setRowHeights((r) => 32 + ((r.id + n) % 8) * 24);
          runs.push(performance.now() - t0);
        }
        return runs.sort((a, b) => a - b);
      });
      const median = build[Math.floor(build.length / 2)];
      t.diagnostic(`row heights: axis rebuild over 100,000 rows, median ${median.toFixed(2)} ms, p90 ${build[Math.floor(build.length * 0.9)].toFixed(2)} ms, max ${build.at(-1).toFixed(2)} ms`);
      timing.ok(median <= 10, `the axis rebuild over 100,000 rows took ${median.toFixed(2)} ms`);

      await tab.evaluate(() => window.grid.setRowHeights('auto'));
      await settle(tab);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 640, 400);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const top = await tab.evaluate(() => document.querySelector('.fs-grid').scrollTop);
      t.diagnostic(`row heights scroll: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, scrolled ${top} px`);
      assert.ok(top >= 15_000, `scrolled ${top}`);
      assert.deepEqual(tab.errors, [], 'page errors');
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
    } finally {
      await tab.done();
    }
  });
});
