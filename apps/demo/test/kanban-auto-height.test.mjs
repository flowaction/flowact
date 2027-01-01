// Cards as tall as their content (`cardHeight: 'auto'`), on the demo's `?height=auto` board of one to twelve phrases a
// card: on all five pages no card is cut or overlaps another and only the cards near the screen are in the page; the
// place being read stays still while cards above it are measured; a changed text moves the cards below it; the keys
// reach a card never drawn; a mouse, a pen, a touch and a keyboard drag land where the drop place shows; collapsing and
// `setCardHeight` keep their place; `kanbanScene` draws the screen's heights; and 5,000 cards scroll with no frame over
// 50 ms. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const FRAME_MS = 50;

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

/** Three frames: one that measures, one that draws the cards that came into view by it, and one that measures those. */
const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))))));

async function open(name = 'kanban', query = '', context = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...context });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  // An observer loop is an error event of the window and no exception.
  await page.addInitScript(() => {
    window.faults = [];
    window.addEventListener('error', (e) => window.faults.push(e.message));
  });
  await page.goto(`${base}/${name}.html?height=auto${query}`);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  await settle(page);
  return page;
}
async function close(page) {
  assert.deepEqual([page.errors, await page.evaluate(() => window.faults)], [[], []]);
  await page.close();
}

/** The mounted cards of the cell at `index`, top to bottom, and its drop place as id null. */
const cardsOf = (page, index = 0) =>
  page.evaluate((index) => {
    const cell = document.querySelectorAll('.fs-kb-cell')[index];
    return [...cell.querySelectorAll('.fs-kb-card, .fs-kb-slot')]
      .map((e) => ({ id: e.matches('.fs-kb-slot') ? null : Number(e.dataset.id), pos: Number(e.getAttribute('aria-posinset')), top: e.getBoundingClientRect().top, height: e.getBoundingClientRect().height, cut: e.scrollHeight - e.clientHeight }))
      .sort((a, b) => a.top - b.top);
  }, index);
