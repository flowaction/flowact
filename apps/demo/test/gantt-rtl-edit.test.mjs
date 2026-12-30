// Gantt RTL edits: every bar gesture and keyboard edit on gantt-rtl.html, mirrored, saves what the same
// gesture saves on gantt.html; an edge-held drag scrolls toward later times; axe stays clean. Real mouse and keyboard.
// Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAY_PX = 40;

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(page, search, center) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await tab.evaluate((ids) => {
    const r = document.querySelector('.fs-gantt-right');
    const ts = ids.map((id) => window.store.get(id));
    const mid = (Math.min(...ts.map((t) => t.start)) + Math.max(...ts.map((t) => t.end))) / 2;
    const x = window.gantt.xOf(mid) - r.clientWidth / 2;
    r.scrollLeft = getComputedStyle(r).direction === 'rtl' ? x - (r.scrollWidth - r.clientWidth) : x;
    window.saved = [];
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  }, center);
  await frames(tab);
  tab.done = async () => {
    assert.deepEqual(errors, [], `${page} page errors`);
    await context.close();
  };
  return tab;
}

const sides = (rtl) => ({
  start: (b) => (rtl ? b.x + b.width : b.x),
  end: (b) => (rtl ? b.x : b.x + b.width),
  later: (x, d) => (rtl ? x - d : x + d),
});
const mirror = (key) => key.replace(/Arrow(Left|Right)/, (_, s) => `Arrow${s === 'Left' ? 'Right' : 'Left'}`);

