// Putting a node into an edge of the Graph (`?insert`): a button on the edge, and N on a focused edge. On the page node i is
// at x = (i % 100) * 240, y = floor(i / 100) * 120, 160 by 48, and each waits on the one before it and the one above.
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
const end = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

const plus = '.fs-graph-insert';
const label = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
/** The records a test reads, as they are stored. */
const sources = (tab, id) => tab.evaluate((i) => window.store.get(i).after, id);
const place = async (tab, id) => { const r = await record(tab, id); return [r.x, r.y]; };
const choose = async (tab, name) => {
  await tab.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await frames(tab);
};

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  const rtl = page.includes('rtl');
  test(`${page}: single presses put a node into an edge, and one undo takes it out`, { skip }, async () => {
    const tab = await open(`${page}${rtl ? '&' : '?'}edit&insert`);
    const was = [await sources(tab, 103), await place(tab, 103), await place(tab, 104), await place(tab, 101)];
    const [x, y] = await middle(tab, node(102));
    await tab.mouse.move(x + (rtl ? -120 : 120), y + 5);
    await frames(tab);
    assert.equal(await tab.locator(plus).getAttribute('aria-label'), 'Add a node into Node 102 to Node 103');
    const b = await tab.locator(plus).boundingBox();
    assert.ok(b.width >= 24 && b.height >= 24 && Math.abs(b.x + 12 - x - (rtl ? -120 : 120)) < 1 && Math.abs(b.y + 12 - y) < 1, JSON.stringify(b));
    await on(tab, plus);
    const dialog = tab.getByRole('dialog', { name: 'Add a node into Node 102 to Node 103' });
    assert.deepEqual(await dialog.getByRole('button').allTextContents(), ['Task', 'Milestone', 'Cancel']);
    await dialog.getByLabel('Kind of the edge to the next node').selectOption('next');
    await choose(tab, 'Task');
    const id = await tab.evaluate(() => window.store.ids().at(-1));
    assert.deepEqual([await focused(tab), await status(tab)], [String(id), 'Added Task between Node 102 and Node 103']);
    assert.deepEqual([await sources(tab, id), await sources(tab, 103)], [[{ source: 102 }], [{ source: 3, kind: 'up' }, { source: id, kind: 'next' }]]);
    // 80 px between the two: 160 more for the node and 40 on each side of it, and what is past it goes along.
    assert.deepEqual([await place(tab, id), await place(tab, 103), await place(tab, 104), await place(tab, 101)], [[680, 120], [880, 120], [1120, 120], was[3]]);
    assert.deepEqual(await tab.evaluate((i) => window.graph && [...document.querySelectorAll(`.fs-graph-edges path[data-id^="${i}:"], .fs-graph-edges path[data-id="103:1"]`)].length, id), 2);
    await tab.evaluate(() => { document.querySelector('.fs-graph-table').open = true; });
    await frames(tab);
    assert.deepEqual(await tab.evaluate((i) => [...[...document.querySelectorAll('.fs-graph-table tr')].find((r) => r.cells[0].textContent === `Node ${i}`).cells].map((c) => c.textContent), id), [`Node ${id}`, 'Node 102', 'Node 103 (next)']);
    await tab.evaluate(() => { document.querySelector('.fs-graph-table').open = false; });
    await tab.locator(node(id)).focus();
    await press(tab, 'ControlOrMeta+z');
    assert.deepEqual([await record(tab, id), await sources(tab, 103), await place(tab, 103), await place(tab, 104)], [undefined, was[0], was[1], was[2]]);
    await press(tab, 'ControlOrMeta+Shift+z');
    assert.deepEqual(await sources(tab, id), [{ source: 102 }]);
    await end(tab);
  });
}

test('graph.html: N on a focused edge, with nothing to choose, a cancelled choice and the help', { skip }, async () => {
  let tab = await open('graph.html?edit&insert=one');
  assert.match(await tab.evaluate(() => document.getElementById(document.querySelector('.fs-graph').getAttribute('aria-describedby')).textContent), /N on an edge puts a node into it\.$/);
  await tab.locator(node(0)).focus();
  await press(tab, ']');
  assert.equal(await label(tab), 'Node 0 to Node 1');
  assert.equal(await tab.locator(plus).count(), 1, 'the focused edge has the button');
  await press(tab, 'n');
  assert.deepEqual([await focused(tab), await status(tab), await sources(tab, 10000), await sources(tab, 1)], ['10000', 'Added Task between Node 0 and Node 1', [{ source: 0 }], [{ source: 10000 }]]);
  // The next one goes into the edge that was made.
  await press(tab, '[', 'n');
  assert.deepEqual([await focused(tab), await sources(tab, 10001), await sources(tab, 10000)], ['10001', [{ source: 0 }], [{ source: 10001 }]]);
  await end(tab);

  tab = await open('graph.html?edit&insert');
  await tab.locator(node(1)).focus();
  await press(tab, '[', 'n');
  assert.equal(await tab.getByRole('dialog').count(), 1);
  await press(tab, 'Escape');
  assert.deepEqual([await label(tab), await tab.evaluate(() => window.store.ids().length)], ['Node 0 to Node 1', 10000], 'focus is back on the edge');
  await press(tab, 'Escape');
  assert.equal(await focused(tab), '1', 'which still knows where it was reached from');
  await end(tab);
});

