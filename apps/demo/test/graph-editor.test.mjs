// The graph view node edits on the grid graph pages: the node editor (F2), keyboard resize (R) of the size
// field, and adding a node from the palette (N). Each saves one transaction of its own fields, `undo` takes it back,
// and a beforeCommit refusal writes nothing and is announced. On the layered page a resize keeps the node's chain in
// its place. Builds the demo first. Needs Chrome.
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

async function open(page = 'graph.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.evaluate(() => {
    window.writes = 0;
    window.store.subscribe(() => window.writes++);
  });
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const none = async (tab, sel) => (await tab.$(sel)) === null;
const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
/** The `id.key` pairs whose value differs between two `records` results. */
const diff = (a, b) => {
  const out = [];
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    for (const k of new Set([...Object.keys(a[id] ?? {}), ...Object.keys(b[id] ?? {})])) if (JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])) out.push(`${id}.${k}`);
  }
  return out.sort();
};
const said = (tab) => tab.$eval('.fs-graph [role=status]', (e) => e.textContent);
const focusedNode = (tab) => tab.evaluate(() => document.activeElement.closest('.fs-graph-node')?.dataset.id ?? document.activeElement.className);
const size = (tab, id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => `${e.style.width},${e.style.height}`);
const press = async (tab, key) => {
  await tab.keyboard.press(key);
  await frames(tab);
};

