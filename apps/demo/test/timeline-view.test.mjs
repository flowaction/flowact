// Timeline view (timeline-view.html): March 2026 tasks in lanes from a resource, a plain field, or a parent field,
// under a band row of period groups. timeline-view-large.html is the same page with 10,000 tasks in 500 lanes, and
// timeline-view-rtl.html the same page in a dir="rtl" host.
// Expected boxes come from the pure layout (packages/timeline-view/src/layout.ts) over the page's records, at the px
// per minute the month preset gives the page's pane width. Builds the demo first. Needs Chrome (CHROME_PATH or the
// macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { bandItems, itemTimes, LANE_SIZE, laneItems, MIN_ITEM_PX, placeLanes, stackRows } from '../../../packages/timeline-view/src/layout.ts';
import { presetRange, presetZoom } from '../../../packages/timeline-view/src/range.ts';
import { LINK_SEP_PX, LINK_STUB_PX, timeScale, xOf } from '../../../packages/timeline/src/index.ts';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { calendar } from '../src/gantt-scenario.ts';
import { createPeople, fields, lanesOf, periodsOf } from '../src/timeline-view-scenario.ts';
import { person } from '../src/sample-names.ts';

const skip = browserSkip();
const NAME_PX = 160;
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

/** Opens `page` with `search` in a new tab of `context`, or of the browser at `viewport`. */
async function open(search = '', viewport = { width: 1280, height: 720 }, page = 'timeline-view.html', context = undefined) {
  const tab = await (context ? context.newPage() : browser.newPage({ viewport }));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-lane'));
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

/** A button after the view, so a Tab out of it lands somewhere: Firefox keeps focus on the page's last control. */
const tabStopAfter = (tab) => tab.evaluate(() => document.body.append(Object.assign(document.createElement('button'), { textContent: 'After' })));
const seed = (tab, records) => tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);
const task = (id, start, end, who, more) => ({ id, title: `Task ${id}`, start, end, ...(who && { who: who.map((resource) => ({ resource })) }), ...more });

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Every lane row: name, height, and the drawn items and "+K" buttons against the lane cell. */
const drawn = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-row')].map((row) => {
      const cell = row.querySelector('.fs-tl-lane');
      const r = cell.getBoundingClientRect();
      const box = (e) => {
        const b = e.getBoundingClientRect();
        return { left: b.left - r.left, top: b.top - r.top, width: b.width };
      };
      return {
        name: row.querySelector('[role=rowheader]').textContent,
        lane: Number(cell.dataset.lane),
        height: r.height,
        items: [...cell.querySelectorAll('.fs-tl-item')].map((e) => ({ key: e.dataset.key, shape: e.dataset.shape, label: e.getAttribute('aria-label'), ...box(e) })),
        more: [...cell.querySelectorAll('.fs-tl-more')].map((e) => ({ text: e.textContent, label: e.getAttribute('aria-label'), ...box(e) })),
      };
    }),
  );

/** The time x and lane axis px in view: the grid's scroll window past the lane names and the rows above the lanes. */
const inView = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    const top = g.getBoundingClientRect().top + g.clientTop - document.querySelector('.fs-tl-lanes').getBoundingClientRect().top;
    return { left: g.scrollLeft, right: g.scrollLeft + g.clientWidth - 160, top, bottom: top + g.clientHeight };
  });

/**
 * The drawn rows against `layout`: each drawn box where the layout puts it, and every item the layout has in the time
 * x range `view` drawn, whatever else is drawn around it.
 */
function assertDrawn(rows, layout, view, what) {
  for (const row of rows) {
    const want = layout[row.lane];
    near(row.height, want.height, `${what} ${row.name} height`);
    const at = new Map(want.items.map((p) => [String(p.item.id), p]));
    for (const e of row.items) {
      const p = at.get(e.key);
      assert.ok(p, `${what} ${row.name} ${e.key} is in the layout`);
      near(e.left, p.x, `${what} ${row.name} ${e.key} left`);
      near(e.top, p.top, `${what} ${row.name} ${e.key} top`);
      near(e.width, p.width, `${what} ${row.name} ${e.key} width`);
    }
    const shown = new Set(row.items.map((e) => e.key));
    for (const p of want.items) if (p.x < view.right && p.x + p.width > view.left) assert.ok(shown.has(String(p.item.id)), `${what} ${row.name} ${p.item.id} in view is drawn`);
  }
}

/**
 * The layout of the page's records for lanes `kind` over `people` persons, as the view computes it. With `hide`, on the
 * scale that draws the demo calendar's cells with no working minute zero wide (`?hide`).
 */
async function expected(tab, kind, people, hide = false) {
  const { records, width, from } = await tab.evaluate(() => ({ records: window.store.ids().map((id) => window.store.get(id)), width: document.querySelector('.fs-tl-grid').clientWidth, from: window.timeline.getRange().from }));
  const range = presetRange('month', from);
  const [start, end] = [range.from / 60_000, range.to / 60_000];
  const axis = (hidden) => timeScale({ start, end, zoom: presetZoom('month', range, width - NAME_PX, hidden), ...(hide && { hideNonWorking: calendar }) });
  const scale = axis(axis().hidden?.at(-1)?.shift);
  const store = createStore({ getId: (t) => t.id, records });
  const lanes = lanesOf(kind, store, createPeople(people));
  const index = new Map(lanes.records.ids().map((id, i) => [id, i + 1]));
  const items = laneItems(store, lanes.field, index, itemTimes(fields, 'UTC'));
  const x = (t) => xOf(scale, t);
  return placeLanes(items, stackRows(items, x, MIN_ITEM_PX), index.size + 1, { start, end, x, minWidth: MIN_ITEM_PX, maxStack: 3, size: LANE_SIZE });
}

function assertLayout(rows, layout, what) {
  assert.equal(rows.length, layout.length, `${what} lanes`);
  rows.forEach((row, i) => {
    const want = layout[i];
    near(row.height, want.height, `${what} ${row.name} height`);
    assert.deepEqual(row.items.map((e) => e.key), want.items.map((p) => String(p.item.id)), `${what} ${row.name} items`);
    want.items.forEach((p, k) => {
      near(row.items[k].left, p.x, `${what} ${row.name} ${p.item.id} left`);
      near(row.items[k].top, p.top, `${what} ${row.name} ${p.item.id} top`);
      near(row.items[k].width, p.width, `${what} ${row.name} ${p.item.id} width`);
      assert.ok(row.items[k].label.replace(/, selected$/, '').endsWith(`, ${row.name}`), `label names the lane: ${row.items[k].label}`);
    });
    assert.deepEqual(row.more.map((m) => m.text), want.more.map((m) => `+${m.items.length}`), `${what} ${row.name} "+K"`);
  });
}

test('resource, plain field, and parent lanes place every item as the layout does; axe 0 for each', { skip }, async () => {
  for (const [kind, names] of [
    ['resource', ['None', 'Hana Seo', 'Ola Berg']],
    ['status', ['None', 'todo', 'doing', 'done']],
    ['parent', ['None', 'Greenhouse retrofit', 'Field season logistics', 'Import pipeline']],
  ]) {
    const tab = await open(`?lanes=${kind}&people=2`);
    const rows = await drawn(tab);
    assert.deepEqual(rows.map((r) => r.name), names, kind);
    assertLayout(rows, await expected(tab, kind, 2), kind);
    assert.ok(rows.some((r) => r.items.length > 0), `${kind}: items drawn`);
    if (kind === 'resource') assert.ok(rows.some((r) => r.more.length > 0), 'two people: some lane overflows to "+K"');
    if (kind === 'parent') assert.deepEqual(rows[0].items.map((e) => e.key), ['g0', 'g1', 'g2'], 'groups have no parent: the None lane');
    assert.deepEqual(await axe(tab), [], `${kind} axe`);
    await close(tab);
  }
});

test('overlaps stack into rows with a "+K" past three; two assignments draw in two lanes; no or unknown lane goes to None; milestones and one-day items', { skip }, async () => {
  const tab = await open('?tasks=0&people=4');
  await seed(tab, [
    task('a', '2026-03-02', '2026-03-05', ['p0']),
    task('b', '2026-03-03', '2026-03-04', ['p0']),
    task('c', '2026-03-03', '2026-03-04', ['p0']),
    task('d', '2026-03-04', '2026-03-04', ['p0']),
    task('m', '2026-03-10T09:00:00Z', '2026-03-10T09:00:00Z', ['p1']),
    task('one', '2026-03-12', '2026-03-12', ['p1']),
    task('due', undefined, '2026-03-14', ['p1']),
    task('x', '2026-03-20', '2026-03-21', ['p0', 'p2']),
    task('u', '2026-03-06', '2026-03-07'),
    task('stranger', '2026-03-06', '2026-03-07', ['nobody']),
    task('undated', undefined, undefined, ['p3']),
  ]);
  const rows = await drawn(tab);
  assertLayout(rows, await expected(tab, 'resource', 4), 'seeded');
  const [none, p0, p1, p2, p3] = rows;
  const { itemHeight, gap, padding, minHeight } = LANE_SIZE;
  assert.deepEqual(p0.items.slice(0, 3).map((e) => [e.key, e.top]), [['a', 4], ['b', 28], ['c', 52]]);
  assert.deepEqual(p0.more.map((m) => m.text), ['+1']);
  near(p0.height, 4 * itemHeight + 3 * gap + padding, 'three rows and the "+K" row');
  assert.deepEqual(p1.items.map((e) => [e.key, e.shape]), [['m', 'milestone'], ['one', 'bar'], ['due', 'point']]);
  const dayPx = p1.items[1].width;
  near(p1.items[2].width, dayPx, 'a one-value date is one day wide');
  assert.match(p1.items[0].label, local(/^Task m, Mar 10, 2026, 9:00\sAM, Ola Berg$/));
  assert.equal(p1.items[1].label, 'Task one, Mar 12, 2026, Ola Berg');
  assert.deepEqual([p0.items.at(-1).key, p2.items.map((e) => e.key)], ['x', ['x']], 'x in both of its lanes');
  assert.deepEqual(none.items.map((e) => e.key), ['u', 'stranger']);
  assert.deepEqual([p3.items.length, p3.height], [0, minHeight], 'an undated record is not drawn');

  await tab.click('.fs-tl-more');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-pop li')].map((li) => li.textContent)), ['Task d, Mar 4, 2026, Hana Seo']);
  assert.equal(await tab.evaluate(() => document.activeElement.classList[0]), 'fs-tl-pop');
  await tab.keyboard.press('Escape');
  await tab.waitForFunction(() => document.activeElement.className === 'fs-tl-more', null, { timeout: 2000 });
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('next and previous move by a month; an item crossing the month keeps its row; lane height follows the rows the month uses', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [
    task('early', '2026-03-03', '2026-03-31', ['p0']),
    task('w1', '2026-03-29', '2026-04-02', ['p0']),
    task('w2', '2026-03-30', '2026-04-03', ['p0']),
    task('w3', '2026-04-01', '2026-04-01', ['p0']),
  ]);
  const top = (rows, key) => rows[1].items.find((e) => e.key === key)?.top;
  const march = await drawn(tab);
  await tab.click('button[aria-label="Next month"]');
  assert.equal(await tab.textContent('.fs-tl-bar h2'), 'April 2026');
  const april = await drawn(tab);
  assertLayout(april, await expected(tab, 'resource', 1), 'april');
  assert.deepEqual(april[1].items.map((e) => e.key), ['w3', 'w1', 'w2'], 'all start at the month start; w3 takes row 0, which "early" freed');
  assert.deepEqual([top(march, 'w1'), top(march, 'w2')], [28, 52]);
  assert.deepEqual([top(april, 'w1'), top(april, 'w2')], [28, 52], 'rows do not move with the month, though "early" is not shown');
  near(april[1].items[1].left, 0, 'w1 clipped at the month start');
  assert.ok(april[1].items[1].label.startsWith('Task w1, Mar 29'), `a clipped item is named with its own start: ${april[1].items[1].label}`);
  near(april[1].height, 3 * 20 + 2 * 4 + 8, 'three rows used in April');
  await tab.click('button[aria-label="Previous month"]');
  assert.equal(await tab.textContent('.fs-tl-bar h2'), 'March 2026');
  assert.deepEqual(await drawn(tab), march);
  await close(tab);
});

test('a record with two assignments draws in both lanes, named with each lane, stacked with each lane\'s items; a date change moves both', { skip }, async () => {
  const tab = await open('?tasks=0&people=3');
  await seed(tab, [
    task('long', '2026-03-08', '2026-03-13', ['p2']),
    task('both', '2026-03-09', '2026-03-12', ['p0', 'p2']),
    task('mixed', '2026-03-16', '2026-03-17', ['nobody', 'p1']),
  ]);
  const copies = (rows) => rows.flatMap((r) => r.items.filter((e) => e.key === 'both').map((e) => ({ lane: r.name, ...e })));
  const rows = await drawn(tab);
  assertLayout(rows, await expected(tab, 'resource', 3), 'two assignments');
  const [p0, p2] = copies(rows);
  assert.deepEqual([p0?.lane, p2?.lane], ['Hana Seo', 'Mirela Dobos'], 'one copy in each assigned lane');
  assert.ok(p0.label.endsWith(', Hana Seo'), `named with its lane: ${p0.label}`);
  assert.ok(p2.label.endsWith(', Mirela Dobos'), `named with its lane: ${p2.label}`);
  assert.deepEqual([p0.top, p2.top], [4, 28], 'row 0 in Hana Seo, under "long" in Mirela Dobos');
  near(p0.left, p2.left, 'same x');
  near(p0.width, p2.width, 'same width');
  assert.deepEqual([rows[0].items.length, rows[2].items.map((e) => e.key)], [0, ['mixed']], 'an unknown key next to a known one: only the known lane');

  await tab.evaluate(() => window.store.transact((d) => d.update('both', { start: '2026-03-20', end: '2026-03-22' })));
  const moved = await drawn(tab);
  assertLayout(moved, await expected(tab, 'resource', 3), 'after the date change');
  const [m0, m2] = copies(moved);
  assert.ok(m0.left > p0.left + 100, 'Hana Seo copy moved');
  near(m2.left, m0.left, 'Mirela Dobos copy moved with it');
  assert.deepEqual([m0.top, m2.top], [4, 4], 'clear of "long": row 0 in both lanes');
  assert.ok(m0.label.includes('Mar 20') && m2.label.includes('Mar 20'), 'both names carry the new dates');
  await close(tab);
});

test('a store change while the "+K" list is open closes it; focus goes to the redrawn "+K", or the grid once that "+K" is gone', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, ['a', 'b', 'c', 'd'].map((id) => task(id, '2026-03-03', '2026-03-05', ['p0'])));
  const state = () =>
    tab.evaluate(() => ({
      open: document.querySelector('.fs-tl-pop').matches(':popover-open'),
      focus: document.activeElement === document.querySelector('.fs-tl-more') ? 'more' : document.activeElement === document.querySelector('.fs-tl-grid') ? 'grid' : document.activeElement.classList[0] || document.activeElement.tagName,
    }));
  const settled = () =>
    tab.waitForFunction(() => {
      const pop = document.querySelector('.fs-tl-pop');
      return !pop.matches(':popover-open') && document.activeElement !== document.body && !pop.contains(document.activeElement);
    }, null, { timeout: 2000 });

  await tab.click('.fs-tl-more');
  assert.deepEqual(await state(), { open: true, focus: 'fs-tl-pop' });
  await tab.evaluate(() => window.store.transact((d) => d.update('a', { title: 'Task a, renamed' })));
  await settled();
  assert.deepEqual(await state(), { open: false, focus: 'more' }, 'the "+K" drawn after the change');

  await tab.click('.fs-tl-more');
  await tab.evaluate(() => window.store.transact((d) => d.remove('d')));
  await settled();
  assert.deepEqual(await state(), { open: false, focus: 'grid' }, 'no "+K" left in the lane');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('a narrow pane keeps 32 px per day and scrolls the month across, the lane names staying in view; only the days and items near the view are drawn', { skip }, async () => {
  const tab = await open('?people=2', { width: 640, height: 600 });
  const axis = () =>
    tab.evaluate(() => {
      const grid = document.querySelector('.fs-tl-grid');
      const g = grid.getBoundingClientRect();
      const ticks = [...document.querySelectorAll('.fs-tl-tick')];
      const r = ticks.map((t) => t.getBoundingClientRect());
      return {
        client: grid.clientWidth,
        scroll: grid.scrollWidth,
        left: grid.scrollLeft,
        days: ticks.map((t) => Number(t.textContent)),
        from: ticks[0].offsetLeft,
        to: ticks.at(-1).offsetLeft + ticks.at(-1).offsetWidth,
        day: r[1].width,
        lastRight: r.at(-1).right - g.left,
        name: document.querySelector('.fs-tl-row .fs-tl-name').getBoundingClientRect().left - g.left,
      };
    });
  const layout = await expected(tab, 'resource', 2);
  const start = await axis();
  near(start.day, 32, 'the 32 px per day floor');
  near(start.scroll, 160 + 31 * 32, 'axis width');
  assert.ok(start.scroll > start.client, `scrolls across: ${start.scroll} > ${start.client}`);
  let view = await inView(tab);
  assert.equal(start.days[0], 1);
  assert.ok(start.to >= view.right + 400 && start.days.length < 31, `days drawn to ${start.to} px, past the view and 400 px, not the whole month: ${start.days}`);
  assertDrawn(await drawn(tab), layout, view, 'narrow');
  const count = (rows) => rows.reduce((n, r) => n + r.items.length, 0);
  assert.ok(count(await drawn(tab)) < layout.reduce((n, l) => n + l.items.length, 0), 'items past the view and overscan are not drawn');
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = 1e6));
  await tab.waitForFunction(() => document.querySelector('.fs-tl-tick:last-child').textContent === '31');
  const end = await axis();
  view = await inView(tab);
  near(end.left, start.scroll - start.client, 'scrolled to the end');
  near(end.lastRight, end.client, 'the last day is in view');
  near(end.name, 0, 'lane names stick at the left');
  assert.ok(end.from <= view.left - 400 && end.days[0] > 1, `days drawn from ${end.from} px: ${end.days}`);
  assertDrawn(await drawn(tab), layout, view, 'narrow, scrolled to the end');
  await close(tab);
});

/** The band row: header, height, aria row indexes, and each band's text and box against the row cell. */
const drawnBands = (tab) =>
  tab.evaluate(() => {
    const row = document.querySelector('.fs-tl-periods');
    const cell = row.querySelector('.fs-tl-lane');
    const r = cell.getBoundingClientRect();
    return {
      name: row.querySelector('[role=rowheader]').textContent,
      height: r.height,
      rowindex: [row, document.querySelector('.fs-tl-row')].map((e) => e.getAttribute('aria-rowindex')),
      rowcount: document.querySelector('.fs-tl-grid').getAttribute('aria-rowcount'),
      lanes: document.querySelectorAll('.fs-tl-row').length,
      day: document.querySelector('.fs-tl-tick').getBoundingClientRect().width,
      bands: [...cell.querySelectorAll('.fs-tl-band')].map((e) => {
        const b = e.getBoundingClientRect();
        return { key: e.dataset.key, text: e.textContent.replace(/\s/g, ' '), left: b.left - r.left, top: b.top - r.top, width: b.width };
      }),
      more: [...cell.querySelectorAll('.fs-tl-more')].map((e) => {
        const b = e.getBoundingClientRect();
        return { text: e.textContent, label: e.getAttribute('aria-label').replace(/\s/g, ' '), left: b.left - r.left, top: b.top - r.top, width: b.width };
      }),
    };
  });

/** The band row layout of the page's periods, as the view computes it. */
async function expectedBands(tab) {
  const { records, width, from } = await tab.evaluate(() => ({ records: window.periods.ids().map((id) => window.periods.get(id)), width: document.querySelector('.fs-tl-grid').clientWidth, from: window.timeline.getRange().from }));
  const range = presetRange('month', from);
  const ppm = presetZoom('month', range, width - NAME_PX).pxPerDay / 1440;
  const p = periodsOf(createStore({ getId: (r) => r.id, records }));
  const bands = bandItems(p.records, p.start, p.end, 'UTC');
  return placeLanes(bands, stackRows(bands, (t) => t * ppm, MIN_ITEM_PX), 1, { start: range.from / 60_000, end: range.to / 60_000, x: (t) => (t - range.from / 60_000) * ppm, minWidth: MIN_ITEM_PX, maxStack: 3, size: LANE_SIZE })[0];
}

function assertBands(row, want, what) {
  near(row.height, want.height, `${what} band row height`);
  assert.deepEqual(row.bands.map((b) => b.key), want.items.map((p) => String(p.item.id)), `${what} bands`);
  want.items.forEach((p, k) => {
    near(row.bands[k].left, p.x, `${what} ${p.item.id} left`);
    near(row.bands[k].top, p.top, `${what} ${p.item.id} top`);
    near(row.bands[k].width, p.width, `${what} ${p.item.id} width`);
  });
  assert.deepEqual(row.more.map((m) => m.text), want.more.map((m) => `+${m.items.length}`), `${what} band "+K"`);
  want.more.forEach((m, k) => {
    near(row.more[k].left, m.x, `${what} band "+K" ${k} left`);
    near(row.more[k].top, m.top, `${what} band "+K" ${k} top`);
  });
}

test('period groups draw as bands above the lanes with their name and dates; a date-only end covers its day; overlaps stack; a period without an end is not drawn', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  const march = await drawnBands(tab);
  assertBands(march, await expectedBands(tab), 'march');
  assert.equal(march.name, 'Periods');
  assert.deepEqual([march.rowindex, march.rowcount], [['2', '3'], String(march.lanes + 2)], 'the band row is row 2, lanes follow');
  assert.deepEqual(march.bands.map((b) => [b.key, b.top, b.text]), [
    ['i1', 4, 'Period 1, Mar 2 – 13, 2026'],
    ['r1', 28, 'Review, Mar 9 – 18, 2026'],
    ['i2', 4, 'Period 2, Mar 16 – 27, 2026'],
    ['i3', 4, 'Period 3, Mar 30 – Apr 10, 2026'],
  ], 'Review overlaps both periods: row 1; no band for "Open"');
  const [i1, r1] = march.bands;
  near(i1.left, march.day, 'Period 1 starts at Mar 2 00:00');
  near(i1.left + i1.width, 13 * march.day, 'Period 1 ends at Mar 14 00:00: Mar 13 is its last day');
  near(r1.left, 8 * march.day, 'Review starts at Mar 9');
  near(march.height, 2 * 20 + 4 + 8, 'two band rows');
  assert.deepEqual(await axe(tab), []);

  await tab.click('button[aria-label="Next month"]');
  const april = await drawnBands(tab);
  assertBands(april, await expectedBands(tab), 'april');
  assert.deepEqual(april.bands.map((b) => [b.key, b.left, b.text]), [['i3', 0, 'Period 3, Mar 30 – Apr 10, 2026']], 'clipped at the month start, named with its own dates');
  near(april.bands[0].width, 10 * april.day, 'through Apr 10');
  near(april.height, LANE_SIZE.minHeight, 'one band row');
  await close(tab);
});

test('a change to the period store redraws the bands', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await tab.evaluate(() =>
    window.periods.transact((d) => {
      d.update('i2', { name: 'Period 2b', end: '2026-03-20' });
      d.remove('r1');
      d.update('open', { end: '2026-03-25' });
    }),
  );
  const row = await drawnBands(tab);
  assertBands(row, await expectedBands(tab), 'after the change');
  assert.deepEqual(row.bands.map((b) => [b.key, b.top, b.text]), [
    ['i1', 4, 'Period 1, Mar 2 – 13, 2026'],
    ['i2', 4, 'Period 2b, Mar 16 – 20, 2026'],
    ['open', 28, 'Open, Mar 20 – 25, 2026'],
    ['i3', 4, 'Period 3, Mar 30 – Apr 10, 2026'],
  ]);
  await close(tab);
});

/** Records each later transaction of the item store as its changed records and their changed keys, and counts period store transactions. */
const watch = (tab) =>
  tab.evaluate(() => {
    window.txs = [];
    window.periodTxs = 0;
    const changed = (c) => Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort();
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: changed(c) }))));
    window.periods.subscribe(() => window.periodTxs++);
  });

const lane = (tab, name) => tab.locator('.fs-tl-row', { has: tab.getByRole('rowheader', { name, exact: true }) });
const dayPx = (tab) => tab.evaluate(() => document.querySelector('.fs-tl-tick').getBoundingClientRect().width);

/** What a drop would do now: the highlighted bands and the drop box, with its lane name and dates. */
const preview = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-ghost');
    return {
      over: [...document.querySelectorAll('.fs-tl-band[data-over]')].map((e) => e.dataset.key),
      ghost: g && { lane: g.closest('.fs-tl-row')?.querySelector('[role=rowheader]').textContent ?? 'no dates', text: g.textContent },
    };
  });

/**
 * Presses item `key` (its box in lane `from`, or its first box) on its `at` handle ('start' or 'end') or in the middle,
 * drags it onto band `to`, or `dx` px across and into lane `to.lane` when `to` is an object, and drops it. Returns what
 * showed just before the drop (`preview`) and the axe result then.
 */
