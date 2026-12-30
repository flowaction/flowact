// Plot accessibility across kinds. On chart-plot-a11y.html: ArrowUp and ArrowDown cross series at the same
// category, or at the nearest x on a scatter; PageUp and PageDown step a tenth of a series; Ctrl+Home and Ctrl+End go
// to the plot's ends; after a pie or funnel point is hidden, the keyboard, the highlight, and the tooltip name it by
// the index `hidden` uses; the cursor stays on its treemap node and heatmap cell when new rows reorder them. On every
// kind page: the image has a summary name with a part per series, and the open table holds the values of every point
// the keyboard reaches on the drawing. On every `chart-<kind>.html` and `chart-plot-*.html` page axe finds no serious or
// critical violation with the tables open. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const KIND_PAGES = ['bar', 'line', 'pie', 'scatter', 'radar', 'radial', 'gauge', 'funnel', 'sankey', 'treemap', 'candlestick', 'cell-heatmap'].map((k) => `chart-${k}`);
const PLOT_PAGES = readdirSync(new URL('..', import.meta.url))
  .filter((f) => /^chart-plot(-.+)?\.html$/.test(f))
  .map((f) => f.slice(0, -'.html'.length))
  .sort();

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

async function open(page, query = '', more = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...more });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}.html${query}`);
  await tab.waitForFunction(() => document.querySelector('.fs-plot svg') && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 60_000 });
  tab.errors = errors;
  return tab;
}

/** Presses each key on the svg of section `id` and returns what the live region says after each. */
const keys = (tab, id, list) =>
  tab.evaluate(
    ([id, list]) => {
      const svg = document.querySelector(`#${id} .fs-plot svg`);
      const live = document.querySelector(`#${id} .fs-chart-live`);
      svg.focus();
      return list.map((k) => {
        const [ctrl, key] = k.startsWith('Ctrl+') ? [true, k.slice(5)] : [false, k];
        svg.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: ctrl, bubbles: true, cancelable: true }));
        return live.textContent.replaceAll('\u200B', '');
      });
    },
    [id, list],
  );

