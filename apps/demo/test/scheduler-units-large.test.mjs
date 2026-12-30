// The units view over 1,000 resources. Its 1,001 columns no longer fit, so they take a fixed
// width, the view scrolls across, and only the columns in the scroll window plus overscan are drawn. The first render
// budget is the page's fs-budget-ms (scheduler-units-large.html, 10,000 events), which check:demo measures. Drags and keys
// run on scheduler.html with the same 1,000 resources and seeded events. Column `c` is resource `p${c - 1}`, 0 is
// Unassigned. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';
import { person } from '../src/sample-names.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const at = (hour) => ANCHOR + hour * HOUR;
/** scheduler/src/view.ts: the hour gutter, the fixed column width, and the overscan on each side. */
const GUTTER_PX = 56;
const UNIT_PX = 120;
const OVERSCAN_PX = 150;
const COLS = 1001;
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${path}`);
  await tab.waitForSelector('.fs-sched-col');
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const SMALL = 'scheduler.html?view=units&events=0&resources=1000';
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const seed = (tab, records) =>
  tab.evaluate((rs) => {
    window.store.transact((d) => rs.forEach((r) => d.add(r)));
    return window.txLog.length;
  }, records);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
const ev = (id, start, end, who) => ({ id, title: `Ev ${id}`, start, end, assignees: who.map((resource) => ({ resource })) });
const usel = (id, start, col) => `.fs-sched-tg .fs-sched-ev[data-row="${col}"][data-key="${id}@${start}"]`;
const scrollTo = async (tab, left) => {
  await tab.evaluate((x) => {
    document.querySelector('.fs-sched-tg').scrollLeft = x;
  }, left);
  await frames(tab);
};

/** The drawn columns in each row, the columns in sight, the grid's scroll and width, and every drawn cell's place. */
const drawn = (tab) =>
  tab.evaluate(([gutter, unit]) => {
    const g = document.querySelector('.fs-sched-tg');
    const days = (sel) => [...g.querySelectorAll(sel)].map((c) => Number(c.dataset.day ?? Number(c.getAttribute('aria-colindex')) - 2));
    const left = Math.abs(g.scrollLeft);
    const pane = g.clientWidth - gutter;
    const box = g.getBoundingClientRect();
    const rtl = getComputedStyle(g).direction === 'rtl';
    return {
      cols: days('.fs-sched-col'),
      heads: days('.fs-sched-dayhead'),
      allDay: days('.fs-sched-allday > [role=gridcell]'),
      sight: [Math.floor(left / unit), Math.ceil((left + pane) / unit) - 1],
      colcount: g.getAttribute('aria-colcount'),
      // Distance of each drawn column's inline start edge from the grid's inline start edge.
      starts: [...g.querySelectorAll('.fs-sched-col')].map((c) => {
        const r = c.getBoundingClientRect();
        return rtl ? box.right - g.clientLeft - r.right : r.left - box.left - g.clientLeft;
      }),
      left,
      names: [...g.querySelectorAll('.fs-sched-dayhead')].map((h) => h.textContent),
    };
  }, [GUTTER_PX, UNIT_PX]);

/** The drawn-column bound: the columns a pane of `pane` px can show, partly cut at both ends, and the overscan on each side. */
const bound = (pane) => Math.ceil(pane / UNIT_PX) + 1 + 2 * Math.ceil(OVERSCAN_PX / UNIT_PX);

function assertWindow(d, msg) {
  const max = bound(1280 - GUTTER_PX);
  assert.ok(d.cols.length <= max, `${msg}: ${d.cols.length} columns drawn, at most ${max}`);
  assert.ok(d.cols.length < COLS / 50, `${msg}: far fewer than the ${COLS} columns`);
  assert.deepEqual(d.heads, d.cols, `${msg}: a header per drawn column`);
  assert.deepEqual(d.allDay, d.cols, `${msg}: an all-day cell per drawn column`);
  for (let c = d.sight[0]; c <= d.sight[1]; c++) assert.ok(d.cols.includes(c), `${msg}: column ${c} in sight is drawn`);
  d.cols.forEach((c, i) => {
    if (i) assert.equal(c, d.cols[i - 1] + 1, `${msg}: drawn columns are contiguous`);
    assert.ok(Math.abs(d.starts[i] - (GUTTER_PX + c * UNIT_PX - d.left)) <= 1, `${msg}: column ${c} stands at its place among all columns`);
  });
  assert.equal(d.colcount, String(COLS + 1), `${msg}: aria-colcount counts every column and the gutter`);
}

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

test('units view with 1,000 resources renders only visible columns plus overscan', { skip }, async () => {
  const tab = await open('scheduler-units-large.html');
  const first = await drawn(tab);
  assertWindow(first, 'first render');
  assert.equal(first.cols[0], 0, 'starts at Unassigned');
  assert.deepEqual(first.names.slice(0, 3), ['Unassigned', 'Hana Seo', 'Ola Berg']);
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-sched-tg .fs-sched-ev').length > 0), 'events are drawn in the drawn columns');
  const places = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-tg [role=row]')].map((row) => [...row.children].filter((c) => !c.hidden).map((c) => Number(c.getAttribute('aria-colindex')))));
  for (const row of places) assert.deepEqual(row, [1, ...first.cols.map((c) => c + 2)], 'each drawn cell has aria-colindex of its column');
  assert.deepEqual(await axe(tab), [], 'axe at the start');

  for (const left of [500 * UNIT_PX + 37, (COLS - 3) * UNIT_PX, 3 * UNIT_PX]) {
    await scrollTo(tab, left);
    const d = await drawn(tab);
    assertWindow(d, `scrolled to ${left}`);
    assert.equal(d.names[d.cols.indexOf(d.sight[0])], d.sight[0] ? person(d.sight[0] - 1) : 'Unassigned', 'header of the first column in sight');
  }
  await scrollTo(tab, 500 * UNIT_PX);
  assert.deepEqual(await axe(tab), [], 'axe in the middle');
  await close(tab);
});

test('units view with 1,000 resources: a drag to a column scrolled into view writes only the assignment, once, and keeps the scroll', { skip }, async () => {
  const tab = await open(SMALL);
  const a = ev('a', at(9), at(10), ['p4']);
  const b = ev('b', at(13), at(14), ['p4']);
  let tx = await seed(tab, [a, b]);
  const target = 14;
  assert.ok(!(await drawn(tab)).cols.includes(target), 'the target column is not drawn before the scroll');
  await scrollTo(tab, 5 * UNIT_PX);
  assert.ok((await drawn(tab)).cols.includes(target), 'scrolling draws it');
  const col = (c) => tab.evaluate((c) => {
    const r = document.querySelector(`.fs-sched-col[data-day="${c}"]`).getBoundingClientRect();
    return r.left + r.width / 2;
  }, c);
  const from = await tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 12), y: r.top + r.height / 2 };
  }, usel('a', a.start, 5));
  const to = { x: await col(target), y: from.y };
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  assert.equal(await tab.evaluate((c) => document.querySelectorAll(`.fs-sched-col[data-day="${c}"] .fs-sched-ghost`).length, target), 1, 'preview in the target column');
  await tab.mouse.up();
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: `p${target - 1}` }] }, 'only the assignment changed');
  assert.equal(Math.round((await drawn(tab)).left), 5 * UNIT_PX, 'the redraw keeps the scroll');
  assert.equal(await tab.evaluate((s) => document.querySelectorAll(s).length, usel('a', a.start, target)), 1, 'drawn in the target column');

  // A drag held while the wheel scrolls a far column into view drops there.
  const far = 40;
  const fromB = await tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 12), y: r.top + r.height / 2 };
  }, usel('b', b.start, 5));
  await tab.mouse.move(fromB.x, fromB.y);
  await tab.mouse.down();
  await tab.mouse.move(fromB.x + 6, fromB.y, { steps: 2 });
  assert.ok(!(await drawn(tab)).cols.includes(far), 'the far column is not drawn when the drag starts');
  // Steps until it is drawn: Firefox scrolls at most about a page per wheel event.
  for (let left = far * UNIT_PX - 5 * UNIT_PX - 600; left > 0; left -= 600) {
    await tab.mouse.wheel(Math.min(left, 600), 0);
    await frames(tab);
  }
  await tab.waitForFunction((c) => document.querySelector(`.fs-sched-col[data-day="${c}"]`), far);
  await frames(tab);
  await tab.mouse.move(await col(far), fromB.y, { steps: 4 });
  await tab.mouse.up();
  assert.equal(await txCount(tab), ++tx, 'one transaction for the wheel-scrolled drag');
  assert.deepEqual(await record(tab, 'b'), { ...b, assignees: [{ resource: `p${far - 1}` }] }, 'b moved to the far column, time kept');
  await close(tab);
});

test('units view with 1,000 resources: keys to an undrawn column draw and focus it; a picked-up event moves there; focus scrolled away returns through the grid', { skip }, async () => {
  const tab = await open(SMALL);
  const a = ev('a', at(9), at(10), ['p0']);
  const c = ev('c', at(9), at(10), ['p59']);
  let tx = await seed(tab, [a, c]);
  const focusedCol = () => tab.evaluate(() => document.activeElement?.closest('.fs-sched-col')?.dataset.day ?? null);

  await tab.focus(usel('a', a.start, 1));
  await tab.keyboard.press('ArrowRight');
  assert.equal(await focusedCol(), '60', 'Right from an event goes to the next event, in a column that was not drawn');
  assert.equal(await tab.evaluate((s) => document.activeElement === document.querySelector(s), usel('c', c.start, 60)), true);
  assertWindow(await drawn(tab), 'after the jump');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await focusedCol(), '1', 'Left comes back');

  await tab.keyboard.press('Enter');
  for (let i = 0; i < 20; i++) await tab.keyboard.press('ArrowRight');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-col[data-day="21"] .fs-sched-ghost').length), 1, 'the preview is drawn in column 21');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p20' }] });
  assert.equal(await focusedCol(), '21', 'focus follows the event to its column');

  await tab.keyboard.press('Escape');
  for (let i = 0; i < 15; i++) await tab.keyboard.press('ArrowRight');
  assert.equal(await focusedCol(), '36', 'the slot steps into columns that were not drawn');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Time slot, Seoyun Han 3, /);
  assertWindow(await drawn(tab), 'after the slot steps');

  await scrollTo(tab, 800 * UNIT_PX);
  assert.equal(await tab.evaluate(() => document.activeElement === document.querySelector('.fs-sched-tg')), true, 'focus in a column scrolled away goes to the grid');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-tg').tabIndex), 0, 'the grid is the Tab stop while the column holding it is not drawn');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focusedCol(), '36', 'a key on the grid goes back to the slot, drawing its column');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-tg').tabIndex), -1, 'and the grid stops being a Tab stop');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('units view with 1,000 resources, right to left: columns run from the right, scroll draws the columns in sight, keys reach an undrawn column', { skip }, async () => {
  const tab = await open('scheduler-rtl.html?view=units&events=0&resources=1000');
  assertWindow(await drawn(tab), 'rtl first render');
  const first = await tab.evaluate(() => {
    const g = document.querySelector('.fs-sched-tg').getBoundingClientRect();
    const c = document.querySelector('.fs-sched-col[data-day="0"]').getBoundingClientRect();
    return { grid: g.right, col: c.right };
  });
  assert.ok(first.col < first.grid && first.col > first.grid - GUTTER_PX - 20, 'Unassigned stands next to the gutter on the right');
  await scrollTo(tab, -300 * UNIT_PX);
  assertWindow(await drawn(tab), 'rtl scrolled');
  await scrollTo(tab, 0);
  const a = ev('a', at(9), at(10), ['p0']);
  await seed(tab, [a]);
  await tab.focus(usel('a', a.start, 1));
  await tab.keyboard.press('Escape');
  for (let i = 0; i < 15; i++) await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.evaluate(() => document.activeElement?.closest('.fs-sched-col')?.dataset.day), '16', 'Left steps forward in rtl into columns that were not drawn');
  assertWindow(await drawn(tab), 'rtl after keys');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('a resize that makes the units columns stop or start fitting redraws the grid once and keeps one Tab stop, the slot in its column', { skip }, async () => {
  // Nine columns of 120 px fit beside the gutter at 1280 px and not at 900 px.
  const tab = await open('scheduler.html?view=units&events=0&resources=8');
  await tab.evaluate(() => {
    window.grids = 0;
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => void (n.classList?.contains('fs-sched-tg') && window.grids++)))).observe(document.querySelector('.fs-sched-tg').parentNode, { childList: true });
  });
  const stops = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-tg [tabindex="0"], .fs-sched-tg[tabindex="0"]')].map((e) => `${e.dataset.nav ?? 'grid'}@${e.closest('.fs-sched-col')?.dataset.day}`));
  assert.deepEqual(await stops(), ['slot@0']);
  for (const [width, wide] of [[900, true], [1280, false], [900, true]]) {
    await tab.setViewportSize({ width, height: 720 });
    await frames(tab);
    await frames(tab);
    assert.equal(await tab.evaluate(() => [window.grids, (window.grids = 0)][0]), 1, `${width} px: one redraw`);
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-tg').hasAttribute('data-wide')), wide, `${width} px: wide`);
    assert.deepEqual(await stops(), ['slot@0'], `${width} px: the slot is the one Tab stop`);
  }
  await close(tab);
});