async function dragItem(tab, key, to, { from, at } = {}) {
  const box = await (from ? lane(tab, from).locator(`.fs-tl-item[data-key="${key}"]`) : tab.locator(`.fs-tl-item[data-key="${key}"]`).first()).boundingBox();
  const x0 = at === 'start' ? box.x + 1.5 : at === 'end' ? box.x + box.width - 1.5 : box.x + box.width / 2;
  const y0 = box.y + box.height / 2;
  const band = typeof to === 'string' ? await tab.locator(`.fs-tl-band[data-key="${to}"]`).boundingBox() : null;
  const row = to.lane ? await lane(tab, to.lane).boundingBox() : null;
  const [x1, y1] = band ? [band.x + band.width / 2, band.y + band.height / 2] : [x0 + (to.dx ?? 0), row ? row.y + row.height / 2 : y0];
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(x1, y1, { steps: 8 });
  const during = await preview(tab);
  during.axe = await axe(tab);
  await tab.mouse.up();
  return during;
}

const state = (tab, id) => tab.evaluate((i) => ({ txs: window.txs, periodTxs: window.periodTxs, record: window.store.get(i), status: document.querySelector('.fs-tl [role=status]').textContent }), id);

test('dropping an item on a band writes only its membership field, in one transaction; the period records and the other fields do not change', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [
    task('a', '2026-03-03', '2026-03-05', ['p0'], { periodIds: ['i1'] }),
    task('b', '2026-03-20', '2026-03-21', ['p0']),
    task('c', '2026-03-09', '2026-03-10', ['p0'], { periodIds: ['i1', 'r1'] }),
  ]);
  await watch(tab);

  const moved = await dragItem(tab, 'a', 'i2');
  assert.deepEqual([moved.over, moved.ghost], [['i2'], null], 'over a band: the band is highlighted and no time preview');
  assert.deepEqual(moved.axe, [], 'axe during the drag');
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['periodIds'] }]], 'one transaction, only the membership field of a');
  assert.deepEqual([s.record.periodIds, s.record.start, s.record.end, s.periodTxs], [['i2'], '2026-03-03', '2026-03-05', 0]);
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'a')).record.periodIds, ['i1']);

  await dragItem(tab, 'b', 'r1');
  s = await state(tab, 'b');
  assert.deepEqual([s.txs.at(-1), s.record.periodIds, s.status], [[{ id: 'b', keys: ['periodIds'] }], ['r1'], 'Moved: Task b, Mar 20 – 21, 2026, Review'], 'in no period: added, and announced');

  const count = s.txs.length;
  await dragItem(tab, 'c', 'i2');
  s = await state(tab, 'c');
  assert.deepEqual([s.txs.length, s.record.periodIds, s.status], [count, ['i1', 'r1'], "Not moved: Task c can't go to Period 2"], 'in two periods: refused');

  await dragItem(tab, 'a', 'i1');
  s = await state(tab, 'a');
  assert.deepEqual([s.txs.length, s.periodTxs], [count, 0], 'already in it: no write');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('[data-drag], [data-over]').length), 0, 'no drag marks left');
  assert.deepEqual(await axe(tab), [], 'axe after the drags');
  await close(tab);
});

test('with the periods as lanes, an item dropped on a band shows in that period\'s lane', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&lanes=period');
  await seed(tab, [task('b', '2026-03-20', '2026-03-21', ['p0'])]);
  const lane = async () => (await drawn(tab)).filter((r) => r.items.some((e) => e.key === 'b')).map((r) => r.name);
  assert.deepEqual(await lane(), ['None']);
  await tab.click('.fs-tl-item[data-key="b"]');
  assert.deepEqual(await lane(), ['None'], 'a click moves nothing');
  await dragItem(tab, 'b', 'i2');
  assert.deepEqual(await lane(), ['Period 2']);
  await close(tab);
});

test('a redraw for another record during a drag keeps it on the band drawn again; the drop writes only the membership field; the next drag still drops', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('a', '2026-03-03', '2026-03-05', ['p0'], { periodIds: ['i1'] }), task('b', '2026-03-20', '2026-03-21', ['p0'])]);
  await watch(tab);
  const center = async (selector) => {
    const b = await tab.locator(selector).first().boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const over = () => tab.evaluate(() => [...document.querySelectorAll('.fs-tl-band[data-over]')].map((e) => [e.dataset.key, e.isConnected]));
  const [x0, y0] = await center('.fs-tl-item[data-key="a"]');
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(...(await center('.fs-tl-band[data-key="i2"]')), { steps: 8 });
  assert.deepEqual(await over(), [['i2', true]], 'dragging over i2');
  await tab.evaluate(() => window.store.transact((d) => d.update('b', { title: 'Task b, renamed' })));
  assert.deepEqual(await over(), [['i2', true]], 'the i2 band drawn again is the target, with no pointer move');
  await tab.mouse.up();
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'b', keys: ['title'] }], [{ id: 'a', keys: ['periodIds'] }]], 'the rename, then the drop: the membership field of a only');
  assert.deepEqual([s.record.periodIds, s.periodTxs], [['i2'], 0]);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('[data-drag], [data-over]').length), 0, 'no drag marks left');

  await dragItem(tab, 'a', 'i1');
  s = await state(tab, 'a');
  assert.deepEqual([s.txs.at(-1), s.record.periodIds], [[{ id: 'a', keys: ['periodIds'] }], ['i1']], 'pointer capture released: the next drop writes only the membership field');
  await close(tab);
});

test('without `member`, bands are no drop target: a drag onto one writes nothing and shows no drag marks', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&member=0');
  await seed(tab, [task('a', '2026-03-03', '2026-03-05', ['p0'], { periodIds: ['i1'] })]);
  await watch(tab);
  const during = await dragItem(tab, 'a', 'i2');
  assert.deepEqual([during.over, during.ghost], [[], null], 'no band highlight; over no lane, no time preview');
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.periodTxs, s.record.periodIds], [[], 0, ['i1']]);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('[data-drag], [data-over]').length), 0, 'no drag marks');
  await close(tab);
});

test('dragging an item moves it by whole days, keeping its time of day; only the changed time fields are written, in one transaction, and the move is announced', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('t', '2026-03-10T09:30:00Z', '2026-03-11T11:00:00Z', ['p1'])]);
  await watch(tab);
  const day = await dayPx(tab);

  const during = await dragItem(tab, 'a', { dx: 2.3 * day });
  assert.deepEqual([during.over, during.ghost], [[], { lane: 'Hana Seo', text: 'Mar 7 – 8, 2026' }], 'the drop box shows the new dates in the lane');
  assert.deepEqual(during.axe, [], 'axe during the drag');
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['end', 'start'] }]], 'one transaction, the time fields of a only');
  assert.deepEqual([s.record.start, s.record.end, s.status], ['2026-03-07', '2026-03-08', 'Moved: Task a, Mar 7 – 8, 2026, Hana Seo']);
  assertLayout(await drawn(tab), await expected(tab, 'resource', 2), 'after the move');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'a')).record, task('a', '2026-03-05', '2026-03-06', ['p0']));

  await dragItem(tab, 't', { dx: -1.4 * day });
  s = await state(tab, 't');
  assert.deepEqual([s.txs.at(-1), s.record.start, s.record.end], [[{ id: 't', keys: ['end', 'start'] }], '2026-03-09T09:30:00Z', '2026-03-10T11:00:00Z'], 'a day back, 9:30 and 11:00 kept');

  const count = s.txs.length;
  await dragItem(tab, 'a', { dx: 0.3 * day });
  s = await state(tab, 'a');
  assert.deepEqual([s.txs.length, s.record.start, s.status], [count, '2026-03-05', ''], 'under half a day: back in place, no write, nothing announced');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('[data-drag], .fs-tl-ghost').length), 0, 'no drag marks left');
  await close(tab);
});

test('bars resize from either end handle, each at most a third of the box, and keep at least a day; the middle of a narrow bar moves it', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [
    task('r', '2026-03-05', '2026-03-09', ['p0']),
    task('n', '2026-03-12T09:00:00Z', '2026-03-12T17:00:00Z', ['p0']),
    task('m', '2026-03-16T09:00:00Z', '2026-03-16T09:00:00Z', ['p0']),
    task('due', undefined, '2026-03-20', ['p0']),
    task('c', '2026-02-25', '2026-03-03', ['p0']),
  ]);
  await watch(tab);
  const day = await dayPx(tab);
  const handles = await tab.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('.fs-tl-item')].map((e) => [e.dataset.key, [...e.querySelectorAll('.fs-tl-rs')].map((h) => [h.dataset.edge, h.getBoundingClientRect().width <= e.getBoundingClientRect().width / 3])])),
  );
  assert.deepEqual(handles, {
    r: [['start', true], ['end', true]],
    n: [['start', true], ['end', true]],
    m: [],
    due: [],
    c: [['end', true]],
  }, 'bars have both handles, a third of the box at most; a milestone and a one-value item none; no handle where the month clips');

  const wrote = async (id, keys, start, end) => {
    const s = await state(tab, id);
    assert.deepEqual([s.txs.at(-1), s.record.start, s.record.end], [[{ id, keys }], start, end]);
    await tab.evaluate(() => window.store.undo());
  };
  await dragItem(tab, 'r', { dx: 2 * day }, { at: 'end' });
  await wrote('r', ['end'], '2026-03-05', '2026-03-11');
  const past = await dragItem(tab, 'r', { dx: -7 * day }, { at: 'end' });
  assert.equal(past.ghost.text, 'Mar 5, 2026', 'the drop box stops at one day');
  await wrote('r', ['end'], '2026-03-05', '2026-03-05');
  await dragItem(tab, 'r', { dx: 9 * day }, { at: 'start' });
  await wrote('r', ['start'], '2026-03-09', '2026-03-09');
  await dragItem(tab, 'r', { dx: -day }, { at: 'start' });
  await wrote('r', ['start'], '2026-03-04', '2026-03-09');
  await dragItem(tab, 'n', { dx: day });
  await wrote('n', ['end', 'start'], '2026-03-13T09:00:00Z', '2026-03-13T17:00:00Z');
  await dragItem(tab, 'due', { dx: day });
  await wrote('due', ['end'], undefined, '2026-03-21');
  await close(tab);
});

test('dragging one lane copy of a two-lane record changes only that lane; dates and lane go in one transaction; a refused lane is announced and writes nothing', { skip }, async () => {
  const tab = await open('?tasks=0&people=6');
  const x = task('x', '2026-03-10', '2026-03-11', ['p1', 'p3']);
  await seed(tab, [x, task('u', '2026-03-16', '2026-03-17')]);
  await watch(tab);
  const who = async () => (await state(tab, 'x')).record.who.map((a) => a.resource);
  const undo = () => tab.evaluate(() => window.store.undo());

  const v1 = await dragItem(tab, 'x', { lane: 'Mirela Dobos' }, { from: 'Ola Berg' });
  assert.equal(v1.ghost.lane, 'Mirela Dobos', 'the drop box is in the lane under the pointer');
  let s = await state(tab, 'x');
  assert.deepEqual([s.txs, await who(), s.status], [[[{ id: 'x', keys: ['who'] }]], ['p2', 'p3'], 'Moved: Task x, Mar 10 – 11, 2026, Mirela Dobos'], 'lane 1 to 2');
  await undo();
  await dragItem(tab, 'x', { lane: 'Ines Varga' }, { from: 'Tomas Lindqvist' });
  assert.deepEqual(await who(), ['p1', 'p4'], 'lane 3 to 4');
  await undo();
  const count = (await state(tab, 'x')).txs.length;
  await dragItem(tab, 'x', { lane: 'Tomas Lindqvist' }, { from: 'Ola Berg' });
  s = await state(tab, 'x');
  assert.deepEqual([s.txs.length, await who(), s.status], [count, ['p1', 'p3'], "Not moved: Task x can't go to Tomas Lindqvist"], 'already in lane 3');
  await dragItem(tab, 'x', { lane: 'Ines Varga' }, { from: 'Ola Berg' });
  assert.deepEqual(await who(), ['p4', 'p3'], 'through lanes 2 and 3 to 4, only the drop lane counts');
  await undo();

  const day = await dayPx(tab);
  await dragItem(tab, 'x', { dx: day, lane: 'Kenji Arai' }, { from: 'Ola Berg' });
  s = await state(tab, 'x');
  assert.deepEqual([s.txs.at(-1), s.record.start, s.record.end, await who()], [[{ id: 'x', keys: ['end', 'start', 'who'] }], '2026-03-11', '2026-03-12', ['p5', 'p3']], 'dates and lane in one transaction');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'x')).record, x);

  await dragItem(tab, 'u', { lane: 'Hana Seo' });
  assert.deepEqual((await state(tab, 'u')).record.who, [{ resource: 'p0' }], 'from None, the lane is added');
  await dragItem(tab, 'u', { lane: 'None' });
  assert.deepEqual((await state(tab, 'u')).record.who, [], 'to None, the lane is removed');

  const before = (await state(tab, 'x')).txs.length;
  const headBox = await tab.locator('.fs-tl-head').boundingBox();
  const box = await lane(tab, 'Ola Berg').locator('.fs-tl-item[data-key="x"]').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + box.width / 2, headBox.y + headBox.height / 2, { steps: 8 });
  const head = await preview(tab);
  await tab.mouse.up();
  assert.deepEqual([head.ghost, (await state(tab, 'x')).txs.length], [null, before], 'over the header row: no drop box, no write');
  await close(tab);
});

test('Escape or focus loss during a drag cancels it and writes nothing; the next drag still drops', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);
  const day = await dayPx(tab);
  const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
  const target = await lane(tab, 'Ola Berg').boundingBox();
  const marks = () => tab.evaluate(() => document.querySelectorAll('[data-drag], .fs-tl-ghost').length);
  for (const [what, cancel] of [['Escape', () => tab.keyboard.press('Escape')], ['focus loss', () => tab.evaluate(() => window.dispatchEvent(new Event('blur')))]]) {
    await tab.mouse.move(x0, y0);
    await tab.mouse.down();
    await tab.mouse.move(x0 + day, target.y + target.height / 2, { steps: 8 });
    assert.equal((await preview(tab)).ghost?.lane, 'Ola Berg', `${what}: dragging`);
    await cancel();
    assert.equal(await marks(), 0, `${what}: no drag marks`);
    await tab.mouse.move(x0 + 2 * day, target.y + target.height / 2, { steps: 2 });
    await tab.mouse.up();
    assert.deepEqual((await state(tab, 'a')).txs, [], `${what}: nothing written`);
  }
  await dragItem(tab, 'a', { dx: day });
  assert.deepEqual((await state(tab, 'a')).record.start, '2026-03-06', 'the next drag drops');
  await close(tab);
});

/** The focused element: its item key or "+K" text, and its lane; `grid` for the grid itself. */
const focus = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    if (a === document.querySelector('.fs-tl-grid')) return 'grid';
    const lane = a.closest('.fs-tl-row')?.querySelector('[role=rowheader]').textContent;
    return `${a.dataset.key ?? a.textContent}@${lane}`;
  });
const stops = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-tl-grid [tabindex="0"], .fs-tl-grid[tabindex="0"]')].map((e) => e.dataset.key ?? e.className));
const status = (tab) => tab.textContent('.fs-tl [role=status]');

test('the grid has one Tab stop; arrows walk the items, Left and Right in a lane, Up and Down to the nearest item of the next lane', { skip }, async () => {
  const tab = await open('?tasks=0&people=3');
  await seed(tab, [
    task('a', '2026-03-05', '2026-03-06', ['p0']),
    task('b', '2026-03-10', '2026-03-12', ['p0']),
    task('c', '2026-03-11', '2026-03-12', ['p1']),
    task('d', '2026-03-04', '2026-03-05', ['p2']),
  ]);
  assert.deepEqual(await stops(tab), ['a'], 'one Tab stop, the first item');
  await tab.focus('button:text-is("Quarter")');
  await tab.keyboard.press('Tab');
  assert.equal(await focus(tab), 'a@Hana Seo', 'Tab goes into the grid at the stop');
  assert.deepEqual(
    await tab.evaluate(() => [document.activeElement.matches(':focus-visible'), getComputedStyle(document.activeElement).outlineStyle, getComputedStyle(document.activeElement).outlineWidth]),
    [true, 'solid', '2px'],
    'the focused item shows its focus ring',
  );
  const walk = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowUp']) {
    await tab.keyboard.press(key);
    walk.push(await focus(tab));
  }
  assert.deepEqual(walk, ['b@Hana Seo', 'b@Hana Seo', 'c@Ola Berg', 'd@Mirela Dobos', 'c@Ola Berg', 'c@Ola Berg', 'b@Hana Seo']);
  assert.deepEqual(await stops(tab), ['b'], 'the stop follows focus');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Tab');
  assert.equal(await focus(tab), 'b@Hana Seo', 'Tab comes back to the last focused item');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('Enter picks an item up; Left and Right move it a day, with Shift its end only; Up and Down change the lane; Enter writes it in one transaction and focus stays on it', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  const a = task('a', '2026-03-05', '2026-03-06', ['p0']);
  await seed(tab, [a, task('m', '2026-03-20T09:00:00Z', '2026-03-20T09:00:00Z', ['p1'])]);
  await watch(tab);
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  assert.match(await status(tab), /^Moving Task a\. Left and Right move it, with Shift its end, with Alt its start\. Up and Down change the lane, and Up from the top lane goes to the periods\. Enter drops, Escape cancels\.$/);
  const steps = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'ArrowDown']) {
    await tab.keyboard.press(key);
    steps.push(await status(tab));
  }
  assert.deepEqual(steps, [
    'Task a, Mar 6 – 7, 2026, Hana Seo',
    'Task a, Mar 7 – 8, 2026, Hana Seo',
    'Task a, Mar 7 – 9, 2026, Hana Seo',
    'Task a, Mar 7 – 8, 2026, Hana Seo',
    'Task a, Mar 7, 2026, Hana Seo',
    'End not changed: Task a, Mar 7, 2026',
    'Task a, Mar 7, 2026, Ola Berg',
  ], 'a day per step; Shift moves the end and stops at one day, which is announced');
  const held = await preview(tab);
  assert.deepEqual(held.ghost, { lane: 'Ola Berg', text: 'Mar 7, 2026' }, 'the drop box follows the keys');
  assert.deepEqual(await axe(tab), [], 'axe in move mode');
  assert.deepEqual((await state(tab, 'a')).txs, [], 'nothing written before Enter');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.record.start, s.record.end, s.record.who, s.status], [[[{ id: 'a', keys: ['end', 'start', 'who'] }]], '2026-03-07', '2026-03-07', [{ resource: 'p1' }], 'Moved: Task a, Mar 7, 2026, Ola Berg'], 'one transaction, announced');
  assert.equal(await focus(tab), 'a@Ola Berg', 'focus on the moved item in its new lane');
  assert.deepEqual(await stops(tab), ['a']);

  await tab.focus('.fs-tl-item[data-key="m"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowRight');
  assert.match(await status(tab), local(/^End not changed: Task m, Mar 20, 2026, 9:00\sAM$/), 'a milestone has no end to move, which is announced');
  await tab.keyboard.press('Escape');
  assert.deepEqual([await status(tab), (await preview(tab)).ghost, (await state(tab, 'm')).txs.length], ['Move cancelled', null, 1], 'Escape cancels, nothing written');
  await close(tab);
});

test('a keyboard move ends without a write on Escape, on focus loss, and on Enter with no change, and goes on across a redraw for another record; Down past the last lane and Up without bands do nothing', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&member=0');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('b', '2026-03-20', '2026-03-21')]);
  await watch(tab);
  await tabStopAfter(tab);
  const pick = async (key) => {
    await tab.focus(`.fs-tl-item[data-key="${key}"]`);
    await tab.keyboard.press('Enter');
  };
  await pick('a');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Tab');
  assert.equal(await status(tab), 'Move cancelled', 'focus loss cancels');
  await pick('a');
  await tab.keyboard.press('ArrowRight');
  await tab.evaluate(() => window.store.transact((d) => d.update('b', { title: 'Task b, renamed' })));
  assert.equal(await status(tab), 'Task a, Mar 6 – 7, 2026, Hana Seo', 'a redraw for another record keeps the move');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await status(tab), 'Task a, Mar 5 – 6, 2026, Hana Seo', 'past the last lane: no step');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'Move cancelled', 'Enter without a change');
  await pick('b');
  await tab.keyboard.press('ArrowUp');
  assert.match(await status(tab), /^Moving Task b, renamed\. .*change the lane\. Enter/, 'no periods: Up from the top lane does nothing');
  await tab.keyboard.press('Escape');
  assert.deepEqual((await state(tab, 'a')).txs, [[{ id: 'b', keys: ['title'] }]], 'only the forcing transaction');
  await close(tab);
});

test('Up from the top lane goes to the band row; Left and Right pick a band; Enter writes the membership only', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  const a = task('a', '2026-03-03', '2026-03-05', undefined, { periodIds: ['i1'] });
  await seed(tab, [a]);
  await watch(tab);
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  const steps = [];
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight']) {
    await tab.keyboard.press(key);
    steps.push([await status(tab), (await preview(tab)).over]);
  }
  assert.deepEqual(steps, [
    ['Task a, Mar 4 – 6, 2026, None', []],
    ['Task a, Mar 3 – 5, 2026, Period 1', ['i1']],
    ['Task a, Mar 3 – 5, 2026, Review', ['r1']],
    ['Task a, Mar 3 – 5, 2026, Period 1', ['i1']],
    ['Task a, Mar 4 – 6, 2026, None', []],
    ['Task a, Mar 3 – 5, 2026, Period 1', ['i1']],
    ['Task a, Mar 3 – 5, 2026, Review', ['r1']],
  ], 'Up from None reaches the band nearest the item; its dates stay; Down comes back with the moved dates');
  assert.deepEqual(await axe(tab), [], 'axe on the band row');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.periodTxs, s.record, s.status], [[[{ id: 'a', keys: ['periodIds'] }]], 0, { ...a, periodIds: ['r1'] }, 'Moved: Task a, Mar 3 – 5, 2026, Review'], 'membership only, one transaction');
  assert.equal(await focus(tab), 'a@None');
  await close(tab);
});

test('when the Tab stop item leaves the DOM, the grid itself is the Tab stop and arrows go back to the first item', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('b', '2026-03-10', '2026-03-11', ['p0'])]);
  await tab.focus('.fs-tl-item[data-key="b"]');
  await tab.evaluate(() => window.store.transact((d) => d.remove('b')));
  assert.deepEqual([await focus(tab), await stops(tab)], ['grid', ['fs-tl-grid']], 'the grid holds focus and the Tab stop');
  assert.deepEqual(await axe(tab), []);
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual([await focus(tab), await stops(tab)], ['a@Hana Seo', ['a']]);

  await tab.click('button[aria-label="Next month"]');
  await tab.focus('button:text-is("Quarter")');
  await tab.keyboard.press('Tab');
  assert.deepEqual([await focus(tab), await stops(tab)], ['grid', ['fs-tl-grid']], 'a month without the stop item: the grid is the stop');
  await close(tab);
});

test('a keyboard step out of the month is announced and not taken; arrows reach a "+K" and Enter opens its list', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [
    task('a', '2026-03-02', '2026-03-05', ['p0']),
    task('b', '2026-03-03', '2026-03-04', ['p0']),
    task('c', '2026-03-03', '2026-03-04', ['p0']),
    task('d', '2026-03-04', '2026-03-04', ['p0']),
    task('z', '2026-03-31', '2026-03-31', ['p0']),
  ]);
  await tab.focus('.fs-tl-item[data-key="z"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await status(tab), 'End of the month. Task z, Mar 31, 2026');
  assert.equal((await preview(tab)).ghost.text, 'Mar 31, 2026', 'the drop box stays');
  await tab.keyboard.press('Escape');

  await tab.focus('.fs-tl-item[data-key="a"]');
  const walk = [];
  for (let i = 0; i < 4 && (await focus(tab)) !== '+1@Hana Seo'; i++) {
    await tab.keyboard.press('ArrowRight');
    walk.push(await focus(tab));
  }
  assert.equal(walk.at(-1), '+1@Hana Seo', `Right walks onto the "+K": ${walk}`);
  await tab.keyboard.press('Enter');
  assert.deepEqual(
    await tab.evaluate(() => [document.querySelector('.fs-tl-pop').matches(':popover-open'), document.activeElement.classList[0], [...document.querySelectorAll('.fs-tl-pop li')].map((li) => li.textContent)]),
    [true, 'fs-tl-pop', ['Task d, Mar 4, 2026, Hana Seo']],
    'Enter opens the list and focuses it',
  );
  await close(tab);
});