/** Checks that cards next to each other in the cell stand 8 px apart, less the part of a px the board rounds up. */
function stacked(cards, message) {
  for (const [i, c] of cards.entries()) {
    assert.ok(c.cut <= 0, `${message}: card ${c.id} is cut by ${c.cut}`);
    const next = cards[i + 1];
    if (!next || (c.id !== null && next.id !== null && next.pos !== c.pos + 1)) continue;
    const gap = next.top - c.top - c.height;
    assert.ok(gap >= 7.9 && gap < 9.1, `${message}: ${gap} px between ${c.id} and ${next.id}`);
  }
}
const scrollTo = (page, top, index = 0) => page.evaluate(([top, index]) => void (document.querySelectorAll('.fs-kb-cell')[index].scrollTop = top), [top, index]);
const box = (page, selector) => page.$eval(selector, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const order = (page, column = 'backlog', lane = 'alpha') => page.evaluate(([c, l]) => [...window.kanban.getBoard().cell(c, l).ids], [column, lane]);

test('every page stacks cards of their own heights, at the top and after a jump, and draws only those near the screen', { skip }, async () => {
  for (const name of ['kanban', 'kanban-react', 'kanban-vue', 'kanban-svelte', 'kanban-angular']) {
    const page = await open(name);
    const first = await cardsOf(page);
    stacked(first, name);
    assert.ok(new Set(first.map((c) => Math.round(c.height))).size > 2, `${name}: heights ${first.map((c) => c.height)}`);
    await scrollTo(page, 40_000);
    await settle(page);
    const later = await cardsOf(page);
    // The card with the tab stop stays in the page at its place far above.
    stacked(later.filter((c) => c.pos > 1), `${name} after a jump`);
    assert.ok(later.length > 2 && later.length < 30, `${name}: ${later.length} cards in the page`);
    await close(page);
  }
});

test('the cards being read stay still while cards above them are measured', { skip }, async () => {
  const page = await open();
  await scrollTo(page, 40_000);
  await settle(page);
  // Up by less and by more than what is drawn ahead, over cards never measured.
  for (const by of [90, 150, 90, 320, 150, 320, 90]) {
    const before = await cardsOf(page);
    await page.evaluate((by) => void (document.querySelector('.fs-kb-cell').scrollTop -= by), by);
    await settle(page);
    const after = new Map((await cardsOf(page)).map((c) => [c.id, c]));
    const cell = await box(page, '.fs-kb-cell');
    const read = before.find((c) => c.pos > 1 && c.top >= cell.y && after.has(c.id) && after.get(c.id).top < cell.y + cell.height);
    if (read) assert.ok(Math.abs(after.get(read.id).top - read.top - by) < 1, `up by ${by} moved card ${read.id} by ${after.get(read.id).top - read.top}`);
    stacked([...after.values()].filter((c) => c.pos > 1), `up by ${by}`);
  }
  await close(page);
});

test('a changed text and a changed font move the cards below, and a write above the view moves nothing in it', { skip }, async () => {
  const page = await open();
  const [a] = await cardsOf(page);
  const write = (id, title) => page.evaluate(([id, title]) => window.store.transact((d) => d.update(id, { title })), [id, title]);
  await write(a.id, 'Long '.repeat(120));
  await settle(page);
  const grown = await cardsOf(page);
  stacked(grown, 'after a write');
  assert.ok(grown[0].height > a.height + 20 && grown[0].top === a.top, 'the first card grows down');
  await page.evaluate(() => document.querySelector('.fs-kb').style.setProperty('font-size', '20px'));
  await settle(page);
  stacked(await cardsOf(page), 'after a font change');

  // Past the first card as the larger font made it, so the write is above the view.
  await scrollTo(page, (await cardsOf(page))[0].height + 60);
  await settle(page);
  const cell = await box(page, '.fs-kb-cell');
  const view = await cardsOf(page);
  const first = view.find((c) => c.id === a.id);
  assert.ok(first.top + first.height < cell.y, 'the first card is above the view');
  const before = view.find((c) => c.id !== a.id && c.top + c.height > cell.y);
  await write(a.id, 'Short');
  await settle(page);
  const after = (await cardsOf(page)).find((c) => c.id === before.id);
  assert.ok(Math.abs(after.top - before.top) < 1, `the card in view moved by ${after.top - before.top}`);
  await close(page);
});

test('End and the arrows bring cards never drawn into view and keep focus on them', { skip }, async () => {
  for (const name of ['kanban', 'kanban-react']) {
    const page = await open(name, '&rows=600');
    const ids = await order(page);
    await page.focus(`.fs-kb-card[data-id="${ids[0]}"]`);
    for (const [key, id] of [['End', ids.at(-1)], ['ArrowUp', ids.at(-2)], ['ArrowUp', ids.at(-3)], ['Home', ids[0]], ['ArrowDown', ids[1]]]) {
      await page.keyboard.press(key);
      await settle(page);
      const at = await page.evaluate(() => {
        const card = document.activeElement;
        const r = card.getBoundingClientRect();
        const c = card.closest('.fs-kb-cell').getBoundingClientRect();
        return { id: Number(card.dataset.id), top: r.top - c.top, bottom: c.bottom - r.bottom };
      });
      assert.equal(at.id, id, `${name}: ${key}`);
      assert.ok(at.top >= 0 && at.bottom >= 0, `${name}: ${key} leaves the card out of view: ${JSON.stringify(at)}`);
    }
    await close(page);
  }
});

/** Drags the second card of the first cell below the card at `to` in the same cell, with `input`. */
async function drag(page, input, from, to) {
  const start = { x: from.x + 40, y: from.y + 10 };
  const end = { x: to.x + 60, y: to.y + to.height * 0.75 };
  const steps = Array.from({ length: 6 }, (_, i) => ({ x: start.x + ((end.x - start.x) * (i + 1)) / 6, y: start.y + ((end.y - start.y) * (i + 1)) / 6 }));
  if (input === 'mouse') {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const p of steps) await page.mouse.move(p.x, p.y);
    return () => page.mouse.up();
  }
  const cdp = await page.context().newCDPSession(page);
  if (input === 'pen') {
    const pen = (type, p, buttons = 1) => cdp.send('Input.dispatchMouseEvent', { type, ...p, pointerType: 'pen', button: 'left', buttons, clickCount: 1 });
    await pen('mousePressed', start);
    for (const p of steps) await pen('mouseMoved', p);
    return () => pen('mouseReleased', end, 0);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await page.waitForSelector('.fs-kb-ghost');
  for (const p of steps) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('a drag shows a drop place as tall as its card and lands there, by mouse, pen, touch and keys', { skip }, async (t) => {
  for (const input of ['mouse', 'pen', 'touch']) {
    if (input !== 'mouse' && !cdpGate(t)) return;
    const page = await open('kanban', '', input === 'touch' ? { hasTouch: true } : {});
    const ids = await order(page);
    const [first, second, third] = await Promise.all(ids.slice(0, 3).map((id) => box(page, `.fs-kb-card[data-id="${id}"]`)));
    const drop = await drag(page, input, first, third.y + third.height < 600 ? third : second);
    await settle(page);
    const cards = await cardsOf(page);
    stacked(cards, `${input} drag`);
    const slot = cards.find((c) => c.id === null);
    assert.ok(Math.abs(slot.height - first.height) <= 1, `${input}: the drop place is ${slot.height} px for a card of ${first.height}`);
    const above = cards[cards.indexOf(slot) - 1].id;
    await drop();
    await settle(page);
    const now = await order(page);
    assert.equal(now[now.indexOf(ids[0]) - 1], above, `${input}: lands below the card the drop place stood under`);
    stacked(await cardsOf(page), `${input} drop`);
    await close(page);
  }
  const page = await open();
  const ids = await order(page);
  await page.focus(`.fs-kb-card[data-id="${ids[0]}"]`);
  for (const key of ['Space', 'End']) await page.keyboard.press(key);
  await settle(page);
  const view = await box(page, '.fs-kb-cell');
  const slot = await box(page, '.fs-kb-slot');
  assert.ok(slot.y >= view.y && slot.y + slot.height <= view.y + view.height + 1, 'the drop place at the end is in view');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await settle(page);
  assert.deepEqual((await order(page)).slice(-3), [ids.at(-2), ids[0], ids.at(-1)]);
  assert.equal(await page.evaluate(() => Number(document.activeElement.dataset.id)), ids[0]);
  await close(page);
});

test('a drag held at the edge scrolls the cell over cards never measured, and drops under the pointer', { skip }, async () => {
  const page = await open();
  const ids = await order(page);
  const from = await box(page, `.fs-kb-card[data-id="${ids[0]}"]`);
  const cell = await box(page, '.fs-kb-cell');
  await page.mouse.move(from.x + 40, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, cell.y + cell.height - 8, { steps: 4 });
  await page.waitForFunction(() => document.querySelector('.fs-kb-cell').scrollTop > 1500);
  await page.mouse.move(from.x + 60, cell.y + cell.height / 2);
  await settle(page);
  const cards = await cardsOf(page);
  stacked(cards, 'edge scroll');
  const slot = cards.find((c) => c.id === null);
  const y = cell.y + cell.height / 2;
  const nearest = Math.max(...cards.map((c) => c.height));
  assert.ok(slot.top - nearest < y && slot.top + slot.height + nearest > y, `the drop place at ${slot.top} is by the pointer at ${y}`);
  await page.mouse.up();
  await close(page);
});

test('selection, limits, collapsing, relations and setCardHeight work as with one height', { skip }, async () => {
  const page = await open('kanban', '&relations=1&dates=1');
  stacked(await cardsOf(page), 'with dates');
  const ids = await order(page);
  await page.click(`.fs-kb-card[data-id="${ids[0]}"]`, { position: { x: 30, y: 8 } });
  await page.click(`.fs-kb-card[data-id="${ids[1]}"]`, { position: { x: 30, y: 8 }, modifiers: ['Shift'] });
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), ids.slice(0, 2));
  assert.ok(await page.$('.fs-kb-rel'), 'a related card has its count');
  assert.ok(await page.$('.fs-kb-colhead[data-wip=blocked]'), 'a column at its limit is marked');
  await page.evaluate(() => window.kanban.setCollapsed('column', 'backlog', true));
  await page.evaluate(() => window.kanban.setCollapsed('column', 'backlog', false));
  await settle(page);
  stacked(await cardsOf(page), 'after a collapse');

  await scrollTo(page, 3000);
  await settle(page);
  const top = () =>
    page.evaluate(() => {
      const cell = document.querySelector('.fs-kb-cell');
      const y = cell.getBoundingClientRect().top;
      return Number([...cell.querySelectorAll('.fs-kb-card')].map((e) => [e.getBoundingClientRect(), e.dataset.id]).filter(([r]) => r.bottom > y).sort((a, b) => a[0].top - b[0].top)[0][1]);
    });
  const was = await top();
  await page.evaluate(() => window.demo.cardHeight(56));
  await settle(page);
  assert.equal(await top(), was, 'to one height');
  assert.ok((await cardsOf(page)).every((c) => c.height === 56));
  await page.evaluate(() => window.demo.cardHeight('auto'));
  await settle(page);
  assert.equal(await top(), was, 'and back');
  stacked((await cardsOf(page)).filter((c) => c.pos > 1), 'and back');
  await close(page);
});

