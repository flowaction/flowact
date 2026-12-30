// Group collapse on graph.html?layered&groups: 300 nodes in chains of ten, the fourth to seventh node of each chain
// inside its third node; `&containers` draws those groups as containers. `?layered&lanes` puts the chains in three
// lanes. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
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

async function open(query = '', page = 'graph.html?layered&groups') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}${query}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Whether nothing matches `sel`. A failing assert on an element handle walks Playwright's object graph for minutes. */
const none = async (tab, sel) => (await tab.$(sel)) === null;
const status = (tab) => tab.$eval('.fs-graph [role=status]', (e) => e.textContent);
const expanded = (tab, id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => e.getAttribute('aria-expanded'));

/** The first and last point of edge `id`'s path and the box of node `node`, both in canvas px. */
const ends = (tab, id, node) =>
  tab.evaluate(([id, node]) => {
    const nums = document.querySelector(`.fs-graph-edges path[data-id="${id}"]`).getAttribute('d').match(/-?[\d.]+/g).map(Number);
    const el = document.querySelector(`.fs-graph-node[data-id="${node}"]`);
    const box = { x: parseFloat(el.style.left), y: parseFloat(el.style.top), width: parseFloat(el.style.width), height: parseFloat(el.style.height) };
    return { first: { x: nums[0], y: nums[1] }, last: { x: nums.at(-2), y: nums.at(-1) }, box };
  }, [id, node]);
const onBorder = (p, b) => {
  const near = (a, c) => Math.abs(a - c) < 0.5;
  const inside = p.x > b.x - 0.5 && p.x < b.x + b.width + 0.5 && p.y > b.y - 0.5 && p.y < b.y + b.height + 0.5;
  return inside && (near(p.x, b.x) || near(p.x, b.x + b.width) || near(p.y, b.y) || near(p.y, b.y + b.height));
};