test('a "+K" list item is a button; Enter or Space picks it up into the keyboard move, held on the "+K"; Escape cancels; Space drops it in one transaction and focus follows to its item', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  const d = task('d', '2026-03-04', '2026-03-04', ['p0']);
  await seed(tab, [
    task('a', '2026-03-02', '2026-03-05', ['p0']),
    task('b', '2026-03-03', '2026-03-04', ['p0']),
    task('c', '2026-03-03', '2026-03-04', ['p0']),
    d,
    task('e', '2026-03-04', '2026-03-04', ['p0']),
  ]);
  await watch(tab);
  const popState = () =>
    tab.evaluate(() => ({
      open: document.querySelector('.fs-tl-pop').matches(':popover-open'),
      buttons: [...document.querySelectorAll('.fs-tl-pop li > button')].map((b) => b.textContent),
      focus: document.activeElement.closest('.fs-tl-pop') ? `pop:${document.activeElement.textContent}` : document.activeElement.textContent,
    }));
  const openList = async () => {
    await tab.focus('.fs-tl-more');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Tab');
  };

  await openList();
  assert.deepEqual(await popState(), { open: true, buttons: ['Task d, Mar 4, 2026, Hana Seo', 'Task e, Mar 4, 2026, Hana Seo'], focus: 'pop:Task d, Mar 4, 2026, Hana Seo' }, 'each hidden item is a button, Tab reaches the first');
  assert.deepEqual(await axe(tab), [], 'axe on the open list');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press(' ');
  assert.match(await status(tab), /^Moving Task e\. Left and Right move it/, 'Space picks the item up');
  assert.deepEqual(await popState(), { open: false, buttons: ['Task d, Mar 4, 2026, Hana Seo', 'Task e, Mar 4, 2026, Hana Seo'], focus: '+2' }, 'the list closes and the move is held on the "+K"');
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual([await status(tab), (await preview(tab)).ghost], ['Task e, Mar 5, 2026, Hana Seo', { lane: 'Hana Seo', text: 'Mar 5, 2026' }]);
  await tab.keyboard.press('Escape');
  assert.deepEqual([await status(tab), (await preview(tab)).ghost, (await state(tab, 'e')).txs, (await popState()).focus], ['Move cancelled', null, [], '+2'], 'Escape cancels, nothing written');

  await openList();
  await tab.keyboard.press('Enter');
  assert.match(await status(tab), /^Moving Task d\. /, 'Enter picks the item up');
  const steps = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) {
    await tab.keyboard.press(key);
    steps.push(await status(tab));
  }
  assert.deepEqual(steps, ['Task d, Mar 5, 2026, Hana Seo', 'Task d, Mar 6, 2026, Hana Seo', 'Task d, Mar 6, 2026, Ola Berg']);
  assert.deepEqual((await preview(tab)).ghost, { lane: 'Ola Berg', text: 'Mar 6, 2026' }, 'the drop box follows the keys');
  assert.deepEqual(await axe(tab), [], 'axe in move mode from the list');
  await tab.keyboard.press(' ');
  const s = await state(tab, 'd');
  assert.deepEqual(
    [s.txs, s.record, s.status],
    [[[{ id: 'd', keys: ['end', 'start', 'who'] }]], { ...d, start: '2026-03-06', end: '2026-03-06', who: [{ resource: 'p1' }] }, 'Moved: Task d, Mar 6, 2026, Ola Berg'],
    'one transaction with the dates and the lane, announced',
  );
  assert.equal(await focus(tab), 'd@Ola Berg', 'focus follows the record to its item');
  assert.equal((await popState()).open, false, 'the Space that dropped does not open the list again');
  await close(tab);
});

test('a move picked from a "+K" list goes on while the keys scroll the "+K" out of the drawn window', { skip }, async () => {
  const tab = await open('?tasks=0&people=1', { width: 480, height: 600 });
  await seed(tab, ['a', 'b', 'c', 'd'].map((id) => task(id, '2026-03-02', '2026-03-03', ['p0'])));
  await watch(tab);
  await tab.focus('.fs-tl-more');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 27; i++) await tab.keyboard.press('ArrowRight');
  await frames(tab);
  assert.deepEqual(
    [await status(tab), await tab.evaluate(() => [document.querySelector('.fs-tl-grid').scrollLeft > 0, document.activeElement.className])],
    ['Task d, Mar 29 – 30, 2026, Hana Seo', [true, 'fs-tl-more']],
    'the view scrolled to the drop box and the "+K" holding the move kept focus',
  );
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'd');
  assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 'd', keys: ['end', 'start'] }]], '2026-03-29', '2026-03-30']);
  await close(tab);
});

test('a "+K" holding a move picked by mouse, with no focus ring, is marked as moving until the move ends', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, ['a', 'b', 'c', 'd'].map((id) => task(id, '2026-03-02', '2026-03-03', ['p0'])));
  await watch(tab);
  const more = () =>
    tab.evaluate(() => {
      const m = document.querySelector('.fs-tl-more');
      const s = getComputedStyle(m);
      return { focused: document.activeElement === m, ring: m.matches(':focus-visible'), border: s.borderStyle, background: s.backgroundColor };
    });
  const idle = await more();
  await tab.locator('.fs-tl-more').click();
  await tab.locator('.fs-tl-pop li > button').click();
  assert.match(await status(tab), /^Moving Task d\. /, 'a click on the list item picks it up');
  const held = await more();
  assert.deepEqual([held.focused, held.ring], [true, false], 'the "+K" holds the move with no focus ring');
  assert.notDeepEqual([held.border, held.background], [idle.border, idle.background], `the held "+K" looks moving: ${JSON.stringify(held)}`);
  assert.deepEqual(await axe(tab), [], 'axe in move mode picked by mouse');
  await tab.keyboard.press('Escape');
  const after = await more();
  assert.deepEqual([after.border, after.background], [idle.border, idle.background], 'the mark goes with the move');
  assert.deepEqual((await state(tab, 'd')).txs, []);
  await close(tab);
});

test('in a keyboard move, Alt with Left and Right moves the start only and keeps one day; Enter writes the start alone; a milestone announces its start is not changed', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  const a = task('a', '2026-03-05', '2026-03-07', ['p0']);
  await seed(tab, [a, task('m', '2026-03-20T09:00:00Z', '2026-03-20T09:00:00Z', ['p0'])]);
  await watch(tab);
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  const steps = [];
  for (const key of ['Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+ArrowRight', 'Alt+ArrowLeft', 'Alt+ArrowLeft', 'Alt+ArrowLeft']) {
    await tab.keyboard.press(key);
    steps.push(await status(tab));
  }
  assert.deepEqual(steps, [
    'Task a, Mar 6 – 7, 2026, Hana Seo',
    'Task a, Mar 7, 2026, Hana Seo',
    'Start not changed: Task a, Mar 7, 2026',
    'Task a, Mar 6 – 7, 2026, Hana Seo',
    'Task a, Mar 5 – 7, 2026, Hana Seo',
    'Task a, Mar 4 – 7, 2026, Hana Seo',
  ], 'a day per step on the start; it stops at one day, which is announced');
  assert.deepEqual((await preview(tab)).ghost, { lane: 'Hana Seo', text: 'Mar 4 – 7, 2026' });
  assert.deepEqual(await axe(tab), [], 'axe in move mode');
  assert.deepEqual((await state(tab, 'a')).txs, [], 'nothing written before Enter');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.record, s.status], [[[{ id: 'a', keys: ['start'] }]], { ...a, start: '2026-03-04' }, 'Moved: Task a, Mar 4 – 7, 2026, Hana Seo'], 'the start alone, in one transaction');
  assert.equal(await focus(tab), 'a@Hana Seo');

  await tab.focus('.fs-tl-item[data-key="m"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Alt+ArrowLeft');
  assert.match(await status(tab), local(/^Start not changed: Task m, Mar 20, 2026, 9:00\sAM$/), 'a milestone has no start to move alone');
  await tab.keyboard.press('Escape');
  assert.equal((await state(tab, 'm')).txs.length, 1, 'nothing more written');
  await close(tab);
});

/** The undated list: whether it shows, and its mounted buttons' texts. */
test('the band row draws three rows of bands like a lane, the rest under "+K"; its list names the hidden periods; arrows reach it from the top lane; a period change keeps its focus', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('a', '2026-03-10', '2026-03-11', ['p0'])]);
  await tab.evaluate(() =>
    window.periods.transact((d) => {
      d.add({ id: 'p4', name: 'Period 4', start: '2026-03-10', end: '2026-03-12' });
      d.add({ id: 'p5', name: 'Period 5', start: '2026-03-10', end: '2026-03-11' });
    }),
  );
  const row = await drawnBands(tab);
  const want = await expectedBands(tab);
  assertBands(row, want, 'four overlapping');
  assert.deepEqual(row.bands.map((b) => [b.key, b.top]), [['i1', 4], ['r1', 28], ['p4', 52], ['i2', 4], ['i3', 4]], 'three rows of bands');
  assert.deepEqual(row.more.map((m) => [m.text, m.top, m.label]), [['+1', 76, '1 more item, Periods, Mar 10 – 11, 2026']], 'the fourth row is a "+K"');
  near(row.height, 4 * 20 + 3 * 4 + 8, 'three band rows and the "+K" row');
  assert.deepEqual(await axe(tab), []);

  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focus(tab), '+1@undefined', 'Up from the top lane with an item, past the empty None lane, to the band "+K"');
  assert.deepEqual(await stops(tab), ['fs-tl-more'], 'the band "+K" is the one Tab stop');
  await tab.keyboard.press('Enter');
  assert.deepEqual(
    await tab.evaluate(() => {
      const pop = document.querySelector('.fs-tl-pop');
      return [pop.matches(':popover-open'), pop.getAttribute('aria-label').replace(/\s/g, ' '), [...pop.querySelectorAll('li')].map((li) => [li.textContent.replace(/\s/g, ' '), li.querySelector('button') !== null])];
    }),
    [true, '1 more item, Periods, Mar 10 – 11, 2026', [['Period 5, Mar 10 – 11, 2026', false]]],
    'the list names the hidden period; a band is no button',
  );
  assert.deepEqual(await axe(tab), [], 'axe with the band list open');
  await tab.keyboard.press('Escape');
  assert.equal(await focus(tab), '+1@undefined', 'Escape closes the list back to the "+K"');
  await tab.evaluate(() => window.periods.transact((d) => d.update('i2', { name: 'Period 2b' })));
  assert.equal(await focus(tab), '+1@undefined', 'a period change redraws the band row and keeps focus on its "+K"');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focus(tab), 'a@Hana Seo');
  await close(tab);
});

test('Home and End go to the first and last target of the lane; PageUp and PageDown to the farthest lane with a target within a grid height', { skip }, async () => {
  // Focus scrolls the reached lane near the grid's middle, and the lanes are drawn half a grid plus 400px of overscan past
  // it. Only a grid well over 800px tall pages past them; the demo's 720px does so only when a key lands before that scroll.
  const tab = await open('?tasks=0&people=120', { width: 1280, height: 1400 });
  await tab.addStyleTag({ content: '#root { height: 1400px; }' });
  const records = [task('a', '2026-03-03', '2026-03-04', ['p0']), task('b', '2026-03-10', '2026-03-11', ['p0']), task('c', '2026-03-20', '2026-03-21', ['p0'])];
  for (let i = 1; i < 120; i++) if (i % 3 === 0) records.push(task(`t${i}`, '2026-03-10', '2026-03-11', [`p${i}`]));
  await seed(tab, records);
  await tab.focus('.fs-tl-item[data-key="b"]');
  const keys = [];
  for (const key of ['End', 'Home', 'End']) {
    await tab.keyboard.press(key);
    keys.push(await focus(tab));
  }
  assert.deepEqual(keys, ['c@Hana Seo', 'a@Hana Seo', 'c@Hana Seo']);

  /** The lane of the focused target, the drawn lanes, and the grid height below the head, after the scroll of the focus is drawn. */
  const at = () =>
    tab.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const g = document.querySelector('.fs-tl-grid');
      return {
        lane: Number(document.activeElement.closest('.fs-tl-lane').dataset.lane),
        drawn: [...document.querySelectorAll('.fs-tl-row .fs-tl-lane')].map((c) => Number(c.dataset.lane)),
        page: g.clientHeight - document.querySelector('.fs-tl-head').offsetHeight,
      };
    });
  // Person i is lane i + 1, after None.
  const withItems = [1, ...Array.from({ length: 119 }, (_, i) => i + 1).filter((i) => i % 3 === 0).map((i) => i + 1)];
  const stride = await tab.evaluate(() => document.querySelector('.fs-tl-row').offsetHeight);
  let missed = 0;
  const walk = [];
  for (const key of ['PageDown', 'PageDown', 'PageDown', 'PageDown', 'PageUp', 'PageUp', 'PageUp', 'PageUp']) {
    const before = await at();
    await tab.keyboard.press(key);
    const after = await at();
    const dir = key === 'PageDown' ? 1 : -1;
    // Every lane is one item row high here, so a page is a whole number of lanes.
    const page = Math.max(1, Math.floor(before.page / stride));
    const farthest = withItems.filter((l) => (l - before.lane) * dir > 0 && Math.abs(l - before.lane) <= page).at(dir > 0 ? -1 : 0);
    const next = farthest ?? withItems.filter((l) => (l - before.lane) * dir > 0).at(dir > 0 ? 0 : -1) ?? before.lane;
    assert.equal(after.lane, next, `${key} from lane ${before.lane}`);
    if (!before.drawn.includes(after.lane)) missed++;
    walk.push(after.lane);
  }
  assert.ok(missed > 0, `a page reached a lane not drawn before the key: ${walk}`);
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

const listed = (tab) =>
  tab.evaluate(() => {
    const pane = document.querySelector('.fs-tl-undated');
    return { shown: !!pane && !pane.hidden, items: [...document.querySelectorAll('.fs-tl-ud')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent) };
  });
const focusedUndated = (tab) => tab.evaluate(() => document.activeElement.dataset.undated);

/** Presses the list button of `key`, drags it to the middle of day `day` of lane `lane` (or onto band `band`), and drops it. */
async function dragUndated(tab, key, { lane: name, day, band }) {
  const box = await tab.locator(`.fs-tl-ud[data-undated="${key}"]:visible`).boundingBox();
  const px = await dayPx(tab);
  const to = band ? await tab.locator(`.fs-tl-band[data-key="${band}"]`).boundingBox() : await lane(tab, name).locator('.fs-tl-lane').boundingBox();
  const [x1, y1] = band ? [to.x + to.width / 2, to.y + to.height / 2] : [to.x + (day - 0.5) * px, to.y + to.height / 2];
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(x1, y1, { steps: 8 });
  const during = await preview(tab);
  during.axe = await axe(tab);
  await tab.mouse.up();
  return during;
}

test('records with no dates are listed at the start side, not drawn, whatever month shows; a one-value record is drawn; axe 0', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  assert.deepEqual(await listed(tab), { shown: false, items: [] }, 'no undated record: no list');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u', undefined, undefined, ['p1']), task('due', undefined, '2026-03-14', ['p1']), task('v')]);
  assert.deepEqual(await listed(tab), { shown: true, items: ['Task u', 'Task v'] }, 'store order');
  assert.deepEqual(
    await tab.evaluate(() => {
      const l = document.querySelector('.fs-tl-undated [role=list]');
      return [document.getElementById(l.getAttribute('aria-labelledby')).textContent, l.querySelectorAll('[role=listitem] > [role=button]').length];
    }),
    ['No dates', 2],
  );
  const rows = await drawn(tab);
  assert.deepEqual(rows.flatMap((r) => r.items.map((e) => e.key)), ['a', 'due'], 'only dated records are drawn; an end alone is a point');
  assertLayout(rows, await expected(tab, 'resource', 2), 'beside the list');
  assert.deepEqual(await axe(tab), []);
  await tab.click('button[aria-label="Next month"]');
  assert.deepEqual((await listed(tab)).items, ['Task u', 'Task v'], 'the list does not follow the month');
  await close(tab);
});

test('a listed record dragged onto a lane gets its empty time fields and the lane, in one transaction, nothing else; one undo', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  const u = task('u', undefined, undefined, undefined, { status: 'todo', periodIds: ['i1'] });
  const w = task('w', undefined, undefined, ['p0']);
  await seed(tab, [u, w, task('x')]);
  await watch(tab);

  const during = await dragUndated(tab, 'u', { lane: 'Ola Berg', day: 12 });
  assert.deepEqual([during.over, during.ghost?.lane], [[], 'Ola Berg'], 'the drop box is in the lane under the pointer');
  assert.match(during.ghost.text, local(/^Mar 12, 2026, 12:00\sAM – Mar 13, 2026, 12:00\sAM$/), 'a day from the day under the pointer');
  assert.deepEqual(during.axe, [], 'axe during the drag');
  let s = await state(tab, 'u');
  assert.deepEqual(s.txs, [[{ id: 'u', keys: ['end', 'start', 'who'] }]], 'one transaction: the time fields and the lane field of u only');
  assert.deepEqual(s.record, { ...u, start: '2026-03-12T00:00:00+00:00', end: '2026-03-13T00:00:00+00:00', who: [{ resource: 'p1' }] });
  assert.match(s.status, local(/^Moved: Task u, Mar 12, 2026, 12:00\sAM – Mar 13, 2026, 12:00\sAM, Ola Berg$/));
  assert.deepEqual((await listed(tab)).items, ['Task w', 'Task x'], 'scheduled: off the list');
  assert.ok((await drawn(tab))[2].items.some((e) => e.key === 'u'), 'and drawn in Ola Berg');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'u')).record, u);
  assert.deepEqual((await listed(tab)).items, ['Task u', 'Task w', 'Task x'], 'back on the list');

  await dragUndated(tab, 'x', { lane: 'None', day: 3 });
  s = await state(tab, 'x');
  assert.deepEqual([s.txs.at(-1), s.record.start, s.record.who], [[{ id: 'x', keys: ['end', 'start'] }], '2026-03-03T00:00:00+00:00', undefined], 'on None, the time fields only');
  await dragUndated(tab, 'w', { lane: 'Hana Seo', day: 4 });
  assert.deepEqual((await state(tab, 'w')).txs.at(-1), [{ id: 'w', keys: ['end', 'start'] }], 'in its own lane: no lane write');
  await tab.evaluate(() => window.store.undo());
  await dragUndated(tab, 'w', { lane: 'Ola Berg', day: 4 });
  s = await state(tab, 'w');
  assert.deepEqual([s.txs.at(-1), s.record.who], [[{ id: 'w', keys: ['end', 'start', 'who'] }], [{ resource: 'p1' }]], 'from its one lane to the drop lane');
  await tab.evaluate(() => window.store.undo());
  await dragUndated(tab, 'w', { lane: 'None', day: 4 });
  assert.deepEqual((await state(tab, 'w')).record.who, [], 'on None, its one lane is removed, as for an item');
  await close(tab);
});

test('a listed record dropped on a band, the header, or back on the list writes nothing; Escape cancels the drag', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('u'), task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);
  const band = await dragUndated(tab, 'u', { band: 'i1' });
  assert.deepEqual([band.over, band.ghost], [[], null], 'a band gives no dates: no highlight, no drop box');
  const box = await tab.locator('.fs-tl-ud[data-undated="u"]').boundingBox();
  const head = await tab.locator('.fs-tl-head').boundingBox();
  const row = await lane(tab, 'Hana Seo').locator('.fs-tl-lane').boundingBox();
  await tab.mouse.move(box.x + 10, box.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(row.x + 100, head.y + 5, { steps: 4 });
  assert.equal((await preview(tab)).ghost, null, 'over the header: no drop box');
  await tab.mouse.move(row.x + 100, row.y + 5, { steps: 4 });
  assert.equal((await preview(tab)).ghost?.lane, 'Hana Seo');
  await tab.mouse.move(box.x + 10, box.y + 5, { steps: 4 });
  await tab.mouse.up();
  await tab.mouse.move(box.x + 10, box.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(row.x + 100, row.y + 5, { steps: 4 });
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual([(await state(tab, 'u')).txs, await tab.evaluate(() => document.querySelectorAll('[data-drag], .fs-tl-ghost').length)], [[], 0], 'nothing written, no drag marks');
  await close(tab);
});

/** Whether the list of records with no dates is marked as the place a drop would put the dragged item. */
const overList = (tab) => tab.evaluate(() => document.querySelector('.fs-tl-undated[data-over]') !== null);

/**
 * Presses item `key` and drags it onto the list of records with no dates, which is on screen while a record has none.
 * Returns what showed just before the drop (`preview`), with the axe result then.
 */
async function dragToList(tab, key) {
  const box = await tab.locator(`.fs-tl-item[data-key="${key}"]`).first().boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2, { steps: 4 });
  const pane = await tab.locator('.fs-tl-undated').boundingBox();
  await tab.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 20, { steps: 8 });
  const during = await preview(tab);
  during.list = await overList(tab);
  during.axe = await axe(tab);
  await tab.mouse.up();
  return during;
}

test('an item dropped on the list of records with no dates loses its dates and its lane in one transaction', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u', undefined, undefined, ['p1'])]);
  await watch(tab);

  const during = await dragToList(tab, 'a');
  assert.deepEqual([during.list, during.over, during.ghost], [true, [], { lane: 'no dates', text: 'No dates' }], 'the list is the drop place and says what the drop leaves');
  assert.deepEqual(during.axe, [], 'axe during the drag');
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['end', 'start', 'who'] }]], 'one transaction: the time fields and the lane field');
  assert.deepEqual([s.record.start, s.record.end, s.record.who, s.status], [null, null, [], 'Moved: Task a has no dates'], 'the fields are emptied, as the format writes an empty value');
  assert.deepEqual([await listed(tab), await tab.locator('.fs-tl-item').count()], [{ shown: true, items: ['Task a', 'Task u'] }, 0], 'listed in store order, and no longer drawn');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual([(await state(tab, 'a')).record, (await listed(tab)).items], [task('a', '2026-03-05', '2026-03-06', ['p0']), ['Task u']], 'back where it was');
  assert.deepEqual(await tab.evaluate(() => document.querySelectorAll('[data-drag], [data-over], .fs-tl-ghost').length), 0, 'no drag marks left');

  // The end of an item is resized, not taken off the dates: only a whole item goes to the list.
  const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const pane = await tab.locator('.fs-tl-head').boundingBox();
  await tab.mouse.move(box.x + box.width - 1.5, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(pane.x + 10, box.y + box.height / 2, { steps: 8 });
  assert.equal(await overList(tab), false, 'resizing over the list: not a drop place');
  await tab.mouse.up();
  assert.deepEqual((await state(tab, 'a')).record.start, '2026-03-05', 'the record keeps its dates');
  assert.deepEqual(await axe(tab), [], 'axe after the drags');
  await close(tab);
});

test('a listed record that has a lane, let go on the list it was picked up from, keeps its lane and writes nothing', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('u', undefined, undefined, ['p1']), task('v', undefined, undefined, ['p0'])]);
  await watch(tab);
  const u = await tab.locator('.fs-tl-ud[data-undated="u"]').boundingBox();
  const v = await tab.locator('.fs-tl-ud[data-undated="v"]').boundingBox();
  const row = await lane(tab, 'Hana Seo').locator('.fs-tl-lane').boundingBox();

  // Inside the list: over the other entry and back.
  await tab.mouse.move(u.x + 10, u.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(v.x + 10, v.y + 5, { steps: 4 });
  assert.deepEqual([(await preview(tab)).ghost, await overList(tab)], [null, false], 'the list it came from is no drop place');
  await tab.mouse.move(u.x + 10, u.y + 5, { steps: 4 });
  await tab.mouse.up();

  // Out over a lane and back onto the list.
  await tab.mouse.move(u.x + 10, u.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(row.x + 100, row.y + 5, { steps: 4 });
  assert.equal((await preview(tab)).ghost?.lane, 'Hana Seo', 'out: the lane takes it');
  await tab.mouse.move(u.x + 10, u.y + 5, { steps: 4 });
  assert.deepEqual([(await preview(tab)).ghost, await overList(tab)], [null, false], 'back: no drop box, no mark');
  await tab.mouse.up();

  const s = await state(tab, 'u');
  assert.deepEqual([s.txs, s.record.who, s.record.start], [[], [{ resource: 'p1' }], undefined], 'nothing written, the lane it reads kept');
  assert.deepEqual((await listed(tab)).items, ['Task u', 'Task v'], 'both still listed');
  await close(tab);
});