test('kanbanScene draws every card at the height it has on screen, and breaks pages where no card is cut', { skip }, async () => {
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { createKanban, kanbanScene } from './packages/kanban/src/index.ts';", "export { createStore } from './packages/data/src/index.ts';", "export { readFont } from './packages/export/src/index.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  await page.setContent('<div id="c" style="height:860px"></div>');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  // Narrow glyphs, so the screen's text needs the most room and its heights are the scene's.
  const font = Array.from(testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 200])) }));
  const { screen, scene, rows } = await page.evaluate(async (font) => {
    const { createKanban, createStore, kanbanScene, readFont } = globalThis.FS;
    const records = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, title: 'word '.repeat(4 + ((i * 29) % 60)).trim(), status: i % 2 ? 'b' : 'a', order: `a${i}` }));
    const kanban = createKanban(document.getElementById('c'), {
      store: createStore({ getId: (r) => r.id, records }),
      column: 'status', columns: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], rank: 'order',
      cardHeight: 'auto', laneHeight: 800,
      card: (el) => ({ update: (r) => void (el.textContent = r.title), destroy() {} }),
    });
    await new Promise((r) => setTimeout(r, 200));
    const grid = document.querySelector('.fs-kb-grid').getBoundingClientRect();
    const screen = [...document.querySelectorAll('.fs-kb-card')].map((e) => { const r = e.getBoundingClientRect(); return [r.top - grid.top, r.height]; });
    const scene = kanbanScene(kanban, { fonts: [readFont(new Uint8Array(font))] });
    const cards = [];
    const walk = (items) => items.forEach((i) => (i.kind === 'clip' ? cards.push([i.y, i.height]) : i.kind === 'group' && walk(i.items)));
    walk(scene.items);
    return { screen, scene: cards, rows: scene.bands.rows };
  }, font);
  const sorted = (list) => list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  assert.equal(scene.length, 8);
  sorted(scene).forEach(([y, h], i) => {
    const [top, height] = sorted(screen)[i];
    assert.ok(Math.abs(y - top) <= 1 && Math.abs(h - height) <= 1, `card at ${y}, ${h} px, on screen at ${top}, ${height} px`);
  });
  for (const r of rows) assert.ok(scene.every(([y, h]) => r <= y || r >= y + h), `a page break at ${r} cuts a card`);
  await page.close();
});

test(`5,000 cards in 6 columns scroll with no frame over ${FRAME_MS} ms`, { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const page = await open('kanban', '&rows=5000&lanes=1');
  const cell = await box(page, '.fs-kb-cell');
  await page.mouse.move(cell.x + 40, cell.y + 40);
  await page.evaluate(() => {
    window.frames = [];
    let last = performance.now();
    const tick = (now) => {
      window.frames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  for (let i = 0; i < 60; i++) await page.mouse.wheel(0, i < 40 ? 400 : -700);
  await settle(page);
  // The first frame counts from the evaluate call.
  const frames = (await page.evaluate(() => window.frames)).slice(1).sort((a, b) => b - a);
  t.diagnostic(`longest frames: ${frames.slice(0, 5).map((ms) => ms.toFixed(1)).join(', ')} ms of ${frames.length}`);
  assert.ok(frames[0] <= FRAME_MS, `longest frame ${frames[0].toFixed(1)} ms`);
  stacked((await cardsOf(page)).filter((c) => c.pos > 1), 'after the scroll');
  await close(page);
});
