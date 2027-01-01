/**
 * Workload view load cells, assignment bands, keys, and reassignment on workload.html and the vanilla Timeline view
 * page with `?load=1`, and the Timeline view drop refusal, in real
 * Chrome. Free time slots (`?slots=1`) and the overlap refusal option (`?overlap=1`). Field sums
 * per cell with `TimelineLoad.sum` (`?sum=1`).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { assignmentSpan, loadItems, resourceLoad } from '../../../packages/scheduling/src/index.ts';
import { itemTimes } from '../../../packages/timeline-view/src/layout.ts';
import { freeRuns, overlapOf } from '../../../packages/scheduling/src/index.ts';
import { presetRange, presetZoom } from '../../../packages/timeline-view/src/range.ts';
import { timeScale, xOf } from '../../../packages/timeline/src/index.ts';
import { calendar, calendars } from '../src/gantt-scenario.ts';
import { fields } from '../src/timeline-view-scenario.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

let server, browser, base;
/** Chrome's date-time text as the browser under test writes it (browser-intl.mjs). */
let local;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  local = await intlText(browser);
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search, page = 'timeline-view.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-lane') && window.store);
  return tab;
}

const task = (id, start, end, who) => ({ id, title: `Task ${id}`, start, end, who: who.map((resource) => ({ resource })) });
const status = (tab) => tab.textContent('.fs-tl [role=status]');
const stops = (tab) =>
  tab.evaluate(() => [...document.querySelectorAll('.fs-tl-grid [tabindex="0"], .fs-tl-grid[tabindex="0"]')].map((e) => `${e.dataset.key ?? e.dataset.nav}@${e.closest('.fs-tl-row')?.querySelector('[role=rowheader]').textContent}`));

test('a drop the store refuses writes nothing, is announced, and keeps the Tab stop on the item where it was', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await tab.evaluate(() => {
    window.txs = 0;
    window.store.subscribe(() => window.txs++);
    window.store.beforeCommit(() => {
      throw new Error('conflict');
    });
  });
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(
    [await status(tab), await tab.evaluate(() => window.txs), await tab.evaluate(() => window.store.get('a').who)],
    ['Not moved: Task a was refused for Ola Berg', 0, [{ resource: 'p0' }]],
    'no write, refusal announced',
  );
  assert.deepEqual(await stops(tab), ['a@Hana Seo'], 'the Tab stop stays on the item in its old lane');
  assert.deepEqual(tab.errors, [], 'the refusal does not escape the key handler');
  await tab.close();
});

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Each lane's drawn load cells: start, end, load, available, over, and name. */
const cells = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-tl-row')].map((row) => [
        row.querySelector('[role=rowheader]').textContent,
        [...row.querySelectorAll('.fs-tl-cell')].map((e) => ({ start: Number(e.dataset.start), end: Number(e.dataset.end), load: Number(e.dataset.load), available: Number(e.dataset.available), over: e.hasAttribute('data-over'), name: e.getAttribute('aria-label') })).sort((a, b) => a.start - b.start),
      ]),
    ),
  );

const people = { 'Hana Seo': ['p0', calendar, 1], 'Ola Berg': ['p1', calendars.get('all-day'), 1], 'Mirela Dobos': ['p2', calendar, 2] };

const records = [task('a', '2026-03-09', '2026-03-11', ['p0']), task('b', '2026-03-10', '2026-03-12', ['p0', 'p2']), task('c', '2026-03-10', '2026-03-10', ['p1', 'p2']), { ...task('d', '2026-03-11', '2026-03-13', []), who: [{ resource: 'p2', units: 0.5 }] }];
const seed = (tab, rs) => tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), rs);