test('a drop on the list is refused by canDrop and by a time field that will not empty, and writes nothing', { skip }, async () => {
  // `?block=undated`: `canDrop` refuses the place with no dates, which is `{ lane: null }` and no times.
  const blocked = await open('?tasks=0&people=2&block=undated');
  await seed(blocked, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u')]);
  await watch(blocked);
  const during = await dragToList(blocked, 'a');
  assert.deepEqual([during.list, during.ghost], [true, { lane: 'no dates', text: 'Task a cannot go here' }], 'the drop box says why');
  assert.deepEqual(await blocked.evaluate(() => [window.txs.length, window.drops.at(-1), document.querySelector('.fs-tl [role=status]').textContent]), [0, { record: 'a', to: { lane: null } }, 'Task a cannot go here'], 'nothing written, asked with no times and no lane');
  assert.deepEqual((await listed(blocked)).items, ['Task u'], 'not on the list');
  await close(blocked);

  // `?fields=keep`: the start keeps its value when written empty, as a column a database marks NOT NULL.
  const kept = await open('?tasks=0&people=2&fields=keep');
  await seed(kept, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u')]);
  await watch(kept);
  await dragToList(kept, 'a');
  const s = await state(kept, 'a');
  assert.deepEqual([s.txs.length, s.record.start, s.record.end, s.record.who, s.status], [0, '2026-03-05', '2026-03-06', [{ resource: 'p0' }], 'Not moved: Task a keeps its dates'], 'nothing written, not even the lane');
  await close(kept);
});

test('the list takes the keys of items: Up and Down walk it, Enter picks a record up, arrows place it, Enter writes it and focus follows to its item', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('u', undefined, undefined, undefined, { periodIds: ['i1'] }), task('v')]);
  await watch(tab);
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-ud')].filter((b) => !b.closest('[hidden]')).map((b) => b.tabIndex)), [0, -1], 'one Tab stop in the list');
  await tab.focus('button:text-is("Quarter")');
  await tab.keyboard.press('Tab');
  assert.equal(await focusedUndated(tab), 'u', 'Tab reaches the list before the grid');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focusedUndated(tab), 'v');
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await tab.evaluate(() => [document.activeElement.dataset.undated, document.activeElement.matches(':focus-visible'), getComputedStyle(document.activeElement).outlineStyle]), ['u', true, 'solid']);
  await tab.keyboard.press('Enter');
  assert.match(await status(tab), /^Moving Task u\. Left and Right move it, with Shift its end, with Alt its start\. Up and Down change the lane\. Enter drops, Escape cancels\.$/, 'no periods for a record with no dates');
  const steps = [];
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
    await tab.keyboard.press(key);
    steps.push([await status(tab), (await preview(tab)).over.length]);
  }
  assert.match(steps[0][0], local(/^Start of the month\. Task u, Mar 1, 2026, 12:00\sAM – Mar 2, 2026, 12:00\sAM$/), "starts on the month's first day; the step out is announced");
  assert.match(steps[1][0], /^Start of the month/, 'Up from None does not reach the bands');
  assert.match(steps[2][0], local(/^Task u, Mar 2, 2026, 12:00\sAM – Mar 3, 2026, 12:00\sAM, None$/));
  assert.match(steps[3][0], local(/^Task u, Mar 2, 2026, 12:00\sAM – Mar 3, 2026, 12:00\sAM, Hana Seo$/));
  assert.equal(steps.reduce((n, [, over]) => n + over, 0), 0, 'no band highlighted');
  assert.equal((await preview(tab)).ghost?.lane, 'Hana Seo');
  assert.deepEqual(await axe(tab), [], 'axe in move mode from the list');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'u');
  assert.deepEqual([s.txs, s.record.start, s.record.end, s.record.who, s.record.periodIds], [[[{ id: 'u', keys: ['end', 'start', 'who'] }]], '2026-03-02T00:00:00+00:00', '2026-03-03T00:00:00+00:00', [{ resource: 'p0' }], ['i1']]);
  assert.equal(await focus(tab), 'u@Hana Seo', 'focus on the new item');

  await tab.focus('.fs-tl-ud[data-undated="v"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Escape');
  assert.deepEqual([await status(tab), (await state(tab, 'v')).txs.length, (await listed(tab)).items], ['Move cancelled', 1, ['Task v']], 'Escape writes nothing');
  await close(tab);
});

test('the list takes Home, End, PageUp, and PageDown; out of view, its Tab stop is the list itself, whose keys scroll the stop back in and focus it', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, Array.from({ length: 200 }, (_, i) => task(`u${i}`)));
  await tab.focus('.fs-tl-ud[data-undated="u0"]');
  const page = await tab.evaluate(() => Math.floor(document.querySelector('.fs-tl-undated [role=list]').clientHeight / 28));
  assert.ok(page > 1, `a page is ${page} rows`);
  const mounted = () => tab.evaluate(() => [...document.querySelectorAll('.fs-tl-ud')].filter((b) => !b.closest('[hidden]')).map((b) => b.dataset.undated));
  assert.equal((await mounted()).includes('u199'), false, 'the last record is not drawn');
  const walk = [];
  for (const key of ['End', 'PageUp', 'Home', 'PageDown', 'PageDown', 'ArrowUp', 'PageUp', 'PageUp']) {
    await tab.keyboard.press(key);
    walk.push(await focusedUndated(tab));
  }
  assert.deepEqual(walk, ['u199', `u${199 - page}`, 'u0', `u${page}`, `u${2 * page}`, `u${2 * page - 1}`, `u${page - 1}`, 'u0']);

  await tab.keyboard.press('End');
  const listStop = () => tab.evaluate(() => [document.querySelector('.fs-tl-undated [role=list]').tabIndex, [...document.querySelectorAll('.fs-tl-ud[tabindex="0"]')].filter((b) => !b.closest('[hidden]')).map((b) => b.dataset.undated)]);
  assert.deepEqual(await listStop(), [-1, ['u199']], 'the stop button is drawn: it is the Tab stop');
  await tab.evaluate(() => (document.querySelector('.fs-tl-undated [role=list]').scrollTop = 0));
  await tab.waitForFunction(() => document.querySelector('.fs-tl-undated [role=list]').tabIndex === 0);
  assert.deepEqual(await listStop(), [0, []], 'scrolled away from the stop button, the list is the Tab stop');
  await tab.focus('button:text-is("Quarter")');
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'list', 'Tab reaches the list');
  assert.deepEqual(await axe(tab), []);
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focusedUndated(tab), 'u199', 'a key on the list scrolls the stop back in and focuses it');
  assert.deepEqual(await listStop(), [-1, ['u199']]);
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Month', 'one Tab stop in the list again; back to the chosen preset, the one stop of the radio group');
  await close(tab);
});

test('a list made shorter or taller by a resize, with no scroll, keeps one Tab stop', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, Array.from({ length: 200 }, (_, i) => task(`u${i}`)));
  await tab.focus('.fs-tl-ud[data-undated="u0"]');
  await tab.keyboard.press('PageDown');
  const key = await focusedUndated(tab);
  await tab.focus('button:text-is("Quarter")');
  const listStop = () => tab.evaluate(() => [document.querySelector('.fs-tl-undated [role=list]').tabIndex, [...document.querySelectorAll('.fs-tl-ud[tabindex="0"]')].filter((b) => !b.closest('[hidden]')).map((b) => b.dataset.undated)]);
  assert.deepEqual(await listStop(), [-1, [key]], 'the stop button is drawn: it is the Tab stop');
  const resize = async (height) => {
    const top = await tab.evaluate((h) => {
      document.querySelector('.fs-tl-undated').style.height = h;
      return document.querySelector('.fs-tl-undated [role=list]').scrollTop;
    }, height);
    await frames(tab);
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-tl-undated [role=list]').scrollTop), top, 'the resize does not scroll the list');
  };
  await resize('80px');
  assert.deepEqual(await listStop(), [0, []], 'made shorter, the stop button is not drawn: the list is the Tab stop');
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'list', 'Tab reaches the list');
  await tab.focus('button:text-is("Quarter")');
  await resize('');
  assert.deepEqual(await listStop(), [-1, [key]], 'made taller again, the stop button is drawn: it alone is the Tab stop');
  await tab.keyboard.press('Tab');
  assert.equal(await focusedUndated(tab), key, 'Tab reaches the stop button');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

/** The toolbar and the axis as drawn: header cells (text, left against the lane cell, width) and the lane line tile. */
const axisOf = (tab) =>
  tab.evaluate(() => {
    const grid = document.querySelector('.fs-tl-grid');
    const cell = document.querySelector('.fs-tl-row .fs-tl-lane');
    const r = cell.getBoundingClientRect();
    return {
      title: document.querySelector('.fs-tl-bar h2').textContent,
      pressed: [...document.querySelectorAll('.fs-tl-bar [aria-checked=true]')].map((b) => b.textContent),
      nav: [...document.querySelectorAll('.fs-tl-bar .fs-group > [data-icon]')].map((b) => b.getAttribute('aria-label')),
      ticks: [...document.querySelectorAll('.fs-tl-tick')].map((t) => {
        const b = t.getBoundingClientRect();
        return { text: t.textContent, left: b.left - r.left, width: b.width };
      }),
      lane: r.width,
      pane: grid.clientWidth - 160,
      scroll: grid.scrollWidth,
      // The period and start of the lane lines' repeating gradient.
      tile: ['--fs-tl-cw', '--fs-tl-cx'].map((v) => parseFloat(getComputedStyle(grid).getPropertyValue(v))),
    };
  });

test('each preset shows its range in hour, day, or week cells, at least the preset\'s cell width; an item is as wide as the cells it covers', { skip }, async () => {
  const cases = [
    { preset: 'day', title: 'Tuesday, March 10, 2026', nav: ['Previous day', 'Next day'], cells: 24, first: '12 AM', min: 40, item: ['2026-03-10T09:00:00Z', '2026-03-10T11:30:00Z'], at: 9, covers: 2.5 },
    { preset: 'week', title: 'Mar 9 – 15, 2026', nav: ['Previous week', 'Next week'], cells: 7, first: () => new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 9)), min: 48, item: ['2026-03-10', '2026-03-11'], at: 1, covers: 2 },
    { preset: 'month', title: 'March 2026', nav: ['Previous month', 'Next month'], cells: 31, first: '1', min: 32, item: ['2026-03-03', '2026-03-05'], at: 2, covers: 3 },
    { preset: 'quarter', title: 'January – March 2026', nav: ['Previous quarter', 'Next quarter'], cells: 14, first: 'Dec 29', min: 40, item: ['2026-03-02', '2026-03-08'], at: 9, covers: 1 },
  ];
  for (const c of cases) {
    const tab = await open(`?tasks=0&people=1&preset=${c.preset}`);
    await seed(tab, [task('a', ...c.item, ['p0'])]);
    const a = await axisOf(tab);
    assert.deepEqual([a.title, a.pressed, a.nav], [c.title, [c.preset[0].toUpperCase() + c.preset.slice(1)], c.nav], c.preset);
    // A function runs in the page: engines order a weekday and its day differently (Chrome "9 Mon", WebKit "Mon 9").
    const first = typeof c.first === 'function' ? await tab.evaluate(c.first) : c.first;
    assert.deepEqual([a.ticks.length, a.ticks[0].text], [c.cells, first], `${c.preset} cells`);
    const w = a.ticks[1].width;
    assert.ok(w >= c.min, `${c.preset}: ${w} px a cell, at least ${c.min}`);
    a.ticks.forEach((t, i) => near(t.left, a.ticks[0].left + i * w, `${c.preset} cell ${i} on the linear axis`));
    near(a.lane, a.pane, `${c.preset}: the axis fits the pane`);
    near(a.tile[0], w, `${c.preset}: one lane line a cell`);
    near(a.tile[1], a.ticks[0].left, `${c.preset}: lane lines on the cell starts`);
    const item = (await drawn(tab))[1].items[0];
    near(item.left, a.ticks[c.at].left, `${c.preset}: item starts on its cell`);
    near(item.width, c.covers * w, `${c.preset}: item covers ${c.covers} cells`);
    assert.deepEqual(await axe(tab), [], `${c.preset} axe`);
    await close(tab);
  }
});

/** The wall minute at the middle of the viewport, and the px per minute. */
const middleOf = async (tab) => {
  const m = await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    const [preset, range] = [window.timeline.getPreset(), window.timeline.getRange()];
    return { preset, from: range.from, to: range.to, left: g.scrollLeft, visible: g.clientWidth - 160 };
  });
  const ppm = presetZoom(m.preset, m, m.visible).pxPerDay / 1440;
  return { minute: m.from / 60_000 + (m.left + m.visible / 2) / ppm, ppm };
};

test('a coarser preset and back shows the month it left', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&preset=month');
  const shown = () => tab.evaluate(() => window.timeline.getRangeTitle());
  await tab.evaluate(() => window.timeline.setDate(Date.UTC(2026, 0, 20)));
  assert.equal(await shown(), 'January 2026');
  await tab.evaluate(() => (window.timeline.setPreset('quarter'), window.timeline.setPreset('month')));
  assert.equal(await shown(), 'January 2026');
  // A move in between is the new place.
  await tab.evaluate(() => (window.timeline.setPreset('quarter'), window.timeline.next(), window.timeline.setPreset('month')));
  assert.equal(await shown(), 'May 2026');
  await tab.close();
});

/** The two header rows as drawn against the lane cell: the upper cells (text, box, label left) and the lower cells' top. */
const headRows = (tab) =>
  tab.evaluate(() => {
    const r = document.querySelector('.fs-tl-row .fs-tl-lane').getBoundingClientRect();
    const g = document.querySelector('.fs-tl-grid').getBoundingClientRect();
    return {
      upper: [...document.querySelectorAll('.fs-tl-up')].map((e) => {
        const b = e.getBoundingClientRect();
        return { text: e.textContent, left: b.left - r.left, top: b.top - r.top, bottom: b.bottom - r.top, width: b.width, label: e.firstElementChild.getBoundingClientRect().left - g.left };
      }),
      lowerTop: document.querySelector('.fs-tl-tick').getBoundingClientRect().top - r.top,
      tick: document.querySelector('.fs-tl-tick').getBoundingClientRect().height,
      head: document.querySelector('.fs-tl-head').getBoundingClientRect().height,
      lane: r.width,
    };
  });

test('quarter header names months above weeks; the month preset names its weeks above the days; day and week keep one row; the upper label stays in view', { skip }, async () => {
  let tab = await open('?tasks=0&people=1&preset=quarter');
  let h = await headRows(tab);
  assert.deepEqual(h.upper.map((u) => u.text), ['January', 'February', 'March']);
  let x = 0;
  h.upper.forEach((u, i) => {
    near(u.left, x, `${u.text} starts on its first day`);
    near(u.width, (h.lane * [31, 28, 31][i]) / 90, `${u.text} as wide as its days`);
    near(u.bottom, h.lowerTop, `${u.text} over the week row`);
    x += u.width;
  });
  near(h.head, 56, 'two 28 px rows high');
  assert.deepEqual(await axe(tab), [], 'quarter axe');
  await close(tab);

  tab = await open('?tasks=0&people=1&preset=month');
  h = await headRows(tab);
  const weeks = await tab.evaluate(() => {
    const f = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return [[23, 1], [2, 8], [9, 15], [16, 22], [23, 29], [30, 5]].map(([a, b], i) => f.formatRange(Date.UTC(2026, i ? 2 : 1, a), Date.UTC(2026, i === 5 ? 3 : 2, b)));
  });
  assert.deepEqual(h.upper.map((u) => u.text), weeks, 'Monday weeks over March 2026, each named by its days');
  near(h.upper[0].width, h.lane / 31, 'the week of 1 March shows its one day in the month');
  near(h.head, 56, 'two 28 px rows high');
  await close(tab);

  for (const preset of ['day', 'week']) {
    tab = await open(`?tasks=0&people=1&preset=${preset}`);
    h = await headRows(tab);
    assert.deepEqual([h.upper.length, Math.round(h.head), Math.round(h.tick)], [0, 28, 27], `${preset}: one row`);
    await close(tab);
  }

  // A narrow pane scrolled past the start of January: its label sticks past the lane names and the cell border.
  tab = await open('?tasks=0&people=1&preset=quarter', { width: 400, height: 600 });
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = 100));
  await tab.waitForFunction(() => document.querySelector('.fs-tl-grid').scrollLeft === 100);
  h = await headRows(tab);
  near(h.upper[0].label, NAME_PX + 5, 'January stays at the pane start');
  await close(tab);

  // The month row follows calendarSystem: the Persian quarter around 10 March 2026.
  tab = await open('?tasks=0&people=1&preset=quarter&locale=en-US&calendarSystem=persian');
  h = await headRows(tab);
  assert.deepEqual(h.upper.map((u) => u.text), ['Dey', 'Bahman', 'Esfand']);
  await close(tab);
});

test('the preset buttons switch the unit by pointer or keys, the middle of the viewport staying in the middle; a narrow pane keeps the minimum cell width and scrolls; previous and next move by the preset', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&date=2026-02-10', { width: 560, height: 600 });
  const middle = () => middleOf(tab);
  await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    g.scrollLeft = 13.5 * 32 - (g.clientWidth - 160) / 2;
  });
  const before = await middle();
  near(before.minute * before.ppm, (Date.UTC(2026, 1, 14, 12) / 60_000) * before.ppm, 'February scrolled to the 14th, noon, in the middle');

  await tab.click('button:text-is("Day")');
  let a = await axisOf(tab);
  let now = await middle();
  assert.deepEqual([a.title, a.pressed, a.ticks.length], ['Saturday, February 14, 2026', ['Day'], 24]);
  near(a.ticks[1].width, 40, 'day: the 40 px an hour floor');
  near(a.scroll, 160 + 24 * 40, 'day: scrolls across');
  near(now.minute * now.ppm, before.minute * now.ppm, 'month to day keeps the middle');

  await tab.focus('button:text-is("Day")');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Quarter', 'ArrowLeft from the first preset wraps to the last');
  await tab.keyboard.press('Enter');
  a = await axisOf(tab);
  now = await middle();
  assert.deepEqual([a.title, a.pressed], ['January – March 2026', ['Quarter']]);
  near(a.ticks[1].width, 40, 'quarter: the 40 px a week floor');
  near(now.minute * now.ppm, before.minute * now.ppm, 'day to quarter keeps the middle');

  await tab.focus('button:text-is("Week")');
  await tab.keyboard.press(' ');
  a = await axisOf(tab);
  assert.deepEqual([a.title, a.pressed], ['Feb 9 – 15, 2026', ['Week']], 'week fits the narrow pane, so the middle cannot stay; its week shows');
  near(a.lane, a.pane, 'week fits the pane');
  assert.deepEqual((await tab.evaluate(() => window.changes)).filter(([k]) => k === 'preset'), [['preset', 'day'], ['preset', 'quarter'], ['preset', 'week']], 'onPresetChange');

  await tab.click('button[aria-label="Next week"]');
  assert.equal((await axisOf(tab)).title, 'Feb 16 – 22, 2026');
  await tab.click('button:text-is("Quarter")');
  await tab.click('button[aria-label="Next quarter"]');
  assert.equal((await axisOf(tab)).title, 'April – June 2026');
  await tab.click('button[aria-label="Previous quarter"]');
  await tab.click('button[aria-label="Previous quarter"]');
  assert.equal((await axisOf(tab)).title, 'October – December 2025');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('+ and = show the next finer preset, - the next coarser, the middle of the viewport staying in the middle; the live region names the preset; a keyboard move ignores them', { skip }, async () => {
  // At this width every preset scrolls, so the middle can stay.
  const tab = await open('?tasks=0&people=1&date=2026-02-10', { width: 400, height: 600 });
  await seed(tab, [task('a', '2026-02-12', '2026-02-13', ['p0'])]);
  await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    g.scrollLeft = 11.5 * 32 - (g.clientWidth - 160) / 2;
  });
  const before = await middleOf(tab);
  near(before.minute * before.ppm, (Date.UTC(2026, 1, 12, 12) / 60_000) * before.ppm, 'February scrolled to the 12th, noon, in the middle');
  await tab.focus('.fs-tl-item[data-key="a"]');
  // The text drops the zero-width space `announce` of `@flowact/dom` puts on a message said twice in a row
  // (WCAG 4.1.3); `apps/demo/test/live-region.test.mjs` holds that rule.
  const live = async () => {
    const [preset, said, inside] = await tab.evaluate(() => [window.timeline.getPreset(), document.querySelector('.fs-tl [role=status]').textContent, document.querySelector('.fs-tl').contains(document.activeElement)]);
    return [preset, said.replaceAll('\u200B', ''), inside];
  };
  for (const [key, preset] of [['+', 'week'], ['=', 'day'], ['+', 'day'], ['-', 'week'], ['-', 'month'], ['-', 'quarter'], ['-', 'quarter'], ['=', 'month']]) {
    await tab.keyboard.type(key);
    assert.deepEqual(await live(), [preset, preset[0].toUpperCase() + preset.slice(1), true], `${key} to ${preset}`);
    const now = await middleOf(tab);
    near(now.minute * now.ppm, before.minute * now.ppm, `${key} to ${preset} keeps the middle`);
  }
  assert.deepEqual((await tab.evaluate(() => window.changes)).filter(([k]) => k === 'preset').map(([, p]) => p), ['week', 'day', 'week', 'month', 'quarter', 'month'], 'onPresetChange once a change');
  assert.deepEqual(await axe(tab), [], 'axe after key zoom');

  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('+');
  const [preset, said] = await live();
  assert.equal(preset, 'month', 'a keyboard move ignores +');
  assert.match(said, /^Moving Task a\./, 'the item is picked up');
  await tab.keyboard.press('Escape');
  await close(tab);
});

test('setPreset and setDate from code redraw without calling onPresetChange or onDateChange; toolbar and keyboard steps still call them', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&date=2026-02-10');
  const reported = () => tab.evaluate(() => window.changes.splice(0).map(([k]) => k));
  const shown = async () => {
    const a = await axisOf(tab);
    return [a.title, a.pressed];
  };
  assert.deepEqual(await reported(), [], 'nothing reported on creation');
  const month = await shown();
  await tab.evaluate(() => window.timeline.setPreset('week'));
  const week = await shown();
  assert.deepEqual(week[1], ['Week'], 'setPreset redraws the week');
  assert.notEqual(week[0], month[0], 'setPreset redraws the title');
  await tab.evaluate(() => window.timeline.setDate(Date.UTC(2026, 5, 10)));
  assert.deepEqual(await shown(), ['Jun 8 – 14, 2026', ['Week']], 'setDate redraws the week of June 10');
  await tab.evaluate(() => {
    window.timeline.next();
    window.timeline.previous();
  });
  assert.deepEqual(await shown(), ['Jun 8 – 14, 2026', ['Week']], 'next and previous redraw');
  assert.deepEqual(await reported(), [], 'the setters and methods report nothing');

  await tab.click('.fs-tl button:text-is("Month")');
  assert.equal((await reported())[0], 'preset', 'the Month button reports the preset');
  await tab.click('.fs-tl button[aria-label="Next month"]');
  assert.deepEqual(await reported(), ['date'], 'Next month reports the date');
  // WebKit on macOS does not focus a button on click, as Safari does not.
  await tab.focus('.fs-tl button[aria-label="Next month"]');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Previous month');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await reported(), ['date'], 'Previous month by Enter reports the date');
  await tab.keyboard.type('+');
  assert.equal(await tab.evaluate(() => window.timeline.getPreset()), 'week');
  assert.equal((await reported())[0], 'preset', '+ reports the preset');
  await close(tab);
});

test('hour cells follow hourCycle, 12 AM under h12 and 00 under h23', { skip }, async () => {
  for (const [hourCycle, want] of [['h12', ['12 AM', '1 AM', '1 PM']], ['h23', ['00', '01', '13']]]) {
    const tab = await open(`?tasks=0&people=1&preset=day&locale=en-US&hourCycle=${hourCycle}`);
    const { ticks } = await axisOf(tab);
    assert.deepEqual([ticks.length, ...[0, 1, 13].map((i) => ticks[i].text)], [24, ...want], hourCycle);
    await close(tab);
  }
});

test('under calendarSystem persian the month preset shows a Persian month in its day numbers, and previous and next go a Persian month', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&locale=en-US&calendarSystem=persian');
  const shown = async () => {
    const a = await axisOf(tab);
    const r = await tab.evaluate(() => window.timeline.getRange());
    return [new Date(r.from).toISOString().slice(0, 10), new Date(r.to).toISOString().slice(0, 10), a.title, a.ticks.length, a.ticks[0].text, a.ticks.at(-1).text];
  };
  assert.deepEqual(await shown(), ['2026-02-20', '2026-03-21', 'Esfand 1404 AP', 29, '1', '29'], 'Esfand 1404 around 10 March 2026');
  await tab.click('button[aria-label="Next month"]');
  assert.deepEqual(await shown(), ['2026-03-21', '2026-04-21', 'Farvardin 1405 AP', 31, '1', '31'], 'next: Farvardin 1405');
  await tab.click('button[aria-label="Previous month"]');
  await tab.click('button[aria-label="Previous month"]');
  assert.deepEqual((await shown()).slice(0, 3), ['2026-01-21', '2026-02-20', 'Bahman 1404 AP'], 'previous twice: Bahman 1404');
  assert.deepEqual(await axe(tab), [], 'axe');
  await close(tab);
});

test('with no calendarSystem the locale default calendar sets both the text and the month: fa-IR shows a Persian month, calendarSystem gregory a Gregorian one', { skip }, async () => {
  for (const [search, from, to, cells] of [['', '2026-02-20', '2026-03-21', 29], ['&calendarSystem=gregory', '2026-03-01', '2026-04-01', 31]]) {
    const tab = await open(`?tasks=0&people=1&locale=fa-IR${search}`);
    const got = await tab.evaluate(() => {
      const { from, to } = window.timeline.getRange();
      const ticks = [...document.querySelectorAll('.fs-tl-tick')].map((t) => t.textContent);
      const calendar = new Intl.DateTimeFormat('fa-IR', new URLSearchParams(location.search).has('calendarSystem') ? { calendar: 'gregory' } : {});
      const f = (o) => new Intl.DateTimeFormat('fa-IR', { ...o, calendar: calendar.resolvedOptions().calendar, timeZone: 'UTC' });
      return {
        range: [new Date(from).toISOString().slice(0, 10), new Date(to).toISOString().slice(0, 10)],
        title: [document.querySelector('.fs-tl-bar h2').textContent, f({ month: 'long', year: 'numeric' }).format(from)],
        cells: [ticks.length, ticks[0], f({ day: 'numeric' }).format(from)],
        presets: [...document.querySelectorAll('.fs-tl [data-preset]')].map((b) => b.dataset.preset),
      };
    });
    assert.deepEqual(got.range, [from, to], `fa-IR${search} range`);
    assert.equal(got.title[0], got.title[1], `fa-IR${search} title`);
    assert.deepEqual(got.cells, [cells, got.cells[2], got.cells[2]], `fa-IR${search} cells`);
    assert.deepEqual(got.presets, ['day', 'week', 'month', 'quarter']);
    await close(tab);
  }
});

