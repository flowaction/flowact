// Moving an end of an edge (`?reconnect`) and refusing edges (`?deny`) in the Graph. The grid page: node i at
// x = (i % 100) * 240 and y = floor(i / 100) * 120, with an edge from the node before it in its row and from the one
// above it, in the `after` list of the node it points at. Builds the demo first.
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
const handle = (end) => `.fs-graph-edge-end[data-end="${end}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.getAttribute('aria-label'));
const list = (tab, id) => tab.evaluate((i) => window.store.get(i).after, id);
const sources = async (tab, id) => (await list(tab, id)).map((r) => r.source);
const marked = (tab, name) => tab.$$eval(`.fs-graph-node[data-${name}]`, (l) => l.map((e) => Number(e.dataset.id)));
const press = async (tab, ...keys) => {
  for (const key of keys) await tab.keyboard.press(key);
  await frames(tab);
};
/** Focuses the edge from node `from` to node `to`. */
const edge = async (tab, from, to) => {
  await tab.focus(node(from));
  for (let k = 0; k < 4; k++) {
    await press(tab, ']');
    if (new RegExp(`Node ${from}\\b.* to Node ${to}\\b`).test(await focused(tab))) return;
  }
  assert.fail(`no edge ${from} to ${to}`);
};
const middle = async (tab, selector) => {
  const b = await tab.locator(selector).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const end = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  const rtl = page.includes('rtl');
  test(`${page}: T and the arrow keys, or a drag of its handle, move the end of an edge in one undo step, and canConnect refuses a node`, { skip }, async () => {
    const tab = await open(`${page}${rtl ? '&' : '?'}edit&reconnect&deny=202`);
    const was = [await list(tab, 102), await list(tab, 203)];
    await edge(tab, 101, 102);
    await press(tab, 't');
    assert.equal(await focused(tab), '102');
    assert.match(await status(tab), /^Moving the end of Node 101 to Node 102/);
    assert.deepEqual(await marked(tab, 'blocked'), [202], 'the node no edge can go to is faint');
    await press(tab, 'ArrowDown');
    assert.match(await status(tab), /^Cannot connect Node 101 to Node 202/);
    assert.deepEqual([await marked(tab, 'refused'), await marked(tab, 'target')], [[202], []]);
    await press(tab, 'Enter');
    assert.match(await status(tab), /^Cannot connect Node 101 to Node 202/);
    assert.match(await focused(tab), /^Node 101 to Node 102/, 'focus is back on the edge');
    assert.deepEqual([await list(tab, 102), await marked(tab, 'blocked')], [was[0], []]);

    await press(tab, 't', 'ArrowDown', rtl ? 'ArrowLeft' : 'ArrowRight');
    assert.match(await status(tab), /^Node 101 to Node 203/);
    await press(tab, 'Enter');
    assert.match(await status(tab), /^Saved Node 101 to Node 203/);
    assert.match(await focused(tab), /^Node 101 to Node 203/, 'focus follows the edge');
    assert.deepEqual([await sources(tab, 102), (await list(tab, 203)).at(-1)], [[2], was[0][0]], 'with its other values');
    await press(tab, 'ControlOrMeta+z');
    assert.deepEqual([await list(tab, 102), await list(tab, 203)], was, 'one undo step');

    // The same by pointer.
    await edge(tab, 101, 102);
    const [from, no, to] = [await middle(tab, handle('target')), await middle(tab, node(202)), await middle(tab, node(203))];
    const at = await middle(tab, node(102));
    assert.ok(Math.abs(from[0] - at[0]) > 60 && from[0] < at[0] === !rtl, 'the handle is at the side the edge comes from');
    await tab.mouse.move(...from);
    await tab.mouse.down();
    await tab.mouse.move(...no, { steps: 4 });
    assert.deepEqual([await marked(tab, 'refused'), await marked(tab, 'blocked')], [[202], [202]]);
    await tab.mouse.move(...to, { steps: 4 });
    assert.deepEqual([await marked(tab, 'refused'), await marked(tab, 'target')], [[], [203]]);
    await tab.mouse.up();
    await frames(tab);
    assert.match(await status(tab), /^Saved Node 101 to Node 203/);
    assert.match(await focused(tab), /^Node 101 to Node 203/);
    assert.deepEqual([await sources(tab, 102), (await sources(tab, 203)).at(-1)], [[2], 101]);
    await press(tab, 'ControlOrMeta+z');

    // Dropped off the nodes, where it was, or ended by Escape, nothing is written.
    await edge(tab, 101, 102);
    for (const drop of [[to[0], to[1] + 60], at, null]) {
      await tab.mouse.move(...(await middle(tab, handle('target'))));
      await tab.mouse.down();
      await tab.mouse.move(...(drop ?? to), { steps: 4 });
      if (!drop) await press(tab, 'Escape');
      await tab.mouse.up();
      await frames(tab);
      assert.equal(await status(tab), 'Connection cancelled');
      assert.match(await focused(tab), /^Node 101 to Node 102/);
    }
    assert.deepEqual([await list(tab, 102), await list(tab, 203)], was);
    await end(tab);
  });
}

test('S moves the start, keeps the place in the list, and a repeated edge is refused', { skip }, async () => {
  const tab = await open('graph.html?reconnect');
  await edge(tab, 101, 102);
  const id = await tab.evaluate(() => document.querySelectorAll('.fs-graph-edge-end').length);
  assert.equal(id, 2);
  await press(tab, 's');
  assert.equal(await focused(tab), '101');
  assert.match(await status(tab), /^Moving the start of Node 101 to Node 102/);
  await press(tab, 'ArrowDown', 'Enter');
  assert.deepEqual(await sources(tab, 102), [201, 2]);
  assert.match(await focused(tab), /^Node 201 to Node 102/);
  // The edge 201 to 202 would repeat it.
  await edge(tab, 201, 202);
  await press(tab, 't', 'ArrowUp', 'Enter');
  assert.match(await status(tab), /^Not saved, that edge already exists/);
  assert.deepEqual([await sources(tab, 102), await marked(tab, 'refused')], [[201, 2], [102]]);
  // Escape and a Tab out.
  await press(tab, 't', 'ArrowRight', 'Escape');
  assert.equal(await status(tab), 'Connection cancelled');
  assert.match(await focused(tab), /^Node 201 to Node 202/);
  await press(tab, 't', 'Tab');
  assert.equal(await status(tab), 'Connection cancelled');
  assert.deepEqual(await sources(tab, 102), [201, 2]);
  await end(tab);
});

test('an edge record keeps its id and its other values', { skip }, async () => {
  const tab = await open('graph.html?edit&links&reconnect');
  const records = () => tab.evaluate(() => window.links.ids().map((k) => window.links.get(k)));
  const was = await records();
  const link = was.find((l) => l.from === 101 && l.to === 102);
  await edge(tab, 101, 102);
  await press(tab, 't', 'ArrowDown', 'ArrowRight', 'Enter');
  assert.deepEqual((await records()).filter((l, i) => JSON.stringify(l) !== JSON.stringify(was[i])), [{ ...link, to: 203 }]);
  assert.match(await focused(tab), /^Node 101 to Node 203/);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual(await records(), was);
  await end(tab);
});

test('an end moves to another port by O and by a drop on it, and canConnect picks among the ports', { skip }, async () => {
  const tab = await open('graph.html?ports&reconnect&deny=out');
  const at = (to) => list(tab, to).then((l) => l.filter((r) => r.source === 101).map((r) => [r.sourcePort, r.targetPort]));
  assert.deepEqual(await at(102), [['out', 'in']]);
  await edge(tab, 101, 102);
  await press(tab, 't', 'o');
  assert.match(await status(tab), /^Cannot connect Node 101, Out to Node 102, Out/, 'the next port is refused');
  await press(tab, 'o');
  assert.match(await status(tab), /^Node 101, Out to Node 102, Else/);
  await press(tab, 'Enter');
  assert.deepEqual(await at(102), [['out', 'else']]);
  assert.match(await focused(tab), /^Node 101, Out to Node 102, Else/);
  // A drop on a port near the handle.
  await tab.mouse.move(...(await middle(tab, handle('target'))));
  await tab.mouse.down();
  const box = await tab.locator(node(102)).boundingBox();
  await tab.mouse.move(box.x, box.y + box.height / 2, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await at(102), [['out', 'in']]);
  // A connect takes a port the rule allows, though a refused one is nearer: 103's nearest to 104 is its left one.
  await tab.focus(node(104));
  await press(tab, 'l', 'ArrowLeft');
  const text = await status(tab);
  assert.doesNotMatch(text, /Cannot|, Out$/);
  await press(tab, 'Enter');
  assert.match(await status(tab), /^Saved/);
  assert.notEqual((await list(tab, 103)).at(-1).targetPort, 'out');
  await end(tab);
});

test('a task link keeps its type and its lag', { skip }, async () => {
  const tab = await open('graph.html?pert&reconnect');
  const links = () => tab.evaluate(() => window.store.ids().flatMap((id) => (window.store.get(id).preds ?? []).map((p) => ({ ...p, target: id }))));
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, preds: [{ source: 't4', type: 'SS', lag: 960 }] }))));
  await frames(tab);
  const was = await links();
  await tab.evaluate(() => window.graph.focusNode('t6'));
  await press(tab, '[');
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    await press(tab, 's', key, 'Enter');
    if ((await status(tab)).startsWith('Saved')) break;
  }
  const lost = was.filter((l) => l.target === 't6');
  const now = (await links()).filter((l) => l.target === 't6');
  assert.deepEqual(now, [{ ...lost[0], source: now[0].source }]);
  assert.notEqual(now[0].source, 't4');
  await end(tab);
});

test('a locked end, a locked target, and a graph without the option move nothing', { skip }, async () => {
  const tab = await open('graph.html?reconnect&lock=102,203');
  await edge(tab, 101, 102);
  assert.equal(await tab.locator('.fs-graph-edge-end').count(), 0);
  await press(tab, 't');
  assert.equal(await status(tab), 'Node 102 is read only');
  await edge(tab, 201, 202);
  await press(tab, 't', 'ArrowRight', 'Enter');
  assert.equal(await status(tab), 'Node 203 is read only');
  assert.ok((await sources(tab, 202)).includes(201));
  await end(tab);

  const plain = await open('graph.html');
  await edge(plain, 101, 102);
  assert.equal(await plain.locator('.fs-graph-edge-end').count(), 0);
  await press(plain, 't', 's');
  assert.match(await focused(plain), /^Node 101 to Node 102/);
  assert.doesNotMatch(await plain.$eval('.fs-graph [id$="-help"]', (e) => e.textContent), /moves its start/);
  await end(plain);
});

test('a write that takes the edge away ends the gesture, and a list id that another edge got is not written', { skip }, async () => {
  const tab = await open('graph.html?reconnect');
  await edge(tab, 101, 102);
  await press(tab, 't', 'ArrowDown');
  await tab.evaluate(() => window.store.transact((d) => d.update(102, (r) => ({ ...r, after: r.after.slice(1) }))));
  await frames(tab);
  assert.equal(await status(tab), 'Connection cancelled');
  await press(tab, 'Enter', 'Escape');
  assert.deepEqual([await sources(tab, 102), await tab.evaluate(() => window.store.get(202).after.length)], [[2], 2]);
  await end(tab);
});

test('an end inside a collapsed group stays on its node', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&reconnect&collapsed=2');
  // An edge drawn from the collapsed group 2 to a node outside it, stored from one of its members.
  const found = await tab.evaluate(() => {
    const inside = (id) => { for (let p = window.store.get(id)?.parent; p !== undefined; p = window.store.get(p)?.parent) if (p === 2) return true; return false; };
    for (const id of window.store.ids()) for (const r of window.store.get(id).after) if (inside(r.source) && !inside(id) && id !== 2) return { source: r.source, target: id };
  });
  assert.ok(found, 'the page has such an edge');
  await tab.evaluate(() => window.graph.focusNode(2));
  for (let k = 0; k < 6 && !(await focused(tab)).includes(` ${found.target}`); k++) await press(tab, ']');
  await press(tab, 't', 'ArrowDown');
  const to = Number(await focused(tab));
  assert.notEqual(to, found.target);
  await press(tab, 'Enter');
  assert.match(await status(tab), /^Saved/);
  assert.ok((await sources(tab, to)).includes(found.source), 'from the member, not the group');
  await end(tab);
});

test('canConnect is asked for a new edge too, by L and by the connect handle', { skip }, async () => {
  const tab = await open('graph.html?deny=203');
  const was = await sources(tab, 203);
  await tab.focus(node(102));
  await press(tab, 'l', 'ArrowDown', 'ArrowRight');
  assert.match(await status(tab), /^Cannot connect Node 102 to Node 203/);
  await press(tab, 'Enter');
  assert.match(await status(tab), /^Cannot connect Node 102 to Node 203/);
  await tab.hover(node(102));
  await tab.mouse.move(...(await middle(tab, '.fs-graph-handle')));
  await tab.mouse.down();
  await tab.mouse.move(...(await middle(tab, node(203))), { steps: 4 });
  assert.deepEqual(await marked(tab, 'refused'), [203]);
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual([await sources(tab, 203), await marked(tab, 'blocked')], [was, []]);
  await end(tab);
});
