// Several baselines on gantt.html?baselines=N: with no `baselines` option the layer draws the date pair alone and its
// DOM is the one the Gantt drew before the option existed; with the option the bars stack under the task bar at the
// heights and tops of the design table, a 32 px row draws at most four and a compact 24 px row at most three, and the
// ones it has no room for stay in the bar name. A key no task holds, an entry that runs backwards or has one date, and
// a key the option leaves out draw nothing, and a task without the active baseline leaves that slot empty. Milestones,
// summaries, split tasks, inactive tasks and a task with actual dates draw their own, a summary rolling up none. Store
// edits that set, replace and clear the saved plans each undo and redo on their own. A list equal to the one shown,
// passed again, keeps the scroll, the focus and an open cell editor. The difference columns read the work minutes
// between the dates. Right to left mirrors the stack, and axe finds no serious or critical violation. Builds the demo
// into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAY = 1440;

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/gantt.html?tasks=200&preview=sync&${query}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/**
 * Writes known saved plans on four task rows on screen, each in its own transaction, and returns their ids by role:
 * `full` holds the date pair and plans 1 to 4, `partial` the pair and plans 2 and 3, `headless` plans 2 and 3 and no
 * pair, and `odd` the pair, plan 1, an entry that ends before it starts and one with no end.
 */
