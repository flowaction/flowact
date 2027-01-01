// Server-side pivoting on grid-pivot-server.html: the server's
// pivot of each 1,000-record server-computed fixture shows as sent, with no record read by the grid and no record
// changed; a pivot needing records the store lacks is refused with 'partial-data'; a null answer on a full load falls
// back to the local pivot; a rejection, a malformed answer, the wait, and edits after the answer show in the status.
// A level kind or an aggregate function the adapter has never seen, standing for a union grown in a minor release,
// is refused with null rather than thrown on.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { assertAsSent, load, VARIANTS } from '../../../fixtures/server-computed/harness.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PARTIAL = 'Pivot needs every record, and only some are loaded. The server does not compute this pivot.';
const STALE = 'Pivot does not include changes made after the server computed it.';
const TOO_LARGE = 'Pivot has more than 1,000,000 cells. Narrow the filter or choose a larger date unit.';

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

async function open(search) {
  const tab = await browser.newPage({ viewport: { width: 2400, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-pivot-server.html${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  return { tab, errors };
}

/** Waits until no request is in flight and the page has drawn. */
const settled = (tab) => tab.waitForFunction(() => !document.querySelector('.fs-grid').hasAttribute('aria-busy')).then(() => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

/** The status in place of or above the table, the table's hidden flag, the refusal, the reads, and the requests. */
const state = (tab) =>
  tab.evaluate(() => {
    const status = document.querySelector('.fs-grid-refused');
    return {
      status: status.hidden ? null : status.textContent,
      hidden: document.querySelector('.fs-grid').hidden,
      refusal: window.grid.getPivotRefusal(),
      reads: window.reads(),
      requests: window.server.requests.length,
    };
  });

/** The summary row's value cells as numbers, in column order: the total column's sum and count last. */
const totals = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-foot [role=gridcell]')]
      .sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'))
      .slice(1)
      .map((c) => Number(c.textContent)),
  );

/** The total line's cells in a gridSheet export, as values. */
const sheetTotal = (tab, format) =>
  tab.evaluate((f) => {
    const row = window.gridSheet(window.grid, { format: f }).rows.at(-1);
    return (Array.isArray(row) ? row : row.cells).map((c) => (c && typeof c === 'object' ? c.value : c));
  }, format);

for (const variant of VARIANTS) {
  test(`${variant}: the server's pivot shows as sent, the grid reads no record, and no record changes`, { skip }, async () => {
    const { tab, errors } = await open(`?variant=${variant}`);
    await settled(tab);
    assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 1 });
    const sent = await tab.evaluate(() => window.server.sent);
    const total = sent.cells[0][0];
    assert.equal(total.count, 1000);
    assert.deepEqual((await totals(tab)).slice(-2), [total.aggregates['0'], total.count], 'the total column is the sent total cell');
    const months = sent.columns.length - 1;
    assert.equal((await totals(tab)).length, 2 * (months + 1), 'a sum and a count per sent month and for the total');
    assert.deepEqual((await sheetTotal(tab, 'csv')).slice(-2), [total.aggregates['0'], total.count], 'the export holds the sent values');
    const request = await tab.evaluate(() => window.server.requests[0]);
    assert.deepEqual(request, {
      kind: 'pivot',
      rows: [{ kind: 'value', field: 'kind' }],
      columns: [{ kind: 'date', field: 'start', by: { unit: 'month' } }],
      zone: 'America/New_York',
      query: { sort: [], filters: {}, zone: 'America/New_York' },
      aggregates: [
        { key: '0', field: 'duration', fn: 'sum' },
        { key: '1', field: 'duration', fn: 'count' },
      ],
    });
    const stored = new Map(await tab.evaluate(() => window.store.ids().map((id) => [id, window.store.get(id)])));
    assertAsSent(load(variant), (id) => stored.get(id), 'after the server pivot');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

test('an unknown union member makes the server adapter refuse with null instead of throwing', { skip }, async () => {
  const { tab, errors } = await open('');
  await settled(tab);
  const compute = (request) => tab.evaluate((r) => window.server.compute(r), request);
  const known = { kind: 'pivot', rows: [{ kind: 'value', field: 'kind' }], columns: [], aggregates: [{ key: 'n', field: 'duration', fn: 'count' }] };
  assert.ok(await compute(known), 'a request of members it knows is still computed');
  // Both stand for a member added in a later minor release, which this page's `switch` has never seen.
  assert.equal(await compute({ ...known, rows: [{ kind: 'quantile', field: 'duration', buckets: 4 }] }), null, 'an unknown level kind is refused');
  assert.equal(await compute({ ...known, aggregates: [{ key: 'n', field: 'duration', fn: 'median' }] }), null, 'an unknown aggregate function is refused');
  assert.equal(await compute({ ...known, columns: [{ kind: 'quantile', field: 'duration' }] }), null, 'an unknown kind on the other axis is refused too');
  assert.deepEqual(errors, [], 'the page threw nothing');
  await tab.close();
});

test('range mode: the server pivot covers every record while the store holds none', { skip }, async () => {
  const { tab } = await open('?range');
  await settled(tab);
  assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 1 });
  assert.equal(await tab.evaluate(() => window.store.ids().length), 0);
  assert.equal((await totals(tab)).at(-1), 1000);
  await tab.close();
});

test("range mode without loadComputed: the pivot is refused with 'partial-data', nothing computed", { skip }, async () => {
  const { tab } = await open('?range&server=absent');
  await settled(tab);
  assert.deepEqual(await state(tab), { status: PARTIAL, hidden: true, refusal: 'partial-data', reads: 0, requests: 0 });
  assert.deepEqual(await sheetTotal(tab, 'csv'), [PARTIAL], 'the export is the refusal');
  await tab.close();
});

test("range mode with a null answer: the same refusal after one request", { skip }, async () => {
  const { tab } = await open('?range&server=null');
  await settled(tab);
  assert.deepEqual(await state(tab), { status: PARTIAL, hidden: true, refusal: 'partial-data', reads: 0, requests: 1 });
  await tab.close();
});

test('a filter tree the server never declared is not sent: the grid pivots the records itself', { skip }, async () => {
  const { tab, errors } = await open('?variant=off-calendar');
  await settled(tab);
  assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 1 });
  const where = { kind: 'condition', key: 'kind', filter: { kind: 'text', op: 'equals', value: 'task' } };
  await tab.evaluate((w) => window.grid.setColumnState({ ...window.grid.getColumnState(), where: w }), where);
  await settled(tab);
  const after = await state(tab);
  assert.equal(after.requests, 1, 'no second request: an adapter that did not declare the tree would answer over every record');
  assert.ok(after.reads > 0, 'the grid read the records and pivoted them itself');
  assert.equal((await totals(tab)).at(-1), 900, 'the local pivot counts the 900 tasks, not all 1,000 records');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().where), where, 'the tree stays in the state: a full load applies it');
  assert.deepEqual(errors, []);
  await tab.close();
});

