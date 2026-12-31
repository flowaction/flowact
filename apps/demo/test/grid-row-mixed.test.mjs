// Row features that meet each other, each on a grid the test builds on the page of test/grid-rows-fixture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, open, said, skip } from './grid-rows.mjs';

/** The fixture page with a grid of `count` records `r0`.. in place of its own; `extra` runs on the page and gives the other options. */
async function build(count, extra, arg) {
  const tab = await open('order');
  await tab.evaluate(
    ([count, extra, arg]) => {
      window.grid.destroy();
      const el = document.getElementById('root');
      el.replaceChildren();
      const field = (id) => ({ id, header: id, value: (r) => r[id] ?? null, set: (r, v) => ({ ...r, [id]: v }), width: 120 });
      const store = window.lib.createStore({ getId: (r) => r.id, records: Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `n${i}`, parent: null })) });
      window.s = store;
      window.g = window.lib.createGrid(el, { source: store, label: 'Rows', columns: [field('id'), field('name')], ...new Function('store', 'field', 'arg', `return (${extra})(store, field, arg)`)(store, field, arg) });
    },
    [count, String(extra), arg],
  );
  await frames(tab);
  return tab;
}
const at = (tab, row, col) => tab.evaluate(([r, c]) => window.g.focusCell(r, c), [row, col]);
const order = (tab) => tab.evaluate(() => window.g.getRows().rows.map((r) => r.id));