for (const preset of ['month', 'week', 'quarter']) {
  test(`each load cell holds the resourceLoad result for its lane, capacity, and calendar; over-allocation is marked and named (${preset})`, { skip }, async () => {
    const tab = await open(`?tasks=0&people=3&preset=${preset}`, 'workload.html');
    await seed(tab, records);
    const got = await cells(tab);
    assert.deepEqual(got.None, [], 'None has no load row');
    const read = itemTimes(fields, 'UTC');
    for (const [lane, [id, cal, capacity]] of Object.entries(people)) {
      const items = records.flatMap((r) => r.who.filter((a) => a.resource === id).flatMap((a) => loadItems(read(r), a, calendar)));
      const want = resourceLoad(items, got[lane], cal, capacity);
      assert.ok(got[lane].length > 0, `${lane} has cells`);
      assert.deepEqual(got[lane].map((c) => [c.load, c.available, c.over]), want.map((w) => [w.load, w.available, w.load > w.available]), `${lane} cells equal resourceLoad`);
    }
    assert.ok(got['Hana Seo'].some((c) => c.over), 'two tasks on Hana Seo at once over-allocate');
    assert.ok(!got['Mirela Dobos'].some((c) => c.over), 'capacity 2 takes the same two tasks');
    assert.equal(await tab.evaluate(() => getComputedStyle(document.querySelector('.fs-tl-bar .fs-tl-load')).position), 'static', 'the cell row style leaves the toolbar load text alone');
    if (preset === 'month') assert.match(got['Hana Seo'].find((c) => c.over).name, /^Hana Seo, .+, 16h of 8h, over-allocated$/);
    assert.deepEqual(await axe(tab), [], 'axe in Workload mode');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('the load cells follow a store edit after range moves that redraw without one', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&preset=month', 'workload.html');
  await seed(tab, records);
  const read = itemTimes(fields, 'UTC');
  const check = async (rs, when) => {
    const got = await cells(tab);
    for (const [lane, [id, cal, capacity]] of Object.entries(people)) {
      const items = rs.flatMap((r) => r.who.filter((a) => a.resource === id).flatMap((a) => loadItems(read(r), a, calendar)));
      const want = resourceLoad(items, got[lane], cal, capacity);
      assert.deepEqual(got[lane].map((c) => [c.load, c.available]), want.map((w) => [w.load, w.available]), `${lane} cells equal resourceLoad ${when}`);
    }
  };
  await tab.evaluate(() => {
    window.timeline.next();
    window.timeline.previous();
  });
  await check(records, 'after next and previous');
  const before = (await cells(tab))['Ola Berg'].reduce((n, c) => n + c.load, 0);
  const edited = records.map((r) => (r.id === 'a' ? { ...r, start: '2026-03-16', end: '2026-03-18', who: [{ resource: 'p1' }] } : r));
  await tab.evaluate(() => window.store.transact((d) => d.update('a', { start: '2026-03-16', end: '2026-03-18', who: [{ resource: 'p1' }] })));
  await check(edited, 'after the edit');
  assert.ok((await cells(tab))['Ola Berg'].reduce((n, c) => n + c.load, 0) > before, 'the edit adds load to Ola Berg');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The focused target: whether it is a load cell, its lane, its key, and its name. */
const focused = (tab) =>
  tab.evaluate(() => {
    const e = document.activeElement;
    return { cell: e.classList.contains('fs-tl-cell'), lane: e.closest('.fs-tl-row')?.querySelector('[role=rowheader]').textContent, key: e.classList.contains('fs-tl-cell') ? Number(e.dataset.start) : e.dataset.key };
  });
/** The starts of the drawn load cells of `lane`, in order. */
const starts = async (tab, lane) => (await cells(tab))[lane].map((c) => c.start);

test('keys reach the load cells: a cell row under each resource lane, Left, Right, Home, End along it, Up and Down to the nearest target of the next row with one; move mode skips the cell rows', { skip }, async () => {
  const tab = await open('?tasks=0&people=3', 'workload.html');
  await seed(tab, [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-20', '2026-03-20', ['p2'])]);
  const p0 = await starts(tab, 'Hana Seo');
  const p2 = await starts(tab, 'Mirela Dobos');
  const march10 = Date.UTC(2026, 2, 10) / 60_000;
  await tab.focus('.fs-tl-item[data-key="a"]');
  const walk = [];
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'End', 'Home', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) {
    await tab.keyboard.press(key);
    walk.push([key, await focused(tab)]);
  }
  const k = p0.indexOf(march10);
  assert.ok(k > 0, 'Hana Seo has a cell on March 10');
  assert.deepEqual(walk, [
    ['ArrowDown', { cell: true, lane: 'Hana Seo', key: march10 }],
    ['ArrowRight', { cell: true, lane: 'Hana Seo', key: p0[k + 1] }],
    ['ArrowLeft', { cell: true, lane: 'Hana Seo', key: march10 }],
    ['End', { cell: true, lane: 'Hana Seo', key: p0.at(-1) }],
    ['Home', { cell: true, lane: 'Hana Seo', key: p0[0] }],
    ['ArrowDown', { cell: true, lane: 'Ola Berg', key: p0[0] }],
    ['ArrowDown', { cell: false, lane: 'Mirela Dobos', key: 'b' }],
    ['ArrowUp', { cell: true, lane: 'Ola Berg', key: march10 + 10 * 1440 }],
    ['ArrowUp', { cell: true, lane: 'Hana Seo', key: p0.find((s) => s >= march10 + 10 * 1440) }],
    ['ArrowUp', { cell: false, lane: 'Hana Seo', key: 'a' }],
  ], 'Ola Berg has no item, so Down from Hana Seo cells goes to Ola Berg cells');
  assert.deepEqual(await stops(tab), ['a@Hana Seo'], 'one Tab stop, where focus is');
  await tab.keyboard.press('PageDown');
  assert.deepEqual(await focused(tab), { cell: true, lane: 'Mirela Dobos', key: p2.find((s) => s >= march10) }, 'PageDown goes to the farthest row within a page, the last cell row');
  assert.deepEqual(await stops(tab), [`#p2/${p2.find((s) => s >= march10)}@Mirela Dobos`], 'the focused cell is the one Tab stop');
  assert.deepEqual(await axe(tab), [], 'axe with a load cell focused');
  const before = await status(tab);
  await tab.keyboard.press('Enter');
  assert.deepEqual([await status(tab), await tab.evaluate(() => document.querySelectorAll('[data-drag]').length)], [before, 0], 'Enter on a cell picks nothing up');
  await tab.keyboard.press('PageUp');
  assert.deepEqual(await focused(tab), { cell: false, lane: 'Hana Seo', key: 'a' }, 'PageUp goes back to the item');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await status(tab), 'Task a, Mar 10, 2026, Ola Berg', 'move mode Down goes to the next lane, past the cell row');
  await tab.keyboard.press('Escape');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The total load of each person lane and its over-allocated cell count. */
const totals = async (tab) => Object.fromEntries(Object.entries(await cells(tab)).filter(([l]) => l !== 'None').map(([l, cs]) => [l, [cs.reduce((n, c) => n + c.load, 0), cs.filter((c) => c.over).length]]));

/** Records each transaction as the fields it changed per record. */
const watch = (tab) =>
  tab.evaluate(() => {
    window.txs = [];
    const changed = (c) => Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort();
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: changed(c) }))));
  });

/** Drops item `key` by keys one lane down and returns the announcement. */
async function moveDown(tab, key) {
  await tab.focus(`.fs-tl-item[data-key="${key}"]`);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  return status(tab);
}

test('reassigning by keys or pointer moves the item between lanes; the saved diff has the assignment field only, the over-allocation change is announced, and one undo puts both lanes back', { skip }, async () => {
  const tab = await open('?tasks=0&people=3', 'workload.html');
  await seed(tab, [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p0'])]);
  await watch(tab);
  const start = await totals(tab);
  assert.deepEqual(start, { 'Hana Seo': [960, 1], 'Ola Berg': [0, 0], 'Mirela Dobos': [0, 0] });
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await totals(tab), start, 'a cancelled move leaves the over-allocated marks');
  assert.equal(await moveDown(tab, 'a'), 'Moved: Task a, Mar 10, 2026, Ola Berg. Hana Seo has 0 over-allocated cells', 'moved, and the lane whose over-allocated count changed');
  assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'a', keys: ['who'] }]], 'one transaction, the assignment field only');
  assert.deepEqual(await tab.evaluate(() => window.store.get('a').who), [{ resource: 'p1' }]);
  assert.deepEqual(await totals(tab), { 'Hana Seo': [480, 0], 'Ola Berg': [480, 0], 'Mirela Dobos': [0, 0] }, 'the load moved to Ola Berg, counted on the task calendar');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await totals(tab), start, 'one undo puts both lanes back');

  const row = (name) => tab.locator('.fs-tl-row', { has: tab.getByRole('rowheader', { name, exact: true }) });
  const box = await row('Hana Seo').locator('.fs-tl-item[data-key="b"]').boundingBox();
  const to = await row('Mirela Dobos').locator('.fs-tl-lane').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + box.width / 2, to.y + 10, { steps: 8 });
  await tab.mouse.up();
  assert.deepEqual((await tab.evaluate(() => window.txs)).at(-1), [{ id: 'b', keys: ['who'] }], 'a pointer drop across lanes writes the assignment field only');
  assert.deepEqual(await totals(tab), { 'Hana Seo': [480, 0], 'Ola Berg': [0, 0], 'Mirela Dobos': [480, 0] });
  assert.equal(await status(tab), 'Moved: Task b, Mar 10, 2026, Mirela Dobos. Hana Seo has 0 over-allocated cells');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an assignment that works over part of its item draws a band there and adds messages.assigned to the item name', { skip }, async () => {
  const tab = await open('?tasks=0&people=3', 'workload.html');
  const late = { ...task('a', '2026-03-10', '2026-03-11', []), who: [{ resource: 'p0', delay: 240 }, { resource: 'p2' }] };
  await seed(tab, [late]);
  const drawn = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-item[data-key="a"]')].map((e) => ({
      lane: e.closest('.fs-tl-row').querySelector('[role=rowheader]').textContent,
      width: e.getBoundingClientRect().width,
      name: e.getAttribute('aria-label'),
      bands: [...e.querySelectorAll('.fs-tl-as')].map((b) => ({ left: b.offsetLeft, width: b.offsetWidth, hidden: b.getAttribute('aria-hidden') })),
    })),
  );
  const t = itemTimes(fields, 'UTC')(late);
  const span = assignmentSpan(t, late.who[0], calendar);
  const p0 = drawn.find((d) => d.lane === 'Hana Seo');
  const p2 = drawn.find((d) => d.lane === 'Mirela Dobos');
  assert.deepEqual(p2.bands, [], 'an assignment over the whole item draws no band');
  assert.doesNotMatch(p2.name, /assigned/);
  assert.equal(p0.bands.length, 1);
  assert.equal(p0.bands[0].hidden, 'true');
  const px = p0.width / (t.end - t.start);
  assert.ok(Math.abs(p0.bands[0].left - (span.start - t.start) * px) <= 1, `band starts at the delayed start: ${p0.bands[0].left}`);
  assert.ok(Math.abs(p0.bands[0].left + p0.bands[0].width - (span.end - t.start) * px) <= 1.5, 'band ends at the task end');
  assert.match(p0.name, local(/^Task a, Mar 10 – 11, 2026, Hana Seo, assigned Mar 10, 2026, 12:00 PM – Mar 12, 2026, 12:00 AM$/u));
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];

