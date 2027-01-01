// Lining nodes up (`?snap`) in the Graph: snapping while a node moves, the lines, the grid, and align and distribute.
// On the page node i is at x = (i % 100) * 240, y = floor(i / 100) * 120, 160 by 48.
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
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node')?.textContent);
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const node = (id) => `.fs-graph-node[data-id="${id}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const at = (tab, ...ids) => tab.evaluate((list) => list.map((id) => { const { x, y } = window.store.get(id); return [x, y]; }), ids);
const press = async (tab, ...keys) => {
  for (const key of keys) await tab.keyboard.press(key);
  await frames(tab);
};
/** The lines drawn: the axis, and where each is from the start and the top of its first node on the screen, CSS px. */
const guides = (tab) => tab.$$eval('.fs-graph-guide', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return { axis: e.dataset.axis, x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; }));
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
  const way = rtl ? -1 : 1;
  const [left, right] = rtl ? ['Right', 'Left'] : ['Left', 'Right'];
  test(`${page}: a dragged node snaps to the others with a line and says so, Alt does not, and A aligns the selection in one undo step`, { skip }, async () => {
    const tab = await open(`${page}${rtl ? '&' : '?'}edit&snap`);
    const [x, y] = await middle(tab, node(102));
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    await tab.mouse.move(x + 30 * way, y + 40);
    await tab.mouse.move(x + 4 * way, y + 60);
    await frames(tab);
    const [line, ...more] = await guides(tab);
    const box = await tab.locator(node(102)).boundingBox();
    assert.deepEqual([line.axis, line.width, more], ['x', 1, []]);
    assert.ok(Math.abs(line.x - (rtl ? box.x + box.width - 1 : box.x)) <= 1, `line at ${line.x}, node at ${box.x}`);
    assert.ok(line.height > 400, 'from the first to the last node on it');
    assert.equal(await status(tab), `${left} edge in line with Node 202`);
    await tab.mouse.up();
    await frames(tab);
    assert.deepEqual([await at(tab, 102), await guides(tab)], [[[480, 180]], []]);
    assert.equal(await status(tab), `Moved Node 102 to 480, 180. ${left} edge in line with Node 202`);

    const [u, v] = await middle(tab, node(102));
    await tab.keyboard.down('Alt');
    await tab.mouse.move(u, v);
    await tab.mouse.down();
    await tab.mouse.move(u + 30 * way, v + 30);
    await tab.mouse.move(u + 4 * way, v + 3);
    await frames(tab);
    assert.deepEqual(await guides(tab), []);
    await tab.mouse.up();
    await tab.keyboard.up('Alt');
    await frames(tab);
    assert.deepEqual(await at(tab, 102), [[484, 183]]);

    // By keys: 102 is 4 px off the nodes above and below it.
    await tab.focus(node(102));
    await press(tab, 'Enter', rtl ? 'ArrowRight' : 'ArrowLeft');
    assert.equal(await status(tab), `Moving Node 102, 480, 183. ${left} edge in line with Node 202`);
    assert.equal((await guides(tab)).length, 1);
    await press(tab, rtl ? 'Alt+ArrowRight' : 'Alt+ArrowLeft');
    assert.equal(await status(tab), 'Moving Node 102, 479, 183');
    assert.deepEqual(await guides(tab), []);
    await press(tab, 'Enter');
    assert.deepEqual(await at(tab, 102), [[479, 183]]);

    await tab.evaluate(() => window.graph.setSelection([101, 102, 203]));
    const was = await at(tab, 101, 102, 203);
    await press(tab, 'a');
    assert.deepEqual(await tab.$$eval('.fs-graph-editor button', (l) => l.map((b) => b.textContent)), ['Align left edges', 'Align centers', 'Align right edges', 'Align top edges', 'Align middles', 'Align bottom edges', 'Distribute horizontally', 'Distribute vertically', 'Cancel']);
    await tab.getByRole('button', { name: `Align ${right.toLowerCase()} edges` }).press('Enter');
    await frames(tab);
    assert.deepEqual(await at(tab, 101, 102, 203), [[720, 120], [720, 183], [720, 240]]);
    assert.equal(await status(tab), `Aligned the ${right.toLowerCase()} edges of 3 nodes`);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '102');
    await press(tab, 'ControlOrMeta+z');
    assert.deepEqual(await at(tab, 101, 102, 203), was, 'one undo step');
    await end(tab);
  });
}

test('the grid: a drag and the arrow keys go from step to step, and guides come first', { skip }, async () => {
  const tab = await open('graph.html?edit&snap=grid&grid=25');
  const [x, y] = await middle(tab, node(102));
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + 41, y + 30, { steps: 3 });
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual([await at(tab, 102), await status(tab)], [[[525, 150]], 'Moved Node 102 to 525, 150']);
  await tab.focus(node(103));
  await press(tab, 'Enter', 'ArrowRight');
  assert.equal(await status(tab), 'Moving Node 103, 725, 120');
  await press(tab, 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'Enter');
  assert.deepEqual(await at(tab, 103), [[675, 75]]);
  await end(tab);

  const both = await open('graph.html?edit&snap&grid=25');
  const [u, v] = await middle(both, node(102));
  await both.mouse.move(u, v);
  await both.mouse.down();
  await both.mouse.move(u + 2, v + 30, { steps: 3 });
  await both.mouse.up();
  await frames(both);
  assert.deepEqual(await at(both, 102), [[480, 150]], 'the line at 480, and the grid where there is none');
  await end(both);
});

test('several selected nodes move as one, and distance counts on the screen', { skip }, async () => {
  const tab = await open('graph.html?edit&snap');
  await tab.evaluate(() => { window.graph.setView({ zoom: 0.5, x: 0, y: 0 }); window.graph.setSelection([102, 103]); });
  await frames(tab);
  const [x, y] = await middle(tab, node(102));
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + 20, y + 20);
  await tab.mouse.move(x + 5, y + 48);
  await frames(tab);
  assert.equal((await guides(tab))[0].width, 1, 'one px at any zoom');
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await at(tab, 102, 103), [[480, 216], [720, 216]], '10 px off in the layout is 5 on the screen');
  await end(tab);
});

test('align and distribute as methods, for nodes that can move, and what they need', { skip }, async () => {
  const tab = await open('graph.html?edit&snap');
  const run = (name, ...args) => tab.evaluate(([n, a]) => window.graph[n](...a), [name, args]);
  await tab.evaluate(() => window.store.transact((d) => d.update(102, (r) => ({ ...r, x: 250, y: 130 }))));
  await frames(tab);
  await run('distribute', [101, 102, 104], 'x');
  await frames(tab);
  assert.deepEqual(await at(tab, 101, 102, 104), [[240, 120], [600, 130], [960, 120]]);
  assert.equal(await status(tab), 'Distributed 3 nodes horizontally');
  await run('align', [101, 102, 'gone'], 'middle');
  await frames(tab);
  assert.deepEqual(await at(tab, 101, 102), [[240, 125], [600, 125]]);
  await run('align', [101], 'top');
  assert.equal(await status(tab), 'Select two or more nodes that can be moved');
  await tab.focus(node(101));
  await press(tab, 'a');
  assert.equal(await tab.locator('.fs-graph-editor').count(), 0);
  // The dialog fits a window of 320 by 400, and its list scrolls.
  await tab.setViewportSize({ width: 320, height: 400 });
  await tab.evaluate(() => { window.graph.setSelection([101, 102, 104]); window.graph.focusNode(101); });
  await press(tab, 'a');
  await tab.getByRole('button', { name: 'Distribute vertically' }).focus();
  for (const name of ['Distribute vertically', 'Cancel']) {
    const b = await tab.getByRole('button', { name }).boundingBox();
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= 320 && b.y + b.height <= 400, name);
  }
  await press(tab, 'Escape');
  await end(tab);

  const none = await open('graph.html?edit');
  assert.match(await none.evaluate(() => { try { window.graph.align([1, 2], 'top'); } catch (e) { return e.message; } }), /needs the graph option snap/);
  await none.focus(node(101));
  await press(none, 'Enter', 'Alt+ArrowRight');
  assert.equal(await status(none), 'Moving Node 101, 240, 120', 'Alt is the browser\'s without snap');
  await end(none);
});
