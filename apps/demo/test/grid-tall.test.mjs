// Rows taller than a browser lays out. Measured 2026-12-25 on macOS 15: Chromium 159 and WebKit 26 stop laying an
// element out past 33,554,428 px, Firefox 146 past 17,895,688 px, so a 32 px row runs out at 1,048,575 and 559,240
// rows. These pages hold 2,000,000 rows (64,000,000 px), past all three. The last row must be reachable by the
// scrollbar, by the keyboard, by a programmatic move and by touch; a small scroll step must move the rows by its
// own distance, which is what a capped body gives up a straight scrollbar for; and a view that fits must keep the
// canvas and the scroll position it always had.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default), Firefox or WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { makeItem } from '../src/grid-scenario.ts';

const skip = browserSkip();

const ROWS = 2_000_000;
const ROW = 32;
const LAST = ROWS - 1;
const CAP = 8_388_608;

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

async function open(page) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}`);
  tab.done = () => context.close();
  tab.frames2 = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}

/**
 * In a grid page: the mounted rows by display index with where each sits, and the content position the row area
 * starts at. That position is read off a row, not off `scrollTop`, because past the cap the two are no longer the
 * same number, which is the whole point of the change.
 */
const GRID = `
  const g = document.querySelector('.fs-grid');
  const bodyEl = g.querySelector('.fs-grid-body');
  const kids = [...g.children];
  const heads = kids.slice(0, kids.indexOf(bodyEl)).filter((el) => el.getAttribute('role') === 'row').length;
  const headH = heads * ${ROW};
  const footH = kids.slice(kids.indexOf(bodyEl) + 1).filter((el) => el.getAttribute('role') === 'row' && !el.hidden).length * ${ROW};
  const shown = () => [...bodyEl.querySelectorAll(':scope > [role=row]')]
    .filter((el) => !el.hidden)
    .map((el) => ({
      i: Number(el.getAttribute('aria-rowindex')) - 1 - heads,
      y: Math.round((el.getBoundingClientRect().top - g.getBoundingClientRect().top - headH) * 100) / 100,
      text: el.querySelector('[role=gridcell][aria-colindex="1"]')?.textContent,
    }))
    .sort((a, b) => a.i - b.i);
  /**
   * The rows the reader can see, between the sticky header and the summary row. A row mounted outside the window to
   * hold focus or an editor is not one of them: past the cap it is parked above the body, behind the header.
   */
  const onScreen = () => { const h = g.clientHeight - headH - footH; return shown().filter((r) => r.y + ${ROW} > 0 && r.y < h); };
  const visible = () => onScreen().map((r) => r.i);
  /** Content px at the top of the row area, from the first row on screen. */
  const at = () => { const r = onScreen()[0]; return r === undefined ? null : r.i * ${ROW} - r.y; };
  const focusRow = () => { const el = document.activeElement?.closest('.fs-grid-body > [role=row]'); return el === null || el === undefined ? null : Number(el.getAttribute('aria-rowindex')) - 1 - heads; };
`;
const read = (tab, body) => tab.evaluate(`(() => {${GRID}${body}})()`);

const gridPage = async () => {
  const tab = await open(`grid-range-large.html?rows=${ROWS}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForSelector('[role=gridcell]');
  await tab.frames2();
  return tab;
};

/** Waits until the row at display index `i` has its record and the grid has drawn it. */
const loaded = async (tab, i) => {
  await tab.waitForFunction((i) => window.grid.getRows().rows[i] !== undefined, i, { timeout: 20_000 });
  await tab.frames2();
};

test('a grid past the cap gives its body the height a browser lays out', { skip }, async () => {
  const tab = await gridPage();
  try {
    assert.equal(await read(tab, 'return bodyEl.offsetHeight;'), CAP);
  } finally {
    await tab.done();
  }
});