test('a calendarSystem with no quarters has no quarter preset; quarter throws RangeError on creation and setPreset', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&locale=en-US&calendarSystem=hebrew');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-tl [data-preset]')].map((b) => b.dataset.preset)), ['day', 'week', 'month']);
  assert.equal((await axisOf(tab)).title, 'Adar 5786');
  await tab.focus('.fs-tl-grid');
  await tab.keyboard.type('-');
  assert.equal(await tab.evaluate(() => window.timeline.getPreset()), 'month', '- past month stays on month');
  const error = (e) => (e ? `${e.name}: ${e.message}` : 'none');
  const setQuarter = await tab.evaluate(() => {
    try {
      window.timeline.setPreset('quarter');
    } catch (e) {
      return { name: e.name, message: e.message };
    }
  });
  assert.equal(error(setQuarter), 'RangeError: calendar hebrew has no quarter preset');
  assert.equal(await tab.evaluate(() => window.timeline.getPreset()), 'month', 'the refused preset changes nothing');
  const remount = (o) =>
    tab.evaluate((o) => {
      try {
        window.remount(o);
      } catch (e) {
        return { name: e.name, message: e.message };
      }
    }, o);
  assert.equal(error(await remount({ preset: 'quarter' })), 'RangeError: calendar hebrew has no quarter preset');
  assert.match(error(await remount({ calendarSystem: 'foo' })), /^RangeError: /, 'an id Intl does not know');
  await close(tab);
});

/** Drags item `key` by `minutes` of an hour-cell axis on its `at` handle, or in the middle. */
const dragBy = async (tab, key, minutes, at) => dragItem(tab, key, { dx: (minutes * (await dayPx(tab))) / 60 }, { at });

test('hour cells snap the moved edge to the nearest 15 minutes by pointer and keys; a record with no dates dropped there starts on the 15 minutes under the pointer', { skip }, async () => {
  const tab = await open('?tasks=0&people=1&preset=day');
  await seed(tab, [task('t', '2026-03-10T10:07:00Z', '2026-03-10T11:07:00Z', ['p0']), task('u')]);
  await watch(tab);
  await dragBy(tab, 't', 20);
  let s = await state(tab, 't');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T10:30:00Z', '2026-03-10T11:30:00Z'], '10:07 dragged 20 minutes starts 10:30');
  await dragBy(tab, 't', 55, 'end');
  s = await state(tab, 't');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T10:30:00Z', '2026-03-10T12:30:00Z'], 'the end handle: 11:30 and 55 minutes to 12:30');
  await dragBy(tab, 't', -300, 'end');
  assert.equal((await state(tab, 't')).record.end, '2026-03-10T10:45:00Z', 'a resize keeps one 15-minute step');
  await tab.focus('.fs-tl-item[data-key="t"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  s = await state(tab, 't');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T10:45:00Z', '2026-03-10T11:00:00Z'], 'a key moves 15 minutes');

  const box = await tab.locator('.fs-tl-ud[data-undated="u"]').boundingBox();
  const row = await lane(tab, 'Hana Seo').locator('.fs-tl-lane').boundingBox();
  const hour = await dayPx(tab);
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(row.x + (6 + 22 / 60) * hour, row.y + row.height / 2, { steps: 8 });
  await tab.mouse.up();
  s = await state(tab, 'u');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T06:15:00+00:00', '2026-03-11T06:15:00+00:00'], 'dropped at 06:22: starts 06:15, a day long');
  await close(tab);
});

test('a DST day is 24 hour cells, the repeated hour one cell; a drop into it writes the first instant unless the item was on the second', { skip }, async () => {
  let tab = await open('?tasks=0&people=1&preset=day&zone=America/New_York&date=2026-03-08');
  let a = await axisOf(tab);
  assert.deepEqual([a.title, a.ticks.length, a.ticks.filter((t) => t.text === '2 AM').length], ['Sunday, March 8, 2026', 24, 1], 'spring forward: 24 cells, 2 AM kept');
  await close(tab);

  tab = await open('?tasks=0&people=1&preset=day&zone=America/New_York&date=2026-11-01');
  a = await axisOf(tab);
  assert.deepEqual([a.ticks.length, a.ticks.filter((t) => t.text === '1 AM').length], [24, 1], 'fall back: 24 cells, one 1 AM');
  await seed(tab, [task('e', '2026-11-01T00:20:00-04:00', '2026-11-01T00:50:00-04:00', ['p0']), task('s', '2026-11-01T01:05:00-05:00', '2026-11-01T01:35:00-05:00', ['p0'])]);
  const items = (await drawn(tab))[1].items;
  near(items.find((i) => i.key === 's').left, (65 / 60) * a.ticks[1].width, 'the second 01:05 is drawn in the one 1 AM cell');
  await dragBy(tab, 'e', 70);
  let s = await state(tab, 'e');
  assert.deepEqual([s.record.start, s.record.end], ['2026-11-01T01:30:00-04:00', '2026-11-01T02:00:00-05:00'], 'to 01:30: the first (EDT) instant; the wall length kept');
  await dragBy(tab, 's', 25);
  s = await state(tab, 's');
  assert.deepEqual([s.record.start, s.record.end], ['2026-11-01T01:30:00-05:00', '2026-11-01T02:00:00-05:00'], 'from the second 01:05: stays on the second (EST) instant');
  await close(tab);
});

test('with value lanes every record has a lane value; a record with no dates dropped on another lane moves its value there, on its own lane writes the times only, on None clears it', { skip }, async () => {
  const tab = await open('?tasks=0&lanes=status');
  const todo = (id) => task(id, undefined, undefined, undefined, { status: 'todo' });
  await seed(tab, [todo('u'), todo('v'), todo('w')]);
  await watch(tab);
  await dragUndated(tab, 'u', { lane: 'doing', day: 12 });
  let s = await state(tab, 'u');
  assert.deepEqual([s.txs.at(-1), s.record.status], [[{ id: 'u', keys: ['end', 'start', 'status'] }], 'doing']);
  await dragUndated(tab, 'v', { lane: 'todo', day: 5 });
  s = await state(tab, 'v');
  assert.deepEqual([s.txs.at(-1), s.record.status, s.record.start], [[{ id: 'v', keys: ['end', 'start'] }], 'todo', '2026-03-05T00:00:00+00:00']);
  await dragUndated(tab, 'w', { lane: 'None', day: 6 });
  s = await state(tab, 'w');
  assert.deepEqual([s.txs.at(-1), s.record.status], [[{ id: 'w', keys: ['end', 'start', 'status'] }], undefined]);
  await close(tab);
});

const LARGE = 'timeline-view-large.html';
/** The lanes the layout puts in the lane axis px range [top, bottom). */
function lanesIn(layout, top, bottom) {
  const out = [];
  let y = 0;
  layout.forEach((l, i) => {
    if (y < bottom && y + l.height + 1 > top) out.push(i);
    y += l.height + 1;
  });
  return out;
}

test('10,000 items in 500 lanes draw only the lanes in view and 400 px around it, each placed as the layout does; the scroll height is every lane\'s from the start', { skip }, async () => {
  const tab = await open('', undefined, LARGE);
  const layout = await expected(tab, 'resource', 500);
  assert.equal(layout.length, 501);
  const total = layout.reduce((n, l) => n + l.height + 1, 0);
  const sizes = () => tab.evaluate(() => ({ lanes: document.querySelector('.fs-tl-lanes').offsetHeight, items: document.querySelectorAll('.fs-tl-item').length, store: window.store.ids().length }));
  for (const scrollTop of [0, 20_000, 1e6]) {
    await tab.evaluate((y) => (document.querySelector('.fs-tl-grid').scrollTop = y), scrollTop);
    await tab.evaluate(() => new Promise(requestAnimationFrame));
    const view = await inView(tab);
    const rows = await drawn(tab);
    assert.deepEqual(rows.map((r) => r.lane), lanesIn(layout, view.top - 400, view.bottom + 400), `at ${scrollTop}: the lanes drawn`);
    assertDrawn(rows, layout, view, `at ${scrollTop}`);
    const s = await sizes();
    assert.equal(s.lanes, total, `at ${scrollTop}: the lane area is every lane's height`);
    assert.ok(s.items === rows.reduce((n, r) => n + r.items.length, 0) && s.items < 1000, `at ${scrollTop}: ${s.items} item boxes for ${s.store} records`);
  }
  await close(tab);
});

test('a view mounted below 3000 px of page content draws the lanes in its own scroll window, whatever the page and the grid are scrolled to; arrows still reach lanes out of the DOM', { skip }, async () => {
  const tab = await open('', undefined, LARGE);
  await tab.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '3000px';
    document.getElementById('root').before(spacer);
    window.remount({});
  });
  const layout = await expected(tab, 'resource', 500);
  for (const [page, scrollTop] of [[0, 0], [3000, 0], [3000, 20_000]]) {
    await tab.evaluate(([p, y]) => {
      window.scrollTo(0, p);
      document.querySelector('.fs-tl-grid').scrollTop = y;
    }, [page, scrollTop]);
    await tab.evaluate(() => new Promise(requestAnimationFrame));
    const view = await inView(tab);
    const rows = await drawn(tab);
    assert.ok(rows.length > 0 && rows.some((r) => r.items.length > 0), `page ${page}, grid ${scrollTop}: lanes and items drawn`);
    assert.deepEqual(rows.map((r) => r.lane), lanesIn(layout, view.top - 400, view.bottom + 400), `page ${page}, grid ${scrollTop}: the lanes drawn`);
    assertDrawn(rows, layout, view, `page ${page}, grid ${scrollTop}`);
  }

  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollTop = 0));
  await tab.evaluate(() => new Promise(requestAnimationFrame));
  await tab.focus('.fs-tl-row:nth-child(2) .fs-tl-item');
  for (let i = 0; i < 40; i++) await tab.keyboard.press('ArrowDown');
  const to = layout.map((l, i) => (l.items.length ? i : 0)).filter((i) => i > 1)[39];
  assert.match(await focus(tab), new RegExp(`@${person(to - 1)}$`), 'forty lanes with items down');
  const shown = await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid').getBoundingClientRect();
    const b = document.activeElement.getBoundingClientRect();
    return b.top >= g.top && b.bottom <= g.bottom;
  });
  assert.ok(shown, 'the focused item is inside the grid window');
  await close(tab);
});

test('a scroll keeps the nodes of the lanes and items that stay and makes only the ones that enter; a store change keeps every node and redraws the changed record, in both lanes of a two-lane record', { skip }, async () => {
  const tab = await open('', undefined, LARGE);
  /** Saves the drawn rows and boxes by key, or compares the drawn ones with the saved ones. */
  const nodes = (save) =>
    tab.evaluate((save) => {
      const now = new Map([...document.querySelectorAll('.fs-tl-row, .fs-tl-item, .fs-tl-more')].map((e) => [e.dataset.nav ?? e.querySelector('[role=rowheader]').textContent, e]));
      if (save) return void (window.before = now);
      const stayed = [...now.keys()].filter((k) => window.before.has(k));
      return { stayed: stayed.length, made: now.size - stayed.length, replaced: stayed.filter((k) => now.get(k) !== window.before.get(k)) };
    }, save);
  await tab.evaluate(() => window.store.transact((d) => d.update('t0', (t) => ({ ...t, who: [{ resource: 'p0' }, { resource: 'p1' }] }))));
  const copies = await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-item[data-key="t0"]')].map((e) => e.dataset.nav));
  assert.deepEqual(copies, ['t0/p0', 't0/p1'], 'each lane copy has its own key');

  await nodes(true);
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollTop = 300));
  await tab.evaluate(() => new Promise(requestAnimationFrame));
  let c = await nodes(false);
  assert.ok(c.stayed > 50 && c.made > 0, `a 300 px scroll keeps ${c.stayed} nodes and makes ${c.made}`);
  assert.deepEqual(c.replaced, [], 'no kept key gets a new node');

  await nodes(true);
  await tab.evaluate(() => window.store.transact((d) => d.update('t0', { title: 'Zero, renamed' })));
  c = await nodes(false);
  assert.deepEqual([c.made, c.replaced], [0, []], 'a store change makes no node and replaces none');
  assert.deepEqual(
    await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-item[data-key="t0"]')].map((e) => e.getAttribute('aria-label'))),
    ['Zero, renamed, Mar 1, 2026, Hana Seo', 'Zero, renamed, Mar 1, 2026, Ola Berg'],
    'both copies redrawn',
  );
  await close(tab);
});

test('arrows reach items in lanes out of the DOM; the focused item scrolled out of the DOM leaves the grid as the Tab stop; an item held by the keys stays drawn wherever the view scrolls', { skip }, async () => {
  const tab = await open('', undefined, LARGE);
  await tab.focus('.fs-tl-row:nth-child(2) .fs-tl-item');
  assert.match(await focus(tab), /@Hana Seo$/);
  for (let i = 0; i < 40; i++) await tab.keyboard.press('ArrowDown');
  // Down skips a lane with nothing in it: one in ten people has no task.
  const to = (await expected(tab, 'resource', 500)).map((l, i) => (l.items.length ? i : 0)).filter((i) => i > 1)[39];
  assert.match(await focus(tab), new RegExp(`@${person(to - 1)}$`), 'forty lanes with items down, past the lanes drawn at first');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-tl-lane[data-lane="1"]')), null, 'the first lanes left the DOM');

  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollTop = 0));
  await tab.waitForFunction(() => document.activeElement === document.querySelector('.fs-tl-grid'));
  assert.deepEqual([await focus(tab), await stops(tab)], ['grid', ['fs-tl-grid']], 'scrolled away, the grid holds focus and the Tab stop');
  await tab.keyboard.press('ArrowRight');
  assert.match(await focus(tab), /@None$/, 'arrows go to the first item drawn');

  await tab.keyboard.press('Enter');
  const held = await tab.evaluate(() => document.activeElement.dataset.nav);
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollTop = 20_000));
  await tab.evaluate(() => new Promise(requestAnimationFrame));
  assert.deepEqual(
    await tab.evaluate((nav) => [document.querySelector(`[data-nav="${nav}"]`) === document.activeElement, document.querySelector('.fs-tl-lane[data-lane="0"]') !== null, document.querySelectorAll('.fs-tl-row').length > 2], held),
    [true, true, true],
    'the held item and its lane stay drawn, with the lanes in view',
  );
  await tab.keyboard.press('Escape');
  assert.equal(await status(tab), 'Move cancelled');
  await close(tab);
});

for (const search of ['', '?hide'])
test(`4x CPU wheel scroll over 10,000 items${search && ` (${search})`}, down and across, has no long task, no slow page frame, and no blank lane`, { skip }, async (t) => {
  await timingGate(t, `timeline view 4x CPU scroll${search}`, async () => {
    // Narrower than the month, so the view scrolls across too; the month without its hidden days is narrower still.
    const context = await browser.newContext({ viewport: { width: search ? 600 : 800, height: 720 } });
    try {
      const tab = await open(search, undefined, LARGE, context);
      const want = (await expected(tab, 'resource', 500, search === '?hide')).map((l) => l.items.map((p) => [String(p.item.id), p.x, p.x + p.width]));
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 500, 400);
      await tab.evaluate((want) => {
        window.__blank = 0;
        window.__missing = 0;
        window.__checked = 0;
        window.__rec = true;
        const grid = document.querySelector('.fs-tl-grid');
        const tick = () => {
          const r = grid.getBoundingClientRect();
          // A point in the lane area near the bottom of the view must be on a lane row, not the empty lane box, and that
          // row must show every item the layout has in the time window: a row drawn before its items is blank too.
          const cell = document.elementFromPoint(r.left + 180, r.bottom - 24)?.closest('.fs-tl-row')?.querySelector('.fs-tl-lane');
          if (!cell) window.__blank++;
          else {
            const left = grid.scrollLeft;
            const right = left + grid.clientWidth - 160;
            const due = want[cell.dataset.lane].filter(([, a, b]) => a < right && b > left);
            const keys = new Set([...cell.querySelectorAll('.fs-tl-item')].map((e) => e.dataset.key));
            if (due.length) window.__checked++;
            if (due.some(([k]) => !keys.has(k))) window.__missing++;
          }
          if (window.__rec) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, want);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(300);
      const down = await tab.evaluate(() => document.querySelector('.fs-tl-grid').scrollTop);
      let across = 0;
      for (let i = 0; i < 10; i++) {
        await tab.mouse.wheel(i < 5 ? 400 : -400, 0);
        await tab.waitForTimeout(16);
        if (i === 4) {
          await tab.waitForTimeout(300);
          across = await tab.evaluate(() => document.querySelector('.fs-tl-grid').scrollLeft);
        }
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const { blank, missing, checked } = await tab.evaluate(() => {
        window.__rec = false;
        return { blank: window.__blank, missing: window.__missing, checked: window.__checked };
      });
      t.diagnostic(`timeline view 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, blank ${blank}, rows missing items ${missing} of ${checked} with items due, ${down}px down, ${across}px across`);
      assert.ok(down >= 15_000 && across > 200, `scrolled ${down} down, ${across} across`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      assert.equal(blank, 0, 'blank frames');
      assert.ok(checked > 0, 'some sampled rows have items in the time window');
      assert.equal(missing, 0, 'frames whose sampled row lacks an item the layout has in view');
    } finally {
      await context.close();
    }
  });
});

const calls = (tab, from = 0) => tab.evaluate((from) => window.server.log().slice(from), from);
const asked = (tab, from = 0) => calls(tab, from).then((l) => l.map((c) => c.period));
const settled = (tab) => tab.waitForFunction(() => window.server.settled());
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The grid's busy flag and the header's load text. */
const loadState = (tab) => tab.evaluate(() => ({ busy: document.querySelector('.fs-tl-grid').getAttribute('aria-busy'), text: document.querySelector('.fs-tl-load').textContent }));
const IDLE = { busy: null, text: '' };
const MONTH_AND_SIDES = ['2026-03-01..2026-04-01', '2026-02-01..2026-03-01', '2026-04-01..2026-05-01'];

test('period mode asks for the shown range, then one range on each side, then only parts not received; scroll asks for nothing', { skip }, async () => {
  // A 250 ms answer, not the 50 ms the other period checks use: the busy state below is read right after the page
  // opens, and under a parallel run a slower page start can eat a 50 ms window whole.
  const tab = await open('?period=1&delay=250&people=20', { width: 800, height: 600 });
  assert.deepEqual(await loadState(tab), { busy: 'true', text: 'Loading items…' }, 'busy while the month loads');
  await settled(tab);
  assert.deepEqual(await asked(tab), MONTH_AND_SIDES, 'March, then February and April');
  assert.ok((await calls(tab)).every((c) => c.zone === 'UTC' && !c.aborted), 'in the view zone, none aborted');
  assert.deepEqual(await loadState(tab), IDLE, 'idle once March arrived');
  assert.equal(await tab.evaluate(() => window.store.ids().length), 63, 'the answers filled the store');
  assertLayout(await drawn(tab), await expected(tab, 'resource', 20), 'after the load');

  const { scrollWidth, clientWidth, scrollHeight, clientHeight } = await tab.$eval('.fs-tl-grid', (g) => ({ scrollWidth: g.scrollWidth, clientWidth: g.clientWidth, scrollHeight: g.scrollHeight, clientHeight: g.clientHeight }));
  assert.ok(scrollWidth > clientWidth && scrollHeight > clientHeight, 'the month scrolls both ways at this size');
  for (const [left, top] of [[scrollWidth, 0], [scrollWidth / 2, scrollHeight], [0, 0]]) {
    await tab.$eval('.fs-tl-grid', (g, [l, t]) => g.scrollTo(l, t), [left, top]);
    await frames(tab);
  }
  assert.equal((await calls(tab)).length, 3, 'scrolling inside the shown range asks for nothing');

  await tab.click('button[aria-label="Next month"]');
  await settled(tab);
  assert.deepEqual(await asked(tab, 3), ['2026-05-01..2026-06-01'], 'April was received; only May is asked for');

  await tab.click('button[data-preset=quarter]');
  await settled(tab);
  assert.deepEqual(await asked(tab, 4), ['2026-06-01..2026-07-01', '2026-01-01..2026-02-01', '2026-07-01..2026-10-01'], 'the quarter gap, then the gaps of the quarters around it');

  const n = (await calls(tab)).length;
  await tab.click('button[data-preset=week]');
  await tab.click('button[data-preset=month]');
  await frames(tab);
  assert.equal((await calls(tab)).length, n, 'narrowing inside received ranges asks for nothing');
  assert.deepEqual(await loadState(tab), IDLE);
  await close(tab);
});

test('a period answer removes the records it overlaps and lacks, read as drawn; records with no dates stay', { skip }, async () => {
  const tab = await open('?period=1');
  await settled(tab);
  const undated = ['t13', 't33', 't53'];
  assert.deepEqual(await tab.$$eval('.fs-tl-ud', (els) => els.map((e) => e.dataset.undated)), undated, 'the pre-filled records with no dates survive the answers that lack them');
  await seed(tab, [
    { id: 'u1', title: 'No dates' },
    { id: 'e1', title: 'End only, May 31', end: '2026-05-31' },
    { id: 's1', title: 'Start only, June 1 00:00', start: '2026-06-01T00:00:00Z' },
  ]);
  await tab.click('button[aria-label="Next month"]');
  await settled(tab);
  const last = (await calls(tab)).at(-1);
  assert.equal(last.period, '2026-05-01..2026-06-01');
  const ids = [...undated, 'u1', 'e1', 's1'];
  for (const id of ids) assert.ok(!last.ids.includes(id), `the answer lacks ${id}`);
  const kept = await tab.evaluate((ids) => ids.filter((id) => window.store.get(id) !== undefined), ids);
  assert.deepEqual(kept, [...undated, 'u1', 's1'], 'e1, a date-only end drawn on May 31, is removed; s1, a zero-length start at the period end, and the records with no dates stay');
  assert.deepEqual(await tab.$$eval('.fs-tl-ud', (els) => els.map((e) => e.dataset.undated)), [...undated, 'u1'], 'the list keeps them');
  await close(tab);
});

test('a failed period shows its error, and Retry asks for it again', { skip }, async () => {
  const tab = await open('?period=1&delay=50&fail=1');
  await settled(tab);
  await frames(tab);
  assert.deepEqual(await loadState(tab), { busy: null, text: 'Items did not load: Server unavailable Retry' });
  assert.equal(await status(tab), 'Items did not load: Server unavailable', 'the live region says why');
  assert.equal(await tab.$$eval('.fs-tl-item', (els) => els.length), 0, 'nothing arrived');
  await tab.focus('.fs-tl-load button');
  await tab.keyboard.press('Enter');
  assert.equal((await loadState(tab)).busy, 'true', 'busy again');
  await settled(tab);
  assert.deepEqual(await asked(tab), [MONTH_AND_SIDES[0], ...MONTH_AND_SIDES], 'the failed month again, then the months around it');
  assert.deepEqual(await loadState(tab), IDLE);
  assert.equal(await tab.evaluate(() => document.activeElement.closest('.fs-tl-grid') !== null), true, 'focus moves from the gone Retry into the grid');
  assert.ok((await tab.$$eval('.fs-tl-item', (els) => els.length)) > 20, 'the month shows what arrived');
  await close(tab);
});

test("a view made again in another zone on the same connection aborts the old zone's request and asks in the new zone", { skip }, async () => {
  const tab = await open('?period=1&delay=600000');
  await tab.evaluate(() => window.remount({ zone: 'Asia/Seoul' }));
  assert.deepEqual(
    (await calls(tab)).map((c) => [c.period, c.zone, c.aborted]),
    [
      ['2026-03-01..2026-04-01', 'UTC', true],
      ['2026-03-01..2026-04-01', 'Asia/Seoul', false],
    ],
  );
  assert.deepEqual(await loadState(tab), { busy: 'true', text: 'Loading items…' });
  assert.equal(await tab.$$eval('.fs-tl', (els) => els.length), 1, 'one view');
  await close(tab);
});

/**
 * Period mode moved on to April, with task `a` on April 7 in Hana Seo and the May side request held; that answer
 * brings task `x`. `answer` lets it through and waits until it is in the store.
 */
async function aprilWithMayHeld() {
  const tab = await open('?period=1');
  await settled(tab);
  await seed(tab, [task('a', '2026-04-07', '2026-04-08', ['p0'])]);
  await tab.evaluate((x) => {
    window.server.tasks.set(x.id, x);
    window.server.pause();
  }, task('x', '2026-05-12', '2026-05-13', ['p1']));
  await tab.click('button[aria-label="Next month"]');
  assert.deepEqual((await calls(tab)).filter((c) => !c.ids).map((c) => c.period), ['2026-05-01..2026-06-01'], 'the May side request is held');
  await watch(tab);
  const answer = async () => {
    await tab.evaluate(() => window.server.resume());
    await settled(tab);
    await tab.waitForFunction(() => window.store.get('x') !== undefined);
  };
  return { tab, answer };
}

/** The drag marks drawn: the held box's `data-drag` and the drop box. */
const marks = (tab) => tab.evaluate(() => document.querySelectorAll('[data-drag], .fs-tl-ghost').length);
const changedIds = (txs) => txs.map((tx) => tx.map((c) => c.id));

test('a period answer that brings a record during a pointer drag keeps the drag; the drop writes only the time fields of the dragged item', { skip }, async () => {
  const { tab, answer } = await aprilWithMayHeld();
  const day = await dayPx(tab);
  const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(x0 + day, y0, { steps: 4 });
  assert.deepEqual((await preview(tab)).ghost, { lane: 'Hana Seo', text: 'Apr 8 – 9, 2026' }, 'dragging');
  await answer();
  assert.deepEqual([await marks(tab), (await preview(tab)).ghost], [2, { lane: 'Hana Seo', text: 'Apr 8 – 9, 2026' }], 'the drag and its drop box survive the answer');
  await tab.mouse.move(x0 + 2 * day, y0, { steps: 2 });
  await tab.mouse.up();
  const s = await state(tab, 'a');
  assert.deepEqual(changedIds(s.txs), [['x'], ['a']], 'the answer, then the drop');
  assert.deepEqual([s.txs.at(-1), s.record], [[{ id: 'a', keys: ['end', 'start'] }], task('a', '2026-04-09', '2026-04-10', ['p0'])], 'only the time fields of a');
  assert.equal(await marks(tab), 0, 'no drag marks left');
  await close(tab);
});

test('a period answer that brings a record during a keyboard move keeps the move; Enter writes it', { skip }, async () => {
  const { tab, answer } = await aprilWithMayHeld();
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await answer();
  assert.equal(await status(tab), 'Task a, Apr 8 – 9, 2026, Hana Seo', 'not cancelled');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await status(tab), 'Task a, Apr 9 – 10, 2026, Hana Seo', 'the move goes on from where it was');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'a');
  assert.deepEqual(changedIds(s.txs), [['x'], ['a']], 'the answer, then the drop');
  assert.deepEqual([s.txs.at(-1), s.record, s.status], [[{ id: 'a', keys: ['end', 'start'] }], task('a', '2026-04-09', '2026-04-10', ['p0']), 'Moved: Task a, Apr 9 – 10, 2026, Hana Seo']);
  assert.equal(await focus(tab), 'a@Hana Seo', 'focus stays on the moved item');
  await close(tab);
});

test('a drag or keyboard move ends without a write when the held record is removed or its dates or lane change under it; a title change keeps it', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  const a = task('a', '2026-03-05', '2026-03-06', ['p0']);
  await seed(tab, [a, task('c', '2026-03-02', '2026-03-03', ['p0'])]);
  await watch(tab);
  const day = await dayPx(tab);
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.evaluate(() => window.store.transact((d) => d.update('c', { start: '2026-03-20', end: '2026-03-21' })));
  assert.deepEqual([await status(tab), await focus(tab)], ['Task a, Mar 6 – 7, 2026, Hana Seo', 'a@Hana Seo'], 'another record now drawn after a keeps the move and its focus');
  await tab.keyboard.press('Escape');

  const reset = () => tab.evaluate((a) => window.store.transact((d) => (window.store.get(a.id) ? d.update(a.id, a) : d.add(a))), a);
  const change = (patch) => tab.evaluate((p) => window.store.transact((d) => (p ? d.update('a', p) : d.remove('a'))), patch);
  const txCount = async () => (await state(tab, 'a')).txs.length;
  const cases = [
    ['dates', { end: '2026-03-07' }],
    ['lane', { who: [{ resource: 'p1' }] }],
    ['removal', null],
  ];
  for (const [what, patch] of cases) {
    await reset();
    const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
    const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
    await tab.mouse.move(x0, y0);
    await tab.mouse.down();
    await tab.mouse.move(x0 + day, y0, { steps: 4 });
    await change({ title: `Task a, ${what}` });
    assert.equal(await marks(tab), 2, `pointer, ${what}: a title change keeps the drag`);
    await change(patch);
    const before = await txCount();
    assert.equal(await marks(tab), 0, `pointer, ${what}: the drag ended`);
    await tab.mouse.move(x0 + 2 * day, y0, { steps: 2 });
    await tab.mouse.up();
    assert.equal(await txCount(), before, `pointer, ${what}: the release writes nothing`);
  }
  for (const [what, patch] of cases) {
    await reset();
    await tab.focus('.fs-tl-item[data-key="a"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowRight');
    await change({ title: 'Task a' });
    assert.equal(await status(tab), 'Task a, Mar 6 – 7, 2026, Hana Seo', `keys, ${what}: a title change keeps the move`);
    await change(patch);
    const before = await txCount();
    assert.deepEqual([await status(tab), await marks(tab)], ['Move cancelled', 0], `keys, ${what}: the move ended, announced`);
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Escape');
    assert.equal(await txCount(), before, `keys, ${what}: Enter after it writes nothing`);
  }
  await close(tab);
});

