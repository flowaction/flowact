// The category heatmap on chart-cell-heatmap.html: hours per team and weekday on two band axes. Every cell must sit at
// its day's and team's band middles and fill the legend step of its value, or the no-value cell without one; the open
// matrix table must hold the values written in the cells; arrow keys must move the cursor by cell in two dimensions and
// stop at the edges; `?dir=rtl` must mirror the cells and the arrow keys; under the default preset, light and dark, each
// value written in a cell must keep 4.5:1 against the cell's color; axe must find no serious or critical
// violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const TEAMS = ['Design', 'Build', 'Test', 'Ops'];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-cell-heatmap.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The drawn cells with their computed paint and the text inside each, the legend steps, the band middles, and the rows. */
const readCells = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const layout = window.plot.layout();
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent, x: Number(t.getAttribute('x')), y: Number(t.getAttribute('y')) }));
    const cells = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].map((r) => {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      const css = getComputedStyle(r);
      const inside = texts.find((t) => t.x > x && t.x < x + w && t.y > y && t.y < y + h);
      return { x, y, w, h, fill: css.fill, stroke: css.stroke, text: inside?.text ?? null };
    });
    const legend = [...document.querySelectorAll('.fs-chart-legend li')].map((li) => {
      const swatch = li.querySelector('.fs-chart-swatch');
      return { text: li.textContent, fill: getComputedStyle(swatch).backgroundColor, empty: swatch.classList.contains('fs-chart-empty') };
    });
    return {
      cells,
      legend,
      width: Number(svg.getAttribute('width')),
      xs: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => layout.x()(d)),
      ys: ['Design', 'Build', 'Test', 'Ops'].map((t) => layout.y()(t)),
      rows: window.hours,
      rtl: layout.rtl,
    };
  });

/** Row `r`, column `c` value of the page's rows, null for none. */
const valueAt = (rows, r, c) => rows.find((row) => row.team === TEAMS[r] && row.day === DAYS[c])?.hours ?? null;

/** Asserts each cell at its band middles, mirrored when `rtl`, filled with the legend step of its value. */
function assertCells({ cells, legend, width, xs, ys, rows, rtl }) {
  assert.equal(cells.length, 20, '5 days x 4 teams');
  const steps = legend.filter((l) => !l.empty).map((l) => ({ ...l, range: l.text.split(' to ').map(Number) }));
  const empty = legend.find((l) => l.empty);
  assert.equal(steps.length, 4, 'four color steps');
  assert.equal(empty?.text, 'No value');
  cells.forEach((cell, i) => {
    const [r, c] = [Math.floor(i / 5), i % 5];
    const at = `${TEAMS[r]} ${DAYS[c]}`;
    const left = rtl ? width - cell.x - cell.w : cell.x;
    assert.ok(Math.abs(left + cell.w / 2 - xs[c]) <= 0.02, `${at}: x middle ${left + cell.w / 2} at ${xs[c]}`);
    assert.ok(Math.abs(cell.y + cell.h / 2 - ys[r]) <= 0.02, `${at}: y middle at ${ys[r]}`);
    const v = valueAt(rows, r, c);
    if (v === null) {
      assert.deepEqual([cell.fill, cell.stroke, cell.text], ['rgb(255, 255, 255)', 'rgb(148, 163, 184)', null], `${at}: the no-value cell`);
      return;
    }
    const step = steps.find(({ range: [lo, hi] }, k) => v >= lo && (v < hi || (k === steps.length - 1 && v <= hi)));
    assert.equal(cell.fill, step.fill, `${at}: ${v} fills the step ${step.text}`);
    assert.equal(Number(cell.text), v, `${at}: writes its value`);
  });
}

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const c = document.querySelector('.fs-plot .fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: c && ['x', 'y', 'width', 'height'].map((a) => Number(c.getAttribute(a))) };
  });
};

