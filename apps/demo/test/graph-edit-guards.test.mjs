// The graph's `readOnly`: the shared rules of edit-guards.mjs on the graph page, then the rules only this view has.
// `?layered` lays the 300 chain nodes out, so both nodes are on screen and a drag writes the position field; node 1
// is the locked one and node 3 the free one. The graph has no `canDrop`: nothing it places a node by is a
// `DropPlace` (a layout puts the boxes, and a drag writes coordinates), so the shared rules run their `readOnly`
// half alone. Builds the demo first. Needs Chrome.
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
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/graph.html?layered${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'));
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const node = (id) => `.fs-graph-node[data-id="${id}"]`;

editGuards({
  test,
  skip,
  open,
  view: {
    name: 'Graph',
    engine: 'graph',
    ids: { locked: '1', free: '3' },
    at: node,
    // The one grip a node draws is the connect handle, which comes out on hover; a locked node draws none.
    handles: () => document.querySelectorAll('.fs-graph-handle').length,
    reach: async (tab, id) => {
      const b = await tab.locator(`.fs-graph-node[data-id="${id}"]`).boundingBox();
      await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await frames(tab);
    },
    drag: { dx: 60, dy: 30 },
    keys: { start: 'Enter', step: 'ArrowRight', commit: 'Enter' },
    live: '.fs-graph-live',
    says: { locked: /Node 1 is read only/ },
  },
});

test('Graph read-only: a locked node is selectable, opens, and is not disabled to a screen reader', { skip }, async () => {
  const tab = await open('?lock=1&open');
  const n = tab.locator(node(1));
  assert.equal(await n.getAttribute('aria-disabled'), null, 'not announced as disabled');
  await n.click();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.graph.getSelection()), [1], 'a click still selects it');
  await n.dblclick();
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.opens.map((o) => o.id)), [1], 'and the open is reported to the app');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open]').length), 0, 'the node editor stays closed');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Graph read-only: the node, edge and parent keys of a locked node each read why and write nothing', { skip }, async () => {
  const tab = await open('?lock=1&groups');
  const before = await tab.evaluate(() => window.store.ids().map((id) => JSON.stringify(window.store.get(id))));
  const said = () => tab.evaluate(() => document.querySelector('.fs-graph-live').textContent);
  for (const [key, what] of [['r', 'a resize'], ['F2', 'the node editor'], ['l', 'a connect'], ['p', 'a parent change']]) {
    await tab.focus(node(1));
    await tab.keyboard.press(key);
    await frames(tab);
    assert.match(await said(), /Node 1 is read only/, `${what} reads the reason`);
    assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open],.fs-graph-edges line').length), 0, `${what} starts nothing`);
  }
  assert.deepEqual(await tab.evaluate(() => window.store.ids().map((id) => JSON.stringify(window.store.get(id)))), before, 'and none of them wrote');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Graph read-only: a connect onto a locked node writes nothing, and the same connect to a free one saves', { skip }, async () => {
  // A record list edge is stored on the node it points at, so the lock of that node refuses the write.
  const tab = await open('?lock=11');
  const version = () => tab.evaluate(() => window.store.ids().map((id) => JSON.stringify(window.store.get(id))));
  const before = await version();
  await tab.focus(node(1));
  await tab.keyboard.press('l');
  await tab.focus(node(11));
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.match(await tab.evaluate(() => document.querySelector('.fs-graph-live').textContent), /Node 11 is read only/, 'the locked target reads the reason');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-graph-node[data-refused]').length), 1, 'and is marked refused');
  assert.deepEqual(await version(), before, 'the connect wrote nothing');
  await tab.focus(node(1));
  await tab.keyboard.press('l');
  await tab.focus(node(12));
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.notDeepEqual(await version(), before, 'a connect to a free node still saves');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