test('a redraw that puts the held item into a "+K" ends a keyboard move, as its focus went with the box; a pointer drag goes on with its drop box', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);
  const over = ['o1', 'o2', 'o3'].map((id) => task(id, '2026-03-04', '2026-03-07', ['p0']));
  const unseed = () => tab.evaluate(() => window.store.transact((d) => ['o1', 'o2', 'o3'].forEach((id) => d.remove(id))));
  const inMore = () => tab.evaluate(() => document.querySelector('.fs-tl-item[data-key="a"]') === null && document.querySelector('.fs-tl-more') !== null);

  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await seed(tab, over);
  assert.deepEqual([await inMore(), await status(tab), await marks(tab)], [true, 'Move cancelled', 0], 'keys: a went into the "+K"; the move ended');
  await unseed();

  const day = await dayPx(tab);
  const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(x0 + day, y0, { steps: 4 });
  await seed(tab, over);
  assert.deepEqual([await inMore(), (await preview(tab)).ghost], [true, { lane: 'Hana Seo', text: 'Mar 6 – 7, 2026' }], 'pointer: a went into the "+K"; the drop box stays');
  await tab.mouse.up();
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs.at(-1), s.record.start], [[{ id: 'a', keys: ['end', 'start'] }], '2026-03-06'], 'the drop writes a');
  await close(tab);
});

test('a keyboard move from the undated list goes on when a record listed before it leaves the list; its mark and focus follow it to its new row', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('u'), task('v')]);
  await watch(tab);
  await tab.focus('.fs-tl-ud[data-undated="v"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  const moving = await status(tab);
  assert.match(moving, /^Task v, Mar 1, .*, Hana Seo$/);
  await tab.evaluate(() => window.store.transact((d) => d.remove('u')));
  const held = () => tab.evaluate(() => [...document.querySelectorAll('[data-drag]')].map((e) => [e.dataset.undated, e.closest('[hidden]') === null]));
  assert.deepEqual([await status(tab), (await listed(tab)).items, await held(), await focusedUndated(tab)], [moving, ['Task v'], [['v', true]], 'v'], 'the move goes on from the row v shows in');
  await tab.keyboard.press('Enter');
  const s = await state(tab, 'v');
  assert.deepEqual([s.txs.at(-1), s.record.who], [[{ id: 'v', keys: ['end', 'start', 'who'] }], [{ resource: 'p0' }]], 'Enter writes v');
  assert.equal(await focus(tab), 'v@Hana Seo', 'focus follows to its item');
  await close(tab);
});

test('a pointer drag ends without a write when the shown range changes, or when a lane it holds or would drop in is now another lane', { skip }, async () => {
  const tab = await open('?tasks=0&people=3');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);
  const day = await dayPx(tab);
  const txCount = async () => (await state(tab, 'a')).txs.length;
  const press = async (to) => {
    const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
    const row = to ? await lane(tab, to).boundingBox() : null;
    const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
    await tab.mouse.move(x0, y0);
    await tab.mouse.down();
    await tab.mouse.move(x0 + day, row ? row.y + row.height / 2 : y0, { steps: 4 });
    assert.equal(await marks(tab), 2, `dragging toward ${to ?? 'the same lane'}`);
  };

  await press();
  await tab.evaluate(() => window.timeline.next());
  assert.equal(await marks(tab), 0, 'next month: the drag ended');
  await tab.mouse.up();
  assert.equal(await txCount(), 0, 'next month: the release writes nothing');
  await tab.evaluate(() => window.timeline.previous());

  await press('Ola Berg');
  assert.deepEqual((await preview(tab)).ghost, { lane: 'Ola Berg', text: 'Mar 6 – 7, 2026' }, 'the drop box in Ola Berg');
  await tab.evaluate(() => window.persons.transact((d) => d.remove('p1')));
  assert.equal(await marks(tab), 0, 'the drop lane is now Mirela Dobos: the drag ended');
  await tab.mouse.up();
  assert.equal(await txCount(), 0, 'lane key change: the release writes nothing');
  assert.deepEqual((await state(tab, 'a')).record, task('a', '2026-03-05', '2026-03-06', ['p0']), 'a as it was');
  await close(tab);
});

test('a throw from a consumer callback while drawing leaves focus loss cancelling a keyboard move', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await tabStopAfter(tab);
  await tab.evaluate(() => {
    let thrown = false;
    const bad = {
      id: 'bad',
      start: '2026-03-10',
      end: '2026-03-11',
      who: [{ resource: 'p1' }],
      get title() {
        if (thrown) return 'Task bad';
        thrown = true;
        throw new Error('title failed');
      },
    };
    window.store.transact((d) => d.add(bad));
  });
  await tab.evaluate(() => new Promise(requestAnimationFrame));
  assert.ok(tab.errors.some((m) => m.includes('title failed')), `the throw reached the page: ${tab.errors}`);
  tab.errors.length = 0;
  await tab.focus('.fs-tl-item[data-key="a"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Tab');
  assert.equal(await status(tab), 'Move cancelled', 'focus loss cancels after the throw');
  await close(tab);
});

/** The non-working runs drawn in lane `name`, as [start, end) wall minutes read from their boxes against the lane cell. */
const shadedRuns = (tab, name) =>
  tab.evaluate((name) => {
    const row = [...document.querySelectorAll('.fs-tl-row')].find((r) => r.querySelector('[role=rowheader]').textContent === name);
    const cell = row.querySelector('.fs-tl-lane');
    const { from, to } = window.timeline.getRange();
    const ppm = cell.getBoundingClientRect().width / ((to - from) / 60_000);
    const at = (x) => Math.round(from / 60_000 + x / ppm);
    return [...cell.querySelectorAll('.fs-tl-shade')].map((e) => [at(parseFloat(e.style.left)), at(parseFloat(e.style.left) + parseFloat(e.style.width))]);
  }, name);

/** The runs that lie in [from, to), cut to it. */
const clip = (runs, from, to) => runs.map(([s, e]) => [Math.max(s, from), Math.min(e, to)]).filter(([s, e]) => s < e);

/**
 * The Gantt page at `zoom`, scrolled to show minute `from` at the left: its drawn non-working runs as [start, end)
 * minutes, and the minutes its scroll window and 400 px of overscan on each side cover, which it always draws.
 */
const ganttRuns = async (tab, zoom, from) => {
  await tab.evaluate(
    ({ zoom, from }) => {
      window.gantt.setZoom(zoom);
      document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(from);
    },
    { zoom, from },
  );
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab.evaluate(() => {
    const g = window.gantt;
    const r = document.querySelector('.fs-gantt-right');
    const at = (x) => Math.round(g.timeAt(x));
    const runs = [...document.querySelectorAll('.fs-gantt-shade')].map((e) => [at(parseFloat(e.style.left)), at(parseFloat(e.style.left) + parseFloat(e.style.width))]).sort((a, b) => a[0] - b[0]);
    return { runs, from: at(Math.max(0, r.scrollLeft - 400)), to: at(r.scrollLeft + r.clientWidth + 400) };
  });
};

test('the Gantt calendar shades the same minutes in the Timeline view as in the Gantt: weekends and a holiday under day cells, the hours off of a work day under hour cells', { skip }, async () => {
  const viewport = { width: 1600, height: 800 };
  const gantt = await browser.newPage({ viewport });
  await gantt.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await gantt.goto(`${base}/gantt.html?tasks=40`);
  await gantt.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const nov = Date.UTC(2026, 10, 1) / 60_000;
  const day = (d, h = 0) => nov + (d - 1) * 1440 + h * 60;
  const cases = [
    // November 2026: the weekends, the first day a Sunday, and Thursday the 26th a holiday.
    ['month', 'day', [[day(1), day(2)], [day(7), day(9)], [day(14), day(16)], [day(21), day(23)], [day(26), day(27)], [day(28), day(30)]]],
    // Wednesday 25 November: before 08:00, the 12:00 hour, and from 17:00.
    ['day', 'hour', [[day(25), day(25, 8)], [day(25, 12), day(25, 13)], [day(25, 17), day(26)]]],
  ];
  for (const [preset, zoom, want] of cases) {
    const tab = await open(`?tasks=0&preset=${preset}&date=2026-11-25`, viewport);
    const range = await tab.evaluate(() => window.timeline.getRange());
    const [from, to] = [range.from / 60_000, range.to / 60_000];
    const g = await ganttRuns(gantt, zoom, from);
    assert.ok(g.from <= from && g.to >= to, `${preset}: the Gantt draws the whole range: ${g.from}..${g.to} over ${from}..${to}`);
    const timeline = await shadedRuns(tab, 'None');
    assert.deepEqual(timeline, want, `${preset}: the Timeline view shades the calendar's non-working cells`);
    assert.deepEqual(timeline, clip(g.runs, from, to), `${preset}: the Gantt shades the same minutes`);
    await close(tab);
  }
  await gantt.close();
});

test("each lane shades its own calendar, else the view's; shades are drawn only in the time window, following a scroll", { skip }, async () => {
  const tab = await open('?people=2', { width: 640, height: 600 });
  const from = Date.UTC(2026, 2, 1) / 60_000;
  /** The March days drawn as ticks, the weekend ones among them, and the days each lane shades. */
  const days = async () => {
    const ticks = await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-tick')].map((t) => Number(t.textContent)));
    const shaded = async (name) => (await shadedRuns(tab, name)).flatMap(([s, e]) => Array.from({ length: (e - s) / 1440 }, (_, i) => (s - from) / 1440 + i + 1));
    return { ticks, weekend: ticks.filter((d) => [0, 6].includes(new Date(Date.UTC(2026, 2, d)).getUTCDay())), none: await shaded('None'), p0: await shaded('Hana Seo'), p1: await shaded('Ola Berg') };
  };
  const start = await days();
  assert.ok(start.ticks.length < 31 && start.weekend.length > 0, `a window of the month: ${start.ticks}`);
  assert.deepEqual([start.none, start.p0, start.p1], [start.weekend, start.weekend, []], "the view's calendar shades None and Hana Seo on the weekend days drawn; Ola Berg's own calendar shades nothing");
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = 1e6));
  await tab.waitForFunction(() => document.querySelector('.fs-tl-tick:last-child').textContent === '31');
  const end = await days();
  assert.ok(end.ticks[0] > 1, `scrolled: ${end.ticks}`);
  assert.deepEqual([end.none, end.p0, end.p1], [end.weekend, end.weekend, []], 'scrolled to the end: the weekend days drawn now');
  await close(tab);
});

/** A tab of a new context whose clock reads `now`, opened on `search` at `viewport`; `done` closes it with its context. */
async function openAt(now, search, viewport = { width: 1280, height: 720 }) {
  const context = await browser.newContext({ viewport });
  await context.clock.setFixedTime(new Date(now));
  const tab = await open(search, viewport, undefined, context);
  tab.done = async () => {
    await close(tab);
    await context.close();
  };
  return tab;
}
const rowCount = (tab) => tab.getAttribute('.fs-tl-grid', 'aria-rowcount');
const lanesAndKeys = async (tab) => (await drawn(tab)).map((r) => [r.name, r.items.map((e) => e.key)]);

test('a lane store change redraws the lane names, the row count, and the boxes; removing the lane of the focused item leaves the grid as the Tab stop', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('b', '2026-03-10', '2026-03-12', ['p1']), task('c', '2026-03-11', '2026-03-13', ['p2'])]);
  assert.deepEqual(await lanesAndKeys(tab), [['None', ['c']], ['Hana Seo', ['a']], ['Ola Berg', ['b']]], 'c reads an unknown lane: None');
  await tab.evaluate(() =>
    window.persons.transact((d) => {
      d.update('p0', { name: 'Ada' });
      d.add({ id: 'p2', name: 'Mirela Dobos' });
    }),
  );
  const rows = await drawn(tab);
  assert.deepEqual(rows.map((r) => [r.name, r.items.map((e) => e.key)]), [['None', []], ['Ada', ['a']], ['Ola Berg', ['b']], ['Mirela Dobos', ['c']]], 'renamed, and c in its new lane');
  assert.equal(await rowCount(tab), String(rows.length + 2), 'the lanes, the header row, and the band row');
  assertLayout(rows, await expected(tab, 'resource', 3), 'after the lane change');

  await tab.focus('.fs-tl-item[data-key="b"]');
  await tab.evaluate(() => window.persons.transact((d) => d.remove('p1')));
  assert.deepEqual([await focus(tab), await stops(tab)], ['grid', ['fs-tl-grid']], 'b went to None with its lane: the grid holds focus and the Tab stop');
  assert.deepEqual(await lanesAndKeys(tab), [['None', ['b']], ['Ada', ['a']], ['Mirela Dobos', ['c']]]);
  assert.equal(await rowCount(tab), '5');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('parent lanes refuse a group dropped on its own lane or a lane under it, by pointer and keys, and write nothing', { skip }, async () => {
  const tab = await open('?tasks=0&lanes=parent');
  await seed(tab, [task('g', '2026-03-02', '2026-03-05'), task('sg', '2026-03-06', '2026-03-08', undefined, { parent: 'g' }), task('t', '2026-03-09', '2026-03-10', undefined, { parent: 'sg' })]);
  assert.deepEqual(await lanesAndKeys(tab), [['None', ['g']], ['Task g', ['sg']], ['Task sg', ['t']]], 'a group under a group is a lane');
  await watch(tab);
  await dragItem(tab, 'g', { lane: 'Task g' });
  assert.deepEqual([(await state(tab, 'g')).txs, await status(tab)], [[], "Not moved: Task g can't go to Task g"], 'pointer, its own lane');
  await dragItem(tab, 'g', { lane: 'Task sg' });
  assert.deepEqual([(await state(tab, 'g')).txs, await status(tab)], [[], "Not moved: Task g can't go to Task sg"], 'pointer, the lane of its child');

  for (const [downs, to] of [[1, 'Task g'], [2, 'Task sg']]) {
    await tab.focus('.fs-tl-item[data-key="g"]');
    await tab.keyboard.press('Enter');
    for (let i = 0; i < downs; i++) await tab.keyboard.press('ArrowDown');
    assert.equal((await preview(tab)).ghost?.lane, to);
    await tab.keyboard.press('Enter');
    assert.deepEqual([(await state(tab, 'g')).txs, await status(tab), await marks(tab)], [[], `Not moved: Task g can't go to ${to}`, 0], `keys, ${to}`);
  }
  await dragItem(tab, 't', { lane: 'Task g' });
  const t = await state(tab, 't');
  assert.deepEqual([t.txs, t.record.parent], [[[{ id: 't', keys: ['parent'] }]], 'g'], 'a lane not under the item takes it');
  await close(tab);
});

test('a milestone moved by pointer or keys writes its start and end to the same instant in their notation; under hour cells it snaps to 15 minutes', { skip }, async () => {
  let tab = await open('?tasks=0&people=1');
  await seed(tab, [task('m', '2026-03-10T09:00:00Z', '2026-03-10T09:00:00Z', ['p0'])]);
  await watch(tab);
  await dragItem(tab, 'm', { dx: await dayPx(tab) });
  let s = await state(tab, 'm');
  assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 'm', keys: ['end', 'start'] }]], '2026-03-11T09:00:00Z', '2026-03-11T09:00:00Z'], 'pointer: a day, both ends');
  await tab.focus('.fs-tl-item[data-key="m"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  s = await state(tab, 'm');
  assert.deepEqual([s.txs.at(-1), s.record.start, s.record.end], [[{ id: 'm', keys: ['end', 'start'] }], '2026-03-12T09:00:00Z', '2026-03-12T09:00:00Z'], 'keys: a day, both ends');
  assert.match(s.status, local(/^Moved: Task m, Mar 12, 2026, 9:00\sAM, Hana Seo$/));
  assert.equal(await tab.getAttribute('.fs-tl-item[data-key="m"]', 'data-shape'), 'milestone');
  await close(tab);

  tab = await open('?tasks=0&people=1&preset=day');
  await seed(tab, [task('m', '2026-03-10T09:00:00Z', '2026-03-10T09:00:00Z', ['p0'])]);
  await dragBy(tab, 'm', 20);
  s = await state(tab, 'm');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T09:15:00Z', '2026-03-10T09:15:00Z'], 'pointer: 20 minutes to the nearest 15');
  await tab.focus('.fs-tl-item[data-key="m"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  s = await state(tab, 'm');
  assert.deepEqual([s.record.start, s.record.end], ['2026-03-10T09:30:00Z', '2026-03-10T09:30:00Z'], 'keys: 15 minutes');
  await close(tab);
});

test('keys move one lane copy of a two-lane record: its lane only, one transaction, focus on the new copy; a lane the record is already in is refused', { skip }, async () => {
  const tab = await open('?tasks=0&people=4');
  const x = task('x', '2026-03-10', '2026-03-11', ['p1', 'p3']);
  // An item before x, so a Tab stop that lost x falls back away from it.
  await seed(tab, [task('o', '2026-03-02', '2026-03-03', ['p0']), x]);
  await watch(tab);
  const pick = () => lane(tab, 'Ola Berg').locator('.fs-tl-item[data-key="x"]').focus();
  await pick();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual((await preview(tab)).ghost, { lane: 'Mirela Dobos', text: 'Mar 10 – 11, 2026' });
  await tab.keyboard.press('Enter');
  let s = await state(tab, 'x');
  assert.deepEqual([s.txs, s.record.who, s.status], [[[{ id: 'x', keys: ['who'] }]], [{ resource: 'p2' }, { resource: 'p3' }], 'Moved: Task x, Mar 10 – 11, 2026, Mirela Dobos']);
  assert.deepEqual([await focus(tab), await stops(tab)], ['x@Mirela Dobos', ['x']], 'focus on the copy in the new lane, not the first item');
  await tab.evaluate(() => window.store.undo());

  await pick();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  s = await state(tab, 'x');
  assert.deepEqual([s.txs.length, s.record, s.status], [2, x, "Not moved: Task x can't go to Tomas Lindqvist"], 'the move and its undo only');
  await close(tab);
});

test('keys drop an item in two periods on a band: refused, nothing written; a band removed while picked sends the move to None, where Enter cancels', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  const c = task('c', '2026-03-09', '2026-03-10', undefined, { periodIds: ['i1', 'r1'] });
  await seed(tab, [c]);
  await watch(tab);
  /** Picks c up and goes to band i2. */
  const toI2 = async () => {
    await tab.focus('.fs-tl-item[data-key="c"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowUp');
    for (let i = 0; i < 4 && (await preview(tab)).over[0] !== 'i2'; i++) await tab.keyboard.press('ArrowRight');
    assert.deepEqual((await preview(tab)).over, ['i2']);
  };
  await toI2();
  await tab.keyboard.press('Enter');
  let s = await state(tab, 'c');
  assert.deepEqual([s.txs, s.periodTxs, s.record, s.status], [[], 0, c, "Not moved: Task c can't go to Period 2"]);

  await toI2();
  await tab.evaluate(() => window.periods.transact((d) => d.remove('i2')));
  assert.deepEqual([await preview(tab), await status(tab)], [{ over: [], ghost: { lane: 'None', text: 'Mar 9 – 10, 2026' } }, 'Task c, Mar 9 – 10, 2026, Period 2'], 'the drop box back in None, with no announcement');
  await tab.keyboard.press('Enter');
  s = await state(tab, 'c');
  assert.deepEqual([s.txs, s.periodTxs, s.record, s.status, await marks(tab)], [[], 1, c, 'Move cancelled', 0], 'only the removal touched the period store');
  await close(tab);
});

test('a pointercancel during a drag ends it without a write; the next drag drops', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);
  const day = await dayPx(tab);
  const box = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const [x0, y0] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(x0 + 2 * day, y0, { steps: 8 });
  assert.equal(await marks(tab), 2, 'dragging');
  await tab.evaluate(() => document.querySelector('.fs-tl').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
  assert.deepEqual([await marks(tab), (await preview(tab)).ghost], [0, null], 'no drag marks');
  await tab.mouse.move(x0 + 3 * day, y0, { steps: 2 });
  await tab.mouse.up();
  assert.deepEqual((await state(tab, 'a')).txs, [], 'the release writes nothing');
  await dragItem(tab, 'a', { dx: day });
  assert.deepEqual((await state(tab, 'a')).record.start, '2026-03-06', 'the next drag drops');
  await close(tab);
});

