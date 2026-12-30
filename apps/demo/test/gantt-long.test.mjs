// A Gantt longer than a browser lays out, on either axis, on gantt-long.html. Measured 2026-12-26 on macOS 15:
// Chromium 159 and WebKit 26 stop laying an element out past 33,554,428 px; Firefox 146 gives an element taller
// than 17,895,698 px no height at all. The row pages here are 400,000 rows of 96 px (38,400,000 px) and the
// timeline pages 100 years at the hour zoom, 960 px a day (35,064,160 px), both past all three. Both panes must
// hold the window the one cap slides (`MAX_EXTENT_PX`), show and edit the last row, and reach the last day. A
// Gantt that fits must keep the body and the bar places it always had, and `ganttScene({ visible: true })` must hold
// the rows on screen.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default), Firefox or WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const ROWS = 400_000;
const RH = 96;
const LAST = ROWS - 1;
const CAP = 16_777_216;
/** Tasks of the timeline pages, spread over `YEARS`: few enough that every row is on screen at once. */
const BARS = 20;
const YEARS = 100;
const FITS = 2000;
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'GanttLongTest' })];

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

async function open(search) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt-long.html${search}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bars [data-id]'), null, { timeout: 180_000 });
  tab.done = () => context.close();
  await frames(tab);
  return tab;
}
const frames = async (tab) => {
  for (let k = 0; k < 2; k++) await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};

/**
 * In a Gantt page: the grid rows and the bars the reader can see, each with its place in the timeline pane, so a
 * pane that does not follow the grid shows as two different places for one row. Places are read off the elements,
 * not off `scrollTop`, because past the cap the two are no longer the same number.
 */
const VIEW = `
  const root = document.querySelector('.fs-gantt');
  const right = document.querySelector('.fs-gantt-right');
  const body = document.querySelector('.fs-gantt-body');
  const grid = document.querySelector('.fs-grid');
  const gridBody = document.querySelector('.fs-grid-body');
  const kids = [...grid.children];
  const heads = kids.slice(0, kids.indexOf(gridBody)).filter((el) => el.getAttribute('role') === 'row').length;
  const headH = Number(getComputedStyle(root).getPropertyValue('--fs-gantt-head').replace('px', ''));
  const pane = () => right.getBoundingClientRect();
  const onScreen = (y, x, w) => y + ROW > 0 && y < pane().height - headH && x + w > 0 && x < pane().width;
  /** Rows of the task grid on screen: display index and px down from the top of the row area. */
  const gridRows = () => [...gridBody.querySelectorAll(':scope > [role=row]')]
    .filter((el) => !el.hidden)
    .map((el) => ({ i: Number(el.getAttribute('aria-rowindex')) - 1 - heads, y: Math.round(el.getBoundingClientRect().top - pane().top - headH) }))
    .filter((r) => onScreen(r.y, 0, 1))
    .sort((a, b) => a.i - b.i);
  /** Bars on screen, by task id, in the same frame of reference. */
  const bars = () => [...document.querySelectorAll('.fs-gantt-bars [data-id]')]
    .map((el) => { const r = el.getBoundingClientRect(); const p = pane(); return { id: el.dataset.id, y: Math.round(r.top - p.top - headH), x: Math.round(r.left - p.left), w: Math.round(r.width) }; })
    .filter((b) => onScreen(b.y, b.x, b.w));
  /** The last row on screen with the bar of its own task, which is where the pane must draw it. */
  const lastPair = () => { const r = gridRows().at(-1); const b = r && bars().find((b) => b.id === 't' + r.i); return r && b ? { row: r.i, off: b.y - r.y } : r ? { row: r.i, off: null } : null; };
`;
const read = (tab, row, body) => tab.evaluate(`(() => { const ROW = ${row};${VIEW}${body}})()`);