test('the vanilla page in Workload mode draws the load cells and writes the reassignment', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = fw === 'vanilla' ? await open('?tasks=0&people=3', 'workload.html') : await open('?tasks=0&people=3&load=1', `timeline-view-${fw}.html`);
    await seed(tab, records);
    await watch(tab);
    const run = { cells: await cells(tab) };
    run.status = await moveDown(tab, 'a');
    run.txs = await tab.evaluate(() => window.txs);
    run.after = await cells(tab);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.ok(v.cells['Hana Seo'].some((c) => c.over), 'the scenario over-allocates');
  assert.deepEqual(v.txs, [[{ id: 'a', keys: ['who'] }]]);
  assert.notDeepEqual(v.after, v.cells, 'the drop changed the cells');
});

/** Drops item `key` by keys after `steps` in move mode; the announcement, and whether the drop box showed refused before the drop. */
async function moveBy(tab, key, steps) {
  await tab.focus(`.fs-tl-item[data-key="${key}"]`);
  await tab.keyboard.press('Enter');
  for (const k of steps) await tab.keyboard.press(k);
  const refused = await tab.evaluate(() => document.querySelector('.fs-tl-ghost')?.hasAttribute('data-refused'));
  await tab.keyboard.press('Enter');
  return [await status(tab), refused];
}