test('collapsed group gathers its edges at the group border', { skip }, async () => {
  const tab = await open();
  assert.equal(await expanded(tab, 2), 'true');
  assert.equal(await expanded(tab, 1), null, 'a node without children is not a group');
  for (const id of [3, 4, 5, 6]) assert.equal(await none(tab, `.fs-graph-node[data-id="${id}"]`), false, `member ${id} drawn while expanded`);
  await tab.focus('.fs-graph-node[data-id="1"]');
  await tab.keyboard.press(' ');
  assert.equal(await expanded(tab, 1), null, 'Space on a node without children collapses nothing');
  assert.equal(await status(tab), 'Selected, 1 in selection.', 'it picks the node instead');

  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false');
  assert.equal(await status(tab), 'Collapsed Node 2, 4 nodes inside');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '2', 'focus stays on the group');
  for (const id of [3, 4, 5, 6]) assert.ok(await none(tab, `.fs-graph-node[data-id="${id}"]`), `member ${id} not drawn`);
  assert.ok(await none(tab, '.fs-graph-edges path[data-id="3:0"]'), 'the edge into the first member is inside the group');
  assert.ok(await none(tab, '.fs-graph-edges path[data-id="4:0"]'), 'an edge between members is inside the group');
  const out = await ends(tab, '7:0', 2);
  assert.ok(onBorder(out.first, out.box), `6 -> 7 now leaves the group border: ${JSON.stringify(out)}`);
  const into = await ends(tab, '7:0', 7);
  assert.ok(onBorder(into.last, into.box), `and still ends on node 7: ${JSON.stringify(into)}`);
  assert.equal(await tab.evaluate(() => window.log.created - window.log.destroyed), await tab.$$eval('.fs-graph-node', (l) => l.length), 'hidden members unmount their template views');
  assert.equal((await tab.evaluate(() => window.store.get(3))).parent, 2, 'collapse writes nothing');
  // The description, `]` and the table follow the drawn graph: no hidden member, the rerouted 6 -> 7 at the group.
  const about = await tab.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent);
  assert.match(about, /Edges to Node 7\b/, about);
  assert.doesNotMatch(about, /Node [3-6]\b/, about);
  await tab.keyboard.press(']');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Node 2 to Node 7', '] goes to the rerouted edge');
  await tab.keyboard.press('Escape');
  const rows = () =>
    tab.evaluate(async () => {
      const d = document.querySelector('.fs-graph-table');
      d.open = true;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return Object.fromEntries([...d.querySelectorAll('tbody tr')].map((tr) => [tr.cells[0].textContent, [...tr.cells].slice(1).map((c) => c.textContent)]));
    });
  const table = await rows();
  for (const id of [3, 4, 5, 6]) assert.equal(table[`Node ${id}`], undefined, `no row for hidden member ${id}`);
  assert.match(table['Node 2'].at(-1), /^Node 7\b/, 'the group row lists the rerouted edge');
  assert.match(table['Node 7'].at(-2), /^Node 2\b/);
  await tab.focus('.fs-graph-node[data-id="2"]');

  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'true');
  assert.equal(await status(tab), 'Expanded Node 2');
  for (const id of [3, 4, 5, 6]) assert.equal(await none(tab, `.fs-graph-node[data-id="${id}"]`), false, `member ${id} drawn again`);
  const heads = await tab.$$eval('.fs-graph-table tbody th', (l) => l.map((e) => e.textContent));
  assert.ok(heads.includes('Node 3'), 'the open table lists members again after expanding');
  const back = await ends(tab, '7:0', 6);
  assert.ok(onBorder(back.first, back.box), `6 -> 7 leaves node 6 again: ${JSON.stringify(back)}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with a collapsed group focused; custom messages reach the announcement', { skip }, async () => {
  const tab = await open('&messages=custom&locale=de');
  await tab.focus('.fs-graph-node[data-id="12"]');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await status(tab), 'Node 12 eingeklappt, 4 Knoten darin');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('cyclic parent hierarchy is refused; P saves a new parent and Delete removes it, each one write to the parent field', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.writes = 0;
    window.store.subscribe(() => window.writes++);
  });
  const record = (id) => tab.evaluate((id) => window.store.get(id), id);
  const before0 = await record(0);
  const before2 = await record(2);

  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press('p');
  assert.equal(await status(tab), 'Choosing a parent for Node 2');
  await tab.focus('.fs-graph-node[data-id="4"]');
  assert.equal(await status(tab), 'Node 2 inside Node 4', 'focus picks the pending parent');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'Not saved, it would close a cycle: Node 2 inside Node 4');
  assert.deepEqual([await tab.evaluate(() => window.writes), await record(2)], [0, before2], 'a node inside it cannot become its parent');
  assert.equal(await none(tab, '.fs-graph-node[data-id="4"][data-refused]'), false, 'the refused parent is marked');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '2', 'focus goes back to the node');

  await tab.focus('.fs-graph-node[data-id="0"]');
  await tab.keyboard.press('p');
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'Saved Node 0 inside Node 2');
  assert.deepEqual([await tab.evaluate(() => window.writes), await record(0)], [1, { ...before0, parent: 2 }], 'one write, the parent field alone');
  await frames(tab);
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(' ');
  assert.equal(await status(tab), 'Collapsed Node 2, 5 nodes inside', 'the new child is inside the group');
  await tab.keyboard.press(' ');
  await frames(tab);

  await tab.focus('.fs-graph-node[data-id="0"]');
  await tab.keyboard.press('p');
  await tab.keyboard.press('Delete');
  assert.equal(await status(tab), 'Saved Node 0 with no parent');
  assert.deepEqual([await tab.evaluate(() => window.writes), await record(0)], [2, before0], 'Delete removes the parent field');

  await tab.keyboard.press('p');
  await tab.focus('.fs-graph-node[data-id="5"]');
  await tab.keyboard.press('Escape');
  assert.equal(await status(tab), 'Parent change cancelled');
  assert.equal(await tab.evaluate(() => window.writes), 2, 'Escape writes nothing');

  await tab.evaluate(() => window.store.undo());
  assert.equal((await record(0)).parent, 2, 'one undo takes back the removal');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(0), before0, 'a second undo takes back the parent change');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('on a collapsed group: R resizes it, F2 and a double click edit the group record, dialog keys stay in the dialog, an add or a parent change into it focuses the group', { skip }, async () => {
  const tab = await open();
  const records = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
  const diff = (a, b) => {
    const out = [];
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      for (const k of new Set([...Object.keys(a[id] ?? {}), ...Object.keys(b[id] ?? {})])) if (JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])) out.push(`${id}.${k}`);
    }
    return out.sort();
  };
  const focused = () => tab.evaluate(() => document.activeElement.closest('.fs-graph-node')?.dataset.id ?? document.activeElement.className);
  const press = async (key) => {
    await tab.keyboard.press(key);
    await frames(tab);
  };
  await tab.focus('.fs-graph-node[data-id="2"]');
  await press(' ');
  let last = await records();

  await press('r');
  assert.match(await status(tab), /^Resizing Node 2, \d+ by \d+$/, 'R on a collapsed group resizes the group node');
  await press('ArrowRight');
  await press('Enter');
  assert.match(await status(tab), /^Resized Node 2 to \d+ by \d+$/);
  let now = await records();
  assert.deepEqual(diff(last, now), ['2.h', '2.w'], 'one write of the group size field');
  assert.equal(await expanded(tab, 2), 'false', 'the resize keeps the group collapsed');
  last = now;

  await press('F2');
  assert.equal(await tab.$eval('dialog[open]', (d) => document.getElementById(d.getAttribute('aria-labelledby')).textContent), 'Node 2', 'F2 edits the group record');
  // macOS WebKit's End leaves the caret in a text field; Command+Right moves it to the end there in every browser.
  await press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await tab.keyboard.type('x');
  await press('Tab');
  const was = await status(tab);
  for (const key of ['p', 'n', 'r', 'l']) await press(key);
  assert.equal(await tab.$$eval('dialog', (l) => l.length), 1, 'N on a dialog button opens no palette');
  assert.equal(await status(tab), was, 'P, R and L on a dialog button start no gesture');
  await press('Enter');
  assert.equal(await status(tab), 'Saved Node 2');
  now = await records();
  assert.deepEqual(diff(last, now), ['2.title']);
  assert.equal(now[2].title, 'Node 2x');
  assert.equal(await focused(), '2');
  last = now;

  const p = await tab.$eval('.fs-graph-node[data-id="2"]', (e) => {
    // The resize moved the group in the layered layout, maybe out of view.
    e.scrollIntoView({ block: 'center', inline: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await tab.mouse.dblclick(p.x, p.y);
  await frames(tab);
  assert.equal(await tab.$eval('dialog[open] input', (e) => e.value), 'Node 2x', 'a double click on the collapsed group edits the group record');
  await press('Escape');
  assert.equal(await focused(), '2');

  await press('n');
  await tab.click('dialog[open] button:text-is("Grouped task")');
  await frames(tab);
  assert.equal(await status(tab), 'Added Grouped task inside Node 2x', 'the add names the collapsed group that hides it');
  assert.equal(await focused(), '2', 'focus goes to the group hiding the new node');
  now = await records();
  assert.deepEqual(diff(last, now), ['300.after', '300.id', '300.parent', '300.title', '300.x', '300.y']);
  assert.ok(await none(tab, '.fs-graph-node[data-id="300"]'), 'the new node stays hidden');
  assert.equal(await expanded(tab, 2), 'false');
  last = now;

  await tab.focus('.fs-graph-node[data-id="0"]');
  await press('p');
  await tab.focus('.fs-graph-node[data-id="2"]');
  await press('Enter');
  assert.equal(await status(tab), 'Saved Node 0 inside Node 2x');
  assert.deepEqual(diff(last, await records()), ['0.parent']);
  assert.ok(await none(tab, '.fs-graph-node[data-id="0"]'), 'the moved node is hidden in the collapsed group');
  assert.equal(await focused(), '2', 'focus goes to the group, not the root');
  await press(' ');
  assert.equal(await status(tab), 'Expanded Node 2x');
  for (const id of [0, 300]) assert.equal(await none(tab, `.fs-graph-node[data-id="${id}"]`), false, `node ${id} drawn after expanding`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Each node box, layout px from the element styles, by id. */
const boxes = (tab) =>
  tab.$$eval('.fs-graph-node', (l) => Object.fromEntries(l.map((e) => [e.dataset.id, { x: parseFloat(e.style.left), y: parseFloat(e.style.top), width: parseFloat(e.style.width), height: parseFloat(e.style.height), container: e.dataset.container ?? null }])));
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** The client point of the center of the first element matching `sel`. */
const centerOf = (tab, sel) => tab.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });

test('a double click on a collapsed group\'s shadow is off the nodes: the palette opens and Escape gives focus back to the root', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(' ');
  // At zoom 1 or more, so the 3 px shadow is at least 3 screen px.
  while ((await tab.$eval('.fs-graph-stage', (e) => new DOMMatrix(getComputedStyle(e).transform).a)) < 1) await tab.keyboard.press('+');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false');
  const version = await tab.evaluate(() => window.store.version);
  await tab.$eval('.fs-graph-node[data-id="2"]', (e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
  await frames(tab);
  const r = await tab.$eval('.fs-graph-node[data-id="2"]', (e) => e.getBoundingClientRect().toJSON());
  const at = { x: r.x + r.width / 4, y: r.bottom + 1.5 };
  assert.equal(await tab.evaluate(({ x, y }) => document.elementFromPoint(x, y).closest('.fs-graph-node'), at), null, 'the shadow is not the node');
  await tab.mouse.dblclick(at.x, at.y);
  await frames(tab);
  assert.equal(await tab.$eval('dialog[open]', (d) => document.getElementById(d.getAttribute('aria-labelledby')).textContent), 'Add node');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.ok(await none(tab, 'dialog'));
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph', 'focus is back on the root, where the first press put it');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('expanded groups draw as container boxes: no node box outside its container box, containers do not overlap siblings; the button collapses and expands', { skip }, async () => {
  const tab = await open('&containers');
  const all = await boxes(tab);
  for (const g of ['2', '12']) {
    assert.equal(all[g].container, 'group');
    for (const m of [3, 4, 5, 6].map((k) => String(Number(g) - 2 + k))) assert.ok(inside(all[m], all[g]), `member ${m} inside container ${g}`);
    for (const s of [0, 1, 7, 8, 9].map((k) => String(Number(g) - 2 + k))) assert.ok(!overlap(all[s], all[g]), `node ${s} outside container ${g}`);
  }
  assert.ok(!overlap(all['2'], all['12']), 'sibling containers do not overlap');
  assert.equal(all['1'].container, null);
  // The edge into the group's first member leaves the container's header line, below its own 48 px.
  const header = await ends(tab, '3:0', 3);
  assert.equal(header.first.y, all['2'].y + 48);
  assert.ok(onBorder(header.last, header.box));
  // The container's negative z-index keeps it under the edges and its members and over the canvas, so its empty area
  // takes presses and its edges stay pressable.
  const hits = await tab.evaluate(() => {
    const at = (x, y) => { const e = document.elementFromPoint(x, y); return e?.closest('.fs-graph-node')?.dataset.id ?? e?.dataset.id; };
    const c = document.querySelector('.fs-graph-node[data-id="2"]').getBoundingClientRect();
    const members = [3, 4, 5, 6].map((id) => document.querySelector(`.fs-graph-node[data-id="${id}"]`).getBoundingClientRect());
    // The collapse button in the header's leading corner is not the empty area.
    const toggles = [...document.querySelectorAll('.fs-graph-toggle')].map((t) => t.getBoundingClientRect());
    const off = (x, y) => [...members, ...toggles].every((m) => x < m.left || x > m.right || y < m.top || y > m.bottom);
    let empty;
    for (let y = c.top + 2; !empty && y < c.bottom; y += 2) for (let x = c.left + 2; !empty && x < c.right; x += 2) if (off(x, y)) empty = [x, y];
    const m = members[0];
    const svg = document.querySelector('.fs-graph-edges');
    const k = svg.getBoundingClientRect().width / svg.clientWidth;
    const mid = (p) => { const q = p.getPointAtLength(p.getTotalLength() / 2); return [svg.getBoundingClientRect().left + q.x * k, svg.getBoundingClientRect().top + q.y * k]; };
    const inner = [...svg.querySelectorAll('path[data-id]')].find((p) => { const [x, y] = mid(p); return x > c.left && x < c.right && y > c.top && y < c.bottom && off(x, y); });
    return [at(...empty), at(m.left + m.width / 2, m.top + m.height / 2), inner && at(...mid(inner)) === inner.dataset.id];
  });
  assert.deepEqual(hits, ['2', '3', true], 'a press reaches the container on its empty area, a member on the member, an edge inside it on the edge');

  const button = await tab.$$eval('.fs-graph-toggle', (l) => l.length);
  assert.ok(button >= 2, 'each drawn group has a collapse button');
  // The button of group 2: the one inside its box.
  const toggle = await tab.evaluate((g) => {
    const box = document.querySelector(`.fs-graph-node[data-id="${g}"]`).getBoundingClientRect();
    const t = [...document.querySelectorAll('.fs-graph-toggle')].find((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom; });
    const r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, '2');
  await tab.mouse.click(toggle.x, toggle.y);
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false');
  assert.equal(await status(tab), 'Collapsed Node 2, 4 nodes inside');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '2', 'the press focuses the group');
  const shut = await boxes(tab);
  assert.equal(shut['2'].container, null, 'a collapsed container is a plain box');
  assert.equal(shut['2'].height, 48);
  for (const id of [3, 4, 5, 6]) assert.ok(await none(tab, `.fs-graph-node[data-id="${id}"]`), `member ${id} hidden`);
  const again = await centerOf(tab, '.fs-graph-node[data-id="2"]');
  const t2 = await tab.evaluate(() => { const t = document.activeElement; const box = t.getBoundingClientRect(); const b = [...document.querySelectorAll('.fs-graph-toggle')].find((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom; }).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  assert.ok(Math.abs(t2.y - again.y) < 24, 'the button sits on the group box');
  await tab.mouse.click(t2.x, t2.y);
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'true');
  assert.equal(await status(tab), 'Expanded Node 2');
  assert.equal((await boxes(tab))['2'].container, 'group');
  assert.equal((await tab.evaluate(() => window.store.get(3))).parent, 2, 'collapse writes nothing');

  // A double click on the button: the first press collapses the group and the relayout moves the button away, so the
  // second press lands on the collapsed group's own box (the button was in the container's leading corner). It opens
  // neither the palette nor an editor.
  const t3 = await tab.evaluate((g) => {
    const box = document.querySelector(`.fs-graph-node[data-id="${g}"]`).getBoundingClientRect();
    const r = [...document.querySelectorAll('.fs-graph-toggle')].find((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom; }).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, '2');
  await tab.mouse.dblclick(t3.x, t3.y);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return [!!e?.closest('.fs-graph-toggle'), e?.closest('.fs-graph-node')?.dataset.id]; }, t3), [false, '2'], 'the second press lands off the buttons, on the collapsed group');
  assert.ok(await none(tab, 'dialog[open]'), 'a double click on the button opens no dialog');
  assert.equal(await status(tab), 'Collapsed Node 2, 4 nodes inside');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a container is a group named by its label; its collapse button is a named button at least 24 px square; Enter or Space on it collapses', { skip }, async () => {
  const tab = await open('&containers');
  const group = await tab.$eval('.fs-graph-node[data-id="2"]', (e) => [e.getAttribute('role'), e.getAttribute('aria-label'), e.getAttribute('aria-expanded')]);
  assert.deepEqual(group, ['group', 'Node 2', 'true']);
  const button = await tab.evaluate(() => {
    const box = document.querySelector('.fs-graph-node[data-id="2"]').getBoundingClientRect();
    const t = [...document.querySelectorAll('.fs-graph-toggle')].find((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom; });
    // CSS px before the page's zoom, which fits the whole layout.
    return { role: t.getAttribute('role'), name: t.getAttribute('aria-label'), expanded: t.getAttribute('aria-expanded'), hidden: t.getAttribute('aria-hidden'), w: t.offsetWidth, h: t.offsetHeight };
  });
  assert.deepEqual([button.role, button.name, button.expanded, button.hidden], ['button', 'Node 2', 'true', null]);
  assert.ok(button.w >= 24 && button.h >= 24, `the button is ${button.w} x ${button.h} px`);
  await tab.$eval('.fs-graph-node[data-id="2"]', (e) => e.focus());
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false', 'Space on the container collapses it');
  assert.equal(await status(tab), 'Collapsed Node 2, 4 nodes inside');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="2"]', (e) => e.getAttribute('role')), 'button', 'a collapsed container is a plain node');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'true', 'Space expands it');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="2"]', (e) => e.getAttribute('role')), 'group');
  // The button takes Enter and Space when assistive technology or a script focuses it; focus goes to the group.
  const focusButton = () => tab.evaluate(() => {
    const box = document.querySelector('.fs-graph-node[data-id="2"]').getBoundingClientRect();
    [...document.querySelectorAll('.fs-graph-toggle')].find((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom; }).focus();
    return document.activeElement.className;
  });
  assert.equal(await focusButton(), 'fs-graph-toggle');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false', 'Enter on the button collapses the group');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '2');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'true');
  assert.equal(await focusButton(), 'fs-graph-toggle');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await expanded(tab, 2), 'false', 'Space on the button collapses the group');
  assert.equal(await tab.evaluate(() => window.store.get(3).parent), 2, 'collapse writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('lanes are bands holding their nodes; axe finds no serious or critical violation with containers and lanes', { skip }, async () => {
  for (const [query, page] of [['', 'graph.html?layered&lanes'], ['&containers', 'graph.html?layered&groups']]) {
    const tab = await open(query, page);
    if (page.includes('lanes')) {
      const all = await boxes(tab);
      const lanes = ['300', '301', '302'].map((id) => all[id]);
      for (const l of lanes) assert.equal(l.container, 'lane');
      for (let k = 1; k < 3; k++) assert.equal(lanes[k].x, lanes[k - 1].x + lanes[k - 1].width, 'each lane starts where the one before ends');
      for (const l of lanes) assert.deepEqual([l.y, l.height], [lanes[0].y, lanes[0].height], 'every lane is as long as the layout');
      const records = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
      let checked = 0;
      for (const r of records) {
        if (r.id >= 300 || !all[r.id]) continue;
        assert.ok(inside(all[r.id], all[r.parent]), `node ${r.id} inside lane ${r.parent}`);
        checked++;
      }
      assert.ok(checked > 20, `drawn nodes checked: ${checked}`);
      assert.equal(all['4'].y + 96, all['5'].y, 'node 5 in the next lane is one layer below node 4: lanes share the layers');
    }
    await tab.focus('.fs-graph-node[data-id="2"]');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], page);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('a Shift drag from the handle sets the parent, one write to the parent field; dropped off the nodes it removes the parent', { skip }, async () => {
  const tab = await open('&containers');
  await tab.evaluate(() => {
    window.writes = 0;
    window.store.subscribe(() => window.writes++);
  });
  const handle = async (id) => {
    // A parent change lays the graph out again, which can move the node out of view.
    await tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    const c = await centerOf(tab, `.fs-graph-node[data-id="${id}"]`);
    await tab.mouse.move(c.x, c.y);
    return centerOf(tab, '.fs-graph-handle');
  };
  const drag = async (from, to, shift) => {
    await tab.mouse.move(from.x, from.y);
    if (shift) await tab.keyboard.down('Shift');
    await tab.mouse.down();
    await tab.mouse.move(to.x, to.y, { steps: 8 });
    await tab.mouse.up();
    if (shift) await tab.keyboard.up('Shift');
    await frames(tab);
  };
  const before0 = await tab.evaluate(() => window.store.get(0));
  await drag(await handle(0), await centerOf(tab, '.fs-graph-node[data-id="13"]'), true);
  assert.equal(await status(tab), 'Saved Node 0 inside Node 13');
  const moved = await tab.evaluate(() => window.store.get(0));
  assert.deepEqual(moved, { ...before0, parent: 13 }, 'only the parent field changed');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  const all = await boxes(tab);
  assert.equal(all['13'].container, 'group', 'node 13 now holds node 0, so it draws as a container');
  assert.ok(inside(all['0'], all['13']), 'node 0 drawn inside its new container');
  assert.ok(inside(all['13'], all['12']), 'and node 13 inside its own container 12');

  await drag(await handle(0), await centerOf(tab, '.fs-graph-node[data-id="13"]'), false);
  assert.equal(await tab.evaluate(() => window.store.get(0).parent), 13, 'without Shift the drag connects, the parent stays');
  const writes = await tab.evaluate(() => window.writes);
  // Off the nodes and the edge paths, inside the canvas: left of node 1's center, in the layer gap above it.
  const off = await tab.$eval('.fs-graph-node[data-id="1"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + 4, y: r.top - 6 }; });
  const empty = await tab.evaluate(({ x, y }) => { const at = document.elementFromPoint(x, y); return !!at && !!at.closest('.fs-graph-canvas') && !at.closest('.fs-graph-node'); }, off);
  assert.ok(empty, 'the drop point is on the canvas off the nodes');
  await drag(await handle(0), off, true);
  assert.equal(await status(tab), 'Saved Node 0 with no parent');
  assert.equal(await tab.evaluate(() => window.writes), writes + 1);
  const cleared = await tab.evaluate(() => window.store.get(0));
  assert.deepEqual(cleared, before0, 'the parent is gone and node 0 is as it was; the plain drag\'s edge lives on node 13');

  const press = await handle(0);
  await drag(press, press, true);
  assert.equal(await tab.evaluate(() => window.writes), writes + 1, 'a Shift press on the handle without a drop elsewhere writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Delete and K on a drawn edge that merges parallel edges act on its first stored edge, name the stored ends and say how many are still drawn', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.store.transact((d) => d.update(7, (r) => ({ ...r, after: [...r.after, { source: 5 }] })), { origin: 'user' }));
  const both = (await tab.evaluate(() => window.store.get(7))).after;
  await tab.evaluate(() => { window.writes = 0; window.store.subscribe(() => window.writes++); });
  const writes = () => tab.evaluate(() => window.writes);
  const after7 = async () => (await tab.evaluate(() => window.store.get(7))).after;
  await frames(tab);
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(' ');
  await frames(tab);
  await tab.keyboard.press(']');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Node 2 to Node 7', 'the drawn edge names the group');
  await tab.keyboard.press('Delete');
  assert.equal(await status(tab), 'Deleted Node 6 to Node 7, 1 more still drawn as Node 2 to Node 7');
  assert.deepEqual([await writes(), await after7()], [1, [{ source: 5 }]], 'Delete: one write');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await after7(), both, 'one undo brings the deleted edge back');
  await tab.evaluate(() => window.store.redo());
  await frames(tab);
  assert.equal(await none(tab, '.fs-graph-edges path[data-id="7:0"]'), false, 'the drawn edge stays for the stored edge left');
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(']');
  const kinded = await writes();
  await tab.keyboard.press('k');
  assert.equal(await status(tab), 'Saved Node 5 to Node 7, up', 'K changes the stored edge whose kind is drawn, named by its stored ends');
  assert.deepEqual([await writes(), (await after7()).length], [kinded + 1, 1], 'K: one write');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await after7(), [{ source: 5 }], 'one undo takes the kind back');
  await tab.evaluate(() => window.store.redo());
  await frames(tab);
  await tab.focus('.fs-graph-node[data-id="2"]');
  await tab.keyboard.press(']');
  await tab.keyboard.press('Delete');
  assert.equal(await status(tab), 'Deleted Node 5 to Node 7, up', 'the last stored edge: a plain delete');
  await frames(tab);
  assert.ok(await none(tab, '.fs-graph-edges path[data-id="7:0"]'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
