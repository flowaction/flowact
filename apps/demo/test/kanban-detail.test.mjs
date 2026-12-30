// Kanban detail checks with real pointer and keyboard input, on kanban.html (10,000 cards,
// 6 columns, 4 lanes, WIP limits) and on test/kanban-fixture (a board without lanes, an empty column, a
// column at its blocking limit, `?cards=` and `?shape=nested` modes). Builds both into temp dirs. Needs
// Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

const servers = [];
let browser, demoBase, fixtureBase;
before(async () => {
  if (skip) return;
  const host = async (dir, name) => {
    const server = await serve(dir);
    servers.push(server);
    return `http://127.0.0.1:${server.address().port}/${name}`;
  };
  const dir = fixtureDist('kanban-fixture');
  demoBase = await host(demoDist(), 'kanban.html');
  fixtureBase = await host(dir, 'index.html');
  browser = await launch();
});
after(async () => {
  await browser?.close();
  for (const s of servers) s.close();
});

async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  page.errors = errors;
  return page;
}
const demo = (query = '') => open(demoBase + query);
const board = (query = '') => open(fixtureBase + query);

const laneCell = (column, lane) => `[role=list][aria-label^="${column}, Team ${lane},"]`;
const columnCell = (column) => `[role=list][aria-label^="${column},"]`;
/** Card ids mounted in the cell `sel`, in list order. */
const idsIn = (page, sel) =>
  page.$$eval(`${sel} .fs-kb-card`, (els) =>
    els.map((e) => [Number(e.getAttribute('aria-posinset')), Number(e.dataset.id)]).sort((a, b) => a[0] - b[0]).map(([, id]) => id));
const cellIds = (page, column, lane) => idsIn(page, laneCell(column, lane));
const record = (page, id) => page.evaluate((id) => window.store.get(id), id);
const place = (page, id) => record(page, id).then((r) => [r.status, r.team]);
const version = (page) => page.evaluate(() => window.store.version);
const card = (page, id) => page.$(`.fs-kb-card[data-id="${id}"]`);
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = (page) => page.$eval('.fs-kb [role=status]', (e) => e.textContent.replaceAll('\u200B', ''));
const notice = (page) => page.$eval('.fs-kb-notice', (e) => (e.hidden ? null : e.textContent));
const active = (page) => page.evaluate(() => {
  const e = document.activeElement;
  return e.dataset.id ?? e.getAttribute('name') ?? e.getAttribute('aria-label') ?? e.localName;
});
const takeEvents = (page) => page.evaluate(() => window.events.splice(0).filter(([name]) => name !== 'focusChange'));
const centre = async (page, sel) => {
  const b = await (await page.$(sel)).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};

/** Presses on card `id` and moves in steps to (`x`, `y`); releases unless `release` is false. */
async function drag(page, id, x, y, release = true) {
  const box = await (await card(page, id)).boundingBox();
  await page.mouse.move(box.x + 30, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 30, { steps: 2 });
  await page.mouse.move(x, y, { steps: 8 });
  if (release) await page.mouse.up();
}
async function frontOf(page, id) {
  const box = await (await card(page, id)).boundingBox();
  return [box.x + 40, box.y + 6];
}