const march10 = Date.UTC(2026, 2, 10) / 60_000;
const read = itemTimes(fields, 'UTC');
/** The load items `records` book on `resource`, as the view reads them. */
const itemsOn = (records, resource) => records.flatMap((r) => r.who.filter((a) => a.resource === resource).flatMap((a) => loadItems(read(r), a, calendar)));

test('with refuseOverlap off, an overlapping reassignment is written and shown as over-allocation only; no free time is drawn', { skip }, async () => {
  const tab = await open('?tasks=0&people=3', 'workload.html');
  await seed(tab, [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p1'])]);
  await watch(tab);
  assert.deepEqual(await moveBy(tab, 'b', ['ArrowUp']), ['Moved: Task b, Mar 10, 2026, Hana Seo. Hana Seo has 1 over-allocated cell', false]);
  assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'b', keys: ['who'] }]]);
  assert.deepEqual((await totals(tab))['Hana Seo'], [960, 1], 'the overlap shows as an over-allocated cell');
  assert.equal(await tab.locator('.fs-tl-free').count(), 0, 'slots off draws no free time');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('with refuseOverlap on, a drop that books a person past capacity at once is refused with messages.overlap and no write, shown on the drop box first; others are written', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&overlap=1', 'workload.html');
  const records = [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p1']), task('c', '2026-03-12', '2026-03-12', ['p0']), task('d', '2026-03-16', '2026-03-17', ['p0'])];
  await seed(tab, records);
  await watch(tab);
  assert.deepEqual(overlapOf(itemsOn(records.slice(0, 1), 'p0'), itemsOn([{ ...records[1], who: [{ resource: 'p0' }] }], 'p0'), calendar, 1), { start: march10 + 8 * 60, end: march10 + 12 * 60 }, 'b on Hana Seo overlaps a first over the morning');
  const overlap = /^Not moved: Task b would overlap on Hana Seo, Mar 10, 2026, 8:00\sAM\s–\s12:00\sPM$/u;

  const row = (name) => tab.locator('.fs-tl-row', { has: tab.getByRole('rowheader', { name, exact: true }) });
  const box = await row('Ola Berg').locator('.fs-tl-item[data-key="b"]').boundingBox();
  const to = await row('Hana Seo').locator('.fs-tl-lane').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + box.width / 2, to.y + 10, { steps: 8 });
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-tl-ghost')?.hasAttribute('data-refused')), true, 'the drop box shows the refusal while dragging');
  await tab.mouse.up();
  assert.match(await status(tab), overlap, 'a pointer drop is refused');
  const [said, refused] = await moveBy(tab, 'b', ['ArrowUp']);
  assert.match(said, overlap, 'a keyboard drop is refused');
  assert.equal(refused, true);
  const [cSaid, cRefused] = await moveBy(tab, 'c', ['ArrowLeft', 'ArrowLeft']);
  assert.match(cSaid, /^Not moved: Task c would overlap on Hana Seo, Mar 10, 2026, /, 'a move in the same lane onto another item is refused');
  assert.equal(cRefused, true);
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'no write');

  assert.deepEqual(await moveBy(tab, 'd', ['ArrowRight']), ['Moved: Task d, Mar 17 – 18, 2026, Hana Seo', false], 'a move over its own old days is not an overlap');
  assert.deepEqual(await moveBy(tab, 'b', ['ArrowDown']), ['Moved: Task b, Mar 10, 2026, Mirela Dobos', false], 'a drop on a free person is written');
  assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'd', keys: ['end', 'start'] }], [{ id: 'b', keys: ['who'] }]], 'the saved diffs');
  assert.equal((await totals(tab))['Hana Seo'][1], 0, 'Hana Seo has no over-allocated cell');
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Timeline view refuses an overlapping assignment and keeps the edit: refuseOverlap on the store refuses a keyboard and a pointer drop with messages.overlap', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&refuse=store&locale=en-US', 'workload.html');
  const records = [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p1']), task('c', '2026-03-12', '2026-03-12', ['p0'])];
  await seed(tab, records);
  await watch(tab);
  const overlap = /^Not moved: Task b would overlap on Hana Seo, Mar 10, 2026, 8:00\sAM\s–\s12:00\sPM$/u;
  const [said, previewed] = await moveBy(tab, 'b', ['ArrowUp']);
  assert.match(said, overlap, 'a keyboard drop is refused by the store');
  assert.equal(previewed, false, 'without TimelineLoad.refuseOverlap the drop box does not show it first');
  const row = (name) => tab.locator('.fs-tl-row', { has: tab.getByRole('rowheader', { name, exact: true }) });
  const box = await row('Ola Berg').locator('.fs-tl-item[data-key="b"]').boundingBox();
  const to = await row('Hana Seo').locator('.fs-tl-lane').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + box.width / 2, to.y + 10, { steps: 8 });
  await tab.mouse.up();
  assert.match(await status(tab), overlap, 'a pointer drop is refused by the store');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'no write');
  assert.deepEqual(await tab.evaluate(() => window.store.get('b').who), [{ resource: 'p1' }]);
  assert.equal(await row('Ola Berg').locator('.fs-tl-item[data-key="b"]').count(), 1, 'b stays in its lane');
  assert.deepEqual(await moveBy(tab, 'b', ['ArrowDown']), ['Moved: Task b, Mar 10, 2026, Mirela Dobos', false], 'a drop on a free person is written');
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Each lane's free time boxes (left and width in px) and one of its load cells, to place times by. */
const slotBoxes = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-tl-row')].map((row) => {
        const c = row.querySelector('.fs-tl-cell');
        const at = row.querySelector('.fs-tl-lane').getBoundingClientRect().left;
        const px = (e) => ({ left: e.getBoundingClientRect().left - at, width: e.getBoundingClientRect().width });
        return [
          row.querySelector('[role=rowheader]').textContent,
          {
            boxes: [...row.querySelectorAll('.fs-tl-free')].map((e) => ({ ...px(e), hidden: e.getAttribute('aria-hidden') })).sort((a, b) => a.left - b.left),
            cell: c && { start: Number(c.dataset.start), end: Number(c.dataset.end), ...px(c) },
          },
        ];
      }),
    ),
  );

