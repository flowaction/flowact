// Row and cell class hooks on the grid page (grid.html?classes): `rowClass` marks a row of 900 h or more and every
// group row, and the Region column's `cellClass` marks a North cell. A class colours its cells through
// `--fs-grid-cell-bg` and `--fs-grid-cell-fg`, which a pinned cell reads too, and the selection colour stays over it.
// Slots and cells are recycled, so after a long scroll each row and cell carries a class only while its own record
// still matches. Without `?classes` nothing on the page carries one and the cells keep the backgrounds they had.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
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

async function open(query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid.html${query}`);
  await tab.waitForSelector('[role=gridcell]');
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollTo = async (tab, top) => {
  await tab.evaluate((top) => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop = top === 'end' ? g.scrollHeight : top;
  }, top);
  await frames(tab);
};

/** Helpers every evaluate below reads: the mounted rows with their record, and a colour as the browser computes it. */
const HELPERS = `
  const grid = document.querySelector('.fs-grid');
  const top = grid.querySelectorAll('.fs-grid-head').length;
  const derived = window.grid.getRows().rows;
  const shown = () => [...grid.querySelectorAll('.fs-grid-body > [role=row]')].filter((el) => !el.hidden).map((el) => {
    const row = derived[Number(el.getAttribute('aria-rowindex')) - 1 - top];
    return { el, row, record: row?.kind === 'record' ? window.store.get(row.id) : undefined };
  });
  /** A CSS colour as a computed background colour, so a variable can be compared with what a cell paints. */
  const colour = (value) => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.style.backgroundColor = value;
    const out = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return out;
  };
  const cellsOf = (el) => [...el.querySelectorAll('[role=gridcell]')];
  const marks = (el) => [...el.classList].filter((c) => c.startsWith('demo-')).join(' ');