test('graph.html: what may not be is read out and writes nothing', { skip }, async () => {
  for (const [query, text, dialog] of [['deny=1', 'Cannot connect Task to Node 1, up', true], ['locked=1', 'Node 1 is read only', false], ['lock=all', 'Node 0 is read only', false]]) {
    const tab = await open(`graph.html?edit&insert&${query}`);
    await tab.locator(node(0)).focus();
    await press(tab, ']');
    assert.equal(await tab.locator(plus).count(), dialog ? 1 : 0, query);
    await press(tab, 'n');
    assert.equal(await tab.getByRole('dialog').count(), dialog ? 1 : 0, query);
    if (dialog) await choose(tab, 'Task');
    assert.deepEqual([await status(tab), await sources(tab, 1), await tab.evaluate(() => window.store.ids().length)], [text, [{ source: 0 }], 10000], query);
    await end(tab);
  }
});

test('graph.html: an edge with a record of its own keeps its id and its values, and one undo takes back both stores', { skip }, async () => {
  const tab = await open('graph.html?edit&insert=one&links');
  const links = () => tab.evaluate(() => window.links.ids().map((id) => window.links.get(id)).filter((l) => l.from === 0 || l.to === 1 || l.from === 10000));
  const was = await links();
  await tab.locator(node(0)).focus();
  await press(tab, ']', 'n');
  const first = was.find((l) => l.to === 1);
  assert.deepEqual((await links()).filter((l) => l.to === 10000 || l.from === 10000), [{ ...first, to: 10000 }, { id: 'l19800', from: 10000, to: 1, note: '' }]);
  await press(tab, 'ControlOrMeta+z');
  assert.deepEqual([await links(), await record(tab, 10000)], [was, undefined]);
  await end(tab);
});

test('graph.html: where a layout places the nodes the new one has no position, and it goes into the group of its neighbor', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&edit&insert=one');
  // Node 3 is in group 2 and so is node 4.
  await tab.locator(node(3)).focus();
  await press(tab, ']', 'n');
  assert.deepEqual([await record(tab, 300), await sources(tab, 4)], [{ id: 300, title: 'Node 300', after: [{ source: 3 }], parent: 2 }, [{ source: 300 }]]);
  const ys = await tab.evaluate(() => [3, 300, 4].map((id) => document.querySelector(`.fs-graph-node[data-id="${id}"]`).getBoundingClientRect().top));
  assert.ok(ys[0] < ys[1] && ys[1] < ys[2], `${ys}`);
  await end(tab);
});

test('graph.html: with ports the edges meet the new node at the ports they have elsewhere', { skip }, async () => {
  const tab = await open('graph.html?edit&insert=one&ports');
  await tab.locator(node(0)).focus();
  await press(tab, ']', 'n');
  assert.deepEqual([await sources(tab, 10000), await sources(tab, 1)], [[{ source: 0, sourcePort: 'out', targetPort: 'in' }], [{ source: 10000, sourcePort: 'out', targetPort: 'in' }]]);
  await end(tab);
});

test('graph.html: a finger shows the button with a tap near the edge; leaving hides it, and it keeps its size at any zoom', { skip }, async () => {
  const tab = await open('graph.html?edit&insert=one', { hasTouch: true });
  const [x, y] = await middle(tab, node(102));
  await tab.touchscreen.tap(x + 120, y + 6);
  await frames(tab);
  const b = await tab.locator(plus).boundingBox();
  await tab.touchscreen.tap(b.x + 12, b.y + 12);
  await frames(tab);
  assert.equal(await status(tab), 'Added Task between Node 102 and Node 103');
  await end(tab);

  const far = await open('graph.html?edit&insert=one');
  await far.locator(node(0)).focus();
  await press(far, '-', '-', '-');
  const [a, c] = [await middle(far, node(101)), await middle(far, node(102))];
  await far.mouse.move((a[0] + c[0]) / 2, a[1]);
  await frames(far);
  const small = await far.locator(plus).boundingBox();
  assert.ok(Math.abs(small.width - 24) < 0.5 && Math.abs(small.height - 24) < 0.5, JSON.stringify(small));
  await far.mouse.move(a[0], a[1]);
  await frames(far);
  assert.equal(await far.locator(plus).count(), 0);
  await end(far);
});