test('keyboard drag on a board without lanes: Enter drops into an empty column instead of opening the editor', { skip }, async () => {
  const page = await board();
  assert.ok((await page.$('.fs-kb-lanehead')) === null, 'no lane headers');
  assert.deepEqual(await page.$$eval('.fs-kb [role=list]', (els) => els.map((e) => e.getAttribute('aria-label'))), ['To do, 2 cards', 'Open, 0 cards', 'Full, 2 cards']);
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Picked up Task 2. To do, position 2 of 2. Arrow keys move, Space drops, Escape cancels.');
  await page.keyboard.press('ArrowDown');
  assert.equal(await live(page), 'To do, position 2 of 2.', 'down from the last slot stays: no lane below');
  await page.keyboard.press('ArrowRight');
  assert.equal(await live(page), 'Open, position 1 of 1.');
  await page.keyboard.press('Enter');
  assert.ok((await page.$('dialog[open]')) === null, 'Enter during a drag does not open the editor');
  assert.equal(await live(page), 'Dropped Task 2 in Open, position 1 of 1.');
  assert.equal((await record(page, 2)).status, 'open');
  assert.deepEqual(await idsIn(page, columnCell('Open')), [2]);
  assert.equal(await page.getAttribute(columnCell('Open'), 'aria-label'), 'Open, 1 card');
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="2"]', 'aria-setsize'), '1');
  assert.equal(await active(page), '2', 'focus stays on the dropped card');
  assert.ok((await page.$('.fs-kb-slot')) === null);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a pointer drop into an empty cell lands at its first position', { skip }, async () => {
  const page = await board();
  await drag(page, 1, ...(await centre(page, columnCell('Open'))));
  assert.equal((await record(page, 1)).status, 'open');
  assert.deepEqual(await idsIn(page, columnCell('Open')), [1]);
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="1"]', 'aria-posinset'), '1');
  assert.equal(await active(page), '1', 'focus stays on the dropped card');
  assert.deepEqual(await idsIn(page, columnCell('To do')), [2]);
  assert.equal(await notice(page), null);
  assert.equal(await page.evaluate(() => window.store.canUndo), true);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a keyboard drop back where the card was says it did not move and writes nothing', { skip }, async () => {
  const page = await demo();
  const v = await version(page);
  await takeEvents(page);
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Pick vent supplier, #2 · 1 pts did not move: still at Backlog, Team alpha, position 2 of 1000.');
  assert.equal(await version(page), v, 'no store write');
  assert.equal(await page.evaluate(() => window.store.canUndo), false, 'no undo step');
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [2], via: 'keyboard' }], ['dragCancel', { ids: [2], via: 'keyboard' }]]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.equal(await active(page), '2');
  assert.equal(await notice(page), null);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a pointer drop back where the card was says it did not move and writes nothing', { skip }, async () => {
  const page = await demo();
  const v = await version(page);
  await takeEvents(page);
  await drag(page, 2, ...(await frontOf(page, 2)));
  assert.equal(await live(page), 'Pick vent supplier, #2 · 1 pts did not move: still at Backlog, Team alpha, position 2 of 1000.');
  assert.equal(await version(page), v, 'no store write');
  assert.equal(await page.evaluate(() => window.store.canUndo), false, 'no undo step');
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [2], via: 'pointer' }], ['dragCancel', { ids: [2], via: 'pointer' }]]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.equal(await active(page), '2');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('with a filter hiding the next card, a keyboard drop back where the card was writes nothing', { skip }, async () => {
  const page = await demo();
  await page.evaluate(() => window.kanban.setFilter((t) => t.id !== 2));
  await frame(page);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 2), [1, 3]);
  const v = await version(page);
  await takeEvents(page);
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Sign-off and freeze, #1 · 7 pts did not move: still at Backlog, Team alpha, position 1 of 999.');
  assert.equal(await version(page), v, 'no store write');
  assert.equal(await page.evaluate(() => window.store.canUndo), false, 'no undo step');
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [1], via: 'keyboard' }], ['dragCancel', { ids: [1], via: 'keyboard' }]]);
  await page.evaluate(() => window.kanban.setFilter(undefined));
  await frame(page);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3], 'the hidden card keeps its place');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Tab during a keyboard drag cancels it and moves focus on as Tab from the card does', { skip }, async () => {
  const page = await demo();
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Tab');
  const next = await active(page);
  assert.notEqual(next, '2');

  await page.focus('.fs-kb-card[data-id="2"]');
  const v = await version(page);
  await takeEvents(page);
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  assert.equal(await live(page), 'Ready, Team alpha, position 2 of 501.');
  await page.keyboard.press('Tab');
  assert.equal(await live(page), 'Move cancelled.');
  assert.ok((await page.$('.fs-kb-slot')) === null, 'no placeholder left');
  assert.equal(await active(page), next);
  assert.equal(await version(page), v);
  assert.deepEqual(await place(page, 2), ['backlog', 'alpha']);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [2], via: 'keyboard' }], ['dragCancel', { ids: [2], via: 'keyboard' }]]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a pointer drop outside the open cells, on a header or a collapsed column, is cancelled with "Move cancelled."', { skip }, async () => {
  const page = await demo();
  const v = await version(page);
  await takeEvents(page);
  await drag(page, 2, ...(await centre(page, '.fs-kb-colhead [role=heading][aria-label^="Ready,"]')));
  assert.equal(await live(page), 'Move cancelled.');
  assert.equal(await notice(page), null, 'a cancel is not a refusal');
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [2], via: 'pointer' }], ['dragCancel', { ids: [2], via: 'pointer' }]]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.equal(await active(page), '2', 'focus is back on the pressed card');

  await page.click('button[aria-label="Collapse column Ready"]');
  await drag(page, 2, ...(await centre(page, laneCell('Ready', 'alpha'))));
  assert.equal(await live(page), 'Move cancelled.');
  assert.deepEqual(await takeEvents(page), [['collapseChange', { kind: 'column', id: 'ready', collapsed: true }], ['dragStart', { ids: [2], via: 'pointer' }], ['dragCancel', { ids: [2], via: 'pointer' }]]);
  assert.equal(await version(page), v);
  assert.deepEqual(await place(page, 2), ['backlog', 'alpha']);
  assert.ok((await page.$('.fs-kb-slot')) === null);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('holding a pointer drag at the bottom edge of a cell scrolls it, and the drop lands at the slot then under the pointer', { skip }, async () => {
  const page = await demo();
  const sel = laneCell('Backlog', 'alpha');
  const box = await (await page.$(sel)).boundingBox();
  await drag(page, 1, box.x + box.width / 2, box.y + box.height - 8, false);
  await page.waitForTimeout(150);
  const first = await page.$eval(sel, (e) => e.scrollTop);
  await page.waitForTimeout(300);
  const second = await page.$eval(sel, (e) => e.scrollTop);
  assert.ok(first > 0, `the cell scrolled (${first}px)`);
  assert.ok(second > first, `and keeps scrolling while held (${first} -> ${second}px)`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  const held = await page.$eval(sel, (e) => e.scrollTop);
  await page.waitForTimeout(150);
  assert.equal(await page.$eval(sel, (e) => e.scrollTop), held, 'away from the edge the scroll stops');
  const frames = await page.evaluate(async () => {
    let n = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (f) => (n++, raf.call(window, f));
    await new Promise((r) => setTimeout(r, 300));
    window.requestAnimationFrame = raf;
    return n;
  });
  assert.ok(frames <= 1, `a drag held away from the edge asks for no frame each frame (${frames} in 300 ms)`);
  assert.ok(await page.$(`${sel} .fs-kb-slot`), 'the placeholder follows into the scrolled cell');
  await page.mouse.up();
  const index = await page.evaluate(() => window.kanban.board.cell('backlog', 'alpha').ids.indexOf(1));
  assert.deepEqual(await place(page, 1), ['backlog', 'alpha']);
  assert.ok(index > 5, `card 1 dropped deep in the cell, at index ${index}`);
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="1"]', 'aria-posinset'), String(index + 1), 'the dropped card is mounted at its new position');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('holding a pointer drag at the right edge of the board scrolls the board sideways', { skip }, async () => {
  const page = await demo();
  const b = await page.$eval('.fs-kb', (e) => {
    const r = e.getBoundingClientRect();
    return { right: r.right, mid: r.top + r.height / 2, scroll: e.scrollLeft, max: e.scrollWidth - e.clientWidth };
  });
  assert.equal(b.scroll, 0);
  assert.ok(b.max > 0, 'the board is wider than the viewport');
  await drag(page, 1, b.right - 8, b.mid, false);
  await page.waitForTimeout(400);
  const scrolled = await page.$eval('.fs-kb', (e) => e.scrollLeft);
  assert.ok(scrolled > 0, `the board scrolled ${scrolled}px`);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await live(page), 'Move cancelled.');
  assert.deepEqual(await place(page, 1), ['backlog', 'alpha']);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('one cell of 10,000 cards: at most 100 card elements, End and Home reach both ends, a drop moves the last card first', { skip }, async () => {
  const page = await board('?cards=10000');
  const mounted = () => page.$$eval('.fs-kb-card', (e) => e.length);
  assert.equal(await page.getAttribute(columnCell('To do'), 'aria-label'), 'To do, 10000 cards');
  assert.ok((await mounted()) <= 100, `${await mounted()} cards in the DOM`);
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('End');
  assert.equal(await active(page), '10000');
  assert.deepEqual(await page.$eval('.fs-kb-card[data-id="10000"]', (e) => [e.getAttribute('aria-posinset'), e.getAttribute('aria-setsize')]), ['10000', '10000']);
  const inView = await page.$eval('.fs-kb-card[data-id="10000"]', (e) => {
    const r = e.getBoundingClientRect();
    const c = e.closest('.fs-kb-cell').getBoundingClientRect();
    return r.top >= c.top && r.bottom <= c.bottom;
  });
  assert.ok(inView, 'the last card is scrolled into its cell');
  assert.ok((await mounted()) <= 100, 'still at most 100 cards after the jump');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Picked up Task 10000. To do, position 10000 of 10000. Arrow keys move, Space drops, Escape cancels.');
  await page.keyboard.press('Home');
  assert.equal(await live(page), 'To do, position 1 of 10000.');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Dropped Task 10000 in To do, position 1 of 10000.');
  assert.deepEqual(await page.evaluate(() => window.kanban.board.cell('todo').ids.slice(0, 2)), [10000, 1]);
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="10000"]', 'aria-posinset'), '1');
  assert.equal(await active(page), '10000');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the focused card stays mounted and tabbable when its cell scrolls it out of view', { skip }, async () => {
  const page = await demo();
  const sel = laneCell('Backlog', 'alpha');
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.$eval(sel, (e) => (e.scrollTop = 30_000));
  await frame(page);
  const top = await page.$eval(sel, (e) => e.scrollTop);
  assert.ok(top > 20_000, `scrolled ${top}px`);
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="2"]', 'tabindex'), '0');
  assert.equal(await active(page), '2', 'focus stays on the card scrolled away');
  assert.deepEqual(await page.$$eval('.fs-kb [tabindex="0"]', (els) => els.map((e) => e.dataset.id ?? null)), ['2'], 'it is the one tab stop of the card area');
  await page.focus('button[aria-label="Collapse lane Team alpha"]');
  await page.keyboard.press('Tab');
  assert.equal(await active(page), '2', 'Tab from the lane header still reaches it');
  await page.keyboard.press('ArrowDown');
  assert.equal(await active(page), '3');
  assert.ok((await page.$eval(sel, (e) => e.scrollTop)) < 1000, 'the arrow brings the next card back into view');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a lane made from a value outside the lane definitions is shown, announced as blocked during a keyboard drag, and refuses the drop', { skip }, async () => {
  const page = await demo();
  await page.evaluate(() => window.store.transact((d) => d.update(1, { team: 'omega' })));
  await frame(page);
  assert.deepEqual(await page.$$eval('.fs-kb-lanehead .fs-kb-label', (els) => els.map((e) => e.textContent)), ['Team alpha', 'Team beta', 'Team gamma', 'Team delta', 'omega']);
  const v = await version(page);
  await takeEvents(page);
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowDown');
  }
  assert.equal(await live(page), 'Backlog, omega, position 1 of 2. Drop blocked here. omega is not a lane cards can move to.');
  assert.equal(await page.$eval('[role=list][aria-label^="Backlog, omega,"]', (e) => e.dataset.drop ?? null), 'blocked');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Cannot move Pick vent supplier, #2 · 1 pts. omega is not a lane cards can move to.');
  assert.equal(await notice(page), 'Cannot move Pick vent supplier, #2 · 1 pts. omega is not a lane cards can move to.');
  assert.equal(await version(page), v);
  assert.deepEqual(await place(page, 2), ['backlog', 'alpha']);
  assert.equal(await active(page), '2');
  assert.deepEqual(await takeEvents(page), [
    ['dragStart', { ids: [2], via: 'keyboard' }],
    ['moveRefused', { ids: [2], via: 'keyboard', to: { column: 'backlog', lane: 'omega', index: 0 }, refusal: { reason: 'unknown-lane', lane: 'omega' } }],
  ]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('"over limit": a drop past a warn limit is let through and the header says so; an outside write past a lane limit marks the cell', { skip }, async () => {
  const page = await demo();
  const head = (column) => page.$eval(`.fs-kb-colhead:has([role=heading][aria-label^="${column},"])`, (h) => ({
    name: h.querySelector('[role=heading]').getAttribute('aria-label'),
    count: h.querySelector('.fs-kb-count').textContent,
    state: h.querySelector('.fs-kb-state').textContent,
    wip: h.dataset.wip,
  }));
  assert.deepEqual(await head('Ready'), { name: 'Ready, 2000 of 2000 cards, at limit', count: '2000 / 2000', state: 'at limit', wip: 'at' });
  await drag(page, 2, ...(await frontOf(page, 4502)));
  assert.deepEqual(await place(page, 2), ['ready', 'beta'], 'a warn limit does not refuse');
  assert.match(await live(page), /^Dropped Pick vent supplier/);
  assert.equal(await notice(page), null);
  assert.deepEqual(await head('Ready'), { name: 'Ready, 2001 of 2000 cards, over limit', count: '2001 / 2000', state: 'over limit', wip: 'over' });
  await page.keyboard.press('ControlOrMeta+z');
  await frame(page);
  assert.deepEqual(await head('Ready'), { name: 'Ready, 2000 of 2000 cards, at limit', count: '2000 / 2000', state: 'at limit', wip: 'at' }, 'undo brings the header back');

  await page.evaluate(() => window.store.transact((d) => d.update(1, { status: 'doing' })));
  await frame(page);
  const cell = laneCell('In progress', 'alpha');
  assert.equal(await page.getAttribute(cell, 'aria-label'), 'In progress, Team alpha, 401 of 400 cards, over limit');
  assert.equal(await page.$eval(cell, (e) => e.dataset.wip), 'over');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('reordering inside a cell at its blocking limit is not blocked, by keyboard or pointer', { skip }, async () => {
  const page = await demo();
  const v = await version(page);
  await page.focus('.fs-kb-card[data-id="7601"]');
  await page.keyboard.press('Space');
  assert.match(await live(page), /^Picked up Draft the import spec 181, #7601 · \d+ pts\. Review, Team alpha, position 1 of 300\. Arrow keys move/);
  await page.keyboard.press('ArrowDown');
  assert.equal(await live(page), 'Review, Team alpha, position 2 of 300.', 'a column at its blocking limit: no block announced');
  assert.equal(await page.$eval(laneCell('Review', 'alpha'), (e) => e.dataset.drop ?? null), null);
  await page.keyboard.press('Space');
  assert.match(await live(page), /^Dropped Draft the import spec 181, #7601 · \d+ pts in Review, Team alpha, position 2 of 300\.$/);
  assert.deepEqual((await cellIds(page, 'Review', 'alpha')).slice(0, 3), [7602, 7601, 7603]);

  await drag(page, 6001, ...(await frontOf(page, 6003)));
  assert.deepEqual((await cellIds(page, 'In progress', 'alpha')).slice(0, 3), [6002, 6001, 6003], 'a cell at its blocking lane limit takes the reorder');
  assert.equal(await notice(page), null);
  assert.equal(await version(page), v + 2);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a card editor on an accessor column shows a WIP refusal in its alert without a field mark, then saves through the accessor', { skip }, async () => {
  const page = await board('?shape=nested');
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Enter');
  await page.selectOption('dialog[open] [name=status]', { label: 'Full' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok(await page.$('dialog[open]'), 'the refused save keeps the editor open');
  assert.equal(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), 'Full allows 2 cards; the move would make 3.');
  assert.ok((await page.$('dialog[open] [aria-invalid]')) === null, 'an accessor field has no control to mark');
  assert.equal(await version(page), 0);

  await page.selectOption('dialog[open] [name=status]', { label: 'Open' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok((await page.$('dialog[open]')) === null);
  assert.deepEqual(await record(page, 1).then((r) => r.fields), { status: 'open' });
  assert.deepEqual(await idsIn(page, columnCell('Open')), [1]);
  assert.equal(await active(page), '1', 'focus follows the card into its new column');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('an editor save that changes column and lane together marks the fields whose change led to the refused place', { skip }, async () => {
  const page = await demo();
  const invalid = () => page.$$eval('dialog[open] [aria-invalid=true]', (els) => els.map((e) => e.name));
  const alert = () => page.$eval('dialog[open] [role=alert]', (e) => e.textContent);
  const described = () => page.$$eval('dialog[open] [aria-invalid=true]', (els) => els.map((e) => document.getElementById(e.getAttribute('aria-describedby'))?.textContent));
  const v = await version(page);
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Enter');
  await page.selectOption('dialog[open] [name=status]', { label: 'Review' });
  await page.selectOption('dialog[open] [name=team]', { label: 'Team beta' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await alert(), 'Status: Review allows 1200 cards; the move would make 1201.');
  assert.deepEqual(await invalid(), ['status'], 'a column limit is reached by the column change alone');
  assert.equal(await active(page), 'status');

  await page.selectOption('dialog[open] [name=status]', { label: 'In progress' });
  await page.click('dialog[open] button:text-is("Save")');
  const message = 'In progress, Team beta allows 400 cards; the move would make 401.';
  assert.equal(await alert(), message, 'a lane limit reached by the pair names the cell, once');
  assert.deepEqual(await invalid(), ['status', 'team']);
  assert.deepEqual(await described(), [message, message]);
  assert.equal(await page.$$eval('dialog[open] [role=alert]', (els) => els.length), 1);
  assert.equal(await active(page), 'status');

  await page.selectOption('dialog[open] [name=team]', { label: 'Team alpha' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await alert(), 'Status: In progress, Team alpha allows 400 cards; the move would make 401.');
  assert.deepEqual(await invalid(), ['status'], 'with the lane back as it was, only the column change led there');
  assert.equal(await page.$eval('dialog[open] [name=team]', (e) => e.hasAttribute('aria-describedby')), false, 'the earlier mark is cleared');
  assert.equal(await version(page), v, 'nothing written');

  await page.selectOption('dialog[open] [name=status]', { label: 'Ready' });
  await page.selectOption('dialog[open] [name=team]', { label: 'Team beta' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok((await page.$('dialog[open]')) === null);
  assert.deepEqual(await place(page, 2), ['ready', 'beta']);
  assert.equal(await version(page), v + 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('an editor save that changes only the column of a card in a lane outside the definitions goes through', { skip }, async () => {
  const page = await demo();
  await page.evaluate(() => window.store.transact((d) => d.update(2, { team: 'omega' })));
  await frame(page);
  const v = await version(page);
  await page.evaluate(() => window.kanban.focusCard(2));
  await page.keyboard.press('Enter');
  await page.selectOption('dialog[open] [name=status]', { label: 'Ready' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok((await page.$('dialog[open]')) === null, 'the lane the user left as it was is not refused');
  assert.deepEqual(await place(page, 2), ['ready', 'omega']);
  assert.equal(await version(page), v + 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('cards selected across cells move together in board order, and one undo puts every card back', { skip }, async () => {
  const page = await demo();
  await (await card(page, 2)).click();
  await (await card(page, 1001)).click({ modifiers: ['ControlOrMeta'] });
  await (await card(page, 4001)).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2, 1001, 4001]);
  const v = await version(page);
  await takeEvents(page);
  await drag(page, 1001, ...(await frontOf(page, 4502)));
  assert.equal(await version(page), v + 1, 'one write');
  for (const id of [2, 1001, 4001]) assert.deepEqual(await place(page, id), ['ready', 'beta'], `card ${id}`);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 5), [4501, 2, 4001, 1001, 4502]);
  assert.deepEqual((await takeEvents(page)).map(([name, e]) => [name, e.ids]), [['dragStart', [2, 4001, 1001]], ['move', [2, 4001, 1001]]]);
  assert.equal(await active(page), '1001', 'focus stays on the dragged card, so board keys still work');

  await page.keyboard.press('ControlOrMeta+z');
  await frame(page);
  assert.equal(await live(page), 'Undone');
  assert.deepEqual([await place(page, 2), await place(page, 1001), await place(page, 4001)], [['backlog', 'alpha'], ['backlog', 'beta'], ['ready', 'alpha']]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'beta')).slice(0, 2), [1001, 1002]);
  assert.deepEqual((await cellIds(page, 'Ready', 'alpha')).slice(0, 2), [4001, 4002]);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 2), [4501, 4502]);
  assert.equal(await page.evaluate(() => window.store.canUndo), false, 'the move was one undo step');
  assert.equal(await active(page), '1001', 'focus follows the card back to its cell');

  await page.keyboard.press('ControlOrMeta+Shift+z');
  await frame(page);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 5), [4501, 2, 4001, 1001, 4502], 'one redo moves them all again');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ctrl/Cmd+Z during a keyboard drag is ignored: the drag goes on and the earlier move stays', { skip }, async () => {
  const page = await demo();
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  const v = await version(page);
  await page.focus('.fs-kb-card[data-id="3"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  const slot = await live(page);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await frame(page);
  assert.equal(await version(page), v, 'no undo or redo ran');
  assert.deepEqual(await place(page, 2), ['ready', 'alpha']);
  assert.equal(await live(page), slot, 'no history announcement');
  assert.equal(await active(page), 'Drop position', 'focus stays on the drop slot');
  await page.keyboard.press('Space');
  assert.match(await live(page), /^Dropped Order glazing panels/);
  assert.deepEqual(await place(page, 3), ['ready', 'alpha']);
  await page.keyboard.press('ControlOrMeta+z');
  await frame(page);
  assert.deepEqual([await place(page, 2), await place(page, 3)], [['ready', 'alpha'], ['backlog', 'alpha']], 'after the drag, Ctrl/Cmd+Z undoes only its move');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ctrl/Cmd+Space toggles the focused card and announces "Selected, N in selection."', { skip }, async () => {
  const page = await demo();
  const selected = () => page.$$eval('.fs-kb-card.fs-selected', (els) => els.map((e) => Number(e.dataset.id)).sort((a, b) => a - b));
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('ControlOrMeta+Space');
  assert.equal(await live(page), 'Selected, 1 in selection.');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ControlOrMeta+Space');
  assert.equal(await live(page), 'Selected, 2 in selection.');
  assert.deepEqual(await selected(), [2, 3]);
  const described = await page.$eval('.fs-kb-card[data-id="3"]', (e) => e.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent));
  assert.equal(described[0], 'selected', 'a selected card is described as selected');
  await page.keyboard.press('ControlOrMeta+Space');
  assert.equal(await live(page), 'Not selected, 1 in selection.');
  assert.deepEqual(await selected(), [2]);
  assert.equal(await page.$eval('.fs-kb-card[data-id="3"]', (e) => e.getAttribute('aria-describedby').split(' ').length), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

const axeViolations = async (page) => {
  await page.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
};
/** Keys whose value differs between two records. */
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
const relationTexts = (page) => page.$$eval('dialog[open] .fs-kb-rels > li', (els) => els.map((e) => e.firstChild.textContent));
const relationStatus = (page) => page.$eval('dialog[open] .fs-kb-field [role=status]', (e) => e.textContent);
const comboState = (page) =>
  page.$eval('dialog[open] [role=combobox]', (e) => ({
    expanded: e.getAttribute('aria-expanded'),
    options: [...document.querySelectorAll('dialog[open] [role=option]')].map((o) => o.textContent),
    active: e.getAttribute('aria-activedescendant') && document.getElementById(e.getAttribute('aria-activedescendant')).textContent,
  }));
/** Presses Tab until the control named `name` holds focus. */
async function tabTo(page, name) {
  for (let i = 0; i < 20 && (await active(page)) !== name; i++) await page.keyboard.press('Tab');
  assert.equal(await active(page), name);
}
/** Adds a relation by keyboard only: types `text` into the combobox, moves to the first match, and picks it. */
async function addByKeyboard(page, text) {
  await tabTo(page, 'links');
  await page.keyboard.type(text);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
}

test('relation editor: keyboard only, the list shows kinds and missing cards; remove and add through the combobox; the save writes only the relation field', { skip }, async () => {
  const page = await demo('?relations=1');
  await page.focus('.fs-kb-card[data-id="1"]');
  const before = await record(page, 1);
  await page.keyboard.press('Enter');
  const labelId = await page.getAttribute('dialog[open] [role=group][aria-labelledby]', 'aria-labelledby');
  assert.equal(await page.$eval(`[id="${labelId}"]`, (e) => e.textContent), 'Related cards');
  assert.deepEqual(await relationTexts(page), ['Pick vent supplier', 'Mark fuel stops 96 (blocks)', 'Sign-off and freeze', 'Site safety walk 239', 'Missing card 99999'], 'kind shown through the message, a missing card named as missing');
  assert.deepEqual(await page.$$eval('dialog[open] .fs-kb-rels button', (els) => els.map((e) => e.getAttribute('aria-label'))), ['Remove Pick vent supplier', 'Remove Mark fuel stops 96 (blocks)', 'Remove Sign-off and freeze', 'Remove Site safety walk 239', 'Remove Missing card 99999']);

  await tabTo(page, 'Remove Site safety walk 239');
  await page.keyboard.press('Enter');
  assert.equal(await relationStatus(page), 'Removed Site safety walk 239.');
  assert.equal(await active(page), 'Remove Missing card 99999', 'focus moves to the next remove button');
  assert.deepEqual(await relationTexts(page), ['Pick vent supplier', 'Mark fuel stops 96 (blocks)', 'Sign-off and freeze', 'Missing card 99999']);

  await page.keyboard.press('Tab');
  assert.equal(await active(page), 'links');
  assert.deepEqual(await comboState(page), { expanded: 'false', options: [], active: null });
  await page.keyboard.type('Sign-off and freeze');
  const typed = await comboState(page);
  assert.equal(typed.expanded, 'true');
  assert.equal(typed.options.length, 50, 'at most 50 matches');
  assert.equal(typed.options[0], 'Sign-off and freeze 2', 'the card itself is not offered');
  assert.equal(typed.active, null, 'typing selects nothing');
  await page.keyboard.press('ArrowUp');
  assert.equal((await comboState(page)).active, typed.options[49], 'ArrowUp from none wraps to the last match');
  await page.keyboard.press('Escape');
  assert.ok(await page.$('dialog[open]'), 'Escape on an open list keeps the dialog');
  assert.deepEqual(await comboState(page), { expanded: 'false', options: [], active: null });
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('dialog[open] [role=combobox]'), '', 'a second Escape clears the text');
  assert.ok(await page.$('dialog[open]'));

  await page.keyboard.type('Site safety walk 239');
  assert.deepEqual((await comboState(page)).options, ['Site safety walk 239'], 'a removed relation is offered again');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.type('Book vehicle rentals 108');
  assert.deepEqual((await comboState(page)).options, ['Book vehicle rentals 108']);
  await page.keyboard.press('ArrowDown');
  assert.deepEqual(await comboState(page), { expanded: 'true', options: ['Book vehicle rentals 108'], active: 'Book vehicle rentals 108' });
  assert.deepEqual(await axeViolations(page), [], 'axe with the editor and its list open');
  await page.keyboard.press('Enter');
  assert.ok(await page.$('dialog[open]'), 'Enter on a match adds it, not saves');
  assert.equal(await relationStatus(page), 'Added Book vehicle rentals 108.');
  assert.equal(await active(page), 'links', 'focus stays in the combobox');
  assert.deepEqual(await relationTexts(page), ['Pick vent supplier', 'Mark fuel stops 96 (blocks)', 'Sign-off and freeze', 'Missing card 99999', 'Book vehicle rentals 108']);
  await page.keyboard.type('Book vehicle rentals 10');
  assert.ok(!(await comboState(page)).options.includes('Book vehicle rentals 108'), 'a related card is not offered twice');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  assert.deepEqual(await axeViolations(page), [], 'axe with the editor open');

  const v = await version(page);
  await page.keyboard.press('Enter');
  assert.ok((await page.$('dialog[open]')) === null, 'Enter with no match picked saves');
  assert.equal(await version(page), v + 1, 'one transaction');
  const saved = await record(page, 1);
  assert.deepEqual(changed(before, saved), ['links'], 'the saved diff holds the relation field only');
  assert.deepEqual(saved.links, [{ source: 2 }, { source: 4001, kind: 'blocks' }, { source: 1 }, { source: 99_999 }, { source: 4500 }], 'kinds kept, the missing card kept, the new relation without a kind');
  assert.equal(await active(page), '1');
  assert.equal(await page.getAttribute('.fs-kb-card[data-id="1"] > .fs-kb-rel', 'aria-label'), '4 related cards', 'Site safety walk 239 out, Book vehicle rentals 108 in');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('relation editor: removing the relation to a missing card writes it out; Escape after changes writes nothing', { skip }, async () => {
  const page = await demo('?relations=1');
  await page.focus('.fs-kb-card[data-id="1"]');
  const v = await version(page);
  await page.keyboard.press('Enter');
  await tabTo(page, 'Remove Pick vent supplier');
  await page.keyboard.press('Space');
  await addByKeyboard(page, 'Book vehicle rentals 108');
  await page.keyboard.press('Escape');
  assert.ok((await page.$('dialog[open]')) === null, 'Escape on an empty combobox cancels the dialog');
  assert.equal(await version(page), v, 'cancel writes nothing');

  const before = await record(page, 1);
  await page.keyboard.press('Enter');
  await tabTo(page, 'Remove Missing card 99999');
  await page.keyboard.press('Space');
  assert.equal(await active(page), 'Remove Site safety walk 239', 'removing the last item moves focus to the one before');
  await tabTo(page, 'links');
  await page.keyboard.press('Enter');
  const saved = await record(page, 1);
  assert.deepEqual(changed(before, saved), ['links']);
  assert.deepEqual(saved.links, [{ source: 2 }, { source: 4001, kind: 'blocks' }, { source: 1 }, { source: 10_000 }]);

  await page.keyboard.press('Enter');
  await tabTo(page, 'links');
  await page.keyboard.press('Enter');
  assert.ok((await page.$('dialog[open]')) === null);
  assert.equal(await version(page), v + 1, 'opening and saving without a change writes nothing');

  await page.keyboard.press('Enter');
  await tabTo(page, 'links');
  await page.keyboard.type('Book vehicle rentals 108');
  assert.deepEqual(await comboState(page), { expanded: 'true', options: ['Book vehicle rentals 108'], active: null });
  await page.keyboard.press('Enter');
  assert.ok((await page.$('dialog[open]')) === null, 'Enter with typed text and no match picked saves');
  assert.equal(await version(page), v + 1, 'the typed text adds no relation');
  assert.deepEqual((await record(page, 1)).links, saved.links);
  assert.deepEqual(page.errors, []);
  await page.close();
});

/** Each mounted card's `cardDate` text, by id, null where the card shows none. */
const dateTexts = (page) =>
  page.$$eval('.fs-kb-card[data-id]', (els) => Object.fromEntries(els.map((e) => [e.dataset.id, e.querySelector(':scope > .fs-kb-date')?.textContent ?? null])));

test('cardDate: a date-only day shows as Intl writes it in locale and calendarSystem, an empty one shows nothing; a drop saves the same record as without', { skip }, async () => {
  const moved = [];
  for (const query of ['', '?dates=en-US', '?dates=de-DE&calendarSystem=persian']) {
    const page = await board(query);
    if (query) {
      const persian = query.includes('persian');
      const want = await page.evaluate((persian) => {
        const f = new Intl.DateTimeFormat(persian ? 'de-DE' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC', ...(persian && { calendar: 'persian' }) });
        return Object.fromEntries([1, 2, 3, 4].map((id) => {
          const day = window.store.get(id).day;
          return [String(id), day ? f.format(Date.parse(day)) : null];
        }));
      }, persian);
      assert.deepEqual(await dateTexts(page), want, query);
      assert.equal(want['4'], null, 'an empty day shows no date');
      assert.match(want['1'], persian ? /1405/ : /^Nov 2, 2026$/, query);
      assert.equal(await page.$eval('.fs-kb-card[data-id="1"]', (e) => e.textContent), `Task 1${want['1']}`, 'the date is the last text of the card, inside its name');
    } else assert.ok((await page.$('.fs-kb-date')) === null, 'no cardDate, no date text');
    await page.focus('.fs-kb-card[data-id="2"]');
    for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
    const { day, ...saved } = await record(page, 2);
    if (query) assert.equal(day, '2026-11-03', 'the day field is not written');
    moved.push(saved);
    assert.deepEqual(page.errors, [], query);
    await page.close();
  }
  assert.equal(moved[0].status, 'open');
  assert.deepEqual(moved[1], moved[0], 'en-US saves what no cardDate saves');
  assert.deepEqual(moved[2], moved[0], 'de-DE persian saves what no cardDate saves');
});

test('cardDate: timed values show date and time in the hour cycle asked for; the same drop saves the same record in en-US h12 and de-DE h23 persian', { skip }, async () => {
  const moved = [];
  for (const query of ['?dates=1&locale=en-US&hourCycle=h12&calendarSystem=gregory', '?dates=1&locale=de-DE&hourCycle=h23&calendarSystem=persian']) {
    const page = await demo(query);
    const h23 = query.includes('h23');
    const want = await page.evaluate((h23) => {
      const f = new Intl.DateTimeFormat(h23 ? 'de-DE' : 'en-US', { dateStyle: 'medium', timeStyle: 'short', hourCycle: h23 ? 'h23' : 'h12', calendar: h23 ? 'persian' : 'gregory', timeZone: 'UTC' });
      return Object.fromEntries([...document.querySelectorAll('.fs-kb-card[data-id]')].map((e) => [e.dataset.id, f.format(Date.parse(`${window.store.get(Number(e.dataset.id)).start}Z`))]));
    }, h23);
    const shown = await dateTexts(page);
    assert.ok(Object.keys(shown).length > 20);
    assert.deepEqual(shown, want, query);
    const afternoon = h23 ? /(^|\D)(1[3-9]|2[0-3]):\d\d$/ : /PM$/;
    assert.ok(Object.values(shown).some((t) => afternoon.test(t)), `${query}: an afternoon time in its hour cycle`);
    await page.focus('.fs-kb-card[data-id="1"]');
    for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
    moved.push(await record(page, 1));
    assert.deepEqual(page.errors, [], query);
    await page.close();
  }
  assert.equal(moved[0].status, 'ready');
  assert.equal(moved[0].start, '2026-02-02T01:07', 'the start field is not written');
  assert.deepEqual(moved[1], moved[0]);
});