test('under the week and quarter presets a key moves a 09:30Z item a day to 09:30Z; a step out of the range is announced', { skip }, async () => {
  for (const [preset, last] of [['week', '2026-03-15'], ['quarter', '2026-03-31']]) {
    const tab = await open(`?tasks=0&people=1&preset=${preset}`);
    await seed(tab, [task('t', '2026-03-10T09:30:00Z', '2026-03-10T11:00:00Z', ['p0']), task('e', `${last}T09:30:00Z`, `${last}T11:00:00Z`, ['p0'])]);
    await watch(tab);
    await tab.focus('.fs-tl-item[data-key="t"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    const s = await state(tab, 't');
    assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 't', keys: ['end', 'start'] }]], '2026-03-11T09:30:00Z', '2026-03-11T11:00:00Z'], preset);
    await tab.focus('.fs-tl-item[data-key="e"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowRight');
    assert.match(await status(tab), new RegExp(`^End of the ${preset}\\. Task e, `), `${preset}: the step out is announced`);
    await tab.keyboard.press('Enter');
    assert.deepEqual([(await state(tab, 'e')).txs.length, await status(tab)], [1, 'Move cancelled'], `${preset}: not taken`);
    await close(tab);
  }
});

test('an item dragged onto the band row off every band, 1 px from one, shows no drop mark and writes nothing', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('a', '2026-03-03', '2026-03-05', ['p0'])]);
  await watch(tab);
  const item = await tab.locator('.fs-tl-item[data-key="a"]').boundingBox();
  const band = await tab.locator('.fs-tl-band[data-key="i2"]').boundingBox();
  const y = band.y + band.height / 2;
  assert.equal(await tab.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [band.x - 1, y]), 'fs-tl-lane', '1 px left of i2: the band row cell');
  await tab.mouse.move(item.x + item.width / 2, item.y + item.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(band.x + 1, y, { steps: 8 });
  assert.deepEqual((await preview(tab)).over, ['i2'], 'on the band');
  await tab.mouse.move(band.x - 1, y, { steps: 2 });
  assert.deepEqual([await preview(tab), await marks(tab)], [{ over: [], ghost: null }, 1], 'off it: no highlight, no drop box');
  await tab.mouse.up();
  const s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.periodTxs, await marks(tab)], [[], 0, 0]);
  await close(tab);
});

test('Enter on a listed record picks it up on today when the range shows it: the day, or the 15 minutes under hour cells; else the range start', { skip }, async () => {
  const now = '2026-03-18T14:37:00Z';
  for (const [search, start] of [
    ['&date=2026-03-18', '2026-03-18T00:00:00+00:00'],
    ['&date=2026-03-18&preset=day', '2026-03-18T14:30:00+00:00'],
    ['&date=2026-04-10', '2026-04-01T00:00:00+00:00'],
  ]) {
    const tab = await openAt(now, `?tasks=0&people=1${search}`);
    await seed(tab, [task('u')]);
    await watch(tab);
    await tab.focus('.fs-tl-ud[data-undated="u"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    const s = await state(tab, 'u');
    assert.deepEqual([s.txs, s.record.start], [[[{ id: 'u', keys: ['end', 'start'] }]], start], search);
    await tab.done();
  }
});

test('with `undated: false` there is no list, the grid takes the whole width, and a record with no dates is not drawn or written', { skip }, async () => {
  const tab = await open('?tasks=0&people=1');
  await seed(tab, [task('u'), task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  assert.equal((await listed(tab)).shown, true);
  await watch(tab);
  await tab.evaluate(() => window.remount({ undated: false }));
  const r = await tab.evaluate(() => ({ panes: document.querySelectorAll('.fs-tl-undated').length, grid: document.querySelector('.fs-tl-grid').getBoundingClientRect().width, body: document.querySelector('.fs-tl-body').getBoundingClientRect().width }));
  assert.equal(r.panes, 0, 'no list');
  near(r.grid, r.body, 'the grid takes the body');
  const rows = await drawn(tab);
  assert.deepEqual(rows.flatMap((row) => row.items.map((e) => e.key)), ['a'], 'u is not drawn');
  assertLayout(rows, await expected(tab, 'resource', 1), 'without the list');
  assert.deepEqual((await state(tab, 'u')).txs, [], 'nothing written');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('at 1280 px with the list and 15 px classic scrollbars a March day keeps 32 px; the 8 px over scroll across to the 31st, the lane names staying; without the list nothing scrolls across', { skip }, async (t) => {
  // Firefox and WebKit headless on macOS draw overlay scrollbars, which take no width, and have no switch for classic ones.
  if (browserName() !== 'chromium') return t.skip('15 px classic scrollbars come from a Chrome switch');
  const viewport = { width: 1280, height: 720 };
  // Headless Chrome hides scrollbars unless this default flag is dropped; then they are 15 px classic ones.
  const shown = await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    const tab = await open('?people=20', viewport, undefined, await shown.newContext({ viewport }));
    const measure = () =>
      tab.evaluate(() => {
        const g = document.querySelector('.fs-tl-grid');
        return { client: g.clientWidth, offset: g.offsetWidth, scroll: g.scrollWidth, tall: g.scrollHeight > g.clientHeight, day: document.querySelector('.fs-tl-tick:nth-child(2)').getBoundingClientRect().width, list: !document.querySelector('.fs-tl-undated').hidden };
      });
    // The first render reads the grid width before its lanes add the scrollbar; the view sizes the days again from the
    // ResizeObserver call of the first frame, which a cold page may not have drawn yet (then 15 px over, not 8).
    await frames(tab);
    const m = await measure();
    // Chrome on macOS follows the system scrollbar setting; on Automatic with no mouse attached it draws overlay
    // scrollbars too, and Playwright refuses the `-AppleShowScrollBars Always` argument that would force classic ones.
    if (m.tall && m.offset === m.client) return t.skip('this host draws overlay scrollbars in Chrome (macOS setting)');
    assert.deepEqual([m.list, m.tall, m.offset - m.client], [true, true, 15], 'the list shows and the grid has a 15 px vertical scrollbar');
    near(m.day, 32, 'a day at the 32 px floor');
    near(m.scroll - m.client, 8, 'scrolls 8 px across');
    await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = 1e6));
    await tab.waitForFunction(() => document.querySelector('.fs-tl-tick:last-child').textContent === '31');
    const end = await tab.evaluate(() => {
      const g = document.querySelector('.fs-tl-grid');
      const r = g.getBoundingClientRect();
      const last = document.querySelector('.fs-tl-tick:last-child').getBoundingClientRect();
      return { right: r.left + g.clientLeft + g.clientWidth, last: last.right, name: document.querySelector('.fs-tl-row [role=rowheader]').getBoundingClientRect().left - r.left - g.clientLeft };
    });
    near(end.last, end.right, 'the 31st ends at the visible edge');
    near(end.name, 0, 'the lane names stay at the left');

    await tab.evaluate(() => window.store.transact((d) => ['t13', 't33', 't53'].forEach((id) => d.remove(id))));
    await frames(tab);
    const bare = await measure();
    assert.deepEqual([bare.list, bare.scroll], [false, bare.client], 'no list: the month fits');
    await close(tab);
  } finally {
    await shown.close();
  }
});

test('Today by pointer or Tab and Enter shows the range with today and reports the date; in period mode it asks for that range; on that range already it asks for nothing', { skip }, async () => {
  const now = '2026-05-20T10:00:00Z';
  let tab = await openAt(now, '?tasks=0&people=1');
  const title = () => tab.textContent('.fs-tl-bar h2');
  const dates = () => tab.evaluate(() => window.changes.filter(([k]) => k === 'date').map(([, d]) => new Date(d).toISOString()));
  await tab.click('button:text-is("Today")');
  assert.deepEqual([await title(), await dates()], ['May 2026', ['2026-05-20T10:00:00.000Z']], 'pointer');
  await tab.click('button[aria-label="Previous month"]');
  // WebKit on macOS does not focus a button on click, as Safari does not.
  await tab.focus('button[aria-label="Previous month"]');
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Today');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await title(), (await dates()).at(-1)], ['May 2026', '2026-05-20T10:00:00.000Z'], 'Tab and Enter');
  await tab.done();

  tab = await openAt(now, '?period=1');
  await settled(tab);
  await tab.click('button:text-is("Today")');
  await settled(tab);
  assert.deepEqual(await asked(tab, 3), ['2026-05-01..2026-06-01', '2026-06-01..2026-07-01'], 'May, then June: April was received');
  await tab.click('button:text-is("Today")');
  await frames(tab);
  assert.deepEqual([await tab.textContent('.fs-tl-bar h2'), (await calls(tab)).length, await loadState(tab)], ['May 2026', 5, IDLE], 'already on May: nothing asked');
  await tab.done();
});

test('a range moved on before its answer ignores the old range failing; busy follows the new range only; a failed side range shows nothing', { skip }, async () => {
  const tab = await open('?period=1&delay=1500&fail=1');
  await tab.evaluate(() => window.server.pause());
  assert.deepEqual(await calls(tab), [{ period: '2026-03-01..2026-04-01', zone: 'UTC', aborted: false, error: undefined, ids: undefined }], 'March in flight');
  await tab.click('button[aria-label="Next month"]');
  assert.equal(await tab.textContent('.fs-tl-bar h2'), 'April 2026');
  await tab.waitForFunction(() => window.server.calls[0].error !== undefined);
  await frames(tab);
  assert.deepEqual([await loadState(tab), await status(tab)], [{ busy: 'true', text: 'Loading items…' }, ''], 'March failed: April still loading, no error');
  await tab.evaluate(() => {
    window.server.resume();
    window.server.pause();
  });
  await tab.waitForFunction(() => window.server.calls[1].answer !== undefined);
  await frames(tab);
  assert.deepEqual(await loadState(tab), IDLE, 'April arrived');
  await tab.evaluate(() => {
    window.server.failNext = 2;
    window.server.resume();
  });
  await settled(tab);
  await frames(tab);
  assert.deepEqual((await calls(tab, 2)).map((c) => [c.period, c.error]), [['2026-03-01..2026-04-01', 'Server unavailable'], ['2026-05-01..2026-06-01', 'Server unavailable']], 'both sides failed');
  assert.deepEqual([await loadState(tab), await status(tab)], [IDLE, ''], 'a failed side shows nothing');
  await close(tab);
});

test('quarter week cells shade only weeks with no working minute, as the Gantt week zoom; week day cells shade as the month and the Gantt day zoom, the holiday week included', { skip }, async () => {
  const viewport = { width: 1600, height: 800 };
  const gantt = await browser.newPage({ viewport });
  await gantt.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await gantt.goto(`${base}/gantt.html?tasks=40`);
  await gantt.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const runsOf = async (preset) => {
    const tab = await open(`?tasks=0&preset=${preset}&date=2026-11-25`, viewport);
    const range = await tab.evaluate(() => window.timeline.getRange());
    const runs = await shadedRuns(tab, 'None');
    await close(tab);
    return { from: range.from / 60_000, to: range.to / 60_000, runs };
  };
  const nov = (d) => Date.UTC(2026, 10, d) / 60_000;
  const month = await runsOf('month');
  for (const [preset, zoom, want] of [
    ['quarter', 'week', []],
    ['week', 'day', [[nov(26), nov(27)], [nov(28), nov(30)]]],
  ]) {
    const { from, to, runs } = await runsOf(preset);
    const g = await ganttRuns(gantt, zoom, from);
    // The Gantt axis starts on 19 October, inside the quarter: compared where both draw, both holiday weeks included.
    const [lo, hi] = [Math.max(from, g.from), Math.min(to, g.to)];
    assert.ok(lo <= nov(23) && hi >= Math.min(to, nov(23) + 5 * 7 * 1440), `${preset}: both draw from 23 November to the range end or 28 December: ${lo}..${hi}`);
    assert.deepEqual(runs, want, `${preset}: the Timeline view`);
    assert.deepEqual(clip(runs, lo, hi), clip(g.runs, lo, hi), `${preset}: the Gantt ${zoom} zoom shades the same minutes`);
    if (preset === 'week') assert.deepEqual(runs, clip(month.runs, from, to), 'week: as the month');
  }
  await gantt.close();
});

test('epoch, floating, record zone, and one-value range fields moved by pointer and keys keep their notation and the other fields, across the DST change', { skip }, async () => {
  const ms = (iso) => Date.parse(iso);
  /** Per field kind: the records, how each is moved a day right (`pointer`, or `keys` Enter, Right, Enter), and its time keys after. */
  const cases = [
    [
      'epoch',
      [
        { id: 'n', title: 'Task n', start: ms('2026-03-07T09:30:00-05:00'), end: ms('2026-03-07T11:00:00-05:00'), other: 1 },
        { id: 's', title: 'Task s', start: String(ms('2026-03-12T09:30:00-04:00')), end: String(ms('2026-03-12T11:00:00-04:00')), other: 2 },
      ],
      { n: 'pointer', s: 'keys' },
      {
        n: { start: ms('2026-03-08T09:30:00-04:00'), end: ms('2026-03-08T11:00:00-04:00') },
        s: { start: String(ms('2026-03-13T09:30:00-04:00')), end: String(ms('2026-03-13T11:00:00-04:00')) },
      },
    ],
    [
      'local',
      [
        { id: 'f', title: 'Task f', start: '2026-03-07T02:30', end: '2026-03-07T04:00', other: 1 },
        { id: 'z', title: 'Task z', start: '2026-03-10T09:30', end: '2026-03-10T11:00', tz: 'Asia/Seoul', other: 2 },
        { id: 'y', title: 'Task y', start: '2026-03-07T09:30:00', end: '2026-03-07T11:00:00', tz: 'America/New_York', other: 3 },
      ],
      { f: 'pointer', z: 'keys', y: 'pointer' },
      {
        f: { start: '2026-03-08T02:30', end: '2026-03-08T04:00' },
        z: { start: '2026-03-11T09:30', end: '2026-03-11T11:00' },
        y: { start: '2026-03-08T09:30:00', end: '2026-03-08T11:00:00' },
      },
    ],
    [
      'range',
      [
        { id: 'r', title: 'Task r', span: { from: '2026-03-05', to: '2026-03-06', note: 'kept' }, other: 1 },
        { id: 'q', title: 'Task q', span: { from: '2026-03-07T09:30:00-05:00', to: '2026-03-07T11:00:00-05:00' }, other: 2 },
      ],
      { r: 'pointer', q: 'keys' },
      {
        r: { span: { from: '2026-03-06', to: '2026-03-07', note: 'kept' } },
        q: { span: { from: '2026-03-08T09:30:00-04:00', to: '2026-03-08T11:00:00-04:00' } },
      },
    ],
  ];
  for (const [kind, records, moves, after] of cases) {
    const tab = await open(`?tasks=0&people=1&zone=America/New_York&fields=${kind}`);
    await seed(tab, records);
    await watch(tab);
    for (const [id, how] of Object.entries(moves)) {
      if (how === 'pointer') await dragItem(tab, id, { dx: await dayPx(tab) });
      else {
        await tab.focus(`.fs-tl-item[data-key="${id}"]`);
        await tab.keyboard.press('Enter');
        await tab.keyboard.press('ArrowRight');
        await tab.keyboard.press('Enter');
      }
    }
    const s = await tab.evaluate(() => ({ txs: window.txs, records: window.store.ids().map((id) => window.store.get(id)) }));
    const keys = Object.keys(after[records[0].id]).sort();
    assert.deepEqual(s.txs, Object.keys(moves).map((id) => [{ id, keys }]), `${kind}: one transaction a move, the time keys only`);
    assert.deepEqual(s.records, records.map((r) => ({ ...r, ...after[r.id] })), kind);
    await close(tab);
  }
});

test('record zone wall clock: a keyboard move onto the second New York 01:30 is marked refused, refused with the reason and writes nothing', { skip }, async () => {
  // In UTC, 06:30 on 2026-11-01 is the second New York 01:30 (EST), which a wall clock alone cannot name.
  const rec = { id: 'y', title: 'Task y', start: '2026-11-02T01:30', end: '2026-11-02T02:30', tz: 'America/New_York' };
  const tab = await open('?tasks=0&people=1&zone=UTC&fields=local&date=2026-11-10');
  await seed(tab, [rec]);
  await watch(tab);
  await tab.focus('.fs-tl-item[data-key="y"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.$eval('.fs-tl-ghost', (g) => g.hasAttribute('data-refused')), true, 'the drop box shows the refusal without refuseOverlap');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'This time occurs twice in America/New_York and this field can save only the earlier one');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'no write');
  assert.deepEqual(await tab.evaluate(() => window.store.get('y')), rec);
  await close(tab);
});

/** The drawn dependency lines: each path's link id, its first and last point in page px, and its svg's aria-hidden. */
const linkPaths = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-tl-links path[data-link]')].map((p) => {
      const svg = p.ownerSVGElement.getBoundingClientRect();
      const [a, b] = [p.getPointAtLength(0), p.getPointAtLength(p.getTotalLength())];
      return { id: p.dataset.link, hidden: p.ownerSVGElement.getAttribute('aria-hidden'), from: [svg.left + a.x, svg.top + a.y], to: [svg.left + b.x, svg.top + b.y] };
    }),
  );
/** The first box of item `key` in page px, and its accessible description. */
const itemBox = (tab, key) =>
  tab.evaluate((k) => {
    const e = document.querySelector(`.fs-tl-item[data-key="${k}"]`);
    const b = e.getBoundingClientRect();
    return { left: b.left, right: b.right, mid: b.top + b.height / 2, description: e.getAttribute('aria-description') };
  }, key);

test('a line per predecessor between drawn items, from the anchor its type names to the start of the follower; none to a record not in the store, undated, or out of the month; aria-hidden; axe 0', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [
    task('a', '2026-03-02', '2026-03-03', ['p0']),
    task('b', '2026-03-05', '2026-03-06', ['p1'], { preds: [{ source: 'a' }] }),
    task('c', '2026-03-09', '2026-03-10', ['p0'], { preds: [{ source: 'a', type: 'SS' }, { source: 'gone' }] }),
    task('d', '2026-03-12', '2026-03-13', ['p1'], { preds: [{ source: 'u' }] }),
    task('e', '2026-03-15', '2026-03-16', ['p0'], { preds: [{ source: 'x' }] }),
    task('u', undefined, undefined, ['p0']),
    task('x', '2026-04-05', '2026-04-06', ['p0']),
  ]);
  const lines = await linkPaths(tab);
  assert.deepEqual(lines.map((l) => [l.id, l.hidden]), [['b:0', 'true'], ['c:0', 'true']], 'only links whose ends are drawn');
  const [a, b, c] = [await itemBox(tab, 'a'), await itemBox(tab, 'b'), await itemBox(tab, 'c')];
  const at = (got, want, what) => {
    near(got[0], want[0], `${what} x`);
    near(got[1], want[1], `${what} y`);
  };
  at(lines[0].from, [a.right, a.mid], 'FS leaves the end of a');
  at(lines[0].to, [b.left, b.mid], 'FS enters the start of b');
  at(lines[1].from, [a.left, a.mid], 'SS leaves the start of a');
  at(lines[1].to, [c.left, c.mid], 'SS enters the start of c');
  assert.deepEqual(
    await Promise.all(['a', 'b', 'c', 'd', 'e'].map((k) => itemBox(tab, k).then((x) => x.description))),
    [null, 'After Task a', 'After Task a', 'After Task u', 'After Task x'],
    'an item names its predecessors in the store, drawn or not',
  );
  assert.deepEqual(await axe(tab), []);

  await tab.evaluate(() => window.store.transact((d) => d.remove('a')));
  assert.deepEqual(await linkPaths(tab), [], 'a removed predecessor takes its lines');
  assert.deepEqual([(await itemBox(tab, 'b')).description, (await itemBox(tab, 'c')).description], [null, null]);
  await close(tab);

  const off = await open('?links=0');
  assert.equal(await off.evaluate(() => document.querySelector('.fs-tl-links')), null, 'no predecessors field, no line layer');
  await close(off);
});

test('moving a predecessor by pointer or keys writes that record only; the followers keep their dates and the line follows the moved end', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-02', '2026-03-03', ['p0']), task('b', '2026-03-05', '2026-03-06', ['p1'], { preds: [{ source: 'a' }] }), task('c', '2026-03-09', '2026-03-10', ['p0'], { preds: [{ source: 'b' }] })]);
  await watch(tab);
  const all = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
  const was = await all();
  await dragItem(tab, 'a', { dx: 4 * (await dayPx(tab)) });
  await tab.focus('.fs-tl-item[data-key="b"]');
  for (const key of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
  assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'a', keys: ['end', 'start'] }], [{ id: 'b', keys: ['end', 'start'] }]], 'one transaction a move, the moved record only');
  const now = await all();
  assert.deepEqual([now.a.start, now.b.start, now.c], ['2026-03-06', '2026-03-07', was.c], 'no date follows a link: a now ends after b starts, c is as it was');
  const line = (await linkPaths(tab)).find((l) => l.id === 'b:0');
  near(line.from[0], (await itemBox(tab, 'a')).right, 'the line leaves the moved end of a');
  await close(tab);
});

test('the demo month draws a line for each link whose ends are boxes of the layout', { skip }, async () => {
  const tab = await open();
  const layout = await expected(tab, 'resource', 6);
  const records = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
  const boxed = new Set(layout.flatMap((l) => l.items.map((p) => String(p.item.id))));
  const ids = new Set(records.map((r) => r.id));
  const links = records.flatMap((r) => (r.preds ?? []).map((p, i) => ({ id: `${r.id}:${i}`, source: p.source, target: r.id })));
  const want = links.filter((l) => boxed.has(l.source) && boxed.has(l.target)).map((l) => l.id);
  assert.ok(links.some((l) => !ids.has(l.source)), 'the month has links to no record');
  assert.ok(want.length > 3, `${want.length} lines`);
  const pathsOf = (t) => t.evaluate(() => [...document.querySelectorAll('.fs-tl-links path[data-link]')].map((p) => [p.dataset.link, p.getAttribute('d')]));
  const vanilla = await pathsOf(tab);
  assert.deepEqual(vanilla.map(([id]) => id).sort(), want.sort());
  await close(tab);
});

test('in the demo month no line runs through a box: stubs stay short, runs between them keep to the gaps, and boxes paint over the lines', { skip }, async () => {
  const tab = await open();
  const got = await tab.evaluate(() => {
    const boxes = [...document.querySelectorAll('.fs-tl-item')].map((e) => e.getBoundingClientRect());
    const lines = [...document.querySelectorAll('.fs-tl-links path[data-link]')].map((p) => {
      const m = p.getScreenCTM();
      const n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      const pts = [];
      for (let k = 0; k < n.length; k += 2) pts.push(new DOMPoint(n[k], n[k + 1]).matrixTransform(m));
      return { id: p.dataset.link, pts: pts.map((q) => [q.x, q.y]) };
    });
    const svg = document.querySelector('.fs-tl-links');
    return { boxes: boxes.map((b) => [b.left, b.top, b.right, b.bottom]), lines, z: [getComputedStyle(svg).zIndex, getComputedStyle(document.querySelector('.fs-tl-item')).zIndex] };
  });
  assert.ok(got.lines.length > 3, `${got.lines.length} lines`);
  const through = [];
  // A stub may be lengthened by three spread steps; a straight line joins bars at most two stubs apart.
  const stubMax = Math.max(LINK_STUB_PX + 3 * LINK_SEP_PX, 2 * LINK_STUB_PX) + 0.5;
  for (const { id, pts } of got.lines) {
    for (const k of [0, pts.length - 2]) {
      const len = Math.abs(pts[k + 1][0] - pts[k][0]);
      if (len > stubMax) through.push(`${id} stub ${k} is ${len} px long`);
    }
    // The first and last segments are the stubs at the anchors; every run between them is checked.
    for (let k = 1; k < pts.length - 2; k++) {
      const [[x0, y0], [x1, y1]] = [pts[k], pts[k + 1]];
      if (Math.abs(y0 - y1) > 0.5) continue;
      const [lo, hi] = [Math.min(x0, x1), Math.max(x0, x1)];
      const hit = got.boxes.find(([l, t, r, b]) => y0 > t + 0.5 && y0 < b - 0.5 && hi > l + 0.5 && lo < r - 0.5);
      if (hit) through.push(`${id} run ${k} at y ${y0} through box ${hit.map(Math.round)}`);
    }
  }
  assert.deepEqual(through, [], 'no horizontal run crosses a box');
  assert.ok(Number(got.z[1]) > Number(got.z[0]), `boxes (z ${got.z[1]}) paint over the line layer (z ${got.z[0]})`);
  await close(tab);
});

