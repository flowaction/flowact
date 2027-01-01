// The graph view's accessibility beyond keyboard moves. The table alternative under each
// graph page lists, per node, the same incoming and outgoing edges as the graph; a focused node describes its edges;
// node names come from `nodeText`, not the node element; a navigation key from the root goes back to the node focused
// last; axe finds no serious or critical violation on any graph page variant. Builds the demo first. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { makeTasks, scheduleOf } from '../src/gantt-scenario.ts';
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

async function open(path) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${path}`, { timeout: 120_000 });
  // The server page has no render marks; its nodes come in one load transaction after creation.
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'), null, { timeout: 120_000 });
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Opens the table alternative and reads its head and rows as text. */
const readTable = async (tab) => {
  await tab.click('.fs-graph-table summary');
  await tab.waitForFunction(() => document.querySelector('.fs-graph-table tbody'));
  return tab.evaluate(() => {
    const table = document.querySelector('.fs-graph-table table');
    return {
      head: [...table.tHead.rows[0].cells].map((c) => c.textContent),
      rows: [...table.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)),
      rowHeads: table.tBodies[0].querySelectorAll('th[scope=row]').length,
    };
  });
};

/**
 * The oracle, in the page from the store alone: per node in store order its name and its incoming and outgoing edges
 * as the default `messages.end` writes them, the other end's name with the edge's kind and marks in parentheses,
 * joined as the view's `Intl.ListFormat` does.
 */
const oracle = (tab) =>
  tab.evaluate(() => {
    const p = window.pert;
    const edges = p ? p.options.fields.edges.read() : window.store.ids().flatMap((id) => window.store.get(id).after.map((r) => ({ id: '', source: r.source, target: id, kind: r.kind })));
    const name = (id) => (p ? p.text(id).name : window.store.get(id).title);
    const marks = (e) => (p ? p.options.marks.edge(e.id) : []);
    const end = (e, other) => {
      const more = [e.kind, ...marks(e)].filter((t) => t !== undefined);
      return more.length ? `${name(other)} (${more.join(', ')})` : name(other);
    };
    const list = new Intl.ListFormat(undefined, { type: 'unit', style: 'short' });
    const into = new Map(window.store.ids().map((id) => [id, { in: [], out: [] }]));
    for (const e of edges) {
      if (!into.has(e.source) || !into.has(e.target)) continue;
      into.get(e.target).in.push(end(e, e.source));
      into.get(e.source).out.push(end(e, e.target));
    }
    return [...into].map(([id, l]) => [name(id), list.format(l.in), list.format(l.out)]);
  });

const PAGES = ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-angular.html', 'graph-svelte.html'];

for (const page of PAGES) {
  test(`${page}: table alternative lists the same incoming and outgoing edges as the graph`, { skip, timeout: 120_000 }, async () => {
    const tab = await open(page);
    assert.equal(await tab.$$eval('.fs-graph-table tr', (r) => r.length), 0, 'a closed table holds no rows');
    assert.equal(await tab.$eval(':has(> .fs-graph) + details.fs-graph-table', (d) => d.open), false, 'the table comes right after the graph, closed');
    const [table, host] = await tab.$eval('.fs-graph-table', (d) => [d, d.parentElement].map((e) => e.getBoundingClientRect().bottom));
    assert.ok(table <= host, `the closed table ends at ${table}, inside its container ending at ${host}`);
    const want = await oracle(tab);
    const t = await readTable(tab);
    assert.deepEqual(t.head, ['Node', 'Incoming edges', 'Outgoing edges']);
    assert.equal(t.rows.length, 10_000);
    assert.equal(t.rowHeads, 10_000, 'each row is headed by its node name');
    // The grid page's reading order, top to bottom then left to right, is its store order.
    assert.deepEqual(t.rows, want);
    assert.deepEqual(t.rows[101], ['Node 101', 'Node 100, Node 1 (up)', 'Node 102, Node 201 (up)']);
    assert.equal(await tab.$eval('.fs-graph-table caption', (c) => c.textContent), 'Task network');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('the open table follows edge writes; the focused node describes the same edges as its row', { skip }, async () => {
  const tab = await open('graph.html');
  await readTable(tab);
  await tab.evaluate(() => window.store.transact((d) => d.update(101, (n) => ({ ...n, after: [...n.after, { source: 5, kind: 'next' }] }))));
  await frames(tab);
  const row = (i) => tab.$eval('.fs-graph-table tbody', (b, i) => [...b.rows[i].cells].map((c) => c.textContent), i);
  assert.deepEqual(await row(101), ['Node 101', 'Node 100, Node 1 (up), Node 5 (next)', 'Node 102, Node 201 (up)']);
  assert.deepEqual((await row(5))[2], 'Node 6, Node 101 (next), Node 105 (up)', 'outgoing edges in source order, the owner 101 before 105');
  await tab.$eval('.fs-graph-node[data-id="101"]', (el) => el.focus());
  const described = () =>
    tab.evaluate(() => {
      const els = [...document.querySelectorAll('.fs-graph [aria-describedby]')].filter((e) => e.classList.contains('fs-graph-node'));
      return els.map((e) => [e.dataset.id, document.getElementById(e.getAttribute('aria-describedby')).textContent]);
    });
  assert.deepEqual(await described(), [['101', 'Edges from Node 100, Node 1 (up), Node 5 (next). Edges to Node 102, Node 201 (up).']]);
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual(await described(), [['102', 'Edges from Node 101, Node 2 (up). Edges to Node 103, Node 202 (up).']], 'only the focused node is described');
  await tab.evaluate(() => window.store.transact((d) => d.update(103, (n) => ({ ...n, after: n.after.filter((r) => r.source !== 102) }))));
  await frames(tab);
  assert.deepEqual(await described(), [['102', 'Edges from Node 101, Node 2 (up). Edges to Node 202 (up).']], 'a write updates the focused node description');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a navigation key from the root goes back to the node focused last while it is in view; else to the first in view', { skip }, async () => {
  const tab = await open('graph.html');
  const at = () => tab.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.className);
  await tab.keyboard.press('Tab');
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await tab.keyboard.press(key);
  assert.equal(await at(), '101');
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.tagName), 'SUMMARY', 'Tab leaves the graph for the table');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await at(), 'fs-graph');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await at(), '101', 'Shift+Tab back in, a key goes to the node focused last');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Shift+Tab');
  await tab.$eval('.fs-graph', (e) => e.scrollTo(12_000, 6_000));
  await frames(tab);
  await tab.keyboard.press('ArrowRight');
  const first = await tab.evaluate(() => {
    const root = document.querySelector('.fs-graph');
    const id = Number(document.activeElement.dataset.id);
    const n = window.store.get(id);
    return { id, inView: n.x + 160 > root.scrollLeft && n.y + 48 > root.scrollTop && n.x < root.scrollLeft + root.clientWidth && n.y < root.scrollTop + root.clientHeight };
  });
  assert.ok(first.id !== 101 && first.inView, `the last node out of view, the first in view: ${JSON.stringify(first)}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const page of ['graph.html?layered', 'graph.html?layered&dir=rtl']) {
  test(`${page}: node elements are in reading order, rows top to bottom and each row from its start, before and after a scroll`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await tab.goto(`${base}/${page}`);
    await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
    const order = () => tab.evaluate(() => {
      const rtl = getComputedStyle(document.querySelector('.fs-graph')).direction === 'rtl';
      const at = [...document.querySelectorAll('.fs-graph-node')].map((e) => ({ id: e.dataset.id, x: parseFloat(rtl ? e.style.right : e.style.left), y: parseFloat(e.style.top) }));
      const sorted = at.slice().sort((p, q) => p.y - q.y || p.x - q.x);
      return [at.map((n) => n.id), sorted.map((n) => n.id)];
    });
    const [now, want] = await order();
    assert.ok(now.length > 20, `${now.length} nodes drawn`);
    assert.deepEqual(now, want, 'the store order is chains of ten; the reading order goes layer by layer');
    await tab.$eval('.fs-graph', (e) => e.scrollBy(e.getAttribute('dir') === 'rtl' || getComputedStyle(e).direction === 'rtl' ? -900 : 900, 300));
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const [later, wanted] = await order();
    assert.deepEqual(later, wanted, 'nodes mounted by a scroll take their places in reading order');
    await tab.close();
  });
}

