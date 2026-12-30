// The filter tree panel on grid-filter-panel.html: the range pages' server with a panel beside the grid.
// Two conditions joined with any, built with the keyboard alone, reach the server as one tree; the panel offers only
// the columns, nesting, and negation the server declares; removing a condition announces it and moves focus; typing a
// value does not rebuild the panel under the hands typing it; axe finds nothing serious or critical, in a right-to-left
// scene too. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base, axe;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/grid-filter-panel.html${query}`);
  await tab.waitForFunction(() => window.grid && window.panel && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const where = (tab) => tab.evaluate(() => window.demo.current());
const live = (tab) => tab.textContent('.fs-filter-live');
const gridLive = (tab) => tab.textContent('.fs-grid-live');
/** Where focus is: the control's name, or a button's text. */
const focused = (tab) => tab.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
/** Every control of the panel in tab order, as its name and, for a select, its options with the chosen one starred. */
const controls = (tab) =>
  tab.$$eval('.fs-filter-panel select, .fs-filter-panel input, .fs-filter-panel button', (els) =>
    els.map((e) => {
      const name = e.getAttribute('aria-label') ?? e.textContent;
      const off = e.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : '';
      return e.tagName === 'SELECT' ? `${name}: ${[...e.options].map((o) => `${o.value}${o.selected ? '*' : ''}`).join(' ')}${off}` : `${name}${off}`;
    }),
  );
async function axeClean(tab, why) {
  await tab.addScriptTag({ content: axe });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
  assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], `axe serious or critical, ${why}`);
}
/** Focuses condition `at`'s remove button and presses Enter, as Tab and Enter would. */
const removeCondition = async (tab, at) => {
  await tab.evaluate((at) => [...[...document.querySelectorAll('.fs-filter-cond')][at].querySelectorAll('button')].at(-1).focus(), at);
  await tab.keyboard.press('Enter');
};
/** Focuses the panel's Add condition button and presses Enter, as Tab and Enter would. */
const addCondition = async (tab) => {
  await tab.evaluate(() => [...document.querySelectorAll('.fs-filter-panel button')].find((b) => b.textContent === 'Add condition').focus());
  await tab.keyboard.press('Enter');
};

test('the keyboard alone makes two conditions joined with any, and the server gets the one tree', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Match', 'the join choice is the first tab stop');
  // Both joins read as a word starting with a, so the letter moves between them.
  await tab.keyboard.press('a');
  assert.equal(await tab.$eval('.fs-filter-panel select', (s) => s.value), 'or', 'the group joins with any');

  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Add condition');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Column', 'a new condition takes focus on its column');
  assert.equal(await live(tab), 'Name added, 1 of 1.');
  for (const key of ['Tab', 'Tab', 'Tab']) await tab.keyboard.press(key);
  assert.equal(await focused(tab), 'Name filter', 'column, is or is not, the operator, then the value');
  await tab.keyboard.type('Task 1');
  assert.equal(await focused(tab), 'Name filter', 'the panel is not rebuilt under the hands typing in it');

  await addCondition(tab);
  assert.equal(await live(tab), 'Name added, 2 of 2.');
  await tab.keyboard.press('e');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Estimate h minimum', 'a number column asks for a range, not text');
  await tab.keyboard.type('998');

  const tree = { kind: 'or', nodes: [{ kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: 'Task 1' } }, { kind: 'condition', key: 'm1', filter: { kind: 'number', min: 998 } }] };
  assert.deepEqual(await where(tab), tree, 'the panel gives both conditions under the join');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().where), tree, 'the grid keeps the tree, so the server takes it');
  await tab.waitForFunction(() => window.server.calls.some((c) => c.request.query.where?.nodes.length === 2 && c.answer));
  const asked = await tab.evaluate(() => window.server.calls.filter((c) => c.request.query.where?.nodes.length === 2).at(-1).request.query.where);
  assert.deepEqual(asked, tree, 'the query carries the tree the panel made');
  const answered = await tab.evaluate(() => window.server.calls.filter((c) => c.request.query.where?.nodes.length === 2 && c.answer).at(-1).answer.total);
  assert.ok(answered > 0 && answered < 100_000, `the server keeps some rows and drops some, not ${answered}`);
  // The grid shows a row of the tree: its name holds the text, or its first metric, `(id * 31) % 1000`, is at least 998.
  const first = await tab.evaluate(() => {
    const row = document.querySelector('.fs-grid-body [role=row]:not([hidden])');
    const labels = Object.fromEntries([...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.querySelector('.fs-grid-label')?.textContent]));
    const cells = Object.fromEntries([...row.querySelectorAll('[role=gridcell]')].map((c) => [labels[c.getAttribute('aria-colindex')], c.textContent]));
    return { name: cells.Name, id: Number(cells.ID) };
  });
  assert.ok(first.name.toLowerCase().includes('task 1') || (first.id * 31) % 1000 >= 998, `the first row passes the tree, not ${JSON.stringify(first)}`);
  await axeClean(tab, 'with two conditions');
  await tab.done();
});

test('the panel offers what the server declares: its columns, one group, and is not', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await controls(tab), ['Match: and* or', 'Add condition', 'Add group (disabled)'], 'the server takes one group, so the panel nests none');
  await axeClean(tab, 'with no condition');
  await addCondition(tab);
  assert.deepEqual(await controls(tab), [
    'Match: and* or',
    // Only the four columns of the server's `filter`, in the grid's order; ID and the other metrics are not served.
    'Column: name* region m1 due',
    'Compare: is* isNot',
    'Name filter operator: contains* startsWith',
    'Name filter',
    'Clear Name filter',
    'Remove condition',
    'Add condition',
    'Add group (disabled)',
  ]);
  await tab.done();
});