test('ArrowDown moves to the next series at the same category', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open('chart-plot-a11y', query);
    // Arrows follow the visible direction: the next day is to the left in a right-to-left plot.
    const next = query ? 'ArrowLeft' : 'ArrowRight';
    const said = await keys(tab, 'bars', [next, 'End', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', next, next, next, 'ArrowDown', 'ArrowDown']);
    const days = await tab.evaluate(() => window.days);
    const at = (d, team) => `${days[d].day}, ${team}: ${days[d][team.toLowerCase()]}`;
    assert.deepEqual(
      said,
      [at(0, 'Design'), at(29, 'Design'), at(29, 'Build'), at(29, 'Test'), at(29, 'Build'), at(0, 'Build'), at(1, 'Build'), at(2, 'Build'), at(3, 'Build'), at(2, 'Test'), at(2, 'Test')],
      `${query}: Day 30 in each team; Test has no Day 4, so ArrowDown from Day 4 lands on its nearest day, Day 3; the last series stays`,
    );
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('PageDown and PageUp step a tenth of the series, and Ctrl+Home and Ctrl+End go to the plot\'s ends', { skip }, async () => {
  const tab = await open('chart-plot-a11y');
  const said = await keys(tab, 'bars', ['Ctrl+End', 'PageUp', 'PageUp', 'Ctrl+Home', 'PageDown', 'PageDown', 'End', 'PageDown']);
  const days = await tab.evaluate(() => window.days);
  const at = (d, team) => `${days[d].day}, ${team}: ${days[d][team.toLowerCase()]}`;
  // Test has 23 days with a value (a step of 2); Design has 30 (a step of 3).
  const test = days.flatMap((d, i) => (d.test === null ? [] : [i]));
  assert.deepEqual(said, [at(test.at(-1), 'Test'), at(test.at(-3), 'Test'), at(test.at(-5), 'Test'), at(0, 'Design'), at(3, 'Design'), at(6, 'Design'), at(29, 'Design'), at(29, 'Design')]);
  const cursor = await tab.evaluate(() => document.querySelectorAll('#bars .fs-chart-cursor').length);
  assert.equal(cursor, 1, 'the cursor ring is drawn');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('ArrowDown on a scatter moves to the next series\' point nearest in x', { skip }, async () => {
  const tab = await open('chart-plot-a11y');
  const said = await keys(tab, 'scatter', ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp']);
  assert.match(said[1], /^Early: Estimated 9,/, 'the second early point, at x 9');
  assert.match(said[2], /^Late: Estimated 10,/, 'x 10 is nearest 9, not the second late point (x 4)');
  assert.match(said[3], /^Late: Estimated 30,/);
  assert.match(said[4], /^Early: Estimated 21,/, 'x 21 is nearest 30');
  await tab.close();
});

test('after a pie or funnel point is hidden, keyboard, highlight, and tooltip name each point by its hidden index', { skip }, async () => {
  for (const kind of ['pie', 'funnel']) {
    const tab = await open('chart-plot-a11y');
    await tab.evaluate((k) => window.plots[k].setHidden([{ series: 'people', index: 1 }]), kind);
    const said = await keys(tab, kind, ['Ctrl+Home', 'ArrowRight']);
    assert.match(said[1], /^Trial, People: 260/, `${kind}: after Visit comes Trial, Sign up is hidden`);
    const changes = await tab.evaluate((k) => window.changes.filter((c) => c[0] === k).slice(-2), kind);
    assert.deepEqual(
      changes.map((c) => [c[1], c[2]]),
      [
        ['highlight', { series: 'people', index: 2 }],
        ['tooltip', { series: 'people', index: 2 }],
      ],
      `${kind}: Trial is item 2, as in the rows and in hidden`,
    );
    const tip = await tab.evaluate((k) => document.querySelector(`#${k} .fs-chart-tooltip`).textContent, kind);
    assert.match(tip, /Trial/, `${kind}: the tooltip shows Trial`);
    const lit = await tab.evaluate((k) => {
      const plot = window.plots[k];
      document.querySelector(`#${k} .fs-plot svg`).blur();
      plot.setTooltipItem({ series: 'people', index: 3 });
      const tip = document.querySelector(`#${k} .fs-chart-tooltip`);
      const shown = tip.hidden ? null : tip.textContent;
      plot.setTooltipItem({ series: 'people', index: 1 });
      return [shown, tip.hidden];
    }, kind);
    assert.match(lit[0], /Buy/, `${kind}: setTooltipItem index 3 names Buy`);
    assert.equal(lit[1], true, `${kind}: the hidden point shows no tooltip`);
    assert.deepEqual(tab.errors, [], kind);
    await tab.close();
  }
});

/** The texts the page drew inside the keyboard cursor's box in section `id`. */
const underCursor = (tab, id) =>
  tab.evaluate((id) => {
    const ring = document.querySelector(`#${id} rect.fs-chart-cursor`).getBBox();
    return [...document.querySelectorAll(`#${id} .fs-plot svg text`)].flatMap((t) => {
      const b = t.getBBox();
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      return x > ring.x && x < ring.x + ring.width && y > ring.y && y < ring.y + ring.height ? [t.textContent] : [];
    });
  }, id);

test('the cursor stays on its treemap node and heatmap cell when new rows reorder them', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open('chart-plot-a11y', query);
    // Build, then Test, then its first child: Unit (18) before E2E (12).
    assert.match((await keys(tab, 'treemap', ['ArrowRight', 'ArrowRight', 'ArrowDown'])).at(-1), /^Test \/ Unit, Hours: 18/, query);
    await tab.evaluate(() => window.plots.treemap.setDataset(window.reordered.treemap));
    assert.match((await keys(tab, 'treemap', ['ArrowDown'])).at(-1), /^Test \/ Unit, Hours: 18/, `${query}: E2E (25) now comes first, and the cursor is still on Unit`);
    assert.deepEqual(await underCursor(tab, 'treemap'), ['Unit'], `${query}: the ring is around Unit`);

    const before = (await keys(tab, 'heatmap', ['ArrowRight', 'ArrowRight'])).at(-1);
    const value = await underCursor(tab, 'heatmap');
    await tab.evaluate(() => window.plots.heatmap.setDataset(window.reordered.heatmap));
    assert.deepEqual(await underCursor(tab, 'heatmap'), value, `${query}: the reversed rows reverse both axes, and the ring is on the same cell`);
    const again = (await keys(tab, 'heatmap', ['Home', 'End'])).length;
    assert.equal(again, 2);
    assert.match(before, /, Load: \d+$/);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('every kind page has a summary name', { skip }, async () => {
  for (const page of KIND_PAGES) {
    const tab = await open(page);
    const names = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot svg')].map((s) => s.getAttribute('aria-label')));
    assert.ok(names.length > 0, page);
    for (const name of names) assert.match(name, /\. [^:.]+: (?!no values)\S/, `${page}: "${name}" is the plot's name, then a series and what it draws`);
    await tab.close();
  }
  const tab = await open('chart-plot-rtl');
  const kinds = await tab.evaluate(() => Object.keys(window.plots).map((k) => [k, document.querySelector(`section[data-kind="${k}"] .fs-plot svg`).getAttribute('aria-label')]));
  assert.equal(kinds.length, 14, 'every kind');
  for (const [kind, name] of kinds) {
    assert.match(name, new RegExp(`^${kind}\\. Plan: \\S`), `${kind}: "${name}" has a part for its first series`);
    if (!['gauge', 'sankey', 'treemap', 'pie', 'radar', 'heatmap', 'scatter'].includes(kind)) assert.match(name, /\d+ \w+, first /, `${kind}: count, then first and last, as every series over categories says`);
  }
  await tab.close();
});

/**
 * Walks every point of the first plot on the page with keys and returns what each announces and whether the cursor
 * ring is drawn there: a series at a time from Ctrl+Home, ArrowRight to its End and ArrowDown to the next, or for a
 * treemap the tree in preorder, or for a heatmap its grid a row at a time.
 */
const walk = (tab, how) =>
  tab.evaluate((how) => {
    const plot = document.querySelector('.fs-plot');
    const svg = plot.querySelector('svg');
    const live = plot.querySelector('.fs-chart-live');
    const seen = new Map();
    /** Where the cursor is: what it says and the ring's box, as two points can say the same. */
    const press = (key, ctrl = false) => {
      svg.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: ctrl, bubbles: true, cancelable: true }));
      const said = live.textContent.replaceAll('\u200B', '');
      // A ring of no size is still placed: a treemap leaf of value 0 takes no area.
      const box = svg.querySelector('.fs-chart-cursor')?.getBBox();
      const at = `${said} ${box ? [box.x, box.y, box.width, box.height].map(Math.round).join(' ') : ''}`;
      if (!seen.has(at)) seen.set(at, [said, Boolean(box)]);
      return at;
    };
    let here = '';
    const moved = (key) => here !== (here = press(key));
    svg.focus();
    here = press('Home', true);
    if (how === 'tree') {
      for (;;) {
        if (moved('ArrowDown')) continue;
        let next = false;
        while (!(next = moved('ArrowRight')) && moved('ArrowUp'));
        if (!next) break;
      }
    } else if (how === 'grid') {
      const row = () => {
        while (moved('ArrowLeft'));
        while (moved('ArrowRight'));
      };
      row();
      const up = moved('ArrowUp') ? 'ArrowUp' : 'ArrowDown';
      if (up === 'ArrowDown' && !moved('ArrowDown')) return [...seen.values()];
      do row();
      while (moved(up));
    } else {
      // Two points can be alike (a scatter's equal rows), so a series ends at the point End goes to.
      do {
        const last = press('End');
        for (here = press('Home'); here !== last; ) here = press('ArrowRight');
      } while (moved('ArrowDown'));
    }
    return [...seen.values()];
  }, how);

/** The page's open tables: each body row's head and cell texts. */
const tableRows = (tab) =>
  tab.evaluate(async () => {
    const details = document.querySelector('.fs-plot').parentElement.querySelector('details');
    details.open = true;
    // The table fills on the toggle event, which Firefox can fire a frame or more later.
    for (let n = 0; n < 60 && !details.querySelector('tbody tr'); n++) await new Promise((r) => requestAnimationFrame(() => r()));
    return [...details.querySelectorAll('tbody tr')].map((tr) => ({ head: tr.querySelector('th')?.textContent ?? '', cells: [...tr.querySelectorAll('td')].map((td) => td.textContent) }));
  });

test('every kind page opens a table equal to its drawn values', { skip }, async () => {
  for (const page of KIND_PAGES) {
    const tab = await open(page);
    const rows = await tableRows(tab);
    const points = await walk(tab, page === 'chart-treemap' ? 'tree' : page === 'chart-cell-heatmap' ? 'grid' : 'line');
    const noValue = 'No value';
    assert.ok(rows.length > 0 && points.length > 0, page);
    // A gauge's one point is its whole table, a row per measure, headed by the measure's name.
    const headed = (r, said) => points.length === 1 || said.includes(r.head);
    for (const [said, ringed] of points) {
      assert.ok(ringed, `${page}: the cursor ring is drawn at "${said}"`);
      assert.ok(
        rows.some((r) => headed(r, said) && r.cells.some((c) => said.includes(c))),
        `${page}: "${said}" is a table row: its head and a value`,
      );
    }
    for (const r of rows)
      for (const c of r.cells)
        if (c !== noValue) assert.ok(points.some(([said]) => headed(r, said) && said.includes(c)), `${page}: the table's ${r.head} ${c} is a point the keyboard reaches`);
    assert.deepEqual(tab.errors, [], page);
    await tab.close();
  }
});

test('axe finds no serious or critical violation on every kind page and plot page, tables open', { skip, timeout: 900_000 }, async () => {
  for (const page of [...KIND_PAGES, ...PLOT_PAGES]) {
    // chart-plot-csp.html sets a policy that would block the axe script tag.
    const tab = await open(page, '', { bypassCSP: true });
    await tab.evaluate(async () => {
      for (const d of document.querySelectorAll('details')) d.open = true;
      await new Promise((r) => requestAnimationFrame(() => r()));
    });
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], page);
    assert.deepEqual(tab.errors, [], page);
    await tab.close();
  }
});