test('range mode: an undeclared filter tree refuses the pivot rather than showing one that ignores it', { skip }, async () => {
  const { tab } = await open('?range');
  await settled(tab);
  assert.equal((await state(tab)).requests, 1);
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), where: { kind: 'condition', key: 'kind', filter: { kind: 'text', op: 'equals', value: 'task' } } }));
  await settled(tab);
  assert.deepEqual(await state(tab), { status: PARTIAL, hidden: true, refusal: 'partial-data', reads: 0, requests: 1 });
  await tab.close();
});

for (const server of ['absent', 'null']) {
  test(`a full load with ${server === 'null' ? 'a null answer' : 'no loadComputed'}: the grid computes the pivot from the store`, { skip }, async () => {
    const { tab } = await open(`?server=${server}`);
    await settled(tab);
    await tab.waitForFunction(() => window.grid.getRows().rows.length > 0);
    const s = await state(tab);
    assert.deepEqual({ ...s, reads: s.reads > 0 }, { status: null, hidden: false, refusal: null, reads: true, requests: server === 'null' ? 1 : 0 });
    assert.equal((await totals(tab)).at(-1), 1000);
    await tab.close();
  });
}

test('a rejection and a malformed answer show as errors in place of the table, not as a refusal', { skip }, async () => {
  for (const [server, status] of [
    ['reject', 'Pivot did not load: server down'],
    ['bad', "Pivot did not load: the server's pivot result fails check 1 (kind is 'pivot')"],
  ]) {
    const { tab } = await open(`?server=${server}`);
    await settled(tab);
    assert.deepEqual(await state(tab), { status, hidden: true, refusal: null, reads: 0, requests: 1 }, server);
    await tab.close();
  }
});

test('while the server computes, the status says so and the grid is busy', { skip }, async () => {
  const { tab } = await open('?hold');
  await tab.waitForFunction(() => window.server.requests.length === 1);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-busy')), '');
  assert.deepEqual(await state(tab), { status: 'Loading…', hidden: true, refusal: null, reads: 0, requests: 1 });
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 1 });
  await tab.close();
});