test('each cell fills the color map value of its number', { skip }, async () => {
  const tab = await open();
  assertCells(await readCells(tab));
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Hours logged per weekday. Hours: 20 cells, 18 with values, lowest 3, highest 38');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** WCAG 2 contrast of two computed `rgb()` colors. */
function contrast(a, b) {
  const luminance = (c) => {
    const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const [name, query] of [['light', '?theme=default'], ['dark', '?theme=default&mode=dark']])
  test(`default ${name}: each cell's value keeps 4.5:1 against the cell, the darkest and lightest cells included`, { skip }, async () => {
    const tab = await open(query);
    const labelled = await tab.evaluate(() => {
      const svg = document.querySelector('.fs-plot svg');
      const rects = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')];
      return [...svg.querySelectorAll('text')].flatMap((t) => {
        const [x, y] = [Number(t.getAttribute('x')), Number(t.getAttribute('y'))];
        const cell = rects.find((r) => x > Number(r.getAttribute('x')) && x < Number(r.getAttribute('x')) + Number(r.getAttribute('width')) && y > Number(r.getAttribute('y')) && y < Number(r.getAttribute('y')) + Number(r.getAttribute('height')));
        return cell ? [{ text: t.textContent, ink: getComputedStyle(t).fill, fill: getComputedStyle(cell).fill }] : [];
      });
    });
    assert.equal(labelled.length, 18, 'a value in each of the 18 cells that have one');
    assert.ok(new Set(labelled.map((l) => l.fill)).size >= 3, 'the cells take several steps');
    for (const l of labelled) assert.ok(contrast(l.ink, l.fill) >= 4.5, `${l.text}: ${l.ink} on ${l.fill} is ${contrast(l.ink, l.fill).toFixed(2)}:1`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a missing value draws the no-value cell and reads as empty in the table', { skip }, async () => {
  const tab = await open();
  const { cells } = await readCells(tab);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const table = await tab.evaluate(() => {
    const t = document.querySelectorAll('.fs-chart-table table');
    const one = t[0];
    return { count: t.length, caption: one.caption.textContent, head: [...one.tHead.rows[0].cells].map((c) => c.textContent), body: [...one.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
  assert.equal(table.count, 1, 'one matrix table');
  assert.equal(table.caption, 'Hours');
  assert.deepEqual(table.head, ['Team', ...DAYS]);
  assert.deepEqual(
    table.body,
    TEAMS.map((team, r) => [team, ...DAYS.map((_, c) => cells[r * 5 + c].text ?? 'No value')]),
    'the table rows are the values drawn in the cells',
  );
  assert.equal(table.body[3][3], 'No value', 'Ops Wednesday: null');
  assert.equal(table.body[2][5], 'No value', 'Test Friday: no row');
  await tab.close();
});

test('arrow keys move the cursor by cell through days and teams and stop at the edges', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { cells } = await readCells(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Design, Mon, Hours: 6', query);
    assert.deepEqual(first.cursor, [cells[0].x, cells[0].y, cells[0].w, cells[0].h], `${query}: the cursor outlines the first cell`);
    assert.equal((await key(tab, forward)).live, 'Design, Tue, Hours: 7', query);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Design, Tue, Hours: 7', `${query}: the top row stays`);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Build, Tue, Hours: 34', query);
    assert.equal((await key(tab, 'End')).live, 'Ops, Fri, Hours: 18', query);
    assert.equal((await key(tab, forward)).live, 'Ops, Fri, Hours: 18', `${query}: the last column stays`);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Ops, Fri, Hours: 18', `${query}: the bottom row stays`);
    assert.equal((await key(tab, back)).live, 'Ops, Thu, Hours: 3', query);
    const empty = await key(tab, back);
    assert.equal(empty.live, 'Ops, Wed, Hours: No value', query);
    assert.deepEqual(empty.cursor, [cells[17].x, cells[17].y, cells[17].w, cells[17].h], `${query}: the cursor outlines the no-value cell`);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Test, Wed, Hours: 12', query);
    assert.equal((await key(tab, 'Home')).live, 'Design, Mon, Hours: 6', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('a second row for a cell throws and keeps the plot', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const count = () => document.querySelectorAll('.fs-plot rect:not(.fs-chart-cursor)').length;
    let error;
    try {
      window.plot.setDataset([...window.hours, { team: 'Ops', day: 'Mon', hours: 1 }]);
    } catch (e) {
      error = e.message;
    }
    return { error, kept: count() };
  });
  assert.deepEqual(state, { error: 'heatmap heatmap-1 has two rows for cell Mon, Ops', kept: 20 });
  await tab.close();
});

test('rtl mirrors every cell', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const r = await readCells(tab);
    await tab.close();
    return r;
  };
  const l = await read('');
  const r = await read('?dir=rtl');
  assert.equal(r.rtl, true);
  assertCells(r);
  r.cells.forEach((c, i) => {
    const m = l.cells[i];
    assert.ok(Math.abs(c.x - (l.width - m.x - m.w)) <= 0.011 && c.w === m.w && c.y === m.y && c.fill === m.fill && c.text === m.text, `cell ${i}: ${c.x} mirrors ${m.x}`);
  });
});

test('rtl keeps each English legend step in reading order, first number on the left', { skip }, async () => {
  const tab = await open('?dir=rtl');
  const steps = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-chart-legend li')].flatMap((li) => {
      const node = document.createTreeWalker(li, NodeFilter.SHOW_TEXT).nextNode();
      const words = node.data.split(' ');
      if (words.length < 3) return [];
      const left = (start, end) => {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        return range.getBoundingClientRect().left;
      };
      return [{ text: node.data, first: left(0, words[0].length), last: left(node.data.length - words.at(-1).length, node.data.length) }];
    }),
  );
  assert.ok(steps.length > 0, 'the legend has range steps');
  for (const s of steps) assert.ok(s.first < s.last, `"${s.text}" reads left to right: ${s.first} < ${s.last}`);
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