test('slots shade each person lane where its calendar works and capacity less the units booked at that instant leaves one, at the freeRuns positions', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&slots=1', 'workload.html');
  const records = [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p2']), task('c', '2026-03-11', '2026-03-11', ['p2']), task('e', '2026-03-11', '2026-03-11', ['p2'])];
  await seed(tab, records);
  const got = await slotBoxes(tab);
  assert.deepEqual(got.None.boxes, [], 'None has no free time');
  const month = { start: Date.UTC(2026, 2, 1) / 60_000, end: Date.UTC(2026, 3, 1) / 60_000 };
  for (const [lane, [id, cal, capacity]] of Object.entries(people)) {
    const want = freeRuns(itemsOn(records, id), cal, capacity, 1, month);
    const { boxes, cell } = got[lane];
    const px = cell.width / (cell.end - cell.start);
    const x = (t) => cell.left + (t - cell.start) * px;
    assert.equal(boxes.length, want.length, `${lane} free runs`);
    want.forEach((r, k) => {
      assert.ok(Math.abs(boxes[k].left - x(r.start)) <= 1 && Math.abs(boxes[k].left + boxes[k].width - x(r.end)) <= 1, `${lane} run ${k} at ${boxes[k].left}+${boxes[k].width}, want ${x(r.start)} to ${x(r.end)}`);
      assert.equal(boxes[k].hidden, 'true');
    });
    const free = (day) => want.some((r) => r.start < march10 + day * 1440 + 17 * 60 && r.end > march10 + day * 1440 + 9 * 60);
    if (lane === 'Hana Seo') assert.deepEqual([free(0), free(1)], [false, true], 'Hana Seo is booked on March 10 only');
    if (lane === 'Mirela Dobos') assert.deepEqual([free(0), free(1)], [true, false], 'capacity 2: one task leaves a unit, two take both');
  }
  assert.equal(got['Ola Berg'].boxes.length, 1, 'Ola Berg, around the clock with nothing booked, is free the whole month');
  await tab.locator('.fs-tl-bar [role=radiogroup] button', { hasText: 'Week' }).click();
  assert.ok((await slotBoxes(tab))['Hana Seo'].boxes.length > 0, 'the week preset draws them too');
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('with hideNonWorking, slots, and refuseOverlap on together, capacity 2 takes a second task at once and refuses a third; free time sits at the freeRuns positions on the hiding scale and follows the write', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&slots=1&overlap=1&hide', 'workload.html');
  const records = [task('a', '2026-03-10', '2026-03-10', ['p2']), task('b', '2026-03-10', '2026-03-10', ['p0']), task('c', '2026-03-10', '2026-03-10', ['p1'])];
  await seed(tab, records);
  await watch(tab);
  const { width, from } = await tab.evaluate(() => ({ width: document.querySelector('.fs-tl-grid').clientWidth, from: window.timeline.getRange().from }));
  const range = presetRange('month', from);
  const month = { start: range.from / 60_000, end: range.to / 60_000 };
  const axis = (hidden) => timeScale({ ...month, zoom: presetZoom('month', range, width - 160, hidden), hideNonWorking: calendar });
  const scale = axis(axis().hidden.at(-1).shift);
  const x = (t) => xOf(scale, t);
  assert.equal(x(Date.UTC(2026, 2, 7) / 60_000), x(Date.UTC(2026, 2, 9) / 60_000), 'the weekend is zero wide on the hiding scale');
  const slotsAt = async (rs, when) => {
    const got = await slotBoxes(tab);
    for (const [lane, [id, cal, capacity]] of Object.entries(people)) {
      const want = freeRuns(itemsOn(rs, id), cal, capacity, 1, month);
      const boxes = got[lane].boxes;
      assert.equal(boxes.length, want.length, `${lane} free runs ${when}`);
      want.forEach((r, k) => assert.ok(Math.abs(boxes[k].left - x(r.start)) <= 1 && Math.abs(boxes[k].left + boxes[k].width - x(r.end)) <= 1, `${lane} run ${k} ${when} at ${boxes[k].left}+${boxes[k].width}, want ${x(r.start)} to ${x(r.end)}`));
    }
    return got['Mirela Dobos'].boxes.some((b) => b.left < x(march10 + 17 * 60) && b.left + b.width > x(march10 + 9 * 60));
  };
  assert.equal(await slotsAt(records, 'before'), true, 'Mirela Dobos, capacity 2, has a unit free beside a on March 10');

  assert.deepEqual(await moveBy(tab, 'b', ['ArrowDown', 'ArrowDown']), ['Moved: Task b, Mar 10, 2026, Mirela Dobos', false], 'capacity 2 takes a second task at once');
  const moved = records.map((r) => (r.id === 'b' ? { ...r, who: [{ resource: 'p2' }] } : r));
  assert.equal(await slotsAt(moved, 'after the write'), false, 'two tasks take both units: no free time left on March 10');
  const [said, refused] = await moveBy(tab, 'c', ['ArrowDown']);
  assert.match(said, /^Not moved: Task c would overlap on Mirela Dobos, Mar 10, 2026, /, 'a third task at once is refused');
  assert.equal(refused, true, 'the drop box shows the refusal first');
  assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'b', keys: ['who'] }]], 'only the second task is written');
  assert.deepEqual(await axe(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the vanilla page draws the free time and refuses the overlapping drop', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const search = '?tasks=0&people=3&slots=1&overlap=1';
    const tab = fw === 'vanilla' ? await open(search, 'workload.html') : await open(`${search}&load=1`, `timeline-view-${fw}.html`);
    await seed(tab, [task('a', '2026-03-10', '2026-03-10', ['p0']), task('b', '2026-03-10', '2026-03-10', ['p1'])]);
    await watch(tab);
    runs[fw] = { slots: await slotBoxes(tab), drop: await moveBy(tab, 'b', ['ArrowUp']), txs: await tab.evaluate(() => window.txs) };
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
  const v = runs.vanilla;
  assert.ok(v.slots['Hana Seo'].boxes.length > 0);
  assert.match(v.drop[0], /^Not moved: Task b would overlap on Hana Seo, /);
  assert.deepEqual([v.drop[1], v.txs], [true, []]);
});