test('PERT: edge names and edge lists use the task name alone; the table has a values column', { skip }, async () => {
  const tab = await open('graph.html?pert');
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  const want = await oracle(tab);
  const t = await readTable(tab);
  assert.deepEqual(t.head, ['Node', 'Values', 'Incoming edges', 'Outgoing edges']);
  const values = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [window.pert.text(id).name, window.pert.options.nodeText(id).values])));
  assert.deepEqual(
    t.rows.map(([n, , i, o]) => [n, i, o]).sort(),
    want.sort(),
    'each node lists its edges by the other task name, kind and critical mark',
  );
  for (const [n, v] of t.rows) assert.equal(v, values[n], `${n}: values column`);
  // Rows follow the drawn reading order, top to bottom then left to right.
  const order = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-graph-node')]
      .map((e) => ({ name: window.pert.text(e.dataset.id).name, y: parseFloat(e.style.top), x: parseFloat(e.style.left) }))
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((e) => e.name),
  );
  assert.deepEqual(
    t.rows.map(([n]) => n),
    order,
  );
  // A critical edge between critical tasks reads its marks once: "A to B, FS, critical", not the node values.
  const edge = await tab.evaluate(() => window.pert.options.fields.edges.read().find((e) => window.pert.options.marks.edge(e.id).includes('critical')));
  await tab.$eval(`.fs-graph-node[data-id="${edge.source}"]`, (el) => el.focus());
  const out = await tab.evaluate((s) => window.pert.options.fields.edges.read().filter((e) => e.source === s && window.store.get(e.target)).map((e) => e.id), edge.source);
  for (let i = 0; i <= out.indexOf(edge.id); i++) await tab.keyboard.press(']');
  const names = await tab.evaluate((e) => [window.pert.text(e.source).name, window.pert.text(e.target).name], edge);
  assert.equal(await tab.locator('.fs-graph-edge').getAttribute('aria-label'), `${names[0]} to ${names[1]}, ${edge.kind}, critical`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('PERT time axis: an undated task has a row after the drawn ones, and its edges say not scheduled', { skip }, async () => {
  const tab = await open('graph.html?pert&axis=day');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'idea', name: 'Idea', kind: 'task', preds: [{ source: 't2' }] })));
  await frames(tab);
  assert.ok((await tab.$('.fs-graph-node[data-id="idea"]')) === null, 'the undated task is not drawn');
  const t = await readTable(tab);
  const t2 = await tab.evaluate(() => window.pert.text('t2').name);
  assert.equal(t.rows.length, 201, 'every task has a row');
  assert.deepEqual(t.rows.at(-1), ['Idea', 'not scheduled', `${t2} (FS)`, ''], 'its drawn predecessor is named as any edge end');
  const row = t.rows.find(([n]) => n === t2);
  assert.ok(row[3].endsWith('Idea (FS, not scheduled)'), `${t2} lists the undated successor: ${row[3]}`);
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  await tab.$eval('.fs-graph-node[data-id="t2"]', (el) => el.focus());
  const about = await tab.$eval('.fs-graph-node[data-id="t2"]', (el) => document.getElementById(el.getAttribute('aria-describedby')).textContent);
  assert.ok(about.includes('Idea (FS, not scheduled)'), `the focused node describes it too: ${about}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('PERT: a focused edge renames when a write changes its marks', { skip }, async () => {
  const tasks = makeTasks(200);
  const longer = (t) => (t.id === 't2' ? { ...t, duration: t.duration + 4800 } : t);
  const [a, b] = [scheduleOf(tasks), scheduleOf(tasks.map(longer))];
  const flips = [...a.criticalLinks].filter((id) => !b.criticalLinks.has(id)).concat([...b.criticalLinks].filter((id) => !a.criticalLinks.has(id)));
  assert.ok(flips.length > 0, 'the edit moves the critical path');
  const tab = await open('graph.html?pert');
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  const edge = flips[0];
  const { source, out } = await tab.evaluate((id) => {
    const all = window.pert.options.fields.edges.read();
    const s = all.find((e) => e.id === id).source;
    return { source: s, out: all.filter((e) => e.source === s && window.store.get(e.target)).map((e) => e.id) };
  }, edge);
  await tab.$eval(`.fs-graph-node[data-id="${source}"]`, (el) => el.focus());
  for (let i = 0; i <= out.indexOf(edge); i++) await tab.keyboard.press(']');
  const label = () => tab.locator('.fs-graph-edge').getAttribute('aria-label');
  const before = await label();
  assert.equal(before.endsWith(', critical'), a.criticalLinks.has(edge), `before: ${before}`);
  await tab.evaluate(() => window.store.transact((d) => d.update('t2', (t) => ({ ...t, duration: t.duration + 4800 }))));
  await frames(tab);
  const now = await label();
  assert.equal(now.endsWith(', critical'), b.criticalLinks.has(edge), `after: ${now}`);
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph-edge', 'the edge keeps focus');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

// Every graph page variant. The table is opened where its rows stay few enough for axe (up to 1,000 nodes); a node is
// focused, so its description is in the tree.
const VARIANTS = [
  ['graph.html', false],
  ['graph-react.html', false],
  ['graph-vue.html', false],
  ['graph-angular.html', false],
  ['graph-svelte.html', false],
  ['graph.html?dir=rtl', false],
  ['graph-rtl.html', false],
  ['graph.html?messages=custom&locale=de-DE', false],
  ['graph.html?layered', true],
  ['graph.html?pert', true],
  ['graph.html?pert&axis=day', true],
  ['graph.html?pert&axis=day&hide&dir=rtl', true],
  ['graph-server.html', true],
  ['graph-pert-large.html', true],
  ['graph-scale-s.html', false],
  ['graph-scale-l.html', false],
];
for (const [path, table] of VARIANTS) {
  test(`axe finds no serious or critical violation on ${path}${table ? ' with the table open' : ''}`, { skip, timeout: 180_000 }, async () => {
    const tab = await open(path);
    await tab.focus('.fs-graph');
    await tab.keyboard.press('ArrowRight');
    assert.ok(await tab.evaluate(() => document.activeElement.classList.contains('fs-graph-node')), 'a node has focus');
    if (table) await tab.click('.fs-graph-table summary');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, []);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
