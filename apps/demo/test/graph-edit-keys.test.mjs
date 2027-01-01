// Deleting, copying and undoing by key in the Graph (`?edit`). The grid page: node i at x = (i % 100) * 240 and
// y = floor(i / 100) * 120, with an edge from the node before it in its row and from the one above it, so node 101 has
// the edges 100 and 1 to 101, and 101 to 102 and 201. Builds the demo first.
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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'));
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const node = (id) => `.fs-graph-node[data-id="${id}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.className);
const held = (tab) => tab.evaluate(() => [...window.graph.getSelection()]);
const has = (tab, ...ids) => tab.evaluate((l) => l.map((id) => window.store.has(id)), ids);
const sources = (tab, id) => tab.evaluate((i) => window.store.get(i).after.map((r) => r.source), id);
const count = (tab) => tab.evaluate(() => window.store.size);
const press = async (tab, key) => {
  await tab.keyboard.press(key);
  await frames(tab);
};
const pick = async (tab, ...ids) => {
  await tab.click(node(ids[0]));
  for (const id of ids.slice(1)) await tab.click(node(id), { modifiers: ['ControlOrMeta'] });
};
const end = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: Delete takes a node with its edges in one undo step, copies keep the edges between them, and the keys undo`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}edit`);
    const was = await count(tab);
    await tab.focus(node(101));
    await press(tab, 'Delete');
    assert.deepEqual(await has(tab, 101), [false]);
    assert.deepEqual([await sources(tab, 102), await sources(tab, 201)], [[2], [200]], 'its edges went with it');
    assert.equal(await status(tab), 'Deleted Node 101, 4 edges');
    assert.equal(await focused(tab), '1', 'focus is on the nearest node');
    await press(tab, 'ControlOrMeta+z');
    assert.deepEqual([await has(tab, 101), await sources(tab, 102), await sources(tab, 201)], [[true], [101, 2], [200, 101]], 'one undo brings all back');
    assert.equal(await status(tab), 'Undone');
    await press(tab, 'ControlOrMeta+Shift+z');
    assert.deepEqual(await has(tab, 101), [false]);
    assert.equal(await status(tab), 'Redone');
    await press(tab, 'ControlOrMeta+z');

    // Copy and paste: one undo step, the edge between the two and no other, a little aside, selected and focused.
    await pick(tab, 101, 102);
    await press(tab, 'ControlOrMeta+c');
    assert.equal(await status(tab), 'Copied 2 nodes');
    assert.equal(await count(tab), was);
    await press(tab, 'ControlOrMeta+v');
    assert.equal(await status(tab), 'Pasted 2 nodes, 1 edge');
    const [a, b] = [10000, 10001];
    assert.deepEqual(await held(tab), [a, b]);
    assert.equal(await focused(tab), String(a));
    assert.deepEqual([await sources(tab, a), await sources(tab, b)], [[], [a]]);
    assert.deepEqual(await tab.evaluate((i) => (({ x, y }) => [x, y])(window.store.get(i)), a), [264, 144]);
    // Again: further aside.
    await press(tab, 'ControlOrMeta+v');
    assert.deepEqual(await tab.evaluate(() => (({ x, y }) => [x, y])(window.store.get(10002))), [288, 168]);
    await press(tab, 'ControlOrMeta+z');
    await press(tab, 'ControlOrMeta+z');
    assert.equal(await count(tab), was);

    // Duplicate, then cut and paste with the other redo key between.
    await tab.focus(node(1));
    await press(tab, 'ControlOrMeta+d');
    assert.equal(await status(tab), 'Pasted Node 1');
    assert.equal(await count(tab), was + 1);
    await press(tab, 'ControlOrMeta+z');
    await press(tab, 'ControlOrMeta+y');
    assert.equal(await count(tab), was + 1);
    await press(tab, 'ControlOrMeta+z');
    await tab.evaluate(() => window.graph.setSelection([]));
    await tab.focus(node(102));
    await press(tab, 'ControlOrMeta+x');
    assert.deepEqual(await has(tab, 102), [false]);
    assert.equal(await status(tab), 'Deleted Node 102, 4 edges');
    await press(tab, 'ControlOrMeta+v');
    assert.equal(await status(tab), 'Pasted Node 102');
    assert.equal(await count(tab), was);
    await end(tab);
  });
}

test('the graph itself has focus: Delete and copy take the selection, and nothing without one', { skip }, async () => {
  const tab = await open('graph.html?edit');
  await tab.focus('.fs-graph');
  const was = await count(tab);
  await press(tab, 'Delete');
  assert.equal(await count(tab), was);
  await tab.evaluate(() => window.graph.setSelection([101, 102, 103]));
  await press(tab, 'Backspace');
  assert.equal(await status(tab), 'Deleted 3 nodes, 10 edges');
  assert.deepEqual(await held(tab), []);
  assert.deepEqual(await tab.evaluate(() => window.selections.at(-1)), [], 'the app hears that the selection is empty');
  assert.match(await focused(tab), /^\d+$/);
  // A node outside the selection goes alone.
  await tab.evaluate(() => window.graph.setSelection([1, 2]));
  await tab.focus(node(201));
  await press(tab, 'Delete');
  assert.deepEqual(await has(tab, 1, 2, 201), [true, true, false]);
  await end(tab);
});

test('readOnly and canRemove refuse a delete whole, and say so; a locked node is copied', { skip }, async () => {
  const all = await open('graph.html?edit&lock=all');
  const was = await count(all);
  await all.focus(node(101));
  await press(all, 'Delete');
  assert.equal(await status(all), 'Node 101 is read only');
  await all.evaluate(() => window.store.transact((d) => d.remove(5), { origin: 'user' }));
  await press(all, 'ControlOrMeta+z');
  assert.deepEqual(await has(all, 5), [false], 'a read-only graph undoes nothing');
  await press(all, 'ControlOrMeta+d');
  await press(all, 'ControlOrMeta+c');
  await press(all, 'ControlOrMeta+v');
  assert.equal(await count(all), was - 1);
  await end(all);

  const one = await open('graph.html?edit&lock=102&keep=300');
  await one.focus(node(102));
  await press(one, 'Delete');
  assert.equal(await status(one), 'Node 102 is read only');
  await one.focus(node(101));
  await press(one, 'Delete');
  assert.deepEqual([await has(one, 101), await status(one)], [[true], 'Node 102 is read only'], 'its edge is stored in the locked node');
  await pick(one, 200, 300);
  await press(one, 'Delete');
  assert.deepEqual([await has(one, 200, 300), await status(one)], [[true, true], 'Not saved, the change was refused: 2 nodes']);
  await one.evaluate(() => window.graph.setSelection([]));
  await one.focus(node(102));
  await press(one, 'ControlOrMeta+d');
  assert.equal(await status(one), 'Pasted Node 102');
  // A store that refuses leaves everything and the focus.
  await one.evaluate(() => window.store.beforeCommit(() => { throw new Error('no'); }));
  await one.focus(node(400));
  await press(one, 'Delete');
  assert.deepEqual([await has(one, 400), await status(one), await focused(one)], [[true], 'Not saved, the change was refused: Node 400', '400']);
  assert.ok(one.errors.every((e) => e === 'no'), String(one.errors));
  await one.close();
});

/** The layered page puts nodes out of view. */
const focus = (tab, id) => tab.evaluate((i) => window.graph.focusNode(i), id);
test('a collapsed group and a container go and are copied with what they hold; the children of another node stay as roots', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&edit&collapsed=2');
  const parents = (...ids) => tab.evaluate((l) => l.map((id) => window.store.get(id)?.parent ?? null), ids);
  await focus(tab, 2);
  await press(tab, 'ControlOrMeta+d');
  assert.equal(await status(tab), 'Pasted 5 nodes, 4 edges');
  assert.deepEqual(await parents(300, 301, 304), [null, 300, 300], 'the copies are inside the copied group');
  assert.deepEqual(await held(tab), [300]);
  await press(tab, 'ControlOrMeta+z');
  await focus(tab, 2);
  await press(tab, 'Delete');
  assert.equal(await status(tab), 'Deleted 5 nodes, 6 edges');
  assert.deepEqual(await has(tab, 2, 3, 6, 7), [false, false, false, true]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await parents(3, 6), [2, 2]);
  await focus(tab, 12);
  await press(tab, 'Delete');
  assert.deepEqual([await has(tab, 12, 13), await parents(13, 16)], [[false, true], [null, null]]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await parents(13, 16), [12, 12], 'in the same undo step');
  await end(tab);

  const box = await open('graph.html?layered&groups&containers&edit');
  await box.focus(node(2));
  await press(box, 'Delete');
  assert.deepEqual(await has(box, 2, 3, 6), [false, false, false]);
  await end(box);
});

test('edges in a store of their own: nodes and edges go back and forth together, after edits of either store', { skip }, async () => {
  const tab = await open('graph.html?edit&links');
  const notes = (id) => tab.evaluate((i) => window.links.ids().map((k) => window.links.get(k)).filter((l) => l.from === i || l.to === i).map((l) => l.note), id);
  const sizes = () => tab.evaluate(() => [window.store.size, window.links.size]);
  const was = await sizes();
  await tab.focus(node(101));
  await press(tab, 'Delete');
  assert.deepEqual(await sizes(), [was[0] - 1, was[1] - 4]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await sizes(), was, 'one key for both stores');
  assert.equal((await notes(101)).length, 4);

  // A copied edge brings its other values; a delete of an edge and a move of a node undo in their order.
  await pick(tab, 101, 102);
  await press(tab, 'ControlOrMeta+d');
  assert.deepEqual(await sizes(), [was[0] + 2, was[1] + 1]);
  assert.deepEqual(await notes(10000), ['101-102']);
  await tab.focus(node(1));
  await press(tab, ']');
  await press(tab, 'Delete');
  assert.deepEqual(await sizes(), [was[0] + 2, was[1]]);
  await tab.focus(node(1));
  await press(tab, 'Enter');
  await press(tab, 'ArrowDown');
  await press(tab, 'Enter');
  const y = () => tab.evaluate(() => window.store.get(1).y);
  assert.equal(await y(), 10);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual([await y(), await sizes()], [0, [was[0] + 2, was[1]]]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await sizes(), [was[0] + 2, was[1] + 1]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await sizes(), was);
  for (let k = 0; k < 3; k++) await press(tab, 'ControlOrMeta+Shift+z');
  assert.deepEqual([await y(), await sizes()], [10, [was[0] + 2, was[1]]]);

  // The edge store refuses: the nodes stay too, and no half step is left to redo.
  await tab.evaluate(() => window.links.beforeCommit(() => { throw new Error('no'); }));
  const now = await sizes();
  await tab.focus(node(201));
  await press(tab, 'Delete');
  assert.deepEqual([await sizes(), await status(tab)], [now, 'Not saved, the change was refused: Node 201']);
  assert.equal(await tab.evaluate(() => window.store.canRedo), false);
  assert.ok(tab.errors.every((e) => e === 'no'), String(tab.errors));
  await tab.close();
});

test('without the options the keys stay the app\'s; with them an app that took one, and a control in a node, keep it', { skip }, async () => {
  const keys = ['Delete', 'Backspace', 'ControlOrMeta+z', 'ControlOrMeta+d'];
  const spy = (tab) => tab.evaluate(() => {
    window.seen = [];
    document.addEventListener('keydown', (e) => /^(Delete|Backspace|z|d)$/.test(e.key) && (window.seen.push(e.defaultPrevented), e.preventDefault()));
  });
  const plain = await open('graph.html');
  const was = await count(plain);
  await spy(plain);
  await plain.focus(node(101));
  for (const k of keys) await press(plain, k);
  assert.deepEqual([await plain.evaluate(() => window.seen), await count(plain)], [[false, false, false, false], was]);
  assert.doesNotMatch(await plain.$eval('.fs-graph [id$="-help"]', (e) => e.textContent), /duplicates|undoes/);
  await end(plain);

  const tab = await open('graph.html?edit&node=controls');
  assert.match(await tab.$eval('.fs-graph [id$="-help"]', (e) => e.textContent), /undoes.*deletes it.*duplicates/);
  await tab.focus(`${node(101)} input`);
  for (const k of ['Delete', 'Backspace', 'ControlOrMeta+a', 'ControlOrMeta+c', 'ControlOrMeta+v']) await press(tab, k);
  assert.equal(await count(tab), was, 'a field in a node keeps its keys');
  await tab.$eval(node(101), (e) => e.addEventListener('keydown', (k) => k.key === 'Delete' && k.preventDefault()));
  await tab.focus(node(101));
  await press(tab, 'Delete');
  assert.equal(await count(tab), was, 'the app took the key first');
  // No key edits while a move runs.
  await press(tab, 'Enter');
  await press(tab, 'ControlOrMeta+d');
  await press(tab, 'ControlOrMeta+c');
  await press(tab, 'Escape');
  assert.equal(await count(tab), was);
  await end(tab);
});