test('an edit after the answer marks it stale; a new filter asks again', { skip }, async () => {
  const { tab } = await open('');
  await settled(tab);
  const before = await totals(tab);
  await tab.evaluate(() => window.store.transact((d) => d.update('r0001', (r) => ({ ...r, duration: r.duration + 60 }))));
  await settled(tab);
  assert.deepEqual(await state(tab), { status: STALE, hidden: false, refusal: null, reads: 0, requests: 1 });
  assert.deepEqual(await totals(tab), before, 'the sent values stay, not recomputed');
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { start: { kind: 'date', from: '2026-01-01', to: '2027-12-31' } } }));
  await settled(tab);
  const s = await state(tab);
  assert.deepEqual({ ...s, reads: s.reads > 0 }, { status: null, hidden: false, refusal: null, reads: true, requests: 2 }, 'the server declines the filter, so the store computes it');
  assert.deepEqual(await tab.evaluate(() => window.server.requests[1].query.filters), { start: { kind: 'date', from: '2026-01-01', to: '2027-12-31' } });
  await tab.close();
});

/**
 * Plays the server for its next answer: the page's server computes the pivot and stores it in `window.server.sent`, then
 * answers what that property reads back. `change` is 'reject' to reject, 'null' to answer null, else the answer is the
 * computed pivot with 60 added to its total sum.
 */
const answerNext = (tab, change) =>
  tab.evaluate((change) => {
    const server = window.server;
    Object.defineProperty(server, 'sent', {
      configurable: true,
      set(sent) {
        delete server.sent;
        if (change === 'reject') throw new Error('server down');
        if (change === 'null') return void (server.sent = null);
        server.sent = { ...sent, cells: sent.cells.map((row, r) => row.map((cell, c) => (r || c ? cell : { ...cell, aggregates: { ...cell.aggregates, 0: cell.aggregates['0'] + 60 } }))) };
      },
    });
  }, change);

/** axe's serious and critical violations on the page. */
const axe = async (tab) => {
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  return tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
};

/** The re-request button next to the status, its disabled state, and where focus is. */
const again = (tab) =>
  tab.evaluate(() => {
    const button = document.querySelector('.fs-grid-retry');
    return {
      shown: button !== null && !button.hidden,
      disabled: button?.getAttribute('aria-disabled') ?? null,
      focus: document.activeElement === button ? 'button' : document.activeElement.closest('.fs-grid') ? 'grid' : document.activeElement.tagName,
    };
  });

/** Which side of the grid's container the re-request button starts at. */
const startSide = (tab) =>
  tab.evaluate(() => {
    const b = document.querySelector('.fs-grid-retry').getBoundingClientRect();
    const c = document.querySelector('.fs-grid-retry').parentElement.getBoundingClientRect();
    return b.left + b.width / 2 < c.left + c.width / 2 ? 'left' : 'right';
  });

for (const rtl of [false, true]) {
  test(`${rtl ? 'RTL: ' : ''}pivot retry after a server error sends one request and draws the result`, { skip }, async () => {
    const { tab, errors } = await open(`?hold${rtl ? '&rtl' : ''}`);
    await tab.waitForFunction(() => window.server.requests.length === 1);
    await answerNext(tab, 'reject');
    await tab.evaluate(() => window.server.release());
    await settled(tab);
    assert.deepEqual(await state(tab), { status: 'Pivot did not load: server down', hidden: true, refusal: null, reads: 0, requests: 1 });
    await tab.keyboard.press('Tab');
    assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'Tab reaches the button next to the error');
    assert.equal(await startSide(tab), rtl ? 'right' : 'left', 'the button sits at the inline start');
    assert.deepEqual(await axe(tab), [], 'axe with the error and its button');
    await tab.keyboard.press('Enter');
    await tab.waitForFunction(() => window.server.requests.length === 2);
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-busy')), '', 'busy while asked again');
    assert.deepEqual(await again(tab), { shown: true, disabled: 'true', focus: 'button' }, 'the button keeps focus while the answer is awaited');
    await tab.keyboard.press('Enter');
    await tab.evaluate(() => window.server.release());
    await settled(tab);
    assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 2 });
    const requests = await tab.evaluate(() => window.server.requests);
    assert.deepEqual(requests[1], requests[0], 'the same request again');
    const total = await tab.evaluate(() => window.server.sent.cells[0][0]);
    assert.deepEqual((await totals(tab)).slice(-2), [total.aggregates['0'], total.count]);
    assert.deepEqual(await again(tab), { shown: false, disabled: 'false', focus: 'grid' }, 'focus moves to the grid as the button goes');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