test('a grid past the cap reaches its last row by the scrollbar', { skip }, async () => {
  const tab = await gridPage();
  try {
    // A drag of the bar to its end: the browser clamps the write to the end of the bar's travel.
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 1e9));
    await tab.frames2();
    await loaded(tab, LAST);
    const out = await read(tab, 'return { visible: visible(), last: shown().at(-1) };');
    assert.equal(out.last.i, LAST, `the bar at its end shows up to row ${out.last.i}, not ${LAST}`);
    assert.equal(out.last.text, makeItem(LAST).name);
    assert.ok(out.visible.includes(LAST), `row ${LAST} is mounted but not on screen: ${JSON.stringify(out.visible.slice(-3))}`);
    // Firefox lets go of a sticky element far down a long page.
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-head').getBoundingClientRect().top - document.querySelector('.fs-grid').getBoundingClientRect().top), 0, 'the header stays');
  } finally {
    await tab.done();
  }
});

test('a grid past the cap reaches its last row by Ctrl+End and comes back to the first by the bar', { skip }, async () => {
  const tab = await gridPage();
  try {
    await tab.click('.fs-grid-body [role=gridcell]');
    await tab.keyboard.press('ControlOrMeta+End');
    await tab.frames2();
    await loaded(tab, LAST);
    const end = await read(tab, 'return { focus: focusRow(), visible: visible() };');
    assert.equal(end.focus, LAST, 'Ctrl+End did not focus the last row');
    assert.ok(end.visible.includes(LAST), `Ctrl+End left row ${LAST} off screen: ${JSON.stringify(end.visible.slice(-3))}`);

    // Back to the bar's start. The window has to slide all the way back with it, offset and all, or row 0 lands
    // somewhere else than the top of the body. Ctrl+Home is not the way back: it goes to the header row, which is
    // sticky, so it moves the view in no grid, capped or not.
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 0));
    await tab.frames2();
    await loaded(tab, 0);
    const home = await read(tab, 'return { at: at(), visible: visible(), bar: g.scrollTop };');
    assert.equal(home.at, 0, 'the bar back at its start did not put the rows back at the top');
    assert.equal(home.bar, 0);
    assert.ok(home.visible.includes(0), `row 0 is not on screen: ${JSON.stringify(home.visible.slice(0, 3))}`);
  } finally {
    await tab.done();
  }
});

test('a grid past the cap reaches any row by focusCell, at both ends and in the middle', { skip }, async () => {
  const tab = await gridPage();
  try {
    for (const row of [LAST, 1_500_000, 999_999, 7, LAST]) {
      await tab.evaluate((row) => window.grid.focusCell(row, 0), row);
      await tab.frames2();
      await loaded(tab, row);
      const out = await read(tab, 'return visible();');
      assert.ok(out.includes(row), `focusCell(${row}) left it off screen, showing ${out[0]}..${out.at(-1)}`);
    }
  } finally {
    await tab.done();
  }
});

test('a grid past the cap moves its rows by the distance of every small scroll step, across the re-anchors', { skip }, async () => {
  const tab = await gridPage();
  try {
    // Start a third of the way down, where the window has slid well away from the content.
    await tab.evaluate(() => window.grid.focusCell(700_000, 0));
    await tab.frames2();
    await loaded(tab, 700_000);
    const out = await tab.evaluate(
      `(async () => {${GRID}
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const run = async (step, times) => {
        const wrong = [];
        let anchors = 0;
        let total = 0;
        let was = at();
        let bar = g.scrollTop;
        for (let k = 0; k < times; k++) {
          g.scrollTop += step;
          await frame();
          const now = at();
          const moved = Math.round((now - was) * 100) / 100;
          total += moved;
          // Within a pixel: Firefox keeps a scroll position in 1/60 px and gives back 99 for a step of 100.
          if (!(Math.abs(moved - step) <= 1)) wrong.push({ k, step, moved });
          // The bar is pulled back now and then while the rows under it keep going: that is a re-anchor.
          if (g.scrollTop < bar) anchors++;
          was = now;
          bar = g.scrollTop;
        }
        return { wrong, anchors, total, want: step * times };
      };
      // A wheel notch, then flick-sized steps, enough of them to cross several re-anchors.
      const notch = await run(100, 40);
      const flick = await run(2500, 400);
      return { notch, flick, body: bodyEl.offsetHeight };
    })()`,
    );
    assert.deepEqual(out.notch.wrong, [], `a 100 px step moved the rows by another distance: ${JSON.stringify(out.notch.wrong.slice(0, 5))}`);
    assert.deepEqual(out.flick.wrong, [], `a 2500 px step moved the rows by another distance: ${JSON.stringify(out.flick.wrong.slice(0, 5))}`);
    assert.ok(out.flick.anchors > 0, 'the bar was never re-anchored, so the steps never crossed the hard case');
    // A scheme that squeezes the scroll proportionally would run the rows past the asked distance several times over.
    for (const [name, r] of [['100 px', out.notch], ['2500 px', out.flick]]) {
      assert.ok(Math.abs(r.total - r.want) <= r.want / 200, `${name} steps moved the rows ${r.total} px in all, asked ${r.want}`);
    }
    assert.equal(out.body, CAP);
  } finally {
    await tab.done();
  }
});

