// The board's `readOnly` and `canDrop`: the shared rules of edit-guards.mjs on the kanban page, then the rules only
// this view has. `?rows=60` keeps the board small enough that both cards are on screen; card 1 is the locked one and
// card 2 the free one, both in Backlog / Team alpha. `?block=` names the column that refuses every card, since a
// board places cards in cells rather than on a time axis. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { editGuards } from './edit-guards.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}/kanban.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '', page = 'rows=60') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const card = (id) => `.fs-kb-card[data-id="${id}"]`;

editGuards({
  test,
  skip,
  open,
  view: {
    name: 'Kanban',
    engine: 'kanban',
    ids: { locked: '1', free: '2' },
    at: card,
    // A card has no handle to pull: the whole card is the grip, so what the lock takes away is the drag itself.
    // `data-locked` stands for it, and the drag checks below are what prove the lock.
    handles: (id) => (document.querySelector(`.fs-kb-card[data-id="${id}"]`)?.hasAttribute('data-locked') ? 0 : 1),
    // Columns are 280 px apart and lanes 300: one column right is Ready in the same lane, which `?block=beta`
    // leaves allowed, and straight down is Backlog in Team beta, which it refuses. A lane rather than a column,
    // so the board's own WIP limit never answers first and the refusal under test is the app's.
    drag: { dx: 280, dy: 0 },
    keys: { start: ' ', step: 'ArrowDown', commit: ' ' },
    live: '.fs-kb-sr',
    says: { locked: /is read only/, blocked: /cannot go here/ },
    refused: () => document.querySelector('.fs-kb-cell[data-drop=blocked]') !== null,
    block: { query: 'block=beta', drag: { dx: 0, dy: 280 } },
  },
});

test('Kanban read-only: a locked card keeps the keys of the app\'s own controls inside it', { skip }, async () => {
  // `inControl` lets a card's own button and field keep their keys and their double click. The lock takes the
  // board's drag, not the app's controls: a card that cannot move may still hold a working menu or checkbox.
  const tab = await open('?lock=1', 'rows=60&card=controls');
  const button = tab.locator(`${card('1')} button.probe`);
  await button.click();
  await button.dblclick();
  await frames(tab);
  const fired = await tab.evaluate(() => window.probe);
  assert.ok(fired.includes('dblclick'), `the button still takes its double click, got ${fired.join()}`);
  assert.ok(fired.filter((p) => p === 'click').length >= 2, 'and its clicks');
  const field = tab.locator(`${card('1')} input.probe`);
  await field.click();
  await tab.keyboard.press('End');
  await tab.keyboard.type('!');
  await frames(tab);
  assert.equal(await field.inputValue(), 'text!', 'and the field still takes its keys');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Kanban read-only: a locked card is selectable, opens, and is not disabled to a screen reader', { skip }, async () => {
  const tab = await open('?lock=1', 'rows=60&open');
  const c = tab.locator(card('1'));
  assert.equal(await c.getAttribute('aria-disabled'), null, 'not announced as disabled');
  await c.click();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.kanban.getSelection()), [1], 'a click still selects it');
  await c.dblclick();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.opens.map((o) => o.id)), [1], 'and the open is reported to the app');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Kanban read-only: a locked card in a selection is left behind, and the rest still move', { skip }, async () => {
  const tab = await open('?lock=1');
  await tab.evaluate(() => window.kanban.setSelection([1, 2]));
  await frames(tab);
  const was = await tab.evaluate(() => [window.store.get(1).status, window.store.get(2).status]);
  // The drag starts on the free card of the two, so it runs; the locked one is not carried along.
  await tab.locator(card('2')).focus();
  await tab.keyboard.press(' ');
  await frames(tab);
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  await tab.keyboard.press(' ');
  await frames(tab);
  const now = await tab.evaluate(() => [window.store.get(1).status, window.store.get(2).status]);
  assert.equal(now[0], was[0], 'the locked card did not move');
  assert.notEqual(now[1], was[1], 'and the free one did');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