test('removing a condition says so and leaves focus in the panel', { skip }, async () => {
  const tab = await open();
  await addCondition(tab);
  await addCondition(tab);
  await tab.keyboard.press('r');
  assert.equal(await live(tab), 'Name added, 2 of 2.');
  await removeCondition(tab, 0);
  assert.equal(await live(tab), 'Name removed.');
  assert.equal(await focused(tab), 'Column', 'focus goes to the condition that took its place');
  assert.deepEqual(
    await tab.$$eval('.fs-filter-cond', (cs) => cs.map((c) => c.getAttribute('aria-label'))),
    ['Condition 1 of 1'],
    'the conditions left are numbered again',
  );
  await removeCondition(tab, 0);
  assert.equal(await focused(tab), 'Add condition', 'the last one removed leaves focus on the button that adds one');
  await tab.done();
});

test('a server that joins only with or: the group starts joined that way, so the grid takes the tree', { skip }, async () => {
  const tab = await open('?joins=or');
  assert.deepEqual(await tab.$eval('.fs-filter-panel select', (s) => [...s.options].map((o) => o.value)), ['or'], 'the one join the server takes');
  await addCondition(tab);
  for (const key of ['Tab', 'Tab', 'Tab']) await tab.keyboard.press(key);
  await tab.keyboard.type('Design');
  assert.equal((await where(tab)).kind, 'or', 'the group the panel started with joins the way the server does');
  await tab.waitForFunction(() => window.grid.getColumnState().where !== undefined);
  assert.equal(await gridLive(tab), '', 'so the grid keeps it and refuses nothing');
  await tab.done();
});

test('typing with the tree fed back from the grid does not redraw the panel', { skip }, async () => {
  // The page passes the grid's `getColumnState().where` back to the panel, which is what the README tells apps to
  // do. The grid reads the tree into new objects every time, so only a comparison by content keeps the panel still.
  const tab = await open();
  await addCondition(tab);
  for (const key of ['Tab', 'Tab', 'Tab']) await tab.keyboard.press(key);
  await tab.keyboard.type('Design', { delay: 20 });
  await tab.waitForFunction(() => window.grid.getColumnState().where?.nodes[0].filter.value === 'Design');
  assert.equal(await focused(tab), 'Name filter', 'focus never left the input');
  assert.equal(await tab.$eval('.fs-filter-panel input[aria-label="Name filter"]', (e) => e.value), 'Design', 'and every letter landed');
  await tab.done();
});

test('a new columns array keeps the tree, the condition with no value yet included', { skip }, async () => {
  const tab = await open();
  await addCondition(tab);
  await tab.evaluate(() => window.demo.columns());
  assert.equal(await tab.$$eval('.fs-filter-cond', (cs) => cs.length), 1, 'the row the user just added is still there');
  assert.equal(await tab.evaluate(() => window.demo.current()), undefined, 'and nothing was sent for it');
  await tab.done();
});

test('a condition on a column the panel cannot offer stands as it is until it is removed', { skip }, async () => {
  // ID is not in the server's `filter`, so the panel has no editor for it. Dropping it from an OR would narrow the
  // rows with no notice, which is the one thing the tree rules never do.
  const tree = { kind: 'or', nodes: [{ kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: 'a' } }, { kind: 'condition', key: 'id', filter: { kind: 'number', min: 5 } }] };
  const tab = await open(`?where=${encodeURIComponent(JSON.stringify(tree))}`);
  assert.deepEqual(await controls(tab), ['Match: and or*', 'Column: name* region m1 due', 'Compare: is* isNot', 'Name filter operator: contains* startsWith', 'Name filter', 'Clear Name filter', 'Remove condition', 'Remove condition', 'Add condition', 'Add group (disabled)'], 'the second condition has only its remove button');
  assert.equal(await tab.$eval('.fs-filter-cond:last-of-type', (el) => el.textContent), 'IDcannot be edited hereRemove condition', 'it shows the column and why');
  await axeClean(tab, 'with a condition the panel cannot edit');

  await tab.fill('.fs-filter-panel input[aria-label="Name filter"]', 'ab');
  await tab.waitForFunction(() => window.demo.current()?.nodes[0].filter.value === 'ab');
  assert.deepEqual(await where(tab), { ...tree, nodes: [{ ...tree.nodes[0], filter: { ...tree.nodes[0].filter, value: 'ab' } }, tree.nodes[1]] }, 'editing the other condition sends both');
  // The grid cannot filter by ID, so it drops the whole tree and says so, rather than showing rows it did not filter.
  assert.equal(await gridLive(tab), 'This filter was dropped: the rows are not filtered by it');
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().where), undefined);

  await removeCondition(tab, 1);
  assert.deepEqual(await where(tab), { kind: 'or', nodes: [{ kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: 'ab' } }] }, 'removing it leaves a tree the grid takes');
  await tab.waitForFunction(() => window.grid.getColumnState().where !== undefined);
  await tab.done();
});

test('right to left: the panel reads the other way and axe finds nothing serious', { skip }, async () => {
  const tab = await open('?rtl');
  await addCondition(tab);
  await tab.keyboard.type('x');
  assert.equal(await tab.$eval('.fs-filter-panel', (el) => getComputedStyle(el).direction), 'rtl');
  await axeClean(tab, 'right to left');
  await tab.done();
});