const rowPage = () => open(`?tasks=${ROWS}&rowHeight=${RH}&years=0`);
const timePage = () => open(`?tasks=${BARS}&years=${YEARS}&zoom=hour&rowHeight=32`);
/** Presses at `from`, moves to `to` in ten steps, releases. */
async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / 10, from.y + ((to.y - from.y) * k) / 10);
  await tab.mouse.up();
}

test('a Gantt past the cap gives both panes the body a browser lays out', { skip }, async () => {
  const tab = await rowPage();
  try {
    const out = await read(tab, RH, 'return { timeline: body.offsetHeight, grid: gridBody.offsetHeight };');
    assert.equal(out.grid, CAP, 'task grid body');
    assert.equal(out.timeline, CAP, 'timeline body');
  } finally {
    await tab.done();
  }
});

test('a Gantt past the cap shows its last row in both panes, and the panes stay together as it scrolls', { skip }, async () => {
  const tab = await rowPage();
  try {
    // Where the pane draws a row's bar against its grid row, at the top of the page, where every browser agrees.
    const { off: faces } = await read(tab, RH, 'return lastPair();');
    assert.equal(typeof faces, 'number', 'no bar faces the last row on screen at the top of the page');

    await tab.evaluate(() => void (document.querySelector('.fs-gantt-right').scrollTop = 1e9));
    await frames(tab);
    const end = await read(tab, RH, 'return { pair: lastPair(), bars: bars().length };');
    assert.equal(end.pair?.row, LAST, `the bar at its end shows up to row ${end.pair?.row}, not ${LAST}`);
    // Within a pixel: Firefox keeps a scroll position in 1/60 px.
    assert.ok(Math.abs(end.pair.off - faces) <= 1, `the timeline draws row ${LAST} ${end.pair.off - faces} px from where the task grid does`);
    assert.ok(end.bars > 1, `${end.bars} bars on screen at the last row`);

    // Back up by wheel steps: every step moves both panes by its own distance, so the rows keep facing their bars.
    await tab.mouse.move(900, 400);
    for (let k = 0; k < 10; k++) {
      await tab.mouse.wheel(0, -400);
      await frames(tab);
    }
    const back = await read(tab, RH, 'return { pair: lastPair(), rows: gridRows().length };');
    assert.ok(back.pair.row < LAST, `ten wheel steps up left the view at row ${back.pair.row}`);
    assert.ok(Math.abs(back.pair.off - faces) <= 1, `the panes drifted ${back.pair.off - faces} px apart over the wheel steps`);

    // And `focusBar` reaches the last row from there, in both panes.
    assert.equal(await tab.evaluate((i) => window.gantt.focusBar(`t${i}`), LAST), true);
    await frames(tab);
    const to = await read(tab, RH, 'return lastPair();');
    assert.equal(to.row, LAST, 'focusBar did not bring the last row on screen');
    assert.ok(Math.abs(to.off - faces) <= 1, `focusBar left the panes ${to.off - faces} px apart`);
  } finally {
    await tab.done();
  }
});

test('a Gantt past the cap edits its last task by dragging its bar', { skip }, async () => {
  const tab = await rowPage();
  try {
    await tab.evaluate((i) => window.gantt.focusBar(`t${i}`), LAST);
    await frames(tab);
    const was = await tab.evaluate((i) => window.store.get(`t${i}`).start, LAST);
    const box = await tab.locator(`.fs-gantt-bar[data-id="t${LAST}"]`).boundingBox();
    assert.ok(box, `the last task's bar is on screen`);
    // Two days at the day zoom, 40 px a day.
    await drag(tab, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, { x: box.x + box.width / 2 + 80, y: box.y + box.height / 2 });
    await frames(tab);
    const now = await tab.evaluate((i) => window.store.get(`t${i}`).start, LAST);
    assert.ok(now > was, `the drag did not move the last task: ${was} to ${now}`);
    const left = await tab.evaluate((i) => parseFloat(document.querySelector(`.fs-gantt-bar[data-id="t${i}"]`).style.left), LAST);
    assert.ok(left >= 0 && left <= CAP, `the moved bar is drawn at ${left}, outside the body`);
  } finally {
    await tab.done();
  }
});