const box = async (locator, why) => {
  const b = await locator.boundingBox();
  assert.ok(b, why);
  return b;
};
const bar = (tab, id) => box(tab.locator(`.fs-gantt-bar[data-id="${id}"]`), `bar ${id} on screen`);
const segment = (tab, id, k) => box(tab.locator(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`).nth(k), `segment ${k + 1} of ${id}`);
const mid = (b) => b.y + b.height / 2;

async function drag(tab, from, to, steps = 10) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  await tab.mouse.up();
}

async function sameDiff({ search, center, act }) {
  const saved = [];
  for (const page of ['gantt.html', 'gantt-rtl.html']) {
    const tab = await open(page, search, center);
    try {
      await act(tab, page === 'gantt-rtl.html');
      await frames(tab);
      saved.push(await tab.evaluate(() => window.saved));
    } finally {
      await tab.done();
    }
  }
  const [ltr, rtl] = saved;
  assert.ok(ltr.length > 0, 'the LTR gesture saves');
  assert.deepEqual(rtl, ltr, 'the mirrored RTL gesture saves the LTR diff');
  return ltr;
}

const pointer = {
  'bar move': { search: '', center: ['t4'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const b = await bar(tab, 't4');
    const from = { x: later(start(b), b.width / 2), y: mid(b) };
    await drag(tab, from, { x: later(from.x, 2 * DAY_PX), y: from.y });
  } },
  'end resize': { search: '', center: ['t4'], act: async (tab, rtl) => {
    const { end, later } = sides(rtl);
    const b = await bar(tab, 't4');
    const from = { x: later(end(b), -2), y: mid(b) };
    await drag(tab, from, { x: later(from.x, DAY_PX), y: from.y });
  } },
  'start resize': { search: '', center: ['t4'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const b = await bar(tab, 't4');
    const from = { x: later(start(b), 2), y: mid(b) };
    await drag(tab, from, { x: later(from.x, -DAY_PX), y: from.y });
  } },
  progress: { search: '', center: ['t6'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const b = await bar(tab, 't6');
    await tab.mouse.move(b.x + b.width / 2, mid(b));
    const g = await box(tab.locator('.fs-gantt-grip:not([hidden])'), 'progress handle shown');
    await drag(tab, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: later(start(b), b.width * 0.75), y: g.y + g.height / 2 });
  } },
  'segment move': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const s = await segment(tab, 't13', 0);
    const from = { x: later(start(s), s.width / 2), y: mid(s) };
    await drag(tab, from, { x: later(from.x, DAY_PX), y: from.y });
  } },
  'segment end resize': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { end, later } = sides(rtl);
    const s = await segment(tab, 't13', 1);
    const from = { x: later(end(s), -2), y: mid(s) };
    await drag(tab, from, { x: later(from.x, DAY_PX), y: from.y });
  } },
  'segment start resize': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const s = await segment(tab, 't13', 1);
    const from = { x: later(start(s), 2), y: mid(s) };
    await drag(tab, from, { x: later(from.x, DAY_PX), y: from.y });
  } },
  'gap line move': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { start, end, later } = sides(rtl);
    const [s1, s2] = [await segment(tab, 't13', 0), await segment(tab, 't13', 1)];
    const from = { x: (end(s1) + start(s2)) / 2, y: mid(s1) };
    await drag(tab, from, { x: later(from.x, DAY_PX), y: from.y });
  } },
  'double-click split': { search: '?split', center: ['t14'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const b = await bar(tab, 't14');
    // 3 px past the midnight two days after the start, so the cut snaps to that day's work start.
    const px = await tab.evaluate((dayPx) => {
      const t = window.store.get('t14').start;
      return ((Math.floor(t / 1440) * 1440 + 2 * 1440 - t) / 1440) * dayPx + 3;
    }, DAY_PX);
    await tab.mouse.dblclick(later(start(b), px), mid(b));
  }, check: (saved) => assert.equal(saved[0].find((c) => c.id === 't14').after.segments.length, 2, 't14 split in two') },
  'double-click join of the later gap': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { start, end } = sides(rtl);
    const s2 = await segment(tab, 't13', 1);
    await tab.mouse.dblclick(s2.x + s2.width / 2, mid(s2));
    await frames(tab);
    const [a, b] = [await segment(tab, 't13', 1), await segment(tab, 't13', 2)];
    await tab.mouse.dblclick((end(a) + start(b)) / 2, mid(a));
  } },
  // The segments hold the same work, so a drop in the gap reads the same from either end; a fifth into the second does not.
  'split progress': { search: '?split', center: ['t13'], act: async (tab, rtl) => {
    const { start, later } = sides(rtl);
    const [s1, s2] = [await segment(tab, 't13', 0), await segment(tab, 't13', 1)];
    await tab.mouse.move(s1.x + s1.width / 2, mid(s1));
    const g = await box(tab.locator('.fs-gantt-grip:not([hidden])'), 'progress handle shown');
    await drag(tab, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: later(start(s2), s2.width / 5), y: g.y + g.height / 2 });
  }, check: (saved) => assert.equal(saved[0].find((c) => c.id === 't13').after.progress, 0.6) },
};
for (const [source, side, target, toSide, type] of [['t14', 'end', 't10', 'start', 'FS'], ['t10', 'start', 't14', 'start', 'SS'], ['t14', 'end', 't10', 'end', 'FF'], ['t14', 'start', 't10', 'end', 'SF']]) {
  pointer[`${type} link`] = { search: '', center: [source, target], act: async (tab, rtl) => {
    const { start, end, later } = sides(rtl);
    const b = await bar(tab, source);
    await tab.mouse.move(b.x + b.width / 2, mid(b));
    const h = await box(tab.locator(`.fs-gantt-handle[data-side="${side}"]:not([hidden])`), `${side} handle of ${source}`);
    const t = await bar(tab, target);
    const inset = Math.min(4, t.width / 4);
    await drag(tab, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: toSide === 'start' ? later(start(t), inset) : later(end(t), -inset), y: mid(t) }, 12);
  } };
}

for (const [name, c] of Object.entries(pointer)) {
  test(`RTL pointer ${name}: the mirrored gesture saves the LTR diff`, { skip }, async () => {
    c.check?.(await sameDiff(c));
  });
}

const keys = (id, list, { segment = false } = {}) => async (tab, rtl) => {
  await tab.evaluate((id) => window.gantt.focusBar(id), id);
  if (segment) await tab.keyboard.press(']');
  for (const k of list) await tab.keyboard.press(rtl ? mirror(k) : k);
};
const keyboard = {
  'move mode': { search: '', center: ['t4'], act: keys('t4', ['Enter', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Shift+ArrowRight', 'Enter']) },
  'start resize': { search: '', center: ['t14'], act: keys('t14', ['Enter', 'Alt+ArrowRight', 'Enter']) },
  'end resize back': { search: '', center: ['t14'], act: keys('t14', ['Enter', 'Shift+ArrowLeft', 'Enter']) },
  progress: { search: '', center: ['t6'], act: keys('t6', ['p', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Shift+ArrowLeft', 'Enter']) },
  'link type': { search: '', center: ['t14', 't10'], act: keys('t14', ['l', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'Enter']) },
  'segment move': { search: '?split', center: ['t13'], act: keys('t13', ['Enter', 'ArrowRight', 'Shift+ArrowRight', 'Enter'], { segment: true }) },
  'row out and in': { search: '', center: ['t5'], act: async (tab, rtl) => {
    await tab.locator('.fs-grid-toggle + span', { hasText: /^Site safety walk$/ }).click();
    for (const k of ['Alt+ArrowLeft', 'Alt+ArrowRight']) await tab.keyboard.press(rtl ? mirror(k) : k);
  } },
};
for (const [name, c] of Object.entries(keyboard)) {
  test(`RTL keyboard ${name}: the mirrored arrows save the LTR diff`, { skip }, async () => {
    await sameDiff(c);
  });
}

test('RTL move mode: ArrowLeft moves the bar left on screen and later in time', { skip }, async () => {
  const tab = await open('gantt-rtl.html', '', ['t4']);
  try {
    const before = await bar(tab, 't4');
    const start = await tab.evaluate(() => window.store.get('t4').start);
    await tab.evaluate(() => window.gantt.focusBar('t4'));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowLeft');
    await frames(tab);
    assert.ok((await bar(tab, 't4')).x < before.x, 'the bar is drawn further left');
    await tab.keyboard.press('Enter');
    assert.ok((await tab.evaluate(() => window.store.get('t4').start)) > start, 'the saved start is later');
  } finally {
    await tab.done();
  }
});

test('a bar drag held at the left edge of the RTL timeline scrolls left, to later times, and drops later', { skip }, async () => {
  const tab = await open('gantt-rtl.html', '', ['t4']);
  try {
    const pane = await box(tab.locator('.fs-gantt-right'), 'timeline pane');
    const scroll = () => tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollLeft);
    const sl = await scroll();
    const start = await tab.evaluate(() => window.store.get('t4').start);
    const b = await bar(tab, 't4');
    await tab.mouse.move(b.x + b.width / 2, mid(b));
    await tab.mouse.down();
    await tab.mouse.move(pane.x + 4, mid(b), { steps: 10 });
    await tab.waitForFunction((sl) => document.querySelector('.fs-gantt-right').scrollLeft < sl - 200, sl);
    await tab.mouse.move(pane.x + pane.width / 2, mid(b), { steps: 4 });
    await tab.mouse.up();
    assert.ok((await scroll()) < sl, 'scrolled left');
    assert.ok((await tab.evaluate(() => window.store.get('t4').start)) > start, 'dropped later');
  } finally {
    await tab.done();
  }
});

test('axe finds no serious or critical violation on the RTL page during a keyboard move and a keyboard link', { skip }, async () => {
  const tab = await open('gantt-rtl.html', '', ['t4']);
  try {
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const audit = async (why) => {
      const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
      assert.deepEqual(v, [], why);
    };
    await tab.evaluate(() => window.gantt.focusBar('t4'));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowLeft');
    await audit('move mode');
    await tab.keyboard.press('Escape');
    await tab.keyboard.press('l');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('ArrowLeft');
    await audit('link mode');
    await tab.keyboard.press('Escape');
  } finally {
    await tab.done();
  }
});