/** Each lane's drawn sum cells: the cell day, its sum, its text, and its name. */
const sums = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.fs-tl-row')].map((row) => [
        row.querySelector('[role=rowheader]').textContent,
        [...row.querySelectorAll('.fs-tl-cell')].map((e) => ({ day: new Date(Number(e.dataset.start) * 60_000).toISOString().slice(0, 10), sum: Number(e.dataset.sum), text: e.textContent, name: e.getAttribute('aria-label'), load: e.dataset.load ?? null })).sort((a, b) => a.day.localeCompare(b.day)),
      ]),
    ),
  );

const pointed = [
  { ...task('a', '2026-03-09', '2026-03-11', ['p0']), points: 3 },
  { ...task('b', '2026-03-10', '2026-03-12', ['p0', 'p2']), points: 5 },
  { ...task('c', '2026-03-10', '2026-03-10', ['p1', 'p2']), points: 2 },
  { ...task('d', '2026-03-11', '2026-03-13', []), who: [{ resource: 'p2', units: 0.5 }] },
  { ...task('e', '2026-03-10', '2026-03-10', ['p0']), points: 1.5 },
  { ...task('f', '2026-02-27', '2026-03-03', ['p1']), points: 100 },
  { ...task('g', '2026-03-20', '2026-03-20', ['p1', 'p1']), points: 4 },
];
/** By hand: a task counts whole in the day cell of its start, once per lane; d has no points, f starts before March. */
const pointSums = {
  None: [],
  'Hana Seo': [['2026-03-09', 3], ['2026-03-10', 6.5]],
  'Ola Berg': [['2026-03-10', 2], ['2026-03-20', 4]],
  'Mirela Dobos': [['2026-03-10', 7], ['2026-03-11', 0]],
};
const pairs = (got) => Object.fromEntries(Object.entries(got).map(([lane, cs]) => [lane, cs.map((c) => [c.day, c.sum])]));