test('a timeline longer than the cap reaches its last day by the scrollbar and by scrollToTime', { skip }, async () => {
  const tab = await timePage();
  try {
    const start = await read(tab, 32, 'return { width: body.offsetWidth, bars: bars().map((b) => b.id) };');
    assert.equal(start.width, CAP, 'timeline body');
    assert.deepEqual(start.bars, ['t0'], 'the first task is on screen at the start of the scale');

    await tab.evaluate(() => void (document.querySelector('.fs-gantt-right').scrollLeft = 1e9));
    await frames(tab);
    const end = await read(tab, 32, 'return bars().map((b) => b.id);');
    assert.deepEqual(end, [`t${BARS - 1}`], `the bar at its end shows ${JSON.stringify(end)}, not the last task`);

    await tab.evaluate(() => void (document.querySelector('.fs-gantt-right').scrollLeft = 0));
    await frames(tab);
    await tab.evaluate((i) => window.gantt.scrollToTime(window.store.get(`t${i}`).start), BARS - 1);
    await frames(tab);
    const to = await read(tab, 32, 'return bars().map((b) => b.id);');
    assert.deepEqual(to, [`t${BARS - 1}`], `scrollToTime left the last task off screen, showing ${JSON.stringify(to)}`);
  } finally {
    await tab.done();
  }
});

test('a Gantt that fits keeps the body and the bar places it always had', { skip }, async () => {
  const tab = await open(`?tasks=${FITS}&rowHeight=32&years=1`);
  try {
    const out = await tab.evaluate(
      (rows) => {
        const body = document.querySelector('.fs-gantt-body');
        const width = Number(getComputedStyle(document.querySelector('.fs-gantt')).getPropertyValue('--fs-gantt-w').replace('px', ''));
        const off = [...document.querySelectorAll('.fs-gantt-bars [data-id]')]
          .map((el) => ({ id: el.dataset.id, left: parseFloat(el.style.left), want: window.gantt.xOf(window.store.get(el.dataset.id).start) }))
          .filter((b) => Math.abs(b.left - b.want) > 0.01);
        return { height: body.offsetHeight, width: body.offsetWidth, declared: width, rows: rows * 32, off, scroll: document.querySelector('.fs-gantt-right').scrollTop };
      },
      FITS,
    );
    assert.equal(out.height, out.rows, 'a Gantt that fits must keep the body it always had');
    assert.equal(out.width, out.declared, 'a Gantt that fits must keep the whole scale as its body');
    assert.ok(out.width < CAP, `the fitting page is ${out.width} px wide`);
    assert.deepEqual(out.off, [], 'a Gantt that fits must draw every bar at its own x');
    assert.equal(out.scroll, 0);
  } finally {
    await tab.done();
  }
});

test('a Gantt past the cap exports the rows it shows, not the rows the element is scrolled to', { skip }, async () => {
  const tab = await rowPage();
  try {
    await tab.evaluate((bytes) => void (window.fonts = [window.output.readFont(new Uint8Array(bytes))]), FONT);
    await tab.evaluate(() => void (document.querySelector('.fs-gantt-right').scrollTop = 1e9));
    await frames(tab);
    // The scene of what is on screen: past the cap the pane's own `scrollTop` names a row near the middle instead.
    const names = await tab.evaluate(() => {
      const scene = window.output.ganttScene(window.gantt, { fonts: window.fonts, visible: true });
      const out = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'text' && i.text.startsWith('Task ')) out.push(i.text);
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      return out;
    });
    assert.ok(names.includes(`Task ${ROWS}`), `the export of the last rows holds ${JSON.stringify(names.slice(0, 3))}`);
    assert.ok(names.length < 40, `${names.length} rows exported for one screen`);
  } finally {
    await tab.done();
  }
});