const PAGES = ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-angular.html', 'graph-svelte.html', 'graph-rtl.html'];
for (const page of PAGES) {
  test(`${page}: node text, resize and add each save one write of their own fields by keyboard; undo restores the store`, { skip }, async () => {
    const tab = await open(page);
    const grow = page === 'graph-rtl.html' ? 'ArrowLeft' : 'ArrowRight';
    const start = await records(tab);
    await press(tab, 'Tab');
    await press(tab, grow);
    assert.equal(await focusedNode(tab), '0');

    await press(tab, 'F2');
    assert.equal(await tab.evaluate(() => document.activeElement.matches('dialog[open] input')), true, 'F2 opens the node editor on its first control');
    assert.equal(await tab.$eval('dialog[open]', (d) => document.getElementById(d.getAttribute('aria-labelledby')).textContent), 'Node 0');
    await tab.fill('dialog[open] input', 'Start');
    await press(tab, 'Enter');
    assert.ok(await none(tab, 'dialog'), 'Save closes the dialog');
    assert.equal(await said(tab), 'Saved Node 0');
    assert.equal(await focusedNode(tab), '0', 'focus goes back to the node');
    let last = await records(tab);
    assert.deepEqual(diff(start, last), ['0.title'], 'the editor saves the title alone');

    await press(tab, 'r');
    assert.equal(await said(tab), 'Resizing Start, 160 by 48');
    await press(tab, grow);
    await press(tab, 'ArrowDown');
    assert.equal(await said(tab), 'Resizing Start, 170 by 58');
    assert.equal(await size(tab, 0), '170px,58px', 'the node is drawn at the pending size');
    await press(tab, 'Enter');
    assert.equal(await said(tab), 'Resized Start to 170 by 58');
    let now = await records(tab);
    assert.deepEqual(diff(last, now), ['0.h', '0.w'], 'a resize saves the size field alone');
    assert.deepEqual([now[0].w, now[0].h], [170, 58]);
    assert.equal(await size(tab, 0), '170px,58px');
    last = now;

    await press(tab, 'n');
    assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Task', 'N opens the palette on its first entry');
    await press(tab, 'Enter');
    assert.ok(await none(tab, 'dialog'));
    assert.equal(await said(tab), 'Added Task');
    assert.equal(await focusedNode(tab), '10000', 'the added node takes focus');
    now = await records(tab);
    assert.deepEqual(diff(last, now), ['10000.after', '10000.id', '10000.title', '10000.x', '10000.y']);
    assert.deepEqual([now[10000].x, now[10000].y], [0, 58 + 24], 'placed under the focused node');

    assert.equal(await tab.evaluate(() => window.writes), 3, 'one transaction per edit');
    await tab.evaluate(() => (window.store.undo(), window.store.undo(), window.store.undo()));
    assert.deepEqual(diff(start, await records(tab)), [], 'three undos give back the store before the edits');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('graph.html?layered: a resized node keeps its chain in its place in the row', { skip }, async () => {
  // Node 2 is in the first of 30 chains of ten 160 x 48 nodes; at 170 wide its chain no longer fits the gap before the
  // next chain, which then makes room instead of the chain going to the row end.
  const tab = await open('graph.html?layered');
  const left = (id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => parseFloat(e.style.left));
  const before = [await left(2), await left(12)];
  await tab.focus('.fs-graph-node[data-id="2"]');
  for (const key of ['r', 'ArrowRight', 'ArrowDown', 'Enter']) await press(tab, key);
  assert.equal(await said(tab), 'Resized Node 2 to 170 by 58');
  assert.equal(await size(tab, 2), '170px,58px');
  const after = [await left(2), await left(12)];
  assert.equal(after[0], before[0], 'the resized node keeps its place across');
  assert.ok(after[1] > after[0] + 170, `the next chain is still after it: ${before} to ${after}`);
  assert.equal(await focusedNode(tab), '2');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('pointer: a double click on a node opens its editor, one off the nodes adds from the palette at the pointer', { skip }, async () => {
  const tab = await open();
  const start = await records(tab);
  const at = (id, dx, dy) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e, [dx, dy]) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + dx, y: r.top + dy };
  }, [dx, dy]);
  let p = await at(1, 80, 24);
  await tab.mouse.dblclick(p.x, p.y);
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.activeElement.matches('dialog[open] input')), true);
  await tab.fill('dialog[open] input', 'Second');
  await tab.click('dialog[open] button[type=submit]');
  await frames(tab);
  assert.equal(await said(tab), 'Saved Node 1');
  let last = await records(tab);
  assert.deepEqual(diff(start, last), ['1.title']);

  p = await at(0, 200, 80);
  await tab.mouse.dblclick(p.x, p.y);
  await frames(tab);
  await tab.click('dialog[open] button:text-is("Milestone")');
  await frames(tab);
  assert.equal(await said(tab), 'Added Milestone');
  assert.equal(await focusedNode(tab), '10000');
  const now = await records(tab);
  assert.deepEqual(diff(last, now), ['10000.after', '10000.h', '10000.id', '10000.title', '10000.w', '10000.x', '10000.y']);
  assert.deepEqual([now[10000].x, now[10000].y], [200, 80], 'placed at the pointer');
  assert.equal(await size(tab, 10000), '80px,48px', 'drawn at its size value');
  assert.equal(await tab.evaluate(() => window.writes), 2);
  await tab.evaluate(() => (window.store.undo(), window.store.undo()));
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a beforeCommit refusal of each node edit writes nothing and is announced; the dialogs stay open with the reason', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.store.beforeCommit(() => {
    throw new Error('refused by the consumer');
  }));
  const start = await records(tab);
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  const refused = 'Not saved, the change was refused: ';

  await press(tab, 'F2');
  await tab.fill('dialog[open] input', 'Start');
  await press(tab, 'Enter');
  assert.equal(await tab.$eval('dialog[open] [role=alert]', (e) => e.textContent), `${refused}Node 0`);
  assert.equal(await tab.$eval('dialog[open] input', (e) => e.value), 'Start', 'the editor keeps the typed value');
  await press(tab, 'Escape');
  assert.ok(await none(tab, 'dialog'));
  assert.equal(await said(tab), `${refused}Node 0`);
  assert.equal(await focusedNode(tab), '0');

  for (const key of ['r', 'ArrowRight', 'Enter']) await press(tab, key);
  assert.equal(await said(tab), `${refused}Node 0`);
  assert.equal(await tab.$eval('.fs-graph-node[data-id="0"]', (e) => e.hasAttribute('data-refused')), true);
  assert.equal(await size(tab, 0), '160px,48px', 'the node goes back to its size');

  await press(tab, 'n');
  await press(tab, 'Enter');
  assert.equal(await tab.$eval('dialog[open] [role=alert]', (e) => e.textContent), `${refused}Task`);
  await press(tab, 'Escape');
  assert.equal(await focusedNode(tab), '0');

  assert.equal(await tab.evaluate(() => window.writes), 0, 'no transaction');
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without a size field, a node editor or a palette, R, F2 and N do nothing', { skip }, async () => {
  const tab = await open('graph.html?pert');
  const start = await records(tab);
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  const quiet = await said(tab);
  for (const key of ['r', 'F2', 'n']) {
    await press(tab, key);
    assert.ok(await none(tab, 'dialog'), `${key}: no dialog`);
    assert.equal(await said(tab), quiet, `${key}: nothing announced`);
  }
  assert.equal(await tab.evaluate(() => window.writes), 0);
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a Save with no change writes nothing and announces no save (node editor)', { skip }, async () => {
  const tab = await open();
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  await press(tab, 'F2');
  await press(tab, 'Enter');
  assert.ok(await none(tab, 'dialog'), 'Save closes the dialog');
  assert.equal(await said(tab), '', 'no edited announcement');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'nothing written');
  assert.equal(await focusedNode(tab), '0', 'focus goes back to the node');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Ctrl+P, Ctrl+L, Meta+K, Alt+R and Ctrl+N on a focused node start nothing and write nothing', { skip }, async () => {
  const tab = await open('graph.html?layered&groups');
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  const node = await focusedNode(tab);
  const idle = async (why) => {
    assert.ok(await none(tab, 'dialog'), `${why}: no dialog`);
    assert.ok(await none(tab, '.fs-graph-edges line'), `${why}: no connect or parent gesture`);
    assert.ok(await none(tab, '[data-moving]'), `${why}: no resize`);
    assert.equal(await said(tab), '', `${why}: nothing announced`);
  };
  for (const key of ['Control+p', 'Control+l', 'Meta+k', 'Alt+r', 'Control+n']) {
    await press(tab, key);
    await idle(key);
    assert.equal(await focusedNode(tab), node, `${key}: focus stays on the node`);
  }
  await press(tab, ']');
  assert.equal(await focusedNode(tab), 'fs-graph-edge');
  await press(tab, 'Meta+k');
  await idle('Meta+k on an edge');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'nothing written');
  // Shift is not a modifier these keys skip: Shift+R starts a resize and Shift+N opens the palette.
  await press(tab, 'Escape');
  assert.equal(await focusedNode(tab), node);
  await press(tab, 'Shift+R');
  assert.match(await said(tab), /^Resizing /);
  await press(tab, 'Escape');
  await press(tab, 'Shift+N');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Task', 'Shift+N opens the palette');
  await press(tab, 'Escape');
  assert.equal(await tab.evaluate(() => window.writes), 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the node editor open, then the palette open', { skip }, async () => {
  const tab = await open();
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const serious = () => tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  for (const key of ['F2', 'n']) {
    await press(tab, key);
    assert.equal(await tab.$eval('dialog[open]', (d) => d.matches(':modal')), true, `${key}: a modal dialog`);
    assert.deepEqual(await serious(), [], `${key}: axe`);
    await press(tab, 'Escape');
    assert.equal(await focusedNode(tab), '0', `${key}: Escape gives focus back to the node`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('N from the graph root, with no node focused, adds at the scrollport start; Escape gives focus back to the root', { skip }, async () => {
  const tab = await open();
  await tab.$eval('.fs-graph', (e) => e.scrollTo(1_000, 500));
  await frames(tab);
  await tab.focus('.fs-graph');
  await press(tab, 'n');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Task', 'N on the root opens the palette');
  await press(tab, 'Escape');
  assert.ok(await none(tab, 'dialog'));
  assert.equal(await focusedNode(tab), 'fs-graph', 'Escape gives focus back to the root');
  const last = await records(tab);
  await press(tab, 'n');
  await press(tab, 'Enter');
  assert.equal(await said(tab), 'Added Task');
  assert.equal(await focusedNode(tab), '10000', 'the added node takes focus');
  const now = await records(tab);
  assert.deepEqual(diff(last, now), ['10000.after', '10000.id', '10000.title', '10000.x', '10000.y']);
  assert.deepEqual([now[10000].x, now[10000].y], [1_000 + 24, 500 + 24], '24 px in from the scrollport start');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an open node editor stays open when a write puts back an equal copy of its record, and closes on a real change', { skip }, async () => {
  const tab = await open();
  await press(tab, 'Tab');
  await press(tab, 'ArrowRight');
  await press(tab, 'F2');
  await tab.fill('dialog[open] input', 'Draft');
  // A data provider's echo: the record put back as new objects with the same values.
  await tab.evaluate(() => window.store.transact((d) => d.update(0, (n) => JSON.parse(JSON.stringify(n)))));
  await frames(tab);
  assert.equal(await none(tab, 'dialog[open]'), false, 'the equal copy keeps the editor open');
  assert.equal(await tab.$eval('dialog[open] input', (e) => e.value), 'Draft', 'with its draft');
  await tab.evaluate(() => window.store.transact((d) => d.update(0, (n) => ({ ...n, title: 'Elsewhere' }))));
  await frames(tab);
  assert.ok(await none(tab, 'dialog'), 'a changed value closes it');
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 0');
  assert.equal(await tab.evaluate(() => window.store.get(0).title), 'Elsewhere', 'the draft wrote nothing');
  assert.equal(await tab.evaluate(() => window.writes), 2, 'the two outside writes only');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

// Edge auto-scroll: a drag held within 48 px of the scrollport's edge scrolls toward it, kanban's rule.
const centerOf = (tab, sel) => tab.$eval(sel, (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const rootBox = (tab) => tab.$eval('.fs-graph', (e) => ({ ...e.getBoundingClientRect().toJSON(), cw: e.clientWidth, ch: e.clientHeight }));
for (const page of ['graph.html', 'graph-rtl.html']) {
  test(`${page}: connect drag held at the ${page === 'graph.html' ? 'right' : 'left'} edge scrolls and links a node that was off screen`, { skip }, async () => {
    const tab = await open(page);
    const rtl = page === 'graph-rtl.html';
    const b = await rootBox(tab);
    const start = await records(tab);
    const c = await centerOf(tab, '.fs-graph-node[data-id="0"]');
    await tab.mouse.move(c.x, c.y);
    const h = await centerOf(tab, '.fs-graph-handle');
    await tab.mouse.move(h.x, h.y);
    await tab.mouse.down();
    await tab.mouse.move(rtl ? b.left + 10 : b.right - 10, h.y, { steps: 8 });
    await tab.waitForFunction(() => Math.abs(document.querySelector('.fs-graph').scrollLeft) >= 1200, null, { timeout: 10_000 });
    assert.equal(await tab.evaluate(() => getSelection().toString()), '', 'the drag selects no node text');
    // A row 0 node whose layout x was past the first screen, now drawn clear of both edge bands.
    const id = await tab.evaluate(([w, left, right]) => {
      const ok = [...document.querySelectorAll('.fs-graph-node')].filter((e) => {
        const r = e.getBoundingClientRect();
        const n = window.store.get(Number(e.dataset.id));
        return n.y === 0 && n.x >= w && r.left > left + 60 && r.right < right - 60;
      });
      return ok[0]?.dataset.id;
    }, [b.cw, b.left, b.right]);
    assert.ok(id !== undefined, 'a node that was off screen is in view');
    await tab.mouse.move(...Object.values(await centerOf(tab, `.fs-graph-node[data-id="${id}"]`)), { steps: 4 });
    await tab.mouse.up();
    await frames(tab);
    assert.equal(await said(tab), `Saved Node 0 to Node ${id}, up`);
    const now = await records(tab);
    assert.deepEqual(diff(start, now), [`${id}.after`]);
    assert.deepEqual(now[id].after.at(-1), { source: 0, kind: 'up' });
    assert.equal(await tab.evaluate(() => window.writes), 1);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a node move drag held still away from the edges asks for no animation frame, and held in the edge band it scrolls', { skip }, async () => {
  const tab = await open();
  const b = await rootBox(tab);
  const c = await centerOf(tab, '.fs-graph-node[data-id="101"]');
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 40, c.y + 20, { steps: 4 });
  await frames(tab);
  // Frames asked for while the drag is held still, 300 ms, well away from the 48 px band.
  const asked = await tab.evaluate(() => new Promise((done) => {
    const raf = window.requestAnimationFrame;
    let n = 0;
    window.requestAnimationFrame = (f) => (n++, raf.call(window, f));
    setTimeout(() => { window.requestAnimationFrame = raf; done(n); }, 300);
  }));
  assert.ok(asked <= 1, `${asked} animation frames asked for during a still drag`);
  await tab.mouse.move(c.x + 40, b.bottom - 10, { steps: 4 });
  await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop >= 100, null, { timeout: 10_000 });
  await tab.mouse.up();
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a node move drag held at the bottom edge scrolls and drops the node below the first screen', { skip }, async () => {
  const tab = await open();
  const b = await rootBox(tab);
  const start = await records(tab);
  const c = await centerOf(tab, '.fs-graph-node[data-id="101"]');
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x, b.bottom - 10, { steps: 8 });
  await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop >= 600, null, { timeout: 10_000 });
  assert.equal(await tab.evaluate(() => getSelection().toString()), '', 'the drag selects no node text');
  await tab.mouse.move(c.x, b.top + b.ch / 2, { steps: 4 });
  await tab.mouse.up();
  await frames(tab);
  const now = await records(tab);
  assert.deepEqual(diff(start, now), ['101.y'], 'a straight drag down changes y alone');
  assert.ok(now[101].y > b.ch, `the node lands past the first screen (${now[101].y})`);
  const at = await centerOf(tab, '.fs-graph-node[data-id="101"]');
  assert.ok(Math.abs(at.x - c.x) <= 1 && Math.abs(at.y - (b.top + b.ch / 2)) <= 1, 'the node lands under the pointer');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