test('with ?hide the Timeline view hides the days the Gantt hides on the same calendar; boxes and drags stay out of hidden days', { skip }, async () => {
  const DAY = 1440;
  const nov = Date.UTC(2026, 10, 1) / 60_000;
  const day = (d, h = 0) => nov + (d - 1) * DAY + h * 60;
  const iso = (t) => new Date(t * 60_000).toISOString().replace('.000Z', 'Z');
  const hidden = (t) => calendar.workBetween(Math.floor(t / DAY) * DAY, (Math.floor(t / DAY) + 1) * DAY) === 0;
  const gantt = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await gantt.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await gantt.goto(`${base}/gantt.html?hide&tasks=40`);
  await gantt.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const ganttHidden = await gantt.evaluate((days) => days.filter(([a, b]) => window.gantt.xOf(a) === window.gantt.xOf(b)).map(([a]) => a), Array.from({ length: 30 }, (_, i) => [day(i + 1), day(i + 2)]));
  assert.ok((await gantt.evaluate(() => window.gantt.timeAt(0))) <= day(2), 'the Gantt scale starts by the first shown day of November');
  await gantt.close();
  // November 2026: the weekends, the first day a Sunday, and Thursday the 26th a holiday.
  assert.deepEqual(ganttHidden, [1, 7, 8, 14, 15, 21, 22, 26, 28, 29].map((d) => day(d)), 'the Gantt hides the weekends and the holiday');

  for (const page of ['timeline-view.html']) {
    const tab = await open('?tasks=0&people=2&hide&date=2026-11-25', undefined, page);
    await seed(tab, [
      task('x', '2026-11-05T08:00:00Z', '2026-11-09T17:00:00Z', ['p0']),
      task('w', '2026-11-07T09:00:00Z', '2026-11-07T12:00:00Z', ['p0']),
      task('f', '2026-11-06T08:00:00Z', '2026-11-06T17:00:00Z', ['p1']),
      task('r', '2026-11-12T08:00:00Z', '2026-11-12T17:00:00Z', ['p1']),
      task('k', '2026-11-20T08:00:00Z', '2026-11-20T17:00:00Z', ['p0']),
    ]);
    await frames(tab);
    const ticks = await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-tick')].map((e) => [Number(e.textContent), parseFloat(e.style.left), parseFloat(e.style.width)]));
    const px = ticks[0][2];
    near(px * ticks.length, await tab.evaluate((name) => document.querySelector('.fs-tl-grid').clientWidth - name, NAME_PX), `${page}: the shown days fill the pane`);
    assert.deepEqual(ticks.map(([d]) => d), Array.from({ length: 30 }, (_, i) => i + 1).filter((d) => !ganttHidden.includes(day(d))), `${page}: day cells drawn are the days the Gantt shows`);
    ticks.forEach(([d, left, width], k) => assert.ok(Math.abs(left - k * px) < 0.01 && width === px, `${page}: day ${d} is the ${k}th cell, ${left}`));
    const tickX = (d) => ticks.find(([n]) => n === d)[1];

    const box = (key) => tab.evaluate((k) => {
      const e = document.querySelector(`.fs-tl-item[data-key="${k}"]`);
      return { left: parseFloat(e.style.left), width: parseFloat(e.style.width) };
    }, key);
    const x = await box('x');
    near(x.left, tickX(5) + px / 3, `${page}: x starts Thursday 8:00`);
    near(x.left + x.width, tickX(9) + (17 / 24) * px, `${page}: x ends Monday 17:00, the weekend zero wide`);
    const w = await box('w');
    assert.deepEqual([w.left, w.width], [tickX(9), 12], `${page}: an item inside the weekend is a minimum box at the x of the Monday after it`);
    for (const p of [await box('f'), await box('r')]) assert.ok(ticks.some(([, l]) => p.left >= l && p.left < l + px), `${page}: a box starts in a shown day`);

    const record = (id) => tab.evaluate((i) => window.store.get(i), id);
    await dragItem(tab, 'f', { dx: px });
    let f = await record('f');
    assert.deepEqual([f.start, f.end], [iso(day(9, 8)), iso(day(9, 17))], `${page}: Friday dragged one shown cell goes to Monday, at its working hours`);
    await dragItem(tab, 'f', { dx: -px });
    await dragItem(tab, 'f', { dx: 2 * px });
    f = await record('f');
    assert.deepEqual([f.start, f.end], [iso(day(10, 8)), iso(day(10, 17))], `${page}: two shown cells is Tuesday`);
    await dragItem(tab, 'r', { dx: px }, { at: 'end' });
    let r = await record('r');
    assert.deepEqual([r.start, r.end], [iso(day(12, 8)), iso(day(13, 17))], `${page}: a Thursday end one shown cell later is Friday 17:00`);
    await dragItem(tab, 'r', { dx: px }, { at: 'end' });
    r = await record('r');
    assert.deepEqual([r.start, r.end], [iso(day(12, 8)), iso(day(16, 17))], `${page}: one more is Monday 17:00, past the weekend`);
    await tab.locator('.fs-tl-item[data-key="k"]').focus();
    for (const key of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
    const k = await record('k');
    assert.deepEqual([k.start, k.end], [iso(day(23, 8)), iso(day(23, 17))], `${page}: a keyboard step from Friday skips the hidden weekend`);
    for (const t of [f, r, k]) {
      const [s, e] = [Date.parse(t.start) / 60_000, Date.parse(t.end) / 60_000];
      assert.ok(!hidden(s) && !hidden(e - 1), `${page}: ${t.id} ${t.start}..${t.end} is out of hidden days`);
    }
    assertLayout(await drawn(tab), await expected(tab, 'resource', 2, true), `${page}: after the drags`);
    await close(tab);
  }
});

test('the shown cells fill the pane when non-working time is hidden, in the week and the day preset, ltr and rtl', { skip }, async () => {
  for (const [preset, cells] of [['week', 5], ['day', undefined]])
    for (const dir of ['ltr', 'rtl']) {
      const tab = await open(`?tasks=0&people=2&hide&preset=${preset}&date=2026-03-11&dir=${dir}`);
      const got = await tab.evaluate((NAME) => {
        const box = (e) => e.getBoundingClientRect();
        const ticks = [...document.querySelectorAll('.fs-tl-tick')].map(box).filter((b) => b.width > 0);
        const grid = document.querySelector('.fs-tl-grid');
        return { cells: ticks.length, width: ticks.reduce((n, b) => n + b.width, 0), pane: grid.clientWidth - NAME, scroll: grid.scrollWidth - grid.clientWidth };
      }, NAME_PX);
      if (cells) assert.equal(got.cells, cells, `${preset} ${dir}`);
      else assert.ok(got.cells < 24, `${preset} ${dir}: ${got.cells} hours`);
      assert.ok(Math.abs(got.width - got.pane) <= 1 && got.scroll <= 1, `${preset} ${dir}: ${JSON.stringify(got)}`);
      await close(tab);
    }
});

test('with ?hide, a listed record dropped on a lane or placed by keys starts at a working minute and ends at a working end, never inside a hidden span', { skip }, async () => {
  const tab = await open('?tasks=0&people=2&hide&preset=day&date=2026-11-06');
  await seed(tab, [task('u', undefined, undefined, ['p0']), task('v', undefined, undefined, ['p1'])]);
  const ticks = await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-tick')].map((e) => e.textContent));
  const at10 = ticks.findIndex((t) => /^10\b/.test(t));
  assert.ok(at10 >= 0, `a 10 AM cell: ${ticks}`);
  // Past the middle of the 10 AM cell: Firefox and WebKit take whole-pixel pointer positions, so the middle itself can
  // fall a pixel before 10:30.
  await dragUndated(tab, 'u', { lane: 'Hana Seo', day: at10 + 1.1 });
  await tab.locator('.fs-tl-ud[data-undated="v"]:visible').focus();
  for (const key of ['Enter', 'Enter']) await tab.keyboard.press(key);
  const times = await tab.evaluate(() => ['u', 'v'].map((i) => [window.store.get(i).start, window.store.get(i).end]));
  for (const [id, [start, end]] of [['u', times[0]], ['v', times[1]]]) {
    const [s, e] = [Date.parse(start) / 60_000, Date.parse(end) / 60_000];
    assert.ok(s % 15 === 0 && calendar.next(s) === s, `${id}: start ${start} is a working minute on a snap boundary`);
    assert.ok(e > s && calendar.previous(e) === e, `${id}: end ${end} ends a working minute, not inside a hidden span`);
  }
  assert.deepEqual(
    times,
    [
      ['2026-11-06T10:30:00+00:00', '2026-11-06T17:00:00+00:00'],
      ['2026-11-06T08:00:00+00:00', '2026-11-06T17:00:00+00:00'],
    ],
    'the cell under the pointer, or the first working minute shown; the end a day later, back to the working end before it',
  );
  await close(tab);
});

// timeline-view-rtl.html is timeline-view.html in a dir="rtl" host.
const PAGES = { ltr: 'timeline-view.html', rtl: 'timeline-view-rtl.html' };

/** Opens `search` in direction `dir` with `records` added, then records every later transaction's changes in `window.saved`. */
async function openDir(dir, search, records = [], viewport = undefined) {
  const tab = await open(search, viewport, PAGES[dir]);
  if (records.length) await seed(tab, records);
  await tab.evaluate(() => {
    window.saved = [];
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  });
  tab.rtl = dir === 'rtl';
  return tab;
}
const saved = (tab) => tab.evaluate(() => window.saved);

/**
 * Every drawn box against the grid's inline start edge (left in ltr, right in rtl): its kind, key (DOM index for kinds
 * with no key that is the same in both directions), distance from that edge, width, and top.
 */
const mirrorBoxes = (tab) =>
  tab.evaluate(() => {
    const grid = document.querySelector('.fs-tl-grid');
    const g = grid.getBoundingClientRect();
    const rtl = getComputedStyle(grid).direction === 'rtl';
    const edge = rtl ? g.left + grid.clientLeft + grid.clientWidth : g.left + grid.clientLeft;
    const kinds = { name: '.fs-tl-name', tick: '.fs-tl-tick', band: '.fs-tl-band', item: '.fs-tl-item', handle: '.fs-tl-rs', assigned: '.fs-tl-as', more: '.fs-tl-more', shade: '.fs-tl-shade', free: '.fs-tl-free', cell: '.fs-tl-cell', link: '.fs-tl-links path[data-link]', undated: '.fs-tl-ud' };
    return Object.entries(kinds).flatMap(([kind, sel]) =>
      [...document.querySelectorAll(sel)].map((e, i) => {
        const r = e.getBoundingClientRect();
        const key = kind === 'item' || kind === 'cell' ? e.dataset.nav : kind === 'band' ? e.dataset.key : kind === 'link' ? e.dataset.link : i;
        return [kind, key, rtl ? edge - r.right : r.left - edge, r.width, r.top - g.top];
      }),
    );
  });

function assertMirrored(rtl, ltr, what) {
  assert.deepEqual(rtl.map(([kind, key]) => `${kind} ${key}`), ltr.map(([kind, key]) => `${kind} ${key}`), `${what}: the same boxes`);
  rtl.forEach(([kind, key, ...a], i) => ['from the inline start', 'width', 'top'].forEach((name, k) => near(a[k], ltr[i][k + 2], `${what}: ${kind} ${key} ${name}`)));
}

test('in a dir="rtl" host the view is the LTR view mirrored: lane names on the right, time running right to left, items, "+K", bands, shades, load cells, and dependency lines; axe 0', { skip }, async () => {
  // A milestone at the range start: drawn whole at the right edge, not dropped at the scale origin.
  const records = [task('m0', '2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z', ['p0'])];
  for (const search of ['?people=1', '?people=1&load=1&slots=1', '?people=1&hide']) {
    const ltr = await openDir('ltr', search, records);
    const rtl = await openDir('rtl', search, records);
    const boxes = await mirrorBoxes(rtl);
    if (search === '?people=1') assert.ok(['item', 'more', 'band', 'link', 'shade', 'undated'].every((k) => boxes.some(([kind]) => kind === k)), 'every kind is drawn');
    assertMirrored(boxes, await mirrorBoxes(ltr), search);
    assert.deepEqual(await axe(rtl), [], `${search}: axe`);
    await close(ltr);
    await close(rtl);
  }
  const rtl = await openDir('rtl', '?tasks=0&people=1', records);
  const first = await rtl.evaluate(() => {
    const m0 = document.querySelector('.fs-tl-item[data-key="m0"]');
    const cell = m0.closest('.fs-tl-lane').getBoundingClientRect();
    const ticks = [...document.querySelectorAll('.fs-tl-tick')];
    return { m0: cell.right - m0.getBoundingClientRect().right, day1: ticks[0].textContent, right: ticks[0].getBoundingClientRect().right - cell.right };
  });
  assert.equal(first.day1, '1');
  near(first.right, 0, 'day 1 at the right edge');
  near(first.m0, 0, 'the milestone at the range start at the right edge');
  await close(rtl);
});

test('a "+K" list opens under its button, lined up with its right edge, and its entries read from the right', { skip }, async () => {
  const tab = await openDir('rtl', '?people=1');
  await tab.locator('.fs-tl-row .fs-tl-more').first().click();
  const at = await tab.evaluate(() => {
    const b = document.querySelector('.fs-tl-pop').getBoundingClientRect();
    const a = document.querySelector('.fs-tl-row .fs-tl-more').getBoundingClientRect();
    return { right: b.right - a.right, top: b.top - a.bottom, align: getComputedStyle(document.querySelector('.fs-tl-pop button')).textAlign };
  });
  near(at.right, 0, 'right edges');
  near(at.top, 2, 'under the button');
  assert.equal(at.align, 'start');
  assert.deepEqual(await axe(tab), [], 'axe with the list open');
  await close(tab);
});

/** A drag of item `key` by `days` day cells later in time (left in rtl), from its middle or its `at` handle, into lane `to`. */
async function timeDrag(tab, key, days, { at, to } = {}) {
  const item = tab.locator(`.fs-tl-item[data-key="${key}"]`).first();
  const box = await item.boundingBox();
  // The middle of the handle: Firefox and WebKit take whole-pixel pointer positions, which can put a press 1.5 px in
  // from the edge on the item's border instead.
  const handle = at && (await item.locator(`.fs-tl-rs[data-edge="${at}"]`).boundingBox());
  const x0 = handle ? handle.x + handle.width / 2 : box.x + box.width / 2;
  const y0 = box.y + box.height / 2;
  const row = to ? await lane(tab, to).boundingBox() : null;
  const dx = days * (await dayPx(tab));
  await tab.mouse.move(x0, y0);
  await tab.mouse.down();
  await tab.mouse.move(x0 + (tab.rtl ? -dx : dx), row ? row.y + row.height / 2 : y0, { steps: 8 });
  await tab.mouse.up();
}

/** A drag of listed record `key` onto lane `name`, dropped in the middle of day cell `day` counted from the range start. */
async function timeDropUndated(tab, key, name, day) {
  const box = await tab.locator(`.fs-tl-ud[data-undated="${key}"]:visible`).boundingBox();
  const to = await lane(tab, name).locator('.fs-tl-lane').boundingBox();
  const x = (day - 0.5) * (await dayPx(tab));
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(tab.rtl ? to.x + to.width - x : to.x + x, to.y + to.height / 2, { steps: 8 });
  await tab.mouse.up();
}

test('mirrored pointer drags save the LTR diff: a move, both resize handles, a lane change, a band drop, and a listed record dropped on a lane', { skip }, async () => {
  const records = [
    task('a', '2026-03-05', '2026-03-06', ['p0']),
    task('r', '2026-03-10', '2026-03-13', ['p1']),
    task('t', '2026-03-17T09:30:00Z', '2026-03-18T11:00:00Z', ['p0']),
    task('u', undefined, undefined, ['p1']),
  ];
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await openDir(dir, '?tasks=0&people=2', records);
    await timeDrag(tab, 'a', 2.3);
    await timeDrag(tab, 'r', 2, { at: 'end' });
    await timeDrag(tab, 'r', -1, { at: 'start' });
    await timeDrag(tab, 't', 1, { to: 'Ola Berg' });
    await dragItem(tab, 'a', 'i2');
    await timeDropUndated(tab, 'u', 'Hana Seo', 12);
    runs[dir] = { saved: await saved(tab), status: await status(tab) };
    await close(tab);
  }
  assert.deepEqual(
    runs.ltr.saved.map((tx) => tx.map(({ id, after }) => [id, after.start, after.end, after.who?.map((w) => w.resource), after.periodIds])),
    [
      [['a', '2026-03-07', '2026-03-08', ['p0'], undefined]],
      [['r', '2026-03-10', '2026-03-15', ['p1'], undefined]],
      [['r', '2026-03-09', '2026-03-15', ['p1'], undefined]],
      [['t', '2026-03-18T09:30:00Z', '2026-03-19T11:00:00Z', ['p1'], undefined]],
      [['a', '2026-03-07', '2026-03-08', ['p0'], ['i2']]],
      [['u', '2026-03-12T00:00:00+00:00', '2026-03-13T00:00:00+00:00', ['p0'], undefined]],
    ],
    'the LTR drags',
  );
  assert.deepEqual(runs.rtl, runs.ltr);
});

test('arrows follow what the user sees: ArrowLeft goes to the later item on the left, Home to the first in time on the right; a keyboard move saves the LTR diff', { skip }, async () => {
  const records = [task('a', '2026-03-05', '2026-03-06', ['p0']), task('b', '2026-03-10', '2026-03-12', ['p0']), task('c', '2026-03-11', '2026-03-12', ['p1']), task('d', '2026-03-20', '2026-03-21', ['p0'])];
  const flip = (key) => key.replace(/Arrow(Left|Right)/, (_, side) => `Arrow${side === 'Left' ? 'Right' : 'Left'}`);
  const walkKeys = ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'End', 'Home', 'ArrowDown', 'ArrowUp'];
  const moveKeys = ['Enter', 'ArrowLeft', 'ArrowLeft', 'Shift+ArrowLeft', 'Alt+ArrowRight', 'ArrowDown'];
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await openDir(dir, '?tasks=0&people=2', records);
    const keys = (list) => (tab.rtl ? list : list.map(flip));
    const run = { walk: [], move: [], bands: [] };
    await tab.focus('.fs-tl-item[data-key="a"]');
    for (const key of keys(walkKeys)) {
      await tab.keyboard.press(key);
      run.walk.push(await focus(tab));
    }
    await tab.focus('.fs-tl-item[data-key="a"]');
    for (const key of keys(moveKeys)) {
      await tab.keyboard.press(key);
      run.move.push(await status(tab));
    }
    if (tab.rtl) run.axe = await axe(tab);
    await tab.keyboard.press('Enter');
    run.focus = await focus(tab);
    await tab.focus('.fs-tl-item[data-key="b"]');
    for (const key of keys(['Enter', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowRight'])) {
      await tab.keyboard.press(key);
      run.bands.push((await preview(tab)).over.join());
    }
    await tab.keyboard.press('Escape');
    run.saved = await saved(tab);
    runs[dir] = run;
    await close(tab);
  }
  const { axe: found, ...rtl } = runs.rtl;
  assert.deepEqual(found, [], 'axe in a keyboard move');
  assert.deepEqual(runs.ltr.walk, ['b@Hana Seo', 'd@Hana Seo', 'b@Hana Seo', 'd@Hana Seo', 'a@Hana Seo', 'c@Ola Berg', 'b@Hana Seo'], 'the LTR walk');
  assert.deepEqual(runs.ltr.move.at(-1), 'Task a, Mar 6 – 9, 2026, Ola Berg', 'two days later, the end a day more, the start a day back, a lane down');
  assert.deepEqual(runs.ltr.bands, ['', '', 'r1', 'i2', 'i3', 'i2'], 'Up twice to the band nearest b, then later, later, earlier');
  assert.equal(runs.ltr.saved.length, 1);
  assert.deepEqual(rtl, runs.ltr);
});

test('in Workload mode ArrowLeft goes to the load cell on the left, the next one in time, and ArrowRight back', { skip }, async () => {
  const tab = await openDir('rtl', '?people=1&load=1');
  const cell = () => tab.evaluate(() => [document.activeElement.dataset.start, document.activeElement.getBoundingClientRect().left]);
  await tab.focus('.fs-tl-cell');
  const [start, left] = await cell();
  await tab.keyboard.press('ArrowLeft');
  const [next, nextLeft] = await cell();
  assert.ok(Number(next) > Number(start) && nextLeft < left, `later and on the left: ${start} at ${left}, then ${next} at ${nextLeft}`);
  await tab.keyboard.press('ArrowRight');
  assert.equal((await cell())[0], start);
  await close(tab);
});

/** The visible part of the time axis in lane cell px, whatever the direction: the grid's scroll window past the lane names. */
const shownX = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    const left = g.getBoundingClientRect().left + g.clientLeft - document.querySelector('.fs-tl-ticks').getBoundingClientRect().left + (getComputedStyle(g).direction === 'rtl' ? 0 : 160);
    return { left, right: left + g.clientWidth - 160 };
  });

test('a narrow RTL pane starts at day 1 on the right and scrolls left to the 31st, the lane names staying on the right, drawing only the days and items near the view; keys and a preset change scroll in the same direction', { skip }, async () => {
  const tab = await openDir('rtl', '?people=2', [], { width: 640, height: 600 });
  const width = 31 * 32;
  const ltr = await expected(tab, 'resource', 2);
  const layout = ltr.map((l) => ({ ...l, items: l.items.map((p) => ({ ...p, x: width - p.x - p.width })) }));
  const axis = () =>
    tab.evaluate(() => {
      const g = document.querySelector('.fs-tl-grid').getBoundingClientRect();
      const ticks = [...document.querySelectorAll('.fs-tl-tick')];
      return { days: ticks.map((t) => Number(t.textContent)), name: g.right - document.querySelector('.fs-tl-row .fs-tl-name').getBoundingClientRect().right, scroll: document.querySelector('.fs-tl-grid').scrollLeft };
    });
  let at = await axis();
  let view = await shownX(tab);
  near(view.right, width, 'day 1 at the right edge of the pane');
  assert.ok(at.days[0] === 1 && !at.days.includes(31), `the late days are not drawn: ${at.days}`);
  assertDrawn(await drawn(tab), layout, view, 'start');
  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = -1e6));
  await tab.waitForFunction(() => document.querySelector('.fs-tl-tick:last-child').textContent === '31');
  at = await axis();
  view = await shownX(tab);
  assert.ok(at.scroll < 0, `scrollLeft runs negative from the start edge: ${at.scroll}`);
  near(view.left, 0, 'the 31st at the left edge');
  near(at.name, 0, 'lane names stick at the right');
  assert.ok(!at.days.includes(1), `day 1 is no longer drawn: ${at.days}`);
  assertDrawn(await drawn(tab), layout, view, 'end');

  await tab.focus('.fs-tl-lane[data-lane="1"] .fs-tl-item');
  await tab.keyboard.press('Home');
  assert.equal(await focus(tab), `${layout[1].items[0].item.id}@Hana Seo`, 'Home reaches the first item in time, out of the DOM on the right');
  const box = await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid').getBoundingClientRect();
    const r = document.activeElement.getBoundingClientRect();
    return { left: r.left - g.left, right: g.right - 160 - r.right };
  });
  assert.ok(box.left >= 0 && box.right >= -1, `and scrolls it into view, left of the lane names: ${JSON.stringify(box)}`);

  await tab.evaluate(() => (document.querySelector('.fs-tl-grid').scrollLeft = -(31 - 20) * 32));
  await frames(tab);
  view = await shownX(tab);
  const middle = (view.left + view.right) / 2;
  const hours = (31 - middle / 32) * 24;
  await tab.evaluate(() => window.timeline.setPreset('day'));
  await frames(tab);
  assert.equal(await tab.textContent('[id^="fs-tl-title-"]'), `${new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 1) + Math.floor(hours / 24) * 86_400_000)}`, 'the day at the middle of the view');
  view = await shownX(tab);
  near((24 - (view.left + view.right) / 2 / 40) % 24, hours % 24, 'the hour at the middle stays in the middle');
  await close(tab);
});

// A fault in the consumer's own code during an edit must not be read as a refusal and dropped: the user still hears
// that nothing was saved, and the fault behind it reaches the page so a reporter sees it.
test('a TypeError from a save hook is refused on screen and reaches the page as one error event', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await tab.evaluate(() => {
    window.faults = [];
    addEventListener('error', (e) => window.faults.push(e.message));
    window.store.beforeCommit(() => {
      throw new TypeError('consumer bug');
    });
  });
  await tab.focus('.fs-tl-item[data-key="a"]');
  for (const key of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
  assert.match(await status(tab), /refused/, 'the user still hears the edit was refused');
  assert.deepEqual(await tab.evaluate(() => [window.faults.length, window.faults.some((m) => m.includes('consumer bug'))]), [1, true], 'one window error event carrying the fault');
  tab.errors.length = 0;
  await close(tab);
});

test('in forced colors items, bands, and the today line are seen against the page', { skip }, async () => {
  const tab = await open();
  const look = () =>
    tab.evaluate(() => {
      const of = (selector) => getComputedStyle(document.querySelector(selector));
      return { item: of('.fs-tl-item[data-shape=bar]:not(:focus)').outlineStyle, band: of('.fs-tl-band').outlineStyle, today: of('.fs-tl-today').backgroundColor, page: of('.fs-tl').backgroundColor };
    });
  assert.equal((await look()).item, 'none', 'no line in the usual colors');
  await tab.emulateMedia({ forcedColors: 'active' });
  const forced = await look();
  assert.deepEqual([forced.item, forced.band], ['solid', 'solid']);
  assert.notEqual(forced.today, forced.page);
  await tab.close();
});