const seed = (tab) =>
  tab.evaluate(async (DAY) => {
    const plain = [...document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar[data-kind=task]:not([data-split])')]
      .map((el) => el.dataset.id)
      .filter((id) => window.store.get(id)?.start !== undefined && window.store.get(id)?.end !== undefined);
    const [full, partial, headless, odd] = plain;
    const back = (r, k) => ({ start: r.start - k * DAY, end: r.end - k * DAY });
    const write = (id, make) => window.store.transact((d) => d.update(id, (r) => ({ ...r, baseStart: r.start - DAY, baseEnd: r.end - DAY, ...make(r) })));
    write(full, (r) => ({ plans: [1, 2, 3, 4].map((k) => ({ key: String(k), ...back(r, k + 1) })) }));
    write(partial, (r) => ({ plans: [2, 3].map((k) => ({ key: String(k), ...back(r, k + 1) })) }));
    write(headless, (r) => ({ baseStart: undefined, baseEnd: undefined, plans: [2, 3].map((k) => ({ key: String(k), ...back(r, k + 1) })) }));
    write(odd, (r) => ({
      plans: [
        { key: '1', ...back(r, 2) },
        { key: 'backwards', start: r.end, end: r.start },
        { key: 'half', start: r.start },
      ],
    }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { full, partial, headless, odd };
  }, DAY);

/**
 * Every baseline element of row `id`, top to bottom, with its box inside the row `rh` px tall, and the bar's name.
 * The layer reuses its elements, so their order in the DOM is the order they were first drawn in, not the stack's.
 */
const barsOf = (tab, id, rh = 32) =>
  tab.evaluate(
    ({ id, rh }) => {
      const row = document.querySelector(`.fs-gantt-bars .fs-gantt-bar[data-id="${id}"]`);
      if (!row) return null;
      const top = (el) => Number.parseFloat(el.style.top);
      const rowTop = Math.round(top(row) / rh) * rh;
      return {
        bar: { top: top(row) - rowTop, height: row.getBoundingClientRect().height },
        name: row.getAttribute('aria-label'),
        bars: [...document.querySelectorAll(`.fs-gantt-baselines .fs-gantt-baseline[data-id="${id}"]`)].sort((a, b) => top(a) - top(b)).map((el) => ({
          key: el.dataset.key ?? '',
          dim: el.hasAttribute('data-dim'),
          top: top(el) - rowTop,
          height: el.getBoundingClientRect().height,
          left: Math.round(Number.parseFloat(el.style.left)),
          width: Math.round(Number.parseFloat(el.style.width)),
          opacity: Number(getComputedStyle(el).opacity),
        })),
      };
    },
    { id, rh },
  );

/** How many times a bar name says a baseline. */
const named = (name) => (name.match(/baseline/g) ?? []).length;

test('with no baselines option the layer draws the pair alone, with the attributes and the box it always had', { skip }, async () => {
  const tab = await open('');
  const got = await tab.evaluate(() => {
    const els = [...document.querySelectorAll('.fs-gantt-baselines .fs-gantt-baseline')];
    const bar = document.querySelector('.fs-gantt-bars .fs-gantt-bar[data-kind=task]');
    return {
      count: els.length,
      attrs: [...new Set(els.map((el) => [...el.attributes].map((a) => a.name).sort().join(' ')))],
      styles: [...new Set(els.map((el) => el.getAttribute('style').replace(/[-\d.]+px/g, 'N')))],
      heights: [...new Set(els.map((el) => el.getBoundingClientRect().height))],
      barHeight: bar.getBoundingClientRect().height,
      keyed: document.querySelectorAll('.fs-gantt-baseline[data-key],.fs-gantt-baseline[data-dim]').length,
    };
  });
  assert.ok(got.count > 4, `the page draws baselines: ${got.count}`);
  assert.deepEqual(got.attrs, ['class data-id style'], 'no attribute beyond the ones the pair always wrote');
  assert.deepEqual(got.styles, ['left: N; width: N; top: N;'], 'no inline height');
  assert.deepEqual(got.heights, [4], 'the stylesheet height');
  assert.equal(got.barHeight, 16, 'a 32 px row keeps its 16 px bar');
  assert.equal(got.keyed, 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the drawn baselines take the heights and tops of the design table, and the row limit holds', { skip }, async () => {
  // The table: one 4 px baseline under a 16 px bar, then two of 3 px, three of 2 px, four of 2 px under an 8 px bar.
  const table = {
    1: { bar: 16, height: 4, tops: [25] },
    2: { bar: 16, height: 3, tops: [25, 29] },
    3: { bar: 14, height: 2, tops: [24, 27, 30] },
    4: { bar: 8, height: 2, tops: [21, 24, 27, 30] },
    5: { bar: 8, height: 2, tops: [21, 24, 27, 30] },
  };
  const tab = await open('baselines=5');
  const { full } = await seed(tab);
  for (const n of [1, 2, 3, 4, 5]) {
    await tab.evaluate((n) => window.demo.baselines(window.BASELINES.slice(0, n)), n);
    await frames(tab);
    const got = await barsOf(tab, full);
    const want = table[n];
    assert.equal(got.bar.height, want.bar, `${n}: bar height`);
    assert.deepEqual(
      got.bars.map((b) => b.top),
      want.tops,
      `${n}: baseline tops in the row`,
    );
    assert.deepEqual([...new Set(got.bars.map((b) => b.height))], [want.height], `${n}: baseline heights`);
    assert.deepEqual(
      got.bars.map((b) => b.dim),
      want.tops.map((_, i) => i > 0),
      `${n}: every baseline under the active one is fainter`,
    );
    if (n > 1) assert.ok(got.bars[1].opacity < got.bars[0].opacity, `${n}: the second is drawn fainter`);
    // The fifth is past the limit of a 32 px row: not drawn, but still in the name.
    assert.equal(named(got.name), n, `${n}: the bar name says every baseline, drawn or not`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a compact 24 px row draws three baselines and keeps them inside the row', { skip }, async () => {
  const tab = await open('baselines=5&rowHeight=24');
  const { full } = await seed(tab);
  const got = await barsOf(tab, full, 24);
  assert.equal(got.bars.length, 3, 'floor((24 - 4) / 6) baselines fit');
  assert.ok(got.bar.height >= 4, `the bar stays drawable: ${got.bar.height}`);
  for (const b of got.bars) assert.ok(b.top + b.height <= 24, `a baseline ends inside the row: ${b.top + b.height}`);
  assert.equal(named(got.name), 5, 'the two the row has no room for are still in the name');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the bar name says the active baseline as it always did and names the ones after it', { skip }, async () => {
  const tab = await open('baselines=3');
  const { full } = await seed(tab);
  const { name } = await barsOf(tab, full);
  assert.match(name, /, baseline \d{4}-\d{2}-\d{2} \d{2}:\d{2} to \d{4}-\d{2}-\d{2} \d{2}:\d{2}/, 'the active one keeps the wording it had');
  assert.match(name, /, baseline Plan 1 \d{4}-\d{2}-\d{2} \d{2}:\d{2} to /, 'the second is named');
  assert.match(name, /, baseline Plan 2 \d{4}-\d{2}-\d{2} \d{2}:\d{2} to /);
  assert.ok(name.indexOf('baseline Plan 1') < name.indexOf('baseline Plan 2'), 'in list order');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a missing plan, a key no entry has, and an entry that is not two dates draw nothing', { skip }, async () => {
  const tab = await open('baselines=4');
  const { partial, odd } = await seed(tab);
  await tab.evaluate(() => window.demo.baselines([{}, { key: '1', name: 'Plan 1' }, { key: '9', name: 'Missing' }, { key: 'backwards' }]));
  await frames(tab);
  const few = await barsOf(tab, partial);
  assert.deepEqual(
    few.bars.map((b) => b.key),
    [''],
    'only the pair: the task holds none of the keys the option draws',
  );
  assert.equal(named(few.name), 1);
  const bad = await barsOf(tab, odd);
  assert.deepEqual(
    bad.bars.map((b) => b.key),
    ['', '1'],
    'an entry that runs backwards and one with no end are left out',
  );
  assert.equal(named(bad.name), 2, 'and are left out of the name too');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a task without the active baseline leaves its slot empty and keeps the rest in place', { skip }, async () => {
  const tab = await open('baselines=4');
  const { full, headless } = await seed(tab);
  const all = await barsOf(tab, full);
  const got = await barsOf(tab, headless);
  assert.deepEqual(
    got.bars.map((b) => b.key),
    ['2', '3'],
    'the keys it holds',
  );
  assert.deepEqual(
    got.bars.map((b) => b.top),
    all.bars.filter((b) => b.key === '2' || b.key === '3').map((b) => b.top),
    'each stays in the slot its place in the list gives it',
  );
  assert.equal(named(got.name), 2, 'with no active baseline every one it has is named');
  assert.match(got.name, /, baseline Plan 2 /, 'and named, since none of them is the active one');
  assert.ok(!/, baseline \d{4}/.test(got.name), 'and none takes the wording of the active one');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('milestones, summaries, split tasks and inactive tasks draw their own baselines, and a summary rolls up none', { skip }, async () => {
  const tab = await open('baselines=3&split');
  const got = await tab.evaluate(async (DAY) => {
    const kindOf = (el) => (el.dataset.split !== undefined ? 'split' : (el.dataset.kind ?? 'task'));
    const rows = {};
    const plain = [];
    for (const el of document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar[data-id]')) {
      const k = kindOf(el);
      const r = window.store.get(el.dataset.id);
      if (r?.start === undefined || r?.end === undefined) continue;
      if (!rows[k]) rows[k] = el.dataset.id;
      else if (k === 'task') plain.push(el.dataset.id);
    }
    // No record of the page is inactive, so one plain task becomes the inactive row.
    rows['inactive'] = plain[0];
    window.store.transact((d) => {
      for (const id of Object.values(rows)) {
        d.update(id, (r) => ({ ...r, baseStart: r.start - DAY, baseEnd: r.end - DAY, plans: [1, 2].map((k) => ({ key: String(k), start: r.start - (k + 1) * DAY, end: r.end - (k + 1) * DAY })) }));
      }
      d.update(rows['inactive'], (r) => ({ ...r, active: false }));
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const out = {};
    for (const [kind, id] of Object.entries(rows)) {
      const bars = [...document.querySelectorAll(`.fs-gantt-baselines .fs-gantt-baseline[data-id="${id}"]`)].sort((a, b) => Number.parseFloat(a.style.top) - Number.parseFloat(b.style.top));
      out[kind] = {
        hatched: document.querySelector(`.fs-gantt-bar[data-id="${id}"]`)?.dataset.inactive !== undefined,
        keys: bars.map((b) => b.dataset.key ?? ''),
        widths: [...new Set(bars.map((b) => Math.round(Number.parseFloat(b.style.width))))],
        lefts: bars.map((b) => Math.round(Number.parseFloat(b.style.left))),
      };
    }
    return out;
  }, DAY);
  assert.ok(got['inactive']?.hatched, 'the row made inactive is drawn as one');
  for (const kind of ['task', 'split', 'milestone', 'summary', 'inactive']) {
    assert.ok(got[kind], `a ${kind} row is on screen: ${Object.keys(got)}`);
    assert.deepEqual(got[kind].keys, ['', '1', '2'], `${kind} draws the pair and both plans`);
    for (const w of got[kind].widths) assert.ok(w >= 2, `${kind} baseline width ${w}`);
  }
  assert.deepEqual(got['milestone'].widths, [2], 'a milestone plan of no length is a 2 px mark');
  // The three plans of the summary are one day apart, as the edit wrote them on its own record; rolling up its
  // children would spread them over the whole subtree instead, so they would not step evenly.
  const steps = got['summary'].lefts.slice(1).map((x, i) => got['summary'].lefts[i] - x);
  assert.ok(steps.length > 0 && steps.every((d) => d === steps[0] && d > 0), `a summary draws its own record alone: ${got['summary'].lefts}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a task with actual dates draws its baselines as any other does', { skip }, async () => {
  const tab = await open('baselines=3');
  const { full } = await seed(tab);
  const before = await barsOf(tab, full);
  // S7's actual dates live beside the schedule; the Gantt reads the saved plans just the same.
  await tab.evaluate(
    ({ id, DAY }) => window.store.transact((d) => d.update(id, (r) => ({ ...r, actualStart: r.start, actualEnd: r.start + DAY, progress: 1 }))),
    { id: full, DAY },
  );
  await frames(tab);
  assert.deepEqual(await barsOf(tab, full), before);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('setting, replacing and clearing the saved plans each undo and redo on their own', { skip }, async () => {
  const tab = await open('baselines=3');
  const { full } = await seed(tab);
  const steps = await tab.evaluate(
    async ({ id, DAY }) => {
      const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const write = (plans) => window.store.transact((d) => d.update(id, (r) => ({ ...r, plans })));
      const { start, end } = window.store.get(id);
      const shot = async () => (
        await settle(),
        {
          lefts: [...document.querySelectorAll(`.fs-gantt-baseline[data-id="${id}"]`)].sort((a, b) => Number.parseFloat(a.style.top) - Number.parseFloat(b.style.top)).map((e) => Math.round(Number.parseFloat(e.style.left))),
          plans: (window.store.get(id).plans ?? []).map((p) => p.start),
        }
      );
      const seen = [await shot()];
      // Three edits in a row, not one: save the schedule as plan 1, move plan 1, then clear every plan.
      write([
        { key: '1', start, end },
        { key: '2', start: start - DAY, end: end - DAY },
      ]);
      seen.push(await shot());
      write([
        { key: '1', start: start - 5 * DAY, end: end - 5 * DAY },
        { key: '2', start: start - DAY, end: end - DAY },
      ]);
      seen.push(await shot());
      write([]);
      seen.push(await shot());
      const undone = [];
      for (let i = 0; i < 3; i++) {
        window.store.undo();
        undone.push(await shot());
      }
      const redone = [];
      for (let i = 0; i < 3; i++) {
        window.store.redo();
        redone.push(await shot());
      }
      return { seen, undone, redone };
    },
    { id: full, DAY },
  );
  const [before, set, moved, cleared] = steps.seen;
  assert.notDeepEqual(set.lefts, before.lefts, 'saving a plan moves the bars');
  assert.notDeepEqual(moved.lefts, set.lefts, 'replacing plan 1 moves its bar alone');
  assert.equal(cleared.lefts.length, 1, 'with no plan only the date pair is drawn');
  assert.deepEqual(steps.undone, [moved, set, before], 'each edit undoes on its own, bars and records together');
  assert.deepEqual(steps.redone, [set, moved, cleared], 'and redoes on its own');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an equal baselines list passed again keeps the scroll, the focus and an open cell editor', { skip }, async () => {
  const tab = await open('baselines=3&preds');
  await tab.evaluate(() => (document.querySelector('.fs-gantt .fs-grid').scrollTop = 20 * 32));
  await frames(tab);
  // The Predecessors column is the writable one on this page; a printable key opens its text editor.
  const col = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt [role=columnheader]')].findIndex((h) => h.textContent.trim() === 'Predecessors') + 1);
  assert.ok(col > 0, 'the Predecessors column is there');
  await tab.click(`.fs-gantt .fs-grid-body [role=row]:not([hidden]) [role=gridcell][aria-colindex="${col}"]`);
  await tab.keyboard.type('t1');
  await frames(tab);
  const state = (t) =>
    t.evaluate(() => {
      const input = document.querySelector('.fs-grid-editor input');
      return {
        scrollTop: document.querySelector('.fs-gantt .fs-grid').scrollTop,
        editing: input?.value ?? null,
        focused: document.activeElement === input,
        selection: input && [input.selectionStart, input.selectionEnd],
        bars: document.querySelectorAll('.fs-gantt-baseline').length,
      };
    });
  const before = await state(tab);
  assert.equal(before.editing, 't1', 'a cell editor is open');
  assert.ok(before.bars > 0);
  // A new array of the same entries, as a wrapper builds on every render.
  await tab.evaluate(() => window.demo.baselines(window.BASELINES.slice(0, 3).map((b) => ({ ...b }))));
  await frames(tab);
  assert.deepEqual(await state(tab), before);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the difference columns read the work minutes between the task and its baseline', { skip }, async () => {
  const tab = await open('baselines=3&variance=1');
  const { full, partial } = await seed(tab);
  const got = await tab.evaluate(
    ({ full, partial }) => {
      const head = [...document.querySelectorAll('.fs-gantt [role=columnheader]')].map((h) => h.textContent.trim());
      const names = new Map(window.store.ids().map((id) => [window.store.get(id).name, id]));
      const cells = (id) => {
        const row = [...document.querySelectorAll('.fs-gantt .fs-grid-body [role=row]:not([hidden])')].find((r) => names.get(r.querySelector('[role=gridcell]')?.textContent.trim()) === id);
        return row && [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent.trim());
      };
      return { head, full: cells(full), partial: cells(partial) };
    },
    { full, partial },
  );
  for (const h of ['Plan 1 start variance', 'Plan 1 end variance', 'Plan 1 duration variance']) assert.ok(got.head.includes(h), `${h} is a column: ${got.head}`);
  assert.ok(got.full, 'the seeded row is in the grid');
  // `seed` puts plan 1 two days back and keeps its length, so the task runs two working days late and is no longer.
  assert.ok(got.full.includes('2d'), `two days late reads 2d: ${got.full}`);
  assert.ok(got.full.includes('0m'), `and no longer reads 0m: ${got.full}`);
  assert.deepEqual(got.partial.slice(-3), ['', '', ''], 'a task without that baseline has empty cells');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('right to left mirrors the stack and keeps the tops', { skip }, async () => {
  const [ltr, rtl] = await Promise.all([open('baselines=3'), open('baselines=3&rtl')]);
  const [a, b] = [await seed(ltr), await seed(rtl)];
  const left = await barsOf(ltr, a.full);
  const right = await barsOf(rtl, b.full);
  assert.ok(left.bars.length === 3 && right.bars.length === 3, 'both draw three');
  assert.deepEqual(
    right.bars.map((x) => x.top),
    left.bars.map((x) => x.top),
    'the stack keeps its tops',
  );
  assert.deepEqual(
    right.bars.map((x) => x.width),
    left.bars.map((x) => x.width),
    'and its widths',
  );
  // Time runs the other way: a plan a day earlier sits to the right of the one over it, not to its left.
  const step = ({ bars }) => bars[1].left - bars[0].left;
  assert.ok(step(left) < 0, `left to right: an earlier plan is further left (${step(left)})`);
  assert.ok(step(right) > 0, `right to left: an earlier plan is further right (${step(right)})`);
  assert.deepEqual(ltr.errors, []);
  assert.deepEqual(rtl.errors, []);
  await ltr.close();
  await rtl.close();
});

test('axe finds no serious or critical violation with three baselines drawn', { skip }, async () => {
  const tab = await open('baselines=3&variance=1');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