test('with load.sum each cell shows the sum of that field over the tasks that start in it, per lane, equal to a hand count', { skip }, async () => {
  const tab = await open('?tasks=0&people=3&sum=1', 'workload.html');
  await seed(tab, pointed);
  const got = await sums(tab);
  assert.deepEqual(pairs(got), pointSums, 'cell sums equal the hand count');
  const cell = got['Hana Seo'].find((c) => c.day === '2026-03-10');
  assert.deepEqual([cell.text, cell.name, cell.load], ['6.5', 'Hana Seo, 10, total 6.5', null], 'the cell shows the sum, is named by messages.sum, and has no work-minute load');
  assert.deepEqual(await tab.evaluate(() => document.querySelectorAll('.fs-tl-cell[data-over]').length), 0, 'no over-allocation in sum mode');
  assert.deepEqual(await axe(tab), [], 'axe with sum cells');
  await tab.evaluate(() => window.store.transact((d) => d.update('e', { points: 2.25 })));
  assert.deepEqual((await sums(tab))['Hana Seo'].map((c) => [c.day, c.text]), [['2026-03-09', '3'], ['2026-03-10', '7.25']], 'a store edit redraws the sum');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without load.sum the cells stay working-minute load', { skip }, async () => {
  const tab = await open('?tasks=0&people=3', 'workload.html');
  await seed(tab, pointed);
  const got = await cells(tab);
  assert.ok(got['Hana Seo'].every((c) => Number.isFinite(c.load) && Number.isFinite(c.available)), 'cells carry load and available');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-tl-cell[data-sum]').length), 0, 'no sum cells');
  assert.equal(await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-cell')].some((e) => e.textContent !== '')), false, 'load cells have no text');
  await tab.close();
});

/** Hana Seo's sum cells as [cell start ISO minute, sum, cell left px], and the left px of item `key` in Hana Seo's row. */
const startCell = (tab, key) =>
  tab.evaluate((key) => {
    const row = [...document.querySelectorAll('.fs-tl-row')].find((r) => r.querySelector('[role=rowheader]').textContent === 'Hana Seo');
    const cells = [...row.querySelectorAll('.fs-tl-cell')].map((e) => [new Date(Number(e.dataset.start) * 60_000).toISOString().slice(0, 16), Number(e.dataset.sum), Math.round(e.getBoundingClientRect().left)]);
    return { cells, item: Math.round(row.querySelector(`.fs-tl-item[data-key="${key}"]`).getBoundingClientRect().left) };
  }, key);

for (const [preset, date, start, cell] of [
  ['month', '2026-03-10', '2026-03-14', '2026-03-16T00:00'],
  ['day', '2026-03-10', '2026-03-10', '2026-03-10T08:00'],
]) {
  test(`with hideNonWorking a task starting in hidden time counts in the cell where its item is drawn (${preset})`, { skip }, async () => {
    const tab = await open(`?tasks=0&people=3&sum=1&hide&preset=${preset}&date=${date}`, 'workload.html');
    await seed(tab, [{ ...task('h', start, '2026-03-17', ['p0']), points: 7 }]);
    const got = await startCell(tab, 'h');
    assert.deepEqual(got.cells.map(([at, sum]) => [at, sum]), [[cell, 7]], 'the hidden start counts once, in the next drawn cell');
    assert.equal(got.cells[0][2], got.item, 'that cell begins where the item is drawn');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('under calendarSystem persian the month preset sums the days of the Persian month, from its first day to its last', { skip }, async () => {
  // 2026-03-10 is in Esfand 1404, which runs from 2026-02-20 to 2026-03-20; a Gregorian March view would hold the
  // last two tasks and not the second.
  const tab = await open('?tasks=0&people=3&sum=1&calendarSystem=persian&date=2026-03-10', 'workload.html');
  await seed(tab, [
    { ...task('w', '2026-02-19', '2026-02-19', ['p0']), points: 8 },
    { ...task('x', '2026-02-20', '2026-02-20', ['p0']), points: 4 },
    { ...task('y', '2026-03-20', '2026-03-20', ['p0']), points: 2 },
    { ...task('z', '2026-03-21', '2026-03-21', ['p0']), points: 3 },
  ]);
  const cells = (await sums(tab))['Hana Seo'];
  assert.deepEqual(cells.map((c) => [c.day, c.sum, c.name]), [['2026-02-20', 4, 'Hana Seo, 1, total 4'], ['2026-03-20', 2, 'Hana Seo, 29, total 2']]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the vanilla page draws the sum cells and moves the sum with a reassignment', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = fw === 'vanilla' ? await open('?tasks=0&people=3&sum=1', 'workload.html') : await open('?tasks=0&people=3&load=1&sum=1', `timeline-view-${fw}.html`);
    await seed(tab, pointed);
    const run = { cells: await sums(tab) };
    run.status = await moveDown(tab, 'a');
    run.after = pairs(await sums(tab));
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  assert.deepEqual(pairs(v.cells), pointSums);
  assert.deepEqual([v.after['Hana Seo'], v.after['Ola Berg']], [[['2026-03-10', 6.5]], [['2026-03-09', 3], ['2026-03-10', 2], ['2026-03-20', 4]]], 'a moved to Ola Berg takes its 3 points along');
  assert.match(v.status, /^Moved: Task a, [^.]+, Ola Berg$/, 'no over-allocation count in sum mode');
});
