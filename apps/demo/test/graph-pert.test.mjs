// The PERT network (`pert` of @flowact/graph) on the graph pages with `?pert`: the Gantt pages' first 200 tasks
// under the same autoSchedule, in the vanilla page and the four wrapper pages. The oracle is the Gantt scenario module
// in Node: the engine's schedule of the same tasks. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS
// default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { PERT_MESSAGES } from '../../../packages/graph/src/index.ts';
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

async function open(page, query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}?pert${query}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  // Zoomed out to the whole network, every node is drawn.
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Each drawn node: its id, kind attribute, record kind, text, and the PERT text the page computes for it. */
const drawn = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-graph-node')].map((el) => ({
      id: el.dataset.id,
      kind: el.dataset.kind,
      record: window.store.get(el.dataset.id).kind,
      text: (() => { const c = el.cloneNode(true); for (const h of c.querySelectorAll('[aria-hidden]')) h.remove(); return c.textContent; })(),
      pert: window.pert.text(el.dataset.id),
    })),
  );

const PAGES = ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-angular.html', 'graph-svelte.html'];

test('PERT node values equal ScheduledTask for the Gantt fixture', { skip }, async () => {
  const oracle = scheduleOf(makeTasks(200));
  assert.ok(oracle.ok);
  const tab = await open('graph.html');
  const values = await tab.evaluate(() => window.store.ids().map((id) => [id, window.pert.values(id)]));
  assert.equal(values.length, 200);
  for (const [id, v] of values) {
    const want = oracle.tasks.get(id);
    assert.ok(want && v.scheduled, `${id} is scheduled`);
    assert.deepEqual(
      [v.start, v.end, v.scheduled.totalSlack, v.scheduled.freeSlack, v.scheduled.critical],
      [want.start, want.end, want.totalSlack, want.freeSlack, want.critical],
      id,
    );
  }
  assert.ok(values.some(([, v]) => v.scheduled.totalSlack > 0) && values.some(([, v]) => v.scheduled.critical), 'the fixture has tasks with slack and critical tasks');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const page of PAGES) {
  test(`${page}: the PERT options draw each node with its name and values, its kind, and the predecessor edges`, { skip }, async () => {
    const tab = await open(page);
    const nodes = await drawn(tab);
    assert.equal(nodes.length, 200, 'every node drawn');
    for (const n of nodes) {
      const line = PERT_MESSAGES.values(n.pert);
      assert.equal(n.kind, n.record, `${n.id}: data-kind is the task kind`);
      assert.ok(n.text.startsWith(n.pert.name) && n.text.endsWith(line), `${n.id}: "${n.text}" shows "${n.pert.name}" and "${line}"`);
    }
    assert.ok(nodes.some((n) => n.record === 'milestone') && nodes.some((n) => n.record === 'summary'), 'milestones and summaries are drawn');
    const paths = await tab.evaluate(() => document.querySelectorAll('.fs-graph-edges path[d]').length);
    assert.ok(paths > 0, `${paths} edge paths`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('locale, hourCycle and calendarSystem change the node text and the store saves the same records', { skip }, async () => {
  const read = async (query) => {
    const tab = await open('graph.html', query);
    const state = await tab.evaluate(() => ({
      records: JSON.stringify(window.store.ids().map((id) => window.store.get(id))),
      text: document.querySelector('.fs-graph-node[data-id="t2"]').textContent,
    }));
    assert.deepEqual(tab.errors, []);
    await tab.close();
    return state;
  };
  const plain = await read('');
  const persian = await read('&locale=fa-IR&calendarSystem=persian&hourCycle=h12');
  assert.equal(persian.records, plain.records, 'the same stored records');
  assert.notEqual(persian.text, plain.text);
  assert.match(persian.text, /[۰-۹]/, `Persian digits in "${persian.text}"`);
});

/** The edit the redraw and critical tests make: the project's first leaf gets two more days, so autoSchedule moves its successors. */
const longer = (t) => (t.id === 't2' ? { ...t, duration: t.duration + 960 } : t);

/** Node and edge ids with `data-critical`, how many edge paths are drawn, and each node's id and text less its hidden parts. */
const marked = (tab) =>
  tab.evaluate(() => ({
    nodes: [...document.querySelectorAll('.fs-graph-node[data-critical]')].map((el) => el.dataset.id).sort(),
    edges: [...document.querySelectorAll('.fs-graph-edges path[data-critical]')].map((p) => p.dataset.id).sort(),
    paths: document.querySelectorAll('.fs-graph-edges path[data-id]').length,
    texts: [...document.querySelectorAll('.fs-graph-node')].map((el) => {
      const c = el.cloneNode(true);
      for (const h of c.querySelectorAll('[aria-hidden]')) h.remove();
      return [el.dataset.id, c.textContent];
    }),
  }));

/** The accessible name of each outgoing edge of `id` in order, reached with `]` from the node as a keyboard user does. */
async function outNames(tab, id) {
  await tab.$eval(`.fs-graph-node[data-id="${id}"]`, (el) => el.focus());
  const out = await tab.evaluate((s) => window.pert.options.fields.edges.read().filter((e) => e.source === s && window.store.get(e.target)).map((e) => e.id), id);
  const names = [];
  for (const edge of out) {
    await tab.keyboard.press(']');
    names.push([edge, await tab.locator('.fs-graph-edge').ariaSnapshot()]);
  }
  return names;
}

for (const page of PAGES) {
  test(`${page}: critical nodes and edges equal the schedule result`, { skip }, async () => {
    const tasks = makeTasks(200);
    const tab = await open(page);
    for (const [label, oracle] of [
      ['first', scheduleOf(tasks)],
      ['after an edit', scheduleOf(tasks.map(longer))],
    ]) {
      assert.ok(oracle.ok);
      if (label !== 'first') {
        await tab.evaluate(() => window.store.transact((d) => d.update('t2', (t) => ({ ...t, duration: t.duration + 960 }))));
        await frames(tab);
      }
      const want = [...oracle.tasks].filter(([, t]) => t.critical).map(([id]) => id).sort();
      const got = await marked(tab);
      assert.equal(got.paths, tasks.reduce((n, t) => n + (t.preds?.length ?? 0), 0), `${label}: every edge drawn`);
      assert.deepEqual(got.nodes, want, `${label}: data-critical nodes`);
      assert.deepEqual(got.edges, [...oracle.criticalLinks].sort(), `${label}: data-critical edges`);
      for (const [id, text] of got.texts) assert.equal(text.endsWith(', critical'), want.includes(id), `${label}: ${id} name "${text}"`);
    }
    // Names as the accessibility tree has them: a critical node, and every outgoing edge of a node with critical and
    // other outgoing edges, reached by keyboard.
    const { nodes, edges } = await marked(tab);
    assert.match(await tab.locator(`.fs-graph-node[data-id="${nodes[0]}"]`).ariaSnapshot(), /^- button ".*, critical"$/);
    const links = await tab.evaluate(() => window.pert.options.fields.edges.read().map((e) => [e.id, e.source]));
    const mixed = links.map(([, s]) => s).find((s) => {
      const own = links.filter(([, x]) => x === s).map(([id]) => edges.includes(id));
      return own.includes(true) && own.includes(false);
    });
    assert.ok(mixed, 'a node with critical and other outgoing edges');
    for (const [edge, name] of await outNames(tab, mixed)) assert.equal(name.endsWith(', critical"'), edges.includes(edge), `${edge}: ${name}`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a critical edge keeps critical in its kind change and delete announcements', { skip }, async () => {
  for (const key of ['k', 'Delete']) {
    const tab = await open('graph.html');
    const said = () => tab.$eval('.fs-graph [role=status]', (e) => e.textContent);
    const label = () => tab.locator('.fs-graph-edge').getAttribute('aria-label');
    const edge = (await marked(tab)).edges[0];
    const { source, out } = await tab.evaluate((id) => {
      const all = window.pert.options.fields.edges.read();
      const s = all.find((e) => e.id === id).source;
      return { source: s, out: all.filter((e) => e.source === s && window.store.get(e.target)).map((e) => e.id) };
    }, edge);
    await tab.$eval(`.fs-graph-node[data-id="${source}"]`, (el) => el.focus());
    for (let i = 0; i <= out.indexOf(edge); i++) await tab.keyboard.press(']');
    const before = await label();
    assert.match(before, /, critical$/, `${edge} is focused and critical`);
    await tab.keyboard.press(key);
    await frames(tab);
    if (key === 'Delete') assert.equal(await said(), `Deleted ${before}`, 'the delete names the critical edge it removed');
    else {
      // The new kind can move the critical path, so the saved name carries the marks the edge has after the write.
      const critical = await tab.evaluate((id) => window.pert.options.marks.edge(id).includes('critical'), edge);
      assert.match(await said(), /^Saved .+ to .+, [FS]{2}(, critical)?$/);
      assert.equal((await said()).endsWith(', critical'), critical, 'the kind change names the marks of the edge as saved');
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('axe finds no serious or critical violation on the PERT page with a critical edge focused', { skip }, async () => {
  const tab = await open('graph.html');
  const { edges } = await marked(tab);
  const source = await tab.evaluate((id) => window.pert.options.fields.edges.read().find((e) => e.id === id).source, edges[0]);
  await outNames(tab, source);
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

for (const page of PAGES) {
  test(`${page}: a drawn PERT node redraws when its slack changes without a change of its own record`, { skip }, async () => {
    const tab = await open(page);
    const result = await tab.evaluate(async () => {
      const ids = [...document.querySelectorAll('.fs-graph-node')].map((el) => el.dataset.id);
      const before = new Map(ids.map((id) => [id, { record: window.store.get(id), text: JSON.stringify(window.pert.text(id)) }]));
      // The project's first leaf gets two more days, so autoSchedule moves its successors and the slack of others changes.
      window.store.transact((d) => d.update('t2', (t) => ({ ...t, duration: t.duration + 960 })));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const kept = ids.filter((id) => window.store.get(id) === before.get(id).record && JSON.stringify(window.pert.text(id)) !== before.get(id).text);
      return kept.map((id) => {
        const el = document.querySelector(`.fs-graph-node[data-id="${id}"]`);
        return { id, text: (() => { const c = el.cloneNode(true); for (const h of c.querySelectorAll('[aria-hidden]')) h.remove(); return c.textContent; })(), pert: window.pert.text(id) };
      });
    });
    assert.ok(result.length > 0, 'some drawn node has new values and the same record');
    for (const n of result) {
      const line = PERT_MESSAGES.values(n.pert);
      assert.ok(n.text.startsWith(n.pert.name) && n.text.endsWith(line), `${n.id}: "${n.text}" shows its new values "${line}"`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('an undated task is a node with data-unscheduled and no values', { skip }, async () => {
  const tab = await open('graph.html');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'idea', name: 'Idea', kind: 'task', preds: [{ source: 't2' }] })));
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  const node = await tab.$eval('.fs-graph-node[data-id="idea"]', (el) => ({ unscheduled: el.dataset.unscheduled, text: (() => { const c = el.cloneNode(true); for (const h of c.querySelectorAll('[aria-hidden]')) h.remove(); return c.textContent; })(), values: window.pert.values('idea') }));
  assert.deepEqual(node, { unscheduled: '', text: 'Ideanot scheduled', values: { kind: 'task' } });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const dir of ['ltr', 'rtl']) {
  test(`${dir}: the default template shows every text line of summary, milestone, task and unscheduled nodes`, { skip }, async () => {
    const tab = await open('graph.html', `&dir=${dir}`);
    // A work length of days and minutes lengthens the values text of t2, its summaries and the tasks after it.
    await tab.evaluate(() => window.store.transact((d) => {
      d.add({ id: 'idea', name: 'Idea', kind: 'task', preds: [{ source: 't2' }] });
      d.update('t2', (t) => ({ ...t, duration: t.duration + 59_070 }));
    }));
    await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const nodes = await tab.$$eval('.fs-graph-node', (els) => els.map((el) => ({
      id: el.dataset.id,
      kind: `${el.dataset.kind}${el.hasAttribute('data-unscheduled') ? ' unscheduled' : ''}`,
      clipped: el.scrollHeight > el.clientHeight,
    })));
    assert.deepEqual(new Set(nodes.map((n) => n.kind)), new Set(['summary', 'milestone', 'task', 'task unscheduled']));
    assert.deepEqual(nodes.filter((n) => n.clipped), [], 'no node clips a text line');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test("a mark name that cannot be a data- attribute or is the view's own is skipped", { skip }, async () => {
  const tab = await open('graph.html');
  const names = ['critical', 'a b', 'Up', '1st', 'id', 'kind', 'target', 'refused', 'moving', 'late-2'];
  await tab.evaluate((n) => {
    window.pert.options.marks.node = () => n;
    window.pert.options.marks.edge = () => n;
    window.store.transact((d) => d.update('t2', (t) => ({ ...t, name: 'Renamed' })));
  }, names);
  await frames(tab);
  const got = await tab.evaluate(() => {
    const node = document.querySelector('.fs-graph-node[data-id="t2"]');
    const path = document.querySelector('.fs-graph-edges path[data-id]');
    const data = (el) => el.getAttributeNames().filter((a) => a.startsWith('data-')).sort();
    return { node: data(node), id: node.dataset.id, path: data(path) };
  });
  assert.deepEqual(got.node.filter((a) => a !== 'data-kind'), ['data-critical', 'data-id', 'data-late-2']);
  assert.equal(got.id, 't2', 'data-id stays the node id');
  assert.deepEqual(got.path.filter((a) => a !== 'data-kind'), ['data-critical', 'data-id', 'data-late-2']);
  await tab.$eval('.fs-graph-node[data-id="t2"]', (el) => el.focus());
  await tab.keyboard.press(']');
  assert.match(await tab.locator('.fs-graph-edge').getAttribute('aria-label'), /, critical, late-2$/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test("a mark named unscheduled is skipped as the view's own", { skip }, async () => {
  const tab = await open('graph.html');
  await tab.evaluate(() => {
    window.pert.options.marks.node = () => ['unscheduled'];
    window.store.transact((d) => d.add({ id: 'idea', name: 'Idea', kind: 'task' }));
  });
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  /** Each drawn node's `data-unscheduled` and whether PERT gives it a date, after `-` zooms out and redraws. */
  const zoomOut = async () => {
    await tab.$eval('.fs-graph', (el) => el.focus());
    await tab.keyboard.press('-');
    await frames(tab);
    return tab.evaluate(() =>
      [...document.querySelectorAll('.fs-graph-node')].map((el) => {
        const v = window.pert.values(el.dataset.id);
        return { id: el.dataset.id, dated: v.start !== undefined || v.end !== undefined, unscheduled: el.dataset.unscheduled ?? null };
      }),
    );
  };
  await tab.evaluate(() => (window.pert.options.marks.node = () => []));
  const off = await zoomOut();
  assert.deepEqual(off.find((n) => n.id === 'idea'), { id: 'idea', dated: false, unscheduled: '' }, 'a redraw without the mark keeps the template attribute');
  await tab.evaluate(() => (window.pert.options.marks.node = () => ['unscheduled']));
  const on = await zoomOut();
  assert.ok(on.length > 100, `${on.length} nodes drawn`);
  assert.deepEqual(on.filter((n) => n.unscheduled !== (n.dated ? null : '')), [], 'only undated nodes have data-unscheduled');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Each drawn node's inline-start offset in its stage (`left`, or `right` in `rtl`) and `top`, zoom 1 px. */
const placed = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-graph-node')].map((el) => [el.dataset.id, { start: parseFloat(el.style.left || el.style.right), top: parseFloat(el.style.top) }]),
    ),
  );

/** The Gantt page's x of each id's PERT start (or end), with the baselines and deadlines that widen its scale removed. */
async function ganttX(query, starts) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html?tasks=200&zoom=day${query}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const out = await tab.evaluate(async (starts) => {
    window.store.transact((d) => {
      for (const id of window.store.ids()) d.update(id, ({ baseStart, baseEnd, deadline, ...t }) => t);
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // The drawn task bars start at the Gantt's own x of their start, which ties `xOf` to the bars.
    const bars = [...document.querySelectorAll('.fs-gantt-bar[data-id][data-kind=task]:not([data-single])')].map((b) => [parseFloat(b.style.left), window.gantt.xOf(window.store.get(b.dataset.id).start)]);
    return { bars, x: Object.fromEntries(Object.entries(starts).map(([id, t]) => [id, window.gantt.xOf(t)])) };
  }, starts);
  await tab.close();
  assert.ok(out.bars.length > 10, `${out.bars.length} task bars drawn`);
  // Style values keep 4 decimals.
  for (const [left, x] of out.bars) assert.ok(Math.abs(left - x) < 0.01, `a task bar starts at the Gantt x of its start: ${left}, ${x}`);
  return out.x;
}

for (const hide of [false, true]) {
  const name = hide ? 'with non-working time hidden, each node keeps the Gantt bar start x' : 'time-axis layout puts each node at the Gantt bar start x for the same scale';
  test(name, { skip }, async () => {
    const query = hide ? '&hide' : '';
    const tab = await open('graph.html', `&axis=day${query}`);
    const starts = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.pert.values(id).start ?? window.pert.values(id).end])));
    const nodes = await placed(tab);
    assert.equal(Object.keys(nodes).length, 200, 'every node drawn');
    const want = await ganttX(query, starts);
    for (const [id, n] of Object.entries(nodes)) assert.ok(Math.abs(n.start - want[id]) < 0.01, `${id}: node x ${n.start}, Gantt x ${want[id]}`);
    const xs = Object.values(nodes).map((n) => n.start);
    assert.ok(new Set(xs).size > 20, 'nodes spread along the time axis');
    const rows = Object.values(nodes).map((n) => n.top);
    assert.equal(new Set(rows).size, 200, 'one row per node');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('time-axis layout: the five pages place every node at its PERT position', { skip }, async () => {
  let reference;
  for (const page of PAGES) {
    const tab = await open(page, '&axis=day');
    const nodes = await placed(tab);
    const want = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.pert.options.fields.position.read(window.store.get(id))])));
    assert.equal(Object.keys(nodes).length, 200, `${page}: every node drawn`);
    for (const [id, n] of Object.entries(nodes)) assert.ok(Math.abs(n.start - want[id].x) < 0.01 && n.top === want[id].y, `${page} ${id}: ${n.start}, ${n.top} at ${want[id].x}, ${want[id].y}`);
    reference ??= nodes;
    assert.deepEqual(nodes, reference, `${page} places nodes as graph.html`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('time-axis layout on an RTL page: each node and edge x is the LTR width - x, and arrow keys go the way they point', { skip }, async () => {
  const boxes = async (query) => {
    const tab = await open('graph.html', `&axis=day${query}`);
    const out = await tab.evaluate(() => {
      const c = document.querySelector('.fs-graph-canvas').getBoundingClientRect();
      const from = (r) => ({ left: r.left - c.left, right: c.right - r.right, width: r.width });
      return {
        width: c.width,
        nodes: Object.fromEntries([...document.querySelectorAll('.fs-graph-node')].map((el) => [el.dataset.id, from(el.getBoundingClientRect())])),
        edges: [...document.querySelectorAll('.fs-graph-edges > g > path')].map((p) => from(p.getBoundingClientRect())),
      };
    });
    return { tab, ...out };
  };
  const ltr = await boxes('');
  const rtl = await boxes('&dir=rtl');
  assert.equal(rtl.width, ltr.width, 'the same canvas width');
  assert.equal(Object.keys(rtl.nodes).length, 200);
  const near = (a, b) => Math.abs(a - b) < 0.5;
  for (const [id, b] of Object.entries(ltr.nodes)) assert.ok(near(rtl.nodes[id].right, b.left) && near(rtl.nodes[id].width, b.width), `${id}: RTL x ${rtl.width - rtl.nodes[id].right} is ${ltr.width} - LTR x ${b.left}`);
  assert.ok(ltr.edges.length > 0);
  const mirrored = rtl.edges.map((e) => e.right).sort((a, b) => a - b);
  const edges = ltr.edges.map((e) => e.left).sort((a, b) => a - b);
  assert.equal(mirrored.length, edges.length);
  assert.ok(mirrored.every((x, i) => near(x, edges[i])), `edges mirror with the nodes: ${mirrored.slice(0, 5)} and ${edges.slice(0, 5)}`);

  const { tab } = rtl;
  const center = (id) => tab.evaluate((id) => {
    const r = document.querySelector(`.fs-graph-node[data-id="${id}"]`).getBoundingClientRect();
    return r.left + r.width / 2;
  }, id);
  const first = Object.entries(rtl.nodes).sort(([, a], [, b]) => a.right - b.right)[0][0];
  await tab.focus(`.fs-graph-node[data-id="${first}"]`);
  await tab.keyboard.press('ArrowLeft');
  const next = await tab.evaluate(() => document.activeElement.dataset.id);
  assert.ok(next && next !== first, 'ArrowLeft moves focus');
  assert.ok((await center(next)) < (await center(first)), `ArrowLeft goes to the node on the left: ${first} to ${next}`);

  for (const t of [ltr.tab, rtl.tab]) {
    assert.deepEqual(t.errors, []);
    await t.close();
  }
});

test('time-axis layout on an RTL page: a handle drag connects the nodes under the pointer and saves the LTR diff', { skip }, async () => {
  const drag = async (query) => {
    const tab = await open('graph.html', `&axis=day${query}`);
    // A 12 px handle at least 3 px wide.
    await zoomIn(tab, await tab.evaluate(() => window.store.ids().find((id) => window.store.get(id).kind === 'task')), 0.25);
    const records = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
    // The first pair of plain tasks in sight with no edge between them and no path from the second back, so the drop saves.
    const [from, to] = await tab.evaluate(() => {
      const all = window.pert.options.fields.edges.read();
      const v = document.querySelector('.fs-graph').getBoundingClientRect();
      const seen = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.left > v.left + 50 && r.right < v.right - 50 && r.top > v.top && r.bottom < v.bottom; };
      const ids = window.store.ids().filter((id) => window.store.get(id).kind === 'task' && seen(document.querySelector(`.fs-graph-node[data-id="${id}"]`)));
      const reaches = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), all.some((e) => e.source === a && reaches(e.target, b, seen))));
      // The second starts after the first ends, so the new link moves no date and the drop changes one record.
      const after = (a, b) => window.store.get(b).start >= window.store.get(a).end;
      for (const a of ids) for (const b of ids) if (a !== b && !all.some((e) => e.source === a && e.target === b) && !reaches(b, a) && after(a, b)) return [a, b];
    });
    const center = (id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right };
    });
    const a = await center(from);
    await tab.mouse.move(a.x, a.y);
    const h = await tab.$eval('.fs-graph-handle', (e) => e.getBoundingClientRect().toJSON());
    assert.ok(Math.abs(h.left + h.width / 2 - (query ? a.left : a.right)) < 1, `the handle sits on the trailing side: ${h.left} ${a.left}..${a.right}`);
    const start = await records();
    await tab.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await tab.mouse.down();
    // A point 40 px past the trailing side in the gap above or below the node's row, with no node under it.
    const off = await tab.evaluate(({ x, y, dx }) => [30, -30].map((dy) => ({ x: x + dx, y: y + dy }))
      .find((p) => !document.elementsFromPoint(p.x, p.y).some((e) => e.closest('.fs-graph-node'))), { x: a.x, y: a.y, dx: query ? -40 : 40 });
    assert.ok(off, 'a gap point beside the node has no node under it');
    await tab.mouse.move(off.x, off.y, { steps: 4 });
    const line = await tab.$eval('.fs-graph-edges line', (e) => e.getBoundingClientRect().toJSON());
    assert.ok(Math.abs((query ? line.left : line.right) - off.x) < 2, `the preview ends at the pointer: ${line.left}..${line.right} vs ${off.x}`);
    const b = await center(to);
    await tab.mouse.move(b.x, b.y, { steps: 8 });
    await tab.mouse.up();
    await frames(tab);
    const end = await records();
    const changed = Object.keys(end).filter((id) => JSON.stringify(end[id]) !== JSON.stringify(start[id]));
    const out = { said: await tab.$eval('.fs-graph [role=status]', (e) => e.textContent), changed: Object.fromEntries(changed.map((id) => [id, end[id]])) };
    assert.deepEqual(tab.errors, []);
    await tab.close();
    return out;
  };
  const ltr = await drag('');
  assert.match(ltr.said, /^Saved /);
  assert.equal(Object.keys(ltr.changed).length, 1, 'one record changes');
  assert.deepEqual(await drag('&dir=rtl'), ltr);
});

test('time-axis layout on an RTL page at zoom 1: the first and the last starting node are drawn in the scrollport at each scroll end', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/graph.html?pert&axis=day&dir=rtl`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  const shown = (end) =>
    tab.evaluate(async (end) => {
      const root = document.querySelector('.fs-graph');
      const at = (id) => window.pert.options.fields.position.read(window.store.get(id));
      const ids = window.store.ids().filter((id) => at(id));
      const id = ids.reduce((a, b) => ((at(b).x > at(a).x) === end ? b : a));
      root.scrollLeft = end ? -(root.scrollWidth - root.clientWidth) : 0;
      root.scrollTop = Math.max(0, at(id).y - 100);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const el = document.querySelector(`.fs-graph-node[data-id="${id}"]`);
      const v = root.getBoundingClientRect();
      const r = el?.getBoundingClientRect();
      return { id, scrolled: root.scrollLeft, inView: !!r && r.right > v.left && r.left < v.right && r.bottom > v.top && r.top < v.bottom };
    }, end);
  const first = await shown(false);
  const last = await shown(true);
  assert.ok(last.scrolled < 0, `scrolled leftward: ${last.scrolled}`);
  assert.deepEqual([first.inView, last.inView], [true, true], `${first.id} at the start and ${last.id} at the far end are drawn in view`);
  await tab.close();
});

const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const said = (tab) => tab.$eval('.fs-graph [role=status]', (e) => e.textContent);
/** The records `after` holds that differ from `before`. */
const diff = (before, after) => Object.fromEntries(Object.keys(after).filter((id) => JSON.stringify(after[id]) !== JSON.stringify(before[id])).map((id) => [id, after[id]]));
/**
 * `id` and every task that waits on it through predecessors in `records`, with the summaries over them, whose span
 * autoSchedule keeps (R.8a: the edited task and its successors).
 */
function downstream(records, id) {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [t, r] of Object.entries(records)) {
      if (out.has(t)) continue;
      if ((r.preds ?? []).some((p) => out.has(p.source)) || Object.values(records).some((c) => c.parent === t && out.has(c.id))) out.add(t), (grew = true);
    }
  }
  return out;
}

/** Focuses incoming edge number `n` (from 0) of node `id`, with `[` as a keyboard user does. */
async function focusIn(tab, id, n) {
  await tab.$eval(`.fs-graph-node[data-id="${id}"]`, (el) => el.focus());
  for (let i = 0; i <= n; i++) await tab.keyboard.press('[');
}

/**
 * Zooms to at least `zoom` around node `id`. Fitted, a path's stroke and the connect handle are under a px wide, and
 * Firefox and WebKit press at whole px, so they miss them.
 */
async function zoomIn(tab, id, zoom) {
  await tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => e.focus());
  for (let i = 0; i < 40 && (await tab.$eval('.fs-graph-stage', (e) => new DOMMatrix(getComputedStyle(e).transform).a)) < zoom; i++) await tab.keyboard.press('=');
  await frames(tab);
}

/**
 * A whole-px client point on the path of edge `id`, scrolled into sight: the one nearest halfway along it whose whole-px
 * point hits the path. Firefox moves the mouse to whole px, which can miss a 1.5 px line from a fractional point.
 */
async function pathPoint(tab, id) {
  await tab.$eval(`.fs-graph-edges path[data-id="${id}"]`, (p) => p.scrollIntoView({ block: 'center', inline: 'center' }));
  await frames(tab);
  return tab.$eval(`.fs-graph-edges path[data-id="${id}"]`, (p) => {
    // From the SVG's client box: WebKit's getScreenCTM leaves out the scroll of the graph root.
    const r = p.ownerSVGElement.getBoundingClientRect();
    const k = r.width / p.ownerSVGElement.clientWidth;
    const at = (f) => {
      const q = p.getPointAtLength(p.getTotalLength() * f);
      return { x: Math.round(r.left + q.x * k), y: Math.round(r.top + q.y * k) };
    };
    return [0.5, 0.45, 0.55, 0.4, 0.6].map(at).find((c) => document.elementFromPoint(c.x, c.y) === p) ?? at(0.5);
  });
}

/**
 * A drag from the handle of node `from` to node `to`, at whole px: Firefox moves the mouse to whole px, and from a
 * fractional point it can miss the about 1 px handle of the whole network fitted in view.
 */
async function dragConnect(tab, from, to) {
  const center = (id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const a = await center(from);
  await tab.mouse.move(a.x, a.y);
  const h = await tab.$eval('.fs-graph-handle', (e) => e.getBoundingClientRect().toJSON());
  await tab.mouse.move(Math.round(h.x + h.width / 2), Math.round(h.y + h.height / 2));
  await tab.mouse.down();
  const b = await center(to);
  await tab.mouse.move(b.x, b.y, { steps: 8 });
  await tab.mouse.up();
}

/** The Gantt page `gantt.html?preds&tasks=200` with `query`, rendered. */
async function openGantt(query = '') {
  const gantt = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await gantt.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await gantt.goto(`${base}/gantt.html?preds&tasks=200${query}`);
  await gantt.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  return gantt;
}

/** Types `text` into the predecessor cell of the task named `name` on the Gantt page and saves it with Enter. */
async function typePredecessors(gantt, name, text) {
  for (let k = 0; k < 10 && !(await gantt.evaluate(() => !!document.activeElement?.closest('.fs-grid'))); k++) await gantt.keyboard.press('Tab');
  await gantt.keyboard.press('Control+Home');
  const row = () => gantt.evaluate(() => document.activeElement.closest('[role=row]')?.querySelector('.fs-grid-toggle + span')?.textContent);
  for (let k = 0; k < 20 && (await row()) !== name; k++) await gantt.keyboard.press('ArrowDown');
  assert.equal(await row(), name);
  await gantt.keyboard.press('End');
  await gantt.keyboard.type(text);
  await gantt.keyboard.press('Enter');
  await frames(gantt);
}

test('PERT dependency edit saves the same diff as the Gantt link edit', { skip }, async () => {
  // t6 waits on t4 (FS); t8 and t11 wait on t6. Each step is a connect, kind, lag or delete edit of t6's predecessors,
  // typed into the Gantt predecessor column and made in the PERT view.
  const gantt = await openGantt();
  const tab = await open('graph.html');
  const start = await records(tab);
  assert.deepEqual(await records(gantt), start, 'both pages start from the same records');
  assert.deepEqual(start.t6.preds, [{ source: 't4', type: 'FS' }]);

  const typeGantt = (text) => typePredecessors(gantt, start.t6.name, text);
  const steps = [
    ['connect t3 to t6 by a handle drag', 't4, t3', () => dragConnect(tab, 't3', 't6'), /^Saved .+, FS$/],
    ['K changes t4 to t6 to SS', 't4SS, t3', async () => (await focusIn(tab, 't6', 0), await tab.keyboard.press('k')), /^Saved .+, SS/],
    [
      'the editor gives t4 to t6 a lag of 2 days',
      't4SS+2d, t3',
      async () => {
        await focusIn(tab, 't6', 0);
        await tab.keyboard.press('F2');
        assert.equal(await tab.evaluate(() => document.activeElement.tagName), 'SELECT', 'F2 opens the editor on its first control');
        await tab.keyboard.press('Tab');
        await tab.keyboard.type('2d');
        await tab.keyboard.press('Enter');
      },
      /^Saved .+, SS/,
    ],
    ['Delete removes t3 to t6', 't4SS+2d', async () => (await focusIn(tab, 't6', 1), await tab.keyboard.press('Delete')), /^Deleted /],
  ];
  let moved = 0;
  for (const [name, text, edit, announced] of steps) {
    const before = await records(tab);
    assert.deepEqual(await records(gantt), before, `${name}: the pages agree before`);
    await typeGantt(text);
    const want = diff(before, await records(gantt));
    await edit();
    await frames(tab);
    const got = diff(before, await records(tab));
    assert.ok(Object.keys(want).includes('t6'), `${name}: the Gantt edit saved t6`);
    assert.deepEqual(got, want, `${name}: the same saved diff`);
    const reach = downstream(await records(tab), 't6');
    assert.deepEqual(Object.keys(got).filter((id) => !reach.has(id)), [], `${name}: only t6 and the tasks after it change (R.8a)`);
    assert.match(await said(tab), announced, name);
    moved = Math.max(moved, Object.keys(got).length);
  }
  assert.ok(moved > 1, `autoSchedule moved successors in one step: ${moved} records`);
  assert.deepEqual((await records(tab)).t6.preds, [{ source: 't4', type: 'SS', lag: 960 }]);
  assert.deepEqual(tab.errors, []);
  await gantt.close();
  await tab.close();
});

test('with workDay 10 hours, a PERT lag edit saves the same diff as the Gantt link edit', { skip }, async () => {
  // t6 waits on t4 (FS). The same lag text, typed into the Gantt predecessor column and into the PERT edge editor,
  // on pages that both read lags with a 10 hour work day, then also with the unit letters W, T, S, M.
  for (const [query, typed, lag] of [
    ['&workDay=10', '2d', { lag: 1200 }],
    ['&workDay=10&units', '1T 2S', { lag: 720 }],
    ['&workDay=10', '1ed', { lag: 1440, lagUnit: 'elapsed' }],
    ['&workDay=10', '50%', { lag: 50, lagUnit: 'percent' }],
  ]) {
    const gantt = await openGantt(query);
    const tab = await open('graph.html', query);
    const before = await records(tab);
    assert.deepEqual(await records(gantt), before, `${query}: both pages start from the same records`);
    await typePredecessors(gantt, before.t6.name, `t4+${typed}`);
    const want = diff(before, await records(gantt));
    assert.deepEqual(want.t6.preds, [{ source: 't4', type: 'FS', ...lag }], `${query}: the Gantt column reads ${typed} as ${JSON.stringify(lag)}`);
    await focusIn(tab, 't6', 0);
    await tab.keyboard.press('F2');
    await tab.keyboard.press('Tab');
    await tab.keyboard.type(typed);
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual(diff(before, await records(tab)), want, `${query}: the same saved diff`);
    await focusIn(tab, 't6', 0);
    await tab.keyboard.press('F2');
    assert.equal(await tab.$eval('.fs-graph-editor input', (e) => e.value), typed, `${query}: the editor shows the saved lag in the same letters`);
    await tab.keyboard.press('Escape');
    assert.deepEqual(tab.errors, []);
    await gantt.close();
    await tab.close();
  }
});

test('keyboard connect saves with L, the focused target and Enter; a connect closing a cycle writes nothing and is announced', { skip }, async () => {
  const tab = await open('graph.html');
  const before = await records(tab);
  const connect = async (from, to) => {
    await tab.$eval(`.fs-graph-node[data-id="${from}"]`, (el) => el.focus());
    await tab.keyboard.press('l');
    await tab.$eval(`.fs-graph-node[data-id="${to}"]`, (el) => el.focus());
    await tab.keyboard.press('Enter');
    await frames(tab);
  };
  await connect('t3', 't6');
  assert.match(await said(tab), /^Saved .+, FS$/);
  assert.deepEqual((await records(tab)).t6.preds, [{ source: 't4', type: 'FS' }, { source: 't3', type: 'FS' }]);
  const version = await tab.evaluate(() => window.store.version);
  await connect('t6', 't4');
  assert.match(await said(tab), /^Not saved, it would close a cycle: .+, FS$/);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'the cycle writes nothing');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't6', 'focus is back on the source');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before, 'one undo reverts the connect and what autoSchedule moved with it');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an editor save the accessor rules refuse keeps the dialog open with the reason; Escape closes it and writes nothing', { skip }, async () => {
  const tab = await open('graph.html');
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (t) => ({ ...t, preds: [{ source: 't4', type: 'FS' }, { source: 't4', type: 'SS' }] }))));
  await frames(tab);
  const version = await tab.evaluate(() => window.store.version);
  await focusIn(tab, 't6', 1);
  await tab.keyboard.press('F2');
  await tab.selectOption('.fs-graph-editor select', 'FS');
  await tab.click('.fs-graph-editor button[type=submit]');
  const open1 = await tab.evaluate(() => ({ open: document.querySelector('.fs-graph-editor')?.open, alert: document.querySelector('.fs-graph-editor [role=alert]').textContent }));
  assert.deepEqual(open1, { open: true, alert: open1.alert });
  assert.match(open1.alert, /^Not saved, that edge already exists: /);
  await tab.fill('.fs-graph-editor input', 'soon');
  assert.equal(await tab.$eval('.fs-graph-editor input', (e) => e.validationMessage), PERT_MESSAGES.notLag, 'lag text that is not a length is marked');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, [], 'axe with the editor open');
  await tab.$eval('.fs-graph-editor input', (e) => e.focus());
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor')), null, 'Escape closes the dialog');
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph-edge', 'focus is back on the edge');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an edge editor whose edge a store write removes or moves closes, says so, and writes nothing', { skip }, async () => {
  const tab = await open('graph.html');
  const setPreds = (preds) => tab.evaluate((preds) => window.store.transact((d) => d.update('t6', (t) => ({ ...t, preds }))), preds);
  await setPreds([{ source: 't4', type: 'FS' }, { source: 't4', type: 'SS' }]);
  await frames(tab);
  // Each case: a draft in the editor of t6's first entry, then another writer's change to that entry.
  const cases = [
    ['the list id moves to the SS entry, same ends', async () => setPreds([{ source: 't4', type: 'SS' }])],
    ['the lag changes outside', async () => setPreds([{ source: 't4', type: 'SS', lag: 960 }])],
    ['the edge is deleted', async () => setPreds([])],
  ];
  for (const [why, write] of cases) {
    await focusIn(tab, 't6', 0);
    await tab.keyboard.press('F2');
    await tab.fill('.fs-graph-editor input', '2d');
    await write();
    await frames(tab);
    const now = await records(tab);
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor') === null), true, `${why}: the editor closes`);
    assert.match(await said(tab), /^Not saved, the change was refused: /, `${why}: and says its edit was not saved`);
    await frames(tab);
    assert.deepEqual(await records(tab), now, `${why}: nothing written after the other change`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a Save with no change writes nothing and announces no save (edge editor)', { skip }, async () => {
  const tab = await open('graph.html');
  const version = await tab.evaluate(() => window.store.version);
  await focusIn(tab, 't6', 0);
  await tab.keyboard.press('F2');
  await tab.click('.fs-graph-editor button[type=submit]');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor') === null), true, 'Save closes the dialog');
  assert.equal(await said(tab), '', 'no saved announcement');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph-edge', 'focus is back on the edge');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const page of PAGES) {
  test(`${page}: a press on a focused edge opens its editor; Save writes the lag and Delete removes the edge`, { skip }, async () => {
    const tab = await open(page);
    const before = await records(tab);
    await zoomIn(tab, 't6', 1);
    const openEditor = async () => {
      const p = await pathPoint(tab, 't6:0');
      if ((await tab.evaluate(() => document.activeElement.className)) !== 'fs-graph-edge') await tab.mouse.click(p.x, p.y);
      assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph-edge', 'a press on the path focuses the edge; a save keeps it focused');
      await tab.mouse.click(p.x, p.y);
      assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor')?.open), true, 'a press on the focused edge opens the editor');
    };
    await openEditor();
    await tab.fill('.fs-graph-editor input', '1d');
    await tab.click('.fs-graph-editor button[type=submit]');
    await frames(tab);
    const saved = await records(tab);
    assert.deepEqual(saved.t6.preds, [{ source: 't4', type: 'FS', lag: 480 }]);
    assert.ok(Object.keys(diff(before, saved)).every((id) => downstream(saved, 't6').has(id)), 'only t6 and the tasks after it change');
    assert.match(await said(tab), /^Saved .+, FS$/);
    await openEditor();
    assert.equal(await tab.$eval('.fs-graph-editor input', (e) => e.value), '1d', 'the editor shows the saved lag');
    await tab.click('.fs-graph-editor button:text-is("Delete")');
    await frames(tab);
    assert.equal((await records(tab)).t6.preds.length, 0);
    assert.match(await said(tab), /^Deleted /);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't4', 'focus goes to the node a press reaches the edge from, its source');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

// graph-pert-large.html, the PERT network of the first 1,000 tasks. `pnpm check:demo` times its first render
// (schedule pass and `layered` included) against fs-budget-ms; this test checks that the view draws only what the
// scrollport shows, so the drawn DOM stays bounded whatever the task count.
test('1,000 tasks: the view draws only the scrollport\'s nodes and paths, at most the area cap', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/graph-pert-large.html`);
  await tab.waitForFunction(() => window.graph && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  const total = await tab.evaluate(() => {
    const { nodes, edges, size } = window.expected();
    let ox = 0, oy = 0;
    for (const [, b] of nodes) (ox = Math.min(ox, b.x)), (oy = Math.min(oy, b.y));
    window.__want = {
      size,
      nodes: nodes.map(([id, b]) => [id, { x0: b.x - ox, y0: b.y - oy, x1: b.x - ox + b.width, y1: b.y - oy + b.height }]),
      edges: edges.map((points) => {
        const xs = points.map((q) => q.x - ox), ys = points.map((q) => q.y - oy);
        return { d: points.map((q, i) => `${i ? 'L' : 'M'}${q.x - ox} ${q.y - oy}`).join(''), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      }),
    };
    return { nodes: nodes.length, edges: edges.length, links: window.store.ids().reduce((n, id) => n + (window.store.get(id).preds?.length ?? 0), 0) };
  });
  assert.equal(total.nodes, 1000);
  assert.equal(total.edges, total.links, 'one edge per predecessor entry');
  const census = (at) =>
    tab.evaluate(async (at) => {
      const root = document.querySelector('.fs-graph');
      const { size, nodes, edges } = window.__want;
      if (at !== 'start') {
        const [, b] = at === 'end' ? nodes.at(-1) : nodes[nodes.length >> 1];
        root.scrollLeft = b.x0 - root.clientWidth / 2;
        root.scrollTop = b.y0 - root.clientHeight / 2;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      const z = new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a;
      const v = { x0: root.scrollLeft / z, y0: root.scrollTop / z, x1: (root.scrollLeft + root.clientWidth) / z, y1: (root.scrollTop + root.clientHeight) / z };
      const meets = (b, pad) => b.x0 < v.x1 + pad && b.x1 >= v.x0 - pad && b.y0 < v.y1 + pad && b.y1 >= v.y0 - pad;
      const els = [...root.querySelectorAll('.fs-graph-node')];
      const drawn = [...root.querySelectorAll('.fs-graph-edges > g > path')].map((p) => p.getAttribute('d'));
      return {
        ids: els.map((e) => e.dataset.id).sort().join(),
        want: nodes.filter(([, b]) => meets(b, 400 / z)).map(([id]) => id).sort().join(),
        nodes: els.length,
        // The most disjoint node boxes that can meet the scrollport grown by 400px a side.
        // Boxes laid edge to edge that each meet the area: one more column and row than the area ratio may fit.
        cap: Math.ceil((root.clientWidth + 800 + size.width * z) / (size.width * z)) * Math.ceil((root.clientHeight + 800 + size.height * z) / (size.height * z)),
        paths: drawn.sort().join('|'),
        wantPaths: edges.filter((e) => meets(e, 0)).map((e) => e.d).sort().join('|'),
        pathCount: drawn.length,
      };
    }, at);
  let paths = 0;
  for (const at of ['start', 'middle', 'end']) {
    const c = await census(at);
    paths += c.pathCount;
    assert.ok(c.nodes > 0 && c.nodes <= c.cap, `${at}: ${c.nodes} node elements, at most ${c.cap}`);
    assert.equal(c.ids, c.want, `${at}: the nodes in the scrollport and overscan, no other`);
    assert.equal(c.paths, c.wantPaths, `${at}: the paths whose box meets the scrollport, no other`);
    assert.ok(c.pathCount < total.edges, `${at}: ${c.pathCount} of ${total.edges} paths drawn`);
  }
  assert.ok(paths > 0, 'the census saw drawn paths');
  assert.deepEqual(errors, []);
  await tab.close();
});

test('an edge editor stays open when a write puts back equal copies of both end records, and closes on a real change', { skip }, async () => {
  const tab = await open('graph.html');
  await focusIn(tab, 't6', 0);
  await tab.keyboard.press('F2');
  await tab.fill('.fs-graph-editor input', '2d');
  // A data provider's echo: both end records put back as new objects with the same values.
  await tab.evaluate(() => window.store.transact((d) => {
    for (const id of ['t4', 't6']) d.update(id, (t) => JSON.parse(JSON.stringify(t)));
  }));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor')?.open), true, 'the equal copies keep the editor open');
  assert.equal(await tab.$eval('.fs-graph-editor input', (e) => e.value), '2d', 'with its draft');
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (t) => ({ ...t, preds: t.preds.map((p, i) => (i ? p : { ...p, lag: 960 })) }))));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor') === null), true, 'a changed lag closes it');
  assert.match(await said(tab), /^Not saved, the change was refused: /);
  assert.equal(await tab.evaluate(() => window.store.get('t6').preds[0].lag), 960, 'the draft wrote nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an open edge editor on a storeEdges edge closes when another write changes that record', { skip }, async () => {
  const tab = await open('graph-flowchart.html', '&edit');
  await focusIn(tab, 'n4', 0);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')?.includes('yes')), true, 'the edge e4 (yes) into n4 is focused');
  await tab.keyboard.press('F2');
  await tab.fill('.fs-graph-editor input', 'maybe');
  await tab.evaluate(() => window.links.transact((d) => d.update('e4', (l) => JSON.parse(JSON.stringify(l)))));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor')?.open), true, 'an equal copy of the edge record keeps the editor open');
  await tab.evaluate(() => window.links.transact((d) => d.update('e4', (l) => ({ ...l, note: 'checked' }))));
  const version = await tab.evaluate(() => window.links.version);
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-graph-editor') === null), true, 'a value outside the kind changed: the editor closes');
  assert.match(await said(tab), /^Not saved, the change was refused: /, 'and says its edit was not saved');
  assert.equal(await tab.evaluate(() => window.links.version), version, 'the draft wrote nothing');
  assert.deepEqual(await tab.evaluate(() => window.links.get('e4')), { id: 'e4', from: 'n3', to: 'n4', label: 'yes', note: 'checked' });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a PERT node is a card: name and duration badge, a leading bar when critical, filled heads in the edge color, no text cut', { skip }, async () => {
  for (const query of ['', '&theme=dense&density=compact', '&theme=touch', '&ui=crisp']) {
    const tab = await open('graph.html', query);
    const got = await tab.evaluate(() => {
      const nodes = [...document.querySelectorAll('.fs-graph-node')];
      const cut = (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      const task = nodes.find((n) => window.pert.text(n.dataset.id).kind === 'task');
      const critical = nodes.find((n) => n.hasAttribute('data-critical'));
      const other = nodes.find((n) => !n.hasAttribute('data-critical'));
      const bar = (n) => getComputedStyle(n, '::before');
      const head = (p) => getComputedStyle(document.getElementById(/#([^")]+)/.exec(getComputedStyle(p).markerEnd)[1])).fill;
      const paths = [...document.querySelectorAll('.fs-graph-edges path[data-id]')];
      return {
        card: [task.querySelector('.fs-graph-pert-name').textContent, task.querySelector('.fs-badge').textContent],
        want: [window.pert.text(task.dataset.id).name, window.pert.text(task.dataset.id).duration],
        border: [getComputedStyle(critical).borderTopWidth, getComputedStyle(critical).borderTopColor === getComputedStyle(other).borderTopColor],
        bar: [bar(critical).content !== 'none', bar(critical).width, bar(critical).backgroundColor === getComputedStyle(paths.find((p) => p.hasAttribute('data-critical'))).stroke, bar(other).content],
        heads: paths.every((p) => head(p) === getComputedStyle(p).stroke) && paths.some((p) => p.hasAttribute('data-critical')),
        tip: getComputedStyle(document.querySelector('.fs-graph-arrow path')).fill !== 'none',
        cut: nodes.flatMap((n) => [n, ...n.querySelectorAll('.fs-graph-pert-name, .fs-graph-pert-dates > span')]).filter(cut).map((el) => el.textContent),
      };
    });
    assert.deepEqual(got.card, got.want, `${query}: the card shows the name and the duration badge`);
    assert.deepEqual(got.border, ['1px', true], `${query}: a critical card keeps the 1px card border`);
    assert.deepEqual(got.bar, [true, '3px', true, 'none'], `${query}: a 3px leading bar in the critical color on critical cards only`);
    assert.ok(got.heads, `${query}: every arrow head is filled in its edge's color`);
    assert.ok(got.tip, `${query}: the head is filled, not outlined`);
    assert.deepEqual(got.cut, [], `${query}: no node text is cut`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test("container mode boxes a summary's descendants in layered and time-axis layouts", { skip }, async () => {
  for (const query of ['&summaries', '&axis=day&summaries']) {
    const tab = await open('graph.html', query);
    const { boxes, parents, groups } = await tab.evaluate(() => {
      const boxes = {};
      const groups = [];
      for (const el of document.querySelectorAll('.fs-graph-node')) {
        const r = el.getBoundingClientRect();
        boxes[el.dataset.id] = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        if (el.dataset.container === 'group') groups.push(el.dataset.id);
      }
      return { boxes, groups, parents: window.store.ids().map((id) => [id, window.store.get(id).parent]).filter(([, p]) => p !== undefined) };
    });
    const summaries = new Set(parents.filter(([id]) => boxes[id]).map(([, p]) => p));
    assert.ok(summaries.size > 2, `${query}: summaries with drawn children`);
    assert.deepEqual(new Set(groups), summaries, `${query}: each summary with a drawn child is a group container`);
    for (const [id, p] of parents) {
      const [c, o] = [boxes[id], boxes[p]];
      if (!c) continue;
      assert.ok(c.left >= o.left - 0.5 && c.right <= o.right + 0.5 && c.top >= o.top && c.bottom <= o.bottom, `${query}: ${id} is inside ${p}`);
    }
    if (query.includes('axis')) {
      // In layout px (the stage's `left` and `width`), as fitted the zoom is far below 1.
      const layout = await tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fs-graph-node')].map((el) => [el.dataset.id, [parseFloat(el.style.left), parseFloat(el.style.left) + parseFloat(el.style.width)]])));
      for (const s of summaries) {
        const kids = parents.filter(([id, p]) => p === s && layout[id]).map(([id]) => layout[id]);
        const want = [Math.min(...kids.map((k) => k[0])) - 12, Math.max(...kids.map((k) => k[1])) + 12];
        assert.ok(layout[s].every((v, i) => Math.abs(v - want[i]) < 0.01), `${s} spans its children's x range plus 12 px a side: ${layout[s]}, ${want}`);
      }
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('container mode: paths turn at right angles and keep off cards and header bands; header controls sit in the leading corner', { skip }, async () => {
  for (const query of ['&summaries', '&axis=day&summaries', '&summaries&dir=rtl']) {
    const tab = await open('graph.html', query);
    const found = await tab.evaluate(() => {
      // Layout coordinates, as the stage holds them: a node's `left` (`right` on an RTL page, which mirrors the whole
      // layout) and `top`, and the path points of the edge layer.
      const rtl = getComputedStyle(document.querySelector('.fs-graph')).direction === 'rtl';
      const box = (el) => {
        const x = parseFloat(rtl ? el.style.right : el.style.left), y = parseFloat(el.style.top);
        return { left: x, top: y, right: x + parseFloat(el.style.width), bottom: y + parseFloat(el.style.height) };
      };
      const cards = [...document.querySelectorAll('.fs-graph-node:not([data-container])')].map(box);
      const containers = [...document.querySelectorAll('.fs-graph-node[data-container]')].map((el) => ({ el, box: box(el) }));
      // The whole header band, 32 high.
      const heads = containers.map(({ box: b }) => ({ ...b, bottom: b.top + 32 }));
      const bad = [];
      let segments = 0;
      for (const path of document.querySelectorAll('.fs-graph-edges path[data-id]')) {
        const pts = [...path.getAttribute('d').matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: +x, y: +y }));
        for (let k = 1; k < pts.length; k++) {
          const [u, v] = [pts[k - 1], pts[k]];
          segments++;
          if (u.x !== v.x && u.y !== v.y) bad.push(`${path.dataset.id} diagonal`);
          const [x0, x1, y0, y1] = [Math.min(u.x, v.x), Math.max(u.x, v.x), Math.min(u.y, v.y), Math.max(u.y, v.y)];
          // Styles keep four decimals: 0.01 px of slack.
          const through = (b) => x1 > b.left + 0.01 && x0 < b.right - 0.01 && y1 > b.top + 0.01 && y0 < b.bottom - 0.01;
          if (cards.some(through)) bad.push(`${path.dataset.id} under a card`);
          if (heads.some(through)) bad.push(`${path.dataset.id} through a header`);
        }
      }
      // Each container's collapse button and badge are inside its box, at its inline start, on screen.
      const controls = containers.map(({ el }) => {
        const r = el.getBoundingClientRect();
        const zoom = r.width / el.offsetWidth;
        const toggle = [...document.querySelectorAll('.fs-graph-toggle')].map((t) => t.getBoundingClientRect()).find((t) => t.left >= r.left && t.right <= r.right && t.top >= r.top && t.bottom <= r.top + 32 * zoom);
        const badge = el.querySelector('.fs-badge').getBoundingClientRect();
        const lead = (q) => (rtl ? r.right - q.left : q.right - r.left) / zoom;
        return { id: el.dataset.id, toggle: toggle && lead(toggle), badge: lead(badge), inside: badge.left >= r.left && badge.right <= r.right && badge.bottom <= r.top + 32 * zoom };
      });
      return { bad, segments, controls };
    });
    assert.ok(found.segments > 50, `${query}: ${found.segments} path segments`);
    assert.deepEqual(found.bad, [], query);
    for (const c of found.controls) {
      assert.ok(c.toggle !== undefined && c.toggle <= 40, `${query}: ${c.id} has its collapse button in its leading corner`);
      assert.ok(c.inside && c.badge <= 360, `${query}: ${c.id} has its badge in its header, within the leading 360 px`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('container mode: P on a task is refused as read-only grouping and writes nothing', { skip }, async () => {
  const tab = await open('graph.html', '&summaries');
  const version = await tab.evaluate(() => window.store.version);
  const id = await tab.evaluate(() => window.store.ids().find((i) => window.store.get(i).parent !== undefined && window.store.get(i).kind !== 'summary' && document.querySelector(`.fs-graph-node[data-id="${i}"]`)));
  await tab.locator(`.fs-graph-node[data-id="${id}"]`).focus();
  await tab.keyboard.press('p');
  await tab.keyboard.press('Delete');
  const said = await tab.evaluate(() => document.querySelector('.fs-graph-live').textContent);
  assert.match(said, /^Not saved, grouping is read-only here: .+ with no parent$/);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no write');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
