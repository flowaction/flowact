// The toolbar of a node (`?toolbar`) in the Graph, and what it makes possible: every change by presses alone, where the
// mouse never moves with its button down. On the page node i is at x = (i % 100) * 240, y = floor(i / 100) * 120, 160 by 48.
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
async function open(page, more = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...more });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node')?.textContent);
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const node = (id) => `.fs-graph-node[data-id="${id}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.textContent);
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
const sources = async (tab, id) => (await record(tab, id)).after.map((r) => r.source);
/** The toolbar's text and buttons; null without one. */
const tools = (tab) => tab.evaluate(() => { const b = document.querySelector('.fs-graph-toolbar'); return b && [...b.children].map((c) => c.textContent); });
const press = async (tab, ...keys) => {
  for (const key of keys) await tab.keyboard.press(key);
  await frames(tab);
};
const middle = async (tab, selector) => {
  const b = await tab.locator(selector).first().boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
/** A press: the mouse goes there with its button up, and the button goes down and up in one place. */
const at = async (tab, x, y) => {
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.up();
  await frames(tab);
};
const on = async (tab, selector) => at(tab, ...(await middle(tab, selector)));
const tool = async (tab, name) => {
  const b = await tab.getByRole('toolbar', { name: /^Actions for/ }).getByRole('button', { name, exact: true }).boundingBox();
  assert.ok(b.height >= 24 && b.width >= 24, `${name} is ${b.width} by ${b.height}`);
  await at(tab, b.x + b.width / 2, b.y + b.height / 2);
};
const end = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  const rtl = page.includes('rtl');
  test(`${page}: a node connects, moves, is copied and is deleted by single presses, and a press off the nodes cancels`, { skip }, async () => {
    const tab = await open(`${page}${rtl ? '&' : '?'}edit&toolbar`);
    assert.equal(await tools(tab), null, 'nothing is selected');
    await on(tab, node(102));
    assert.deepEqual(await tools(tab), ['Connect', 'Move', 'Duplicate', 'Delete']);
    assert.equal(await tab.locator('.fs-graph-toolbar').getAttribute('aria-label'), 'Actions for Node 102');
    const [bar, box] = [await tab.locator('.fs-graph-toolbar').boundingBox(), await tab.locator(node(102)).boundingBox()];
    assert.ok(bar.y + bar.height <= box.y, 'above the node');
    assert.ok(Math.abs(rtl ? bar.x + bar.width - box.x - box.width : bar.x - box.x) < 1, 'at its start');

    await tool(tab, 'Connect');
    assert.deepEqual(await tools(tab), ['Press the node to connect to', 'Cancel']);
    assert.equal(await status(tab), 'Connecting from Node 102');
    const [x, y] = await middle(tab, node(303));
    await tab.mouse.move(x, y);
    await frames(tab);
    assert.equal(await tab.locator(node(303)).getAttribute('data-target'), '', 'the node under the pointer is the target');
    await at(tab, x, y);
    assert.deepEqual([await sources(tab, 303), await status(tab)], [[302, 203, 102], 'Saved Node 102 to Node 303, up']);
    assert.deepEqual([await focused(tab), await tools(tab)], ['102', ['Connect', 'Move', 'Duplicate', 'Delete']]);

    await tool(tab, 'Connect');
    await at(tab, x, y + 60);
    assert.deepEqual([await status(tab), (await sources(tab, 303)).length], ['Connection cancelled', 3]);

    await tool(tab, 'Move');
    assert.deepEqual(await tools(tab), ['Press where the node goes', 'Cancel']);
    await at(tab, x + (rtl ? -20 : 20), y + 60);
    assert.deepEqual([(await record(tab, 102)).x, (await record(tab, 102)).y], [740, 420]);
    assert.deepEqual([await status(tab), await focused(tab)], ['Moved Node 102 to 740, 420', '102']);
    await tool(tab, 'Move');
    await tool(tab, 'Cancel');
    assert.deepEqual([await status(tab), await focused(tab), (await record(tab, 102)).x], ['Move cancelled', '102', 740]);

    await tool(tab, 'Duplicate');
    const copy = await focused(tab);
    assert.equal(await tab.locator('.fs-graph-toolbar').getAttribute('aria-label'), `Actions for Copy ${copy}`);
    await tool(tab, 'Delete');
    assert.deepEqual([await record(tab, Number(copy)), await status(tab)], [undefined, `Deleted Copy ${copy}`]);
    await press(tab, 'ControlOrMeta+z', 'ControlOrMeta+z', 'ControlOrMeta+z', 'ControlOrMeta+z');
    assert.deepEqual([(await record(tab, 102)).x, await sources(tab, 303)], [480, [302, 203]], 'one undo step each');
    await end(tab);
  });
}

test('graph.html: an end of an edge, a parent and a size change by single presses', { skip }, async () => {
  const tab = await open('graph.html?edit&toolbar&reconnect&resize');
  // The edge from 102 to 103: a press on it, one on its end, and one on the new node.
  const [x, y] = await middle(tab, node(102));
  await at(tab, x + 120, y);
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Node 102 to Node 103/);
  await on(tab, '.fs-graph-edge-end[data-end="target"]');
  assert.deepEqual(await tools(tab), ['Press the node this end goes to', 'Cancel']);
  await on(tab, node(203));
  assert.deepEqual([await sources(tab, 103), await sources(tab, 203)], [[3], [202, 103, 102]]);
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Node 102 to Node 203/);

  await tab.mouse.move(x - 240, y);
  await frames(tab);
  const grip = await middle(tab, '.fs-graph-resize [data-x="1"][data-y="1"]');
  await at(tab, ...grip);
  assert.deepEqual(await tools(tab), ['Press where this side goes', 'Cancel']);
  await at(tab, grip[0] + 30, grip[1] + 20);
  const sized = await record(tab, 101);
  assert.ok(Math.abs(sized.w - 190) <= 6 && Math.abs(sized.h - 68) <= 6, `${sized.w} by ${sized.h}`);
  await end(tab);

  const groups = await open('graph.html?layered&groups&edit&toolbar');
  await groups.evaluate(() => window.graph.setView({ zoom: 0.6, x: 0, y: 0 }));
  await frames(groups);
  await on(groups, node(8));
  assert.deepEqual(await tools(groups), ['Connect', 'Move', 'Change parent', 'Duplicate', 'Delete']);
  await tool(groups, 'Change parent');
  await on(groups, node(2));
  assert.equal((await record(groups, 8)).parent, 2);
  await tool(groups, 'Change parent');
  const r = await groups.locator('.fs-graph').boundingBox();
  const empty = await groups.evaluate(([l, t, w, h]) => { for (let y = t + 5; y < t + h; y += 9) for (let x = l + 5; x < l + w; x += 9) if (document.elementFromPoint(x, y)?.matches('.fs-graph-canvas,.fs-graph-stage')) return [x, y]; }, [r.x, r.y, r.width, r.height]);
  await at(groups, ...empty);
  assert.equal((await record(groups, 8)).parent, undefined);
  await end(groups);
});

test('graph.html: several nodes are selected by single presses, and then move as one', { skip }, async () => {
  const tab = await open('graph.html?edit&toolbar&box');
  const more = '.fs-graph-toolbar [data-action="select"]';
  await on(tab, node(102));
  assert.deepEqual(await tools(tab), ['Connect', 'Move', 'Select more', 'Duplicate', 'Delete']);
  await tool(tab, 'Select more');
  assert.equal(await tab.getAttribute(more, 'aria-pressed'), 'true');
  await on(tab, node(103));
  await on(tab, node(203));
  await on(tab, node(103));
  assert.deepEqual(await tab.evaluate(() => window.graph.getSelection()), [102, 203]);
  await tool(tab, 'Select more');
  await tool(tab, 'Move');
  const [x, y] = await middle(tab, node(304));
  await at(tab, x, y + 60);
  const [a, b] = [await record(tab, 102), await record(tab, 203)];
  assert.deepEqual([a.x, a.y, b.x, b.y, await status(tab)], [720, 300, 960, 420, 'Moved 2 nodes to 960, 420']);
  await on(tab, node(1));
  assert.deepEqual(await tab.evaluate(() => window.graph.getSelection()), [1], 'a press picks one again');
  await end(tab);
});

test('the toolbar by keys: Tab goes to it, arrows walk it, Escape goes back, and the keys of a connect finish what it started', { skip }, async () => {
  for (const way of ['', '&dir=rtl']) {
    const tab = await open(`graph.html?edit&toolbar${way}`);
    await tab.focus(node(102));
    await press(tab, 'Space', 'Tab');
    assert.equal(await focused(tab), 'Connect');
    await press(tab, way ? 'ArrowLeft' : 'ArrowRight');
    assert.equal(await focused(tab), 'Move');
    await press(tab, 'End');
    assert.equal(await focused(tab), 'Delete');
    await press(tab, 'Escape');
    assert.equal(await focused(tab), '102');
    await press(tab, 'Tab');
    assert.equal(await focused(tab), 'Delete', 'one Tab stop, where it was left');
    await press(tab, 'Home', 'Enter', 'ArrowDown');
    assert.equal(await status(tab), 'Node 102 to Node 202, up');
    await press(tab, 'Escape');
    assert.deepEqual([await status(tab), await focused(tab)], ['Connection cancelled', '102']);
    await press(tab, 'Tab', 'Enter', 'ArrowDown', way ? 'ArrowLeft' : 'ArrowRight', 'Enter');
    assert.deepEqual([await sources(tab, 203), await focused(tab)], [[202, 103, 102], '102']);
    await end(tab);
  }
});

test('only what the graph allows is offered, and the app adds and takes away', { skip }, async () => {
  const tab = await open('graph.html?edit&toolbar&keep=102&reconnect&deny=103&snap');
  await on(tab, node(102));
  assert.deepEqual(await tools(tab), ['Connect', 'Move', 'Duplicate'], 'canRemove keeps it');
  await tool(tab, 'Connect');
  await on(tab, node(103));
  assert.deepEqual([await status(tab), (await sources(tab, 103)).length], ['Cannot connect Node 102 to Node 103, up', 2]);
  await tab.evaluate(() => window.graph.setSelection([101, 103]));
  await frames(tab);
  assert.deepEqual(await tools(tab), ['Move', 'Align nodes', 'Duplicate', 'Delete'], 'of several');
  await tool(tab, 'Align nodes');
  await tab.getByRole('button', { name: 'Align bottom edges' }).click();
  await end(tab);

  const locked = await open('graph.html?edit&toolbar&locked=102');
  await on(locked, node(102));
  assert.deepEqual(await tools(locked), ['Duplicate'], 'read only: a copy changes nothing of it');
  await end(locked);

  const own = await open('graph.html?edit&toolbar=own');
  await on(own, node(102));
  assert.deepEqual(await tools(own), ['Connect', 'Move', 'Delete', 'Shout 1']);
  await tool(own, 'Shout 1');
  assert.equal((await record(own, 102)).title, 'NODE 102');
  await end(own);

  const plain = await open('graph.html?edit&reconnect');
  await on(plain, node(102));
  assert.equal(await tools(plain), null);
  await plain.mouse.move(...(await middle(plain, node(102))));
  await on(plain, '.fs-graph-handle');
  assert.equal(await status(plain), 'Connection cancelled', 'without the option a press on the handle is no gesture');
  await end(plain);
});

test('the toolbar stays in view and out of the way: at an edge, zoomed, scrolled and while a node is dragged', { skip }, async () => {
  const tab = await open('graph.html?edit&toolbar');
  const inside = async () => {
    const [b, r] = [await tab.locator('.fs-graph-toolbar').boundingBox(), await tab.locator('.fs-graph').boundingBox()];
    assert.ok(b.x >= r.x && b.y >= r.y && b.x + b.width <= r.x + r.width && b.y + b.height <= r.y + r.height, JSON.stringify([b, r]));
    return b;
  };
  await on(tab, node(1));
  assert.ok((await inside()).y > (await tab.locator(node(1)).boundingBox()).y + 48, 'under a node at the top');
  await tab.evaluate(() => { window.graph.setView({ zoom: 0.4, x: 0, y: 0 }); window.graph.setSelection([211]); });
  await frames(tab);
  assert.ok((await inside()).height >= 28, 'its size does not follow the zoom');
  await tab.evaluate(() => window.graph.setView({ zoom: 1, x: 2000, y: 300 }));
  await frames(tab);
  assert.equal(await tools(tab), null, 'out of view with its node');
  await tab.evaluate(() => window.graph.setView({ zoom: 1, x: 0, y: 0 }));
  await on(tab, node(102));
  await tool(tab, 'Connect');
  await tab.mouse.move(600, 400);
  // In two turns: Firefox scrolls no further than a page in one.
  for (let i = 0; i < 2; i++) {
    await tab.mouse.wheel(450, 450);
    await frames(tab);
  }
  await frames(tab);
  await inside();
  // A pan on the way to the target is no press.
  await tab.mouse.move(700, 430);
  await tab.mouse.down();
  await tab.mouse.move(640, 400, { steps: 3 });
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual((await tools(tab))[1], 'Cancel');
  await on(tab, node(1106));
  assert.equal(await status(tab), 'Saved Node 102 to Node 1106, up');
  await tab.evaluate(() => window.graph.focusNode(102));
  const [x, y] = await middle(tab, node(102));
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + 20, y + 20);
  await frames(tab);
  assert.equal(await tools(tab), null, 'not during a drag');
  await tab.mouse.up();
  await frames(tab);
  assert.equal((await tools(tab)).length, 4);
  await end(tab);
});

test('a finger: taps choose the node, the action and the target', { skip }, async () => {
  const tab = await open('graph.html?edit&toolbar', { hasTouch: true });
  const tap = async (selector) => { await tab.touchscreen.tap(...(await middle(tab, selector))); await frames(tab); };
  await tap(node(102));
  await tap('.fs-graph-toolbar [data-action="connect"]');
  await tap(node(303));
  assert.deepEqual(await sources(tab, 303), [302, 203, 102]);
  await tap('.fs-graph-toolbar [data-action="move"]');
  const [x, y] = await middle(tab, node(303));
  await tab.touchscreen.tap(x, y + 60);
  await frames(tab);
  assert.deepEqual([(await record(tab, 102)).x, (await record(tab, 102)).y], [720, 420]);
  await end(tab);
});