test('a grid past the cap scrolls by wheel and reaches its last row by Page Down', { skip }, async () => {
  const tab = await gridPage();
  try {
    await tab.mouse.move(400, 400);
    const start = await read(tab, 'return at();');
    for (let k = 0; k < 10; k++) {
      await tab.mouse.wheel(0, 120);
      await tab.frames2();
    }
    const after = await read(tab, 'return at();');
    assert.ok(after > start, `the wheel did not scroll: ${start} to ${after}`);

    // Page Down from near the end must walk onto the last row and stop there.
    await tab.evaluate(() => window.grid.focusCell(1_999_980, 0));
    await tab.frames2();
    await loaded(tab, LAST);
    await tab.evaluate(() => document.querySelector('.fs-grid-body [role=gridcell]').focus());
    for (let k = 0; k < 4; k++) {
      await tab.keyboard.press('PageDown');
      await tab.frames2();
    }
    const out = await read(tab, 'return { focus: focusRow(), visible: visible() };');
    assert.equal(out.focus, LAST);
    assert.ok(out.visible.includes(LAST));
  } finally {
    await tab.done();
  }
});

test('a grid past the cap scrolls by touch at the far end', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await gridPage();
  try {
    const cdp = await tab.context().newCDPSession(tab);
    const drag = (yDistance) => cdp.send('Input.synthesizeScrollGesture', { x: 400, y: 400, xDistance: 0, yDistance, gestureSourceType: 'touch', preventFling: true });
    // At the far end, where the window has slid as far from the content as it goes.
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 1e9));
    await tab.frames2();
    await loaded(tab, LAST);

    // A finger down the screen: the rows go back by the distance it travelled.
    const end = await read(tab, 'return at();');
    await drag(1200);
    await tab.frames2();
    const back = await read(tab, 'return { at: at(), visible: visible() };');
    assert.ok(end - back.at >= 1000, `a touch drag moved the rows by ${end - back.at} px, wanted at least 1000`);
    assert.ok(!back.visible.includes(LAST), 'the drag back left the last row on screen');

    // A finger up the screen brings it back, and the last row with it.
    await drag(-1200);
    await tab.frames2();
    await loaded(tab, LAST);
    const again = await read(tab, 'return { at: at(), visible: visible() };');
    assert.ok(again.at - back.at >= 1000, `a touch drag the other way moved the rows by ${again.at - back.at} px`);
    assert.ok(again.visible.includes(LAST), `a touch drag did not bring row ${LAST} back: ${JSON.stringify(again.visible.slice(-3))}`);
  } finally {
    await tab.done();
  }
});

const LIST = `
  const sc = document.querySelector('#root div[style*="overflow"]');
  const canvas = sc.firstElementChild;
  const slots = () => [...canvas.children].filter((el) => !el.hidden);
  const shown = () => slots().map((el) => Number(el.querySelector('[data-index]').dataset.index)).sort((a, b) => a - b);
  const onScreen = () => {
    const b = sc.getBoundingClientRect();
    return slots().filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }).map((el) => Number(el.querySelector('[data-index]').dataset.index)).sort((a, b) => a - b);
  };
`;