test('pivot retry answered with null keeps focus on the retry button', { skip }, async () => {
  const { tab, errors } = await open('?range&hold');
  await tab.waitForFunction(() => window.server.requests.length === 1);
  await answerNext(tab, 'reject');
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  await tab.keyboard.press('Tab');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'Tab reaches the button next to the error');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => window.server.requests.length === 2);
  await answerNext(tab, 'null');
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  assert.deepEqual(await state(tab), { status: PARTIAL, hidden: true, refusal: 'partial-data', reads: 0, requests: 2 }, 'a null answer on a partial load is the refusal');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'the button keeps focus, as the grid is hidden');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => window.server.requests.length === 3);
  assert.equal((await again(tab)).focus, 'button', 'the key asks again from where it is');
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  assert.deepEqual(errors, []);
  await tab.close();
});

test('a filter whose pivot passes the cell cap keeps the focused retry button and focus in the pivot', { skip }, async () => {
  const { tab, errors } = await open('?days&hold');
  await tab.waitForFunction(() => window.server.requests.length === 1);
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  await tab.evaluate(() => window.store.transact((d) => d.update('r0001', (r) => ({ ...r, duration: r.duration + 60 }))));
  await settled(tab);
  await tab.keyboard.press('Tab');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'Tab reaches the button next to the stale note');
  // About 365,000 day columns: under the request's fixed-cell cap, so the request is sent, but the local pivot of the
  // three kinds and their total over those days passes 1,000,000 cells.
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { start: { kind: 'date', from: '2026-01-01', to: '3025-12-31' } } }));
  await tab.waitForFunction(() => window.server.requests.length === 2);
  assert.deepEqual(await again(tab), { shown: true, disabled: 'true', focus: 'button' }, 'the button keeps focus while the filtered pivot is awaited');
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  const s = await state(tab);
  assert.deepEqual({ ...s, reads: s.reads > 0 }, { status: TOO_LARGE, hidden: true, refusal: 'too-large', reads: true, requests: 2 }, 'the server declines the filter and the local pivot is refused');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'the button keeps focus, as the grid is hidden');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => window.server.requests.length === 3);
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  assert.equal((await state(tab)).refusal, 'too-large');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'asked again, the same refusal keeps the focus');
  assert.deepEqual(errors, []);
  await tab.close();
});

test('pivot refresh after an edit draws the new server values', { skip }, async () => {
  const { tab } = await open('?hold');
  await tab.waitForFunction(() => window.server.requests.length === 1);
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  const before = await totals(tab);
  assert.equal((await again(tab)).shown, false, 'no button over a fresh answer');
  await tab.evaluate(() => window.store.transact((d) => d.update('r0001', (r) => ({ ...r, duration: r.duration + 60 }))));
  await settled(tab);
  assert.deepEqual(await state(tab), { status: STALE, hidden: false, refusal: null, reads: 0, requests: 1 });
  await answerNext(tab, 'edited');
  await tab.keyboard.press('Tab');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'false', focus: 'button' }, 'Tab reaches the button next to the stale note first');
  assert.deepEqual(await axe(tab), [], 'axe with the stale note and its button');
  await tab.keyboard.press('Space');
  await tab.waitForFunction(() => window.server.requests.length === 2);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-busy')), '', 'busy while asked again');
  assert.deepEqual(await again(tab), { shown: true, disabled: 'true', focus: 'button' }, 'the button keeps focus while the answer is awaited');
  await tab.evaluate(() => window.server.release());
  await settled(tab);
  assert.deepEqual(await state(tab), { status: null, hidden: false, refusal: null, reads: 0, requests: 2 });
  const after = await totals(tab);
  assert.deepEqual(after.slice(-2), [before.at(-2) + 60, 1000], 'the total column shows the server total with the edit');
  assert.equal(await tab.evaluate(() => window.server.sent.cells[0][0].aggregates['0']), after.at(-2));
  assert.equal((await again(tab)).focus, 'grid');
  await tab.close();
});

test('a range that moves goes out as its dates, and an operator the server never declared is not sent', { skip }, async () => {
  const { tab } = await open('');
  await settled(tab);
  const filter = (filters) => tab.evaluate((f) => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: f }), filters);
  await filter({ start: { kind: 'relative', unit: 'year', from: -20, to: 20 } });
  await settled(tab);
  const sent = await tab.evaluate(() => window.server.requests.map((r) => r.query?.filters));
  assert.equal(sent.length, 2);
  const year = new Date().getUTCFullYear();
  assert.deepEqual(sent[1], { start: { kind: 'date', from: `${year - 20}-01-01`, to: `${year + 20}-12-31` } });
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().filters.start.kind), 'relative', 'the state keeps the range');
  await filter({ kind: { kind: 'text', op: 'endsWith', value: 'zzz' } });
  await settled(tab);
  const s = await state(tab);
  assert.deepEqual([s.requests, s.refusal, (await totals(tab)).at(-1)], [2, null, 0], 'the grid computes it from the store instead');
  await tab.close();
});