`;
const read = (tab, body) => tab.evaluate(`(() => {${HELPERS}${body}})()`);

test('a row class colours the pinned and the plain cells alike, and the selection colour stays over it', { skip }, async () => {
  const tab = await open('?classes&select=all');

  const marked = await read(
    tab,
    `
    const { el } = shown().find((r) => r.el.classList.contains('demo-row-high'));
    const cells = cellsOf(el);
    const pinned = cells.find((c) => c.dataset.pin === 'start' && c.getAttribute('aria-colindex') !== '1');
    const plain = cells.find((c) => !c.dataset.pin);
    return {
      want: colour(getComputedStyle(el).getPropertyValue('--fs-grid-cell-bg')),
      wantFg: colour(getComputedStyle(el).getPropertyValue('--fs-grid-cell-fg')),
      pinned: getComputedStyle(pinned).backgroundColor,
      plain: getComputedStyle(plain).backgroundColor,
      fg: colour(getComputedStyle(plain).color),
      at: el.getAttribute('aria-rowindex'),
    };`,
  );
  assert.equal(marked.pinned, marked.want, 'the pinned cell takes the class colour, which its own background would hide');
  assert.equal(marked.plain, marked.want, 'the plain cell takes it too');
  assert.equal(marked.fg, marked.wantFg);

  // That row and one without the class, both selected: a class cannot hide a selection.
  const at = await read(
    tab,
    `
    const vis = shown().filter((r) => r.record);
    const high = vis.find((r) => r.el.classList.contains('demo-row-high'));
    const low = vis.find((r) => !r.el.classList.contains('demo-row-high'));
    window.grid.setSelection({ rows: [high.row.id, low.row.id], anchor: null, ranges: [] });
    return [high, low].map((r) => r.el.getAttribute('aria-rowindex'));`,
  );
  await frames(tab);
  const selected = await read(
    tab,
    `
    return ${JSON.stringify(at)}.map((at) => {
      const el = grid.querySelector('.fs-grid-body [aria-rowindex="' + at + '"]');
      return { selected: el.getAttribute('aria-selected'), marks: marks(el), bg: getComputedStyle(cellsOf(el)[1]).backgroundColor };
    });`,
  );
  assert.deepEqual(selected.map((r) => r.selected), ['true', 'true']);
  assert.deepEqual(selected.map((r) => r.marks), ['demo-row-high', '']);
  assert.equal(selected[0].bg, selected[1].bg, 'the selection colour wins over the class colour');
  assert.notEqual(selected[0].bg, marked.want);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a group row gets the hook with no record, and a cell class colours the cell it names', { skip }, async () => {
  const tab = await open('?classes');

  const group = await read(
    tab,
    `
    const { el } = shown().find((r) => r.row?.kind === 'group');
    return { classes: [...el.classList], bg: getComputedStyle(el.querySelector('[role=gridcell]')).backgroundColor, want: colour(getComputedStyle(el).getPropertyValue('--fs-grid-cell-bg')) };`,
  );
  assert.deepEqual(group.classes, ['fs-grid-row', 'demo-row-group'], 'the group row keeps the grid class and takes the hook class');
  assert.equal(group.bg, group.want, 'the group cell takes the class colour over its own');

  const regions = () =>
    read(
      tab,
      `
    const out = { north: 0, other: 0, wrong: 0, bg: null, plain: null };
    for (const { el, record } of shown()) {
      const cell = cellsOf(el).find((c) => c.getAttribute('aria-colindex') === '3');
      if (!cell || !record) continue;
      const north = cell.classList.contains('demo-cell-north');
      if (north !== (record.region === 'North')) out.wrong++;
      else if (north) {
        out.north++;
        out.bg ??= [getComputedStyle(cell).backgroundColor, colour(getComputedStyle(cell).getPropertyValue('--fs-grid-cell-bg'))];
      } else {
        out.other++;
        out.plain ??= getComputedStyle(cell).backgroundColor;
      }
    }
    return out;`,
    );

  // The region groups are in alphabetical order, so North is further down the grid than the first screen.
  const first = await regions();
  assert.equal(first.wrong, 0, 'every Region cell is marked by its own value');
  assert.ok(first.other > 0, `Region cells on the first screen: ${JSON.stringify(first)}`);
  assert.equal(first.plain, 'rgba(0, 0, 0, 0)', 'a cell the hook passes over keeps its own background');

  await tab.evaluate(() => {
    const rows = window.grid.getRows().rows;
    const at = rows.findIndex((r) => r?.kind === 'record' && window.store.get(r.id).region === 'North');
    document.querySelector('.fs-grid').scrollTop = at * 32;
  });
  await frames(tab);
  const cells = await regions();
  assert.equal(cells.wrong, 0);
  assert.ok(cells.north > 0, `North cells after scrolling to the first one: ${JSON.stringify(cells)}`);
  assert.equal(cells.bg[0], cells.bg[1], 'a North cell paints its class colour');
  assert.notEqual(cells.bg[0], first.plain);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('recycled rows and cells carry a class only while their own record matches', { skip }, async () => {
  const tab = await open('?classes');

  /** Every mounted row and Region cell against its own record. */
  const audit = () =>
    read(
      tab,
      `
      const bad = [];
      let rows = 0;
      for (const { el, row, record } of shown()) {
        if (!row) continue;
        rows++;
        const want = row.kind === 'group' ? 'demo-row-group' : (record.metrics[0] ?? 0) >= 900 ? 'demo-row-high' : '';
        if (marks(el) !== want) bad.push({ at: el.getAttribute('aria-rowindex'), want, has: marks(el) });
        const cell = cellsOf(el).find((c) => c.getAttribute('aria-colindex') === '3');
        if (record && cell && cell.classList.contains('demo-cell-north') !== (record.region === 'North')) bad.push({ at: el.getAttribute('aria-rowindex'), region: record.region, has: marks(cell) });
      }
      return { bad, rows };`,
    );

  for (const top of [0, 400, 20_000, 'end', 1000, 0]) {
    await scrollTo(tab, top);
    const seen = await audit();
    assert.deepEqual(seen.bad, [], `at ${top}`);
    assert.ok(seen.rows > 10, `rows on screen at ${top}: ${seen.rows}`);
  }

  // The setter replaces the hook, and dropping it drops its classes.
  await tab.evaluate(() => window.grid.setRowClass((row) => (row.kind === 'record' ? 'demo-row-group' : undefined)));
  await frames(tab);
  const swapped = await read(tab, `return shown().filter((r) => r.row).map((r) => [r.row.kind, marks(r.el)]);`);
  assert.ok(swapped.length > 10);
  assert.deepEqual(
    new Set(swapped.map((r) => r.join(' '))),
    new Set(['record demo-row-group', 'group ']),
    'only the record rows carry the new class',
  );

  await tab.evaluate(() => window.grid.setRowClass(undefined));
  await frames(tab);
  assert.equal(await tab.locator('.fs-grid-body [class*=demo-row]').count(), 0, 'no row keeps a class once the hook is gone');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('without the hooks no row or cell carries a class and the cells keep their own background', { skip }, async () => {
  const tab = await open('');

  const plain = await read(
    tab,
    `
    const { el } = shown().find((r) => r.row?.kind === 'record');
    const cells = cellsOf(el);
    return {
      classes: [...new Set(shown().flatMap((r) => [...r.el.classList]))],
      demo: document.querySelectorAll('[class*=demo-row],[class*=demo-cell]').length,
      pinned: getComputedStyle(cells.find((c) => c.dataset.pin === 'start')).backgroundColor,
      page: colour(getComputedStyle(grid).backgroundColor),
    };`,
  );
  assert.deepEqual(plain.classes, ['fs-grid-row']);
  assert.equal(plain.demo, 0);
  assert.equal(plain.pinned, plain.page, 'a pinned cell still paints the grid background');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