test('a virtual list past the cap reaches its last row by the scrollbar and by scrollToIndex', { skip }, async () => {
  const tab = await open(`vanilla.html?rows=${ROWS}`);
  try {
    await tab.waitForSelector('#root [data-index]');
    const look = (body) => tab.evaluate(`(() => {${LIST}${body}})()`);
    assert.equal(await look('return canvas.offsetHeight;'), CAP);

    await tab.evaluate(() => void (document.querySelector('#root div[style*="overflow"]').scrollTop = 1e9));
    await tab.frames2();
    const bar = await look(`return { last: shown().at(-1), screen: onScreen(), text: [...canvas.querySelectorAll('[data-index]')].find((el) => el.dataset.index === '${LAST}')?.textContent };`);
    assert.equal(bar.last, LAST, `the bar at its end shows up to row ${bar.last}`);
    assert.ok(bar.screen.includes(LAST), `row ${LAST} is mounted but not on screen: ${JSON.stringify(bar.screen.slice(-3))}`);
    assert.equal(bar.text, `row ${LAST}`);

    for (const index of [0, 1_234_567, LAST]) {
      await tab.evaluate((i) => window.list.scrollToIndex(i), index);
      await tab.frames2();
      const out = await look('return onScreen();');
      assert.ok(out.includes(index), `scrollToIndex(${index}) left it off screen, showing ${out[0]}..${out.at(-1)}`);
    }
  } finally {
    await tab.done();
  }
});

test('a list that fits keeps the canvas, the scroll position and the row places it always had', { skip }, async () => {
  const tab = await open('vanilla.html?rows=100000');
  try {
    await tab.waitForSelector('#root [data-index]');
    await tab.evaluate(() => void (document.querySelector('#root div[style*="overflow"]').scrollTop = 123_456));
    await tab.frames2();
    const out = await tab.evaluate(
      `(() => {${LIST}
      return {
        canvas: canvas.offsetHeight,
        scrollTop: sc.scrollTop,
        off: slots().map((el) => ({ i: Number(el.querySelector('[data-index]').dataset.index), y: new DOMMatrix(el.style.transform).m42 })).filter((r) => r.y !== r.i * ${ROW}),
      };
    })()`,
    );
    assert.equal(out.canvas, 100_000 * ROW, 'a list that fits must keep the canvas it always had');
    assert.equal(out.scrollTop, 123_456, 'a list that fits must keep the scroll position it was given');
    assert.deepEqual(out.off, [], 'a list that fits must keep every row at index * rowHeight');
  } finally {
    await tab.done();
  }
});

test('a filter that brings a scrolled grid back under the cap leaves rows on screen, and so does taking it away', { skip }, async () => {
  const tab = await open('grid.html?rows=300000');
  try {
    await tab.waitForFunction(() => window.grid?.getRows().rows.length > 0, null, { timeout: 60_000 });
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 6_000_000));
    await tab.frames2();
    await tab.evaluate(() => {
      // Two of every three records, 200,000 rows: the bar's own place still exists on the shorter body, so the
      // browser moves nothing and sends no scroll event.
      const order = new Map();
      const nth = (record) => order.get(record) ?? order.set(record, order.size).get(record);
      window.grid.setQuery({ filter: (record) => nth(record) % 3 !== 0 });
    });
    await tab.frames2();
    const short = await read(tab, 'return { height: bodyEl.offsetHeight, rows: visible().length };');
    assert.ok(short.height < CAP, `the filtered rows fit, body ${short.height}`);
    assert.ok(short.rows > 5, `${short.rows} rows on screen after the filter`);
    await tab.evaluate(() => window.grid.setQuery({}));
    await tab.frames2();
    assert.ok((await read(tab, 'return visible().length;')) > 5, 'rows on screen after the filter is gone');
  } finally {
    await tab.done();
  }
});