test('a cell range holds no column of the grid’s own', { skip }, async () => {
  const tab = await build(5, () => ({ cellSelection: true, rowOrder: { field: 'rank' }, rowDetail: () => ({}) }));
  await at(tab, 0, 3);
  await tab.keyboard.press('Shift+Home');
  assert.deepEqual(await tab.evaluate(() => window.g.getSelection().ranges[0].cols), ['name', 'id']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('undo and select all inside a detail are the content’s own', { skip }, async () => {
  const tab = await build(5, () => ({ rowSelection: true, openDetails: ['r0'], rowDetail: (el) => (el.append(document.createElement('input')), {}) }));
  await tab.evaluate(() => window.s.transact((d) => d.update('r1', { name: 'edited' })));
  await tab.locator('.fs-grid-dcell input').click();
  await tab.keyboard.type('ab');
  await tab.keyboard.press('ControlOrMeta+a');
  assert.equal(await tab.evaluate(() => window.g.getSelection().rows.length), 0);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal(await tab.evaluate(() => window.s.get('r1').name), 'edited');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a detail in a grid that is itself in a detail keeps its keys from the outer grid', { skip }, async () => {
  const tab = await build(3, () => ({
    openDetails: ['r0'],
    rowDetail(el, { id }) {
      el.style.height = '200px';
      const inner = window.lib.createStore({ getId: (r) => r.id, records: [{ id: 'x' }] });
      window.lib.createGrid(el, { source: inner, label: `In ${id}`, columns: [{ id: 'id', header: 'id', value: (r) => r.id }], openDetails: ['x'], rowDetail: (box) => (box.append(Object.assign(document.createElement('input'), { id: 'deep' })), {}) });
      return {};
    },
  }));
  await tab.locator('#deep').click();
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.type('q');
  assert.deepEqual(await tab.evaluate(() => [document.activeElement.id, document.activeElement.value]), ['deep', 'q']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an edit whose check is still running is written when the page turns', { skip }, async () => {
  const tab = await build(10, (store, field) => ({
    page: { page: 1, size: 5 },
    columns: [field('id'), { ...field('name'), validate: (v) => new Promise((r) => (window.answer = () => r(v === 'bad' ? 'No' : null))) }],
  }));
  for (const [text, want] of [['new', 'new'], ['bad', 'new']]) {
    await tab.evaluate(() => window.g.setPage({ page: 1, size: 5 }));
    await at(tab, 0, 1);
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ControlOrMeta+a');
    await tab.keyboard.type(text);
    await tab.evaluate(() => window.g.setPage({ page: 2, size: 5 }));
    assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
    await tab.evaluate(() => window.answer());
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.s.get('r0').name), want);
    // The next cell opens as ever.
    await at(tab, 1, 0);
    await tab.keyboard.press('Enter');
    assert.equal(await tab.locator('.fs-grid-editor').count(), 1);
    await tab.keyboard.press('Escape');
  }
  assert.match(await said(tab), /discard/i);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Alt with the arrows moves selected rows of two parents, and into a shut parent', { skip }, async () => {
  const tab = await build(5, (store) => {
    store.transact((d) => ['r1', 'r2'].forEach((id) => d.update(id, { parent: 'r0' })));
    return { rowSelection: true, query: { parent: (r) => r.parent }, rowOrder: { field: 'rank', parent: 'parent' } };
  });
  // r0 (r1, r2), r3, r4
  await tab.evaluate(() => window.g.setSelection({ rows: ['r2', 'r3'], anchor: null, ranges: [] }));
  await at(tab, 3, 1);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await order(tab), ['r0', 'r1', 'r4', 'r2', 'r3']);
  await tab.evaluate(() => {
    window.s.undo();
    window.g.setSelection({ rows: [], anchor: null, ranges: [] });
  });
  for (const query of ["{ collapsed: new Set(['r0']) }", '{ expanded: new Set() }']) {
    await tab.evaluate((q) => window.g.setQuery({ parent: (r) => r.parent, ...new Function(`return ${q}`)() }), query);
    assert.deepEqual(await order(tab), ['r0', 'r3', 'r4']);
    await at(tab, 1, 1);
    await tab.keyboard.press('Alt+ArrowRight');
    assert.deepEqual(await order(tab), ['r0', 'r1', 'r2', 'r3', 'r4']);
    assert.equal(await tab.evaluate(() => window.s.get('r3').parent), 'r0');
    await tab.evaluate(() => window.s.undo());
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a saved page waits for the records of a full load', { skip }, async () => {
  const tab = await build(0, (store) => {
    const connection = window.lib.connect(store, { load: () => new Promise((r) => (window.arrive = r)), save: async () => ({}) }, { getId: (r) => r.id });
    return { connection, page: { page: 3, size: 5 } };
  });
  await tab.evaluate(() => window.arrive(Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, name: 'n' }))));
  await frames(tab);
  assert.deepEqual([await order(tab), await tab.evaluate(() => window.g.getPage())], [['r10', 'r11', 'r12', 'r13', 'r14'], { page: 3, size: 5, pages: 4, total: 20 }]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('details the app opens take their places among the rows, and the summary row counts them', { skip }, async () => {
  const tab = await build(40, (store, field) => ({ openDetails: ['r0', 'r3'], rowDetail: () => ({}), columns: [field('id'), { ...field('name'), aggregate: 'count' }] }));
  await at(tab, 20, 1);
  await tab.evaluate(() => window.g.setOpenDetails(['r2', 'r4', 'r17']));
  await frames(tab);
  const rows = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid [role=row]')].filter((r) => !r.hidden && r.style.visibility !== 'hidden').map((r) => Number(r.getAttribute('aria-rowindex'))));
  assert.deepEqual(rows, [...rows].sort((a, b) => a - b));
  assert.deepEqual([rows.at(-1), await tab.getAttribute('.fs-grid', 'aria-rowcount')], [45, '45']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a refresh of a server’s open groups keeps the view and the focused row', { skip }, async () => {
  const tab = await build(0, (store, field) => {
    const loadRows = async ({ parent, start, count }) => {
      await new Promise((r) => setTimeout(r, 20));
      if (!parent.length) return { records: [], end: true, groups: ['East', 'West'].map((value) => ({ value, count: 300 })) };
      return { end: start + count >= 300, records: Array.from({ length: Math.min(count, 300 - start) }, (_, i) => ({ id: `${parent[0]}${start + i}` })) };
    };
    window.c = window.lib.connect(store, { loadRows, save: async () => ({}) }, { getId: (r) => r.id });
    const support = { sort: [], maxSort: 0, filter: {}, group: { keys: { region: ['value'] }, depth: 1 } };
    return { connection: window.c, support, columns: [field('id'), field('region')], query: { expandedGroups: new Set(['["East"]', '["West"]']) }, columnState: { columns: [], sort: [], filters: {}, group: [{ col: 'region' }] } };
  });
  const focused = (text) => tab.waitForFunction((text) => document.activeElement.textContent === text, text);
  const top = () => tab.evaluate(() => document.querySelector('.fs-grid').scrollTop);
  await tab.waitForFunction(() => window.g.getRows().rows.length === 602);
  await at(tab, 250, 0);
  await focused('East249');
  const was = await top();
  await tab.evaluate(() => window.c.refresh());
  assert.equal(await tab.evaluate(() => window.g.getRows().rows.length), 602);
  await focused('East249');
  assert.equal(await top(), was);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
