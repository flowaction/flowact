// Gantt page (gantt.html): 10,000 tasks in a tree of depth 3, about 15,000 links, a 5x8 calendar with
// holidays, baselines on a third of the leaves, critical path on. The oracle for dates, critical tasks, and
// critical links is the scheduling engine run in Node over the same scenario module; link routes are
// recomputed with the timeline's routeLink from those dates. Row alignment is checked on screen: every bar
// must sit in the band of the grid row that names its task. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { formatMinute } from '../../../packages/gantt/src/index.ts';
import { createStore } from '../../../packages/data/src/index.ts';
import { autoSchedule, taskTimes } from '../../../packages/scheduling/src/index.ts';
import { routeLink } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { calendar, calendars, fields, makeTasks, PROJECT_START, scheduleOf, setupOf } from '../src/gantt-scenario.ts';
import { assertAligned, expandAll } from './gantt-page.mjs';
import { onRoute } from './link-route.mjs';

const skip = browserSkip();

const ROW = 32;
const PX_PER_MINUTE = 40 / 1440;
const tasks = makeTasks(10_000);
const byId = new Map(tasks.map((t) => [t.id, t]));
const oracle = scheduleOf(tasks);
assert.ok(oracle.ok);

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

async function open(context, search = '') {
  const tab = await (context ?? browser).newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  // Critical marks land in a task after the first frame; the timeline is aria-busy until then.
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}

/** CSS serializes lengths to six significant digits. */
const near = (a, b) => Math.abs(a - b) <= 0.01 + Math.abs(b) * 1e-5;
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollTo = async (tab, top, left) => {
  await tab.evaluate(([top, left]) => {
    const r = document.querySelector('.fs-gantt-right');
    if (top !== undefined) r.scrollTop = top;
    if (left !== undefined) r.scrollLeft = left;
  }, [top, left]);
  await frames(tab);
};
/** Scrolls vertically to `top`, then horizontally to the start of the task in the middle grid row. */
const scrollToRows = async (tab, top) => {
  await scrollTo(tab, top);
  await tab.evaluate(() => {
    const r = document.querySelector('.fs-gantt-right');
    const box = r.getBoundingClientRect();
    const y = (box.top + box.bottom) / 2;
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].find((e) => {
      const b = e.getBoundingClientRect();
      return b.top <= y && y < b.bottom;
    });
    const name = row.querySelector('.fs-grid-toggle').nextSibling.textContent;
    const id = window.store.ids().find((id) => window.store.get(id).name === name);
    r.scrollLeft = window.gantt.xOf(window.store.get(id).start) - 200;
  });
  await frames(tab);
};

/** Bars, link paths, and the scale origin as drawn. Geometry is in timeline content pixels. */
const drawn = (tab) =>
  tab.evaluate(() => {
    const px = (v) => parseFloat(v);
    const svg = document.querySelector('.fs-gantt-links svg');
    return {
      origin: window.gantt.timeAt(0),
      svg: { left: px(svg.style.left), top: px(svg.style.top) },
      bars: [...document.querySelectorAll('.fs-gantt-bar')].map((b) => ({
        id: b.dataset.id,
        kind: b.dataset.kind,
        critical: b.hasAttribute('data-critical'),
        left: px(b.style.left),
        top: px(b.style.top),
        width: px(b.style.width),
        height: px(b.style.height),
        label: b.getAttribute('aria-label'),
        desc: document.getElementById(b.getAttribute('aria-describedby')).textContent,
      })),
      paths: [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => ({ id: p.dataset.id, d: p.getAttribute('d'), critical: p.hasAttribute('data-critical') })),
    };
  });

/** The shown grid row whose tree cell reads exactly `name`. */
const rowNamed = (tab, name) => tab.locator('.fs-grid-body [role=row]:not([hidden])').filter({ has: tab.locator('.fs-grid-toggle + span', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}$`) }) });


test('?format=iso&split stores split task segments as ISO strings that read back to the Minute store\'s', () => {
  const read = ({ records, fields, zone }) => {
    const times = taskTimes(fields, zone ?? 'UTC', () => calendar);
    return records.map((r) => times.segments(r)?.kept);
  };
  const iso = setupOf('iso', 1000, 0, true);
  const split = iso.records.filter((r) => r.segments);
  assert.ok(split.length > 50, `${split.length} split tasks`);
  for (const r of split) assert.ok(r.segments.every((s) => typeof s.start === 'string' && typeof s.end === 'string'), `${r.id} segments as ISO`);
  const want = read(setupOf(null, 1000, 0, true));
  assert.equal(want.filter(Boolean).length, split.length);
  assert.deepEqual(read(iso), want);
});

// The first-render budget of gantt.html is check:demo's (fs-budget-ms); variant pages have no first-render gate.
test('10,000 tasks on gantt.html and each variant page: at most 50 DOM bars, and ?rollup draws its markers', { skip }, async () => {
  for (const search of ['', '?format=iso', '?resources=50', '?split', '?format=iso&split', '?layer', '?hide', '?rollup', '?group', '?wbs', '?decimal=d', '?preds', '?create', '?alternative', '?branch', '?locale=fa-IR&calendarSystem=persian&hourCycle=h23']) {
    const tab = await open(undefined, search);
    const counts = await tab.evaluate(() => ({ bars: document.querySelectorAll('.fs-gantt-bar').length, rollups: document.querySelectorAll('.fs-gantt-rollup').length }));
    assert.ok(counts.bars <= 50, `${search}: ${counts.bars} bars`);
    if (search === '?rollup') assert.ok(counts.rollups > 0, `the rollup page draws its markers, ${counts.rollups}`);
    await tab.close();
  }
});

/** The median ms of `runs` calls of `step(k)` in the page, after `search` opens and `prep` runs. */
async function medianIn(search, prep, step, runs = 41) {
  const tab = await open(undefined, search);
  await prep?.(tab);
  const ms = await tab.evaluate(
    ([step, runs]) => {
      const fn = new Function('k', step);
      const times = [];
      for (let k = 0; k < runs; k++) {
        const t0 = performance.now();
        fn(k);
        times.push(performance.now() - t0);
      }
      return times.sort((a, b) => a - b)[runs >> 1];
    },
    [step, runs],
  );
  await tab.close();
  return ms;
}

// Branch loading reads every record's flag on each row derive (measured in Node); this is that cost in a page.
test('with every ?branch branch loaded, collapsing and expanding a project costs about what it costs without branch loading', { skip }, async (t) => {
  const toggle = "const id = window.store.ids().find((id) => window.store.get(id).parent === undefined); window.gantt.setCollapsed(id, true); window.gantt.setCollapsed(id, false);";
  await timingGate(t, 'gantt ?branch toggle', async () => {
    const plain = await medianIn('?scheduler=0', null, toggle, 21);
    const branch = await medianIn('?branch&scheduler=0', expandAll, toggle, 21);
    t.diagnostic(`collapse and expand median: plain ${plain.toFixed(2)} ms, ?branch ${branch.toFixed(2)} ms`);
    timing.ok(branch <= plain * 1.5 + 1, `?branch ${branch} ms against ${plain} ms`);
  });
});

// With the input row on, a grid row change that moves no row once took the move path: reindex and readView.
test('with the input row on, a name edit costs what it costs without it', { skip }, async (t) => {
  const rename = "window.store.transact((d) => d.update('t5', (r) => ({ ...r, name: `Renamed ${k}` })));";
  await timingGate(t, 'gantt ?create edit', async () => {
    const plain = await medianIn('?scheduler=0', null, rename);
    const create = await medianIn('?create&scheduler=0', null, rename);
    t.diagnostic(`name edit median: plain ${plain.toFixed(2)} ms, ?create ${create.toFixed(2)} ms`);
    timing.ok(create <= plain * 1.3 + 0.5, `?create ${create} ms against ${plain} ms`);
  });
});

test('bars, links, and critical marks match the engine schedule for the rows in view', { skip }, async () => {
  const tab = await open();
  const critical = [...oracle.tasks].filter(([, t]) => t.critical).map(([id]) => id);
  let checkedLinks = 0;
  let checkedCritical = 0;
  for (const top of [0, 12_000, 150_000, undefined]) {
    if (top === undefined) {
      await tab.evaluate((id) => window.gantt.focusBar(id), critical[critical.length - 1]);
      await frames(tab);
    } else await scrollToRows(tab, top);
    const d = await drawn(tab);
    assert.ok(d.bars.length > 10, `bars at ${top}`);
    const rowOf = new Map();
    // Links leave and enter a milestone at its diamond's tips: half the diagonal of its square past its time.
    const reach = new Map(d.bars.filter((b) => b.kind === 'milestone').map((b) => [b.id, b.width * Math.SQRT1_2]));
    for (const b of d.bars) {
      const s = oracle.tasks.get(b.id);
      const t = byId.get(b.id);
      const x = (s.start - d.origin) * PX_PER_MINUTE;
      const w = (s.end - s.start) * PX_PER_MINUTE;
      if (b.kind === 'milestone') assert.ok(near(b.left + b.width / 2, x), `milestone ${b.id}`);
      else {
        assert.ok(near(b.left, x), `bar ${b.id} left ${b.left} vs ${x}`);
        assert.ok(near(b.width, Math.max(w, 2)), `bar ${b.id} width`);
      }
      assert.equal(b.kind, t.kind);
      assert.equal(b.critical, s.critical, `critical ${b.id}`);
      if (s.critical) checkedCritical++;
      assert.ok(b.label.startsWith(`${t.name}, `) && b.label.includes(formatMinute(s.start)), `label ${b.label}`);
      if (t.kind !== 'milestone') assert.ok(b.label.includes(`end ${formatMinute(s.end)}`), `label ${b.label}`);
      rowOf.set(b.id, Math.floor(b.top / ROW));
    }
    for (const p of d.paths) {
      const [target, i] = p.id.split(':');
      const pred = byId.get(target).preds[Number(i)];
      const source = String(pred.source);
      if (!rowOf.has(source) || !rowOf.has(target)) continue;
      const end = (id) => {
        const s = oracle.tasks.get(id);
        const r = reach.get(id) ?? 0;
        const x = (s.start - d.origin) * PX_PER_MINUTE - r;
        return { x, width: (s.end - s.start) * PX_PER_MINUTE + 2 * r, rowTop: rowOf.get(id) * ROW, rowHeight: ROW };
      };
      const want = routeLink(pred.type ?? 'FS', end(source), end(target));
      const got = p.d.slice(1).split('L').flatMap((pt) => pt.split(',').map(Number)).map((v, k) => v + (k % 2 ? d.svg.top : d.svg.left));
      assert.ok(onRoute(got, want, near), `link ${p.id}: drawn ${got} on route ${want}, its runs spread`);
      assert.equal(p.critical, oracle.criticalLinks.has(p.id), `critical link ${p.id}`);
      checkedLinks++;
    }
  }
  console.log(`checked ${checkedLinks} links, ${checkedCritical} critical bars`);
  assert.ok(checkedLinks > 50 && checkedCritical > 0);
  await tab.close();
});

/** Bars and the per-row marks of `classes` as drawn, with the visible content x range. */
const marked = (tab, classes) =>
  tab.evaluate((classes) => {
    const px = (v) => parseFloat(v);
    const r = document.querySelector('.fs-gantt-right');
    const box = (e) => ({ left: px(e.style.left), top: px(e.style.top), width: px(e.style.width), height: px(e.style.height) });
    return {
      origin: window.gantt.timeAt(0),
      view: { left: r.scrollLeft, right: r.scrollLeft + r.clientWidth },
      bars: [...document.querySelectorAll('.fs-gantt-bar')].map((b) => ({ id: b.dataset.id, kind: b.dataset.kind, late: b.hasAttribute('data-late'), label: b.getAttribute('aria-label'), ...box(b) })),
      marks: Object.fromEntries(classes.map((c) => [c, Object.fromEntries([...document.querySelectorAll(`.${c}`)].map((e) => [e.dataset.id, box(e)]))])),
    };
  }, classes);

for (const search of ['', '?format=iso'])
test(`baseline bars and deadline marks sit at their fields' times; a bar past its deadline is flagged${search && ` (${search})`}`, { skip }, async () => {
  const tab = await open(undefined, search);
  let baselines = 0;
  let deadlines = 0;
  let late = 0;
  for (const top of [0, 12_000, 150_000]) {
    await scrollToRows(tab, top);
    const d = await marked(tab, ['fs-gantt-baseline', 'fs-gantt-deadline']);
    const x = (t) => (t - d.origin) * PX_PER_MINUTE;
    const inView = (x0, x1) => x1 >= d.view.left && x0 <= d.view.right;
    for (const b of d.bars) {
      const t = byId.get(b.id);
      const row = Math.floor(b.top / ROW);
      const base = d.marks['fs-gantt-baseline'][b.id];
      if (t.baseStart === undefined) assert.equal(base, undefined, `no baseline on ${b.id}`);
      else if (base || inView(x(t.baseStart), x(t.baseEnd))) {
        assert.ok(base, `baseline of ${b.id} drawn`);
        assert.ok(near(base.left, x(t.baseStart)), `baseline ${b.id} left ${base.left} vs ${x(t.baseStart)}`);
        assert.ok(near(base.width, Math.max(x(t.baseEnd) - x(t.baseStart), 2)), `baseline ${b.id} width`);
        assert.ok(base.top >= b.top + b.height && base.top + 4 <= (row + 1) * ROW, `baseline ${b.id} below its bar in its row`);
        baselines++;
      }
      const mark = d.marks['fs-gantt-deadline'][b.id];
      if (t.deadline === undefined) {
        assert.equal(mark, undefined, `no deadline mark on ${b.id}`);
        assert.ok(!b.late && !b.label.includes('deadline'), `${b.id} without a deadline: ${b.label}`);
        continue;
      }
      if (mark || inView(x(t.deadline), x(t.deadline))) {
        assert.ok(mark, `deadline of ${b.id} drawn`);
        assert.ok(near(mark.left, x(t.deadline)), `deadline ${b.id} left ${mark.left} vs ${x(t.deadline)}`);
        assert.ok(mark.top >= row * ROW && mark.top + mark.height <= (row + 1) * ROW, `deadline ${b.id} in its row`);
        deadlines++;
      }
      const isLate = t.end > t.deadline;
      assert.equal(b.late, isLate, `late flag of ${b.id}`);
      assert.ok(b.label.includes(`, deadline ${formatMinute(t.deadline)}${isLate ? ', late' : ''}`) && b.label.includes(', late') === isLate, `label ${b.label}`);
      if (isLate) late++;
    }
  }
  console.log(`checked ${baselines} baselines, ${deadlines} deadline marks, ${late} late bars`);
  assert.ok(baselines > 5 && deadlines > 3 && late > 0, 'enough rows in view to check: the zoom toolbar above the Gantt takes one row');

  // t10 ends a day before its deadline; a deadline at its start makes it late.
  const t = byId.get('t10');
  assert.ok(t.deadline > t.end);
  await tab.evaluate(() => window.gantt.focusBar('t10'));
  await tab.evaluate(() => window.store.transact((d) => d.update('t10', (r) => ({ ...r, deadline: r.start }))));
  await frames(tab);
  const d = await marked(tab, ['fs-gantt-deadline']);
  const bar = d.bars.find((b) => b.id === 't10');
  assert.equal(bar.late, true, 'flagged after the edit');
  assert.ok(bar.label.includes(`, deadline ${formatMinute(t.start)}, late`), bar.label);
  assert.ok(near(d.marks['fs-gantt-deadline'].t10.left, (t.start - d.origin) * PX_PER_MINUTE), 'the mark follows the deadline');
  await tab.close();
});

/** WCAG 2 contrast of two computed `rgb()` colors. */
const contrast = (a, b) => {
  const lum = (c) => {
    const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** The colors a constraint mark and a conflicted bar (dashed outline over a background-colored border) are drawn in, and the timeline background under them. */
const constraintLook = (tab, id) =>
  tab.evaluate((id) => {
    const cs = (e) => getComputedStyle(e);
    const mark = document.querySelector('.fs-gantt-constraint');
    const bar = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    const plain = document.querySelector('.fs-gantt-bar[data-kind=task]:not([data-conflict])');
    return { mark: cs(mark).backgroundColor, head: cs(mark, '::before').backgroundColor, dash: cs(bar).outlineColor, gap: cs(bar).borderTopColor, fill: cs(bar).backgroundColor, style: cs(bar).outlineStyle, plain: cs(plain).outlineStyle, critical: bar.hasAttribute('data-critical'), bg: cs(document.querySelector('.fs-gantt')).backgroundColor };
  }, id);

/** A leaf in view whose link sets its start: an FNLT a day before its end is one the link breaks. */
const CONFLICTED = byId.get([...oracle.tasks].find(([k, s]) => /^t([3-9]|1[0-2])$/.test(k) && byId.get(k).kind === 'task' && s.cause.kind === 'link')[0]);

test('SNET mark at its date; a task the link pushes past its FNLT gets data-conflict and says so', { skip }, async () => {
  const [id, date] = [CONFLICTED.id, CONFLICTED.end - 1440];
  const breakIt = async (tab) => {
    await tab.evaluate(([id, date]) => window.store.transact((d) => d.update(id, { constraint: { type: 'FNLT', date } })), [id, date]);
    await frames(tab);
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    await frames(tab);
  };

  // Off by default: no marks, no conflict, and the names say nothing of either.
  const plain = await open(undefined, '?scheduler=0');
  await breakIt(plain);
  assert.equal(await plain.locator('.fs-gantt-constraint').count(), 0, 'no constraint mark when off');
  assert.equal(await plain.locator('.fs-gantt-bar[data-conflict]').count(), 0, 'no conflict when off');
  assert.doesNotMatch(await plain.locator(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('aria-label'), /no later than|conflict/);
  await plain.close();

  const tab = await open(undefined, '?constraints&scheduler=0');
  const d = await marked(tab, ['fs-gantt-constraint']);
  const x = (m) => (m - d.origin) * PX_PER_MINUTE;
  const t2 = d.bars.find((b) => b.id === 't2');
  const mark = d.marks['fs-gantt-constraint'].t2;
  assert.deepEqual(byId.get('t2').constraint, { type: 'SNET', date: PROJECT_START }, 'the scenario puts an SNET on the first leaf');
  assert.ok(mark, 'SNET mark drawn');
  assert.ok(near(mark.left, x(PROJECT_START)), `SNET mark left ${mark.left} vs ${x(PROJECT_START)}`);
  const row = Math.floor(t2.top / ROW);
  assert.ok(mark.top >= row * ROW && mark.top + mark.height <= (row + 1) * ROW, 'the mark sits in its row');
  assert.equal(await tab.locator('.fs-gantt-constraint[data-id="t2"]').getAttribute('data-side'), 'after');
  assert.ok(t2.label.includes(`, start no earlier than ${formatMinute(PROJECT_START)}`), t2.label);
  for (const b of d.bars) if (!byId.get(b.id).constraint) assert.equal(d.marks['fs-gantt-constraint'][b.id], undefined, `no mark on ${b.id}`);
  assert.equal(await tab.locator('.fs-gantt-bar[data-conflict]').count(), 0, 'the scenario has no conflict');

  await breakIt(tab);
  const bar = tab.locator(`.fs-gantt-bar[data-id="${id}"]`);
  assert.equal(await bar.getAttribute('data-conflict'), '', `${id} is in conflict`);
  assert.ok((await bar.getAttribute('aria-label')).includes(`, finish no later than ${formatMinute(date)}, schedule conflict`), await bar.getAttribute('aria-label'));
  assert.equal(await tab.locator(`.fs-gantt-constraint[data-id="${id}"]`).getAttribute('data-side'), 'before');
  const after = await marked(tab, ['fs-gantt-constraint']);
  assert.ok(near(after.marks['fs-gantt-constraint'][id].left, x(date)), 'the FNLT mark sits at its date');

  // 3:1 against the timeline background, dashes 3:1 against their gaps, and still apart in forced colors.
  for (const colors of ['none', 'active']) {
    await tab.emulateMedia({ forcedColors: colors });
    const look = await constraintLook(tab, id);
    assert.ok(contrast(look.mark, look.bg) >= 3 && contrast(look.head, look.bg) >= 3, `mark ${look.mark} on ${look.bg} (${colors})`);
    assert.ok(contrast(look.dash, look.bg) >= 3 && contrast(look.dash, look.gap) >= 3, `conflict ${look.dash} on ${look.bg}, gaps ${look.gap} (${colors})`);
    assert.deepEqual([look.style, look.plain], ['dashed', 'none'], `conflict outline (${colors})`);
  }
  await tab.close();
});

test('a constraint edit reruns the critical pass; a name edit with an accessor that copies the constraint does not', { skip }, async () => {
  const tab = await open(undefined, '?constraint=copy&scheduler=0');
  const settle = async () => {
    await frames(tab);
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    await frames(tab);
  };
  const bar = tab.locator('.fs-gantt-bar[data-id="t3"]');
  assert.equal(await bar.getAttribute('data-critical'), null, 't3 starts off the critical path');
  await tab.evaluate(() => {
    window.constraintReads.n = 0;
    window.store.transact((d) => d.update('t3', { name: 'Renamed' }));
  });
  await settle();
  assert.match(await bar.getAttribute('aria-label'), /^Renamed/);
  assert.ok((await tab.evaluate(() => window.constraintReads.n)) < 10, 'a name edit compares the two constraints by value and reruns nothing');

  const date = oracle.tasks.get('t3').start + 1440;
  assert.equal(scheduleOf(tasks.map((t) => (t.id === 't3' ? { ...t, constraint: { type: 'MSO', date } } : t))).tasks.get('t3').critical, true, 'the MSO puts t3 on the critical path');
  await tab.evaluate((date) => window.store.transact((d) => d.update('t3', { constraint: { type: 'MSO', date } })), date);
  await settle();
  assert.equal(await bar.getAttribute('data-critical'), '', 'the critical mark follows the constraint edit');
  await tab.close();
});

for (const theme of ['theme=default&mode=light', 'theme=default&mode=dark', 'theme=terminal&mode=dark', 'theme=high-contrast', 'theme=soft'])
test(`constraint marks and conflict borders keep 3:1 on the timeline and on a critical bar under ${theme}`, { skip }, async () => {
  const tab = await open(undefined, `?tasks=300&constraints&scheduler=0&${theme}`);
  const { id } = CONFLICTED;
  await tab.evaluate(([id, date]) => window.store.transact((d) => d.update(id, { constraint: { type: 'FNLT', date } })), [id, CONFLICTED.end - 1440]);
  await tab.waitForSelector(`.fs-gantt-bar[data-id="${id}"][data-conflict]`);
  const look = await constraintLook(tab, id);
  assert.ok(contrast(look.mark, look.bg) >= 3, `mark ${look.mark} on ${look.bg}`);
  assert.ok(contrast(look.dash, look.bg) >= 3, `conflict ${look.dash} on ${look.bg}`);
  // On a critical bar the dashes are the fill's red; the gaps, in the background color, stand 3:1 apart from both.
  assert.ok(look.critical, `${id} is critical`);
  assert.ok(contrast(look.gap, look.fill) >= 3 && contrast(look.gap, look.dash) >= 3, `conflict gaps ${look.gap} on fill ${look.fill}, dashes ${look.dash}`);
  await tab.close();
});

test('slack marks run from each task bar for its free slack in work time, as the engine computes it', { skip }, async () => {
  const tab = await open(undefined, '?slack');
  let checked = 0;
  for (const top of [0, 12_000, 150_000]) {
    await scrollToRows(tab, top);
    const d = await marked(tab, ['fs-gantt-slack']);
    for (const b of d.bars) {
      const s = oracle.tasks.get(b.id);
      const mark = d.marks['fs-gantt-slack'][b.id];
      if (b.kind !== 'task' || s.freeSlack <= 0) {
        assert.equal(mark, undefined, `no slack mark on ${b.id}`);
        continue;
      }
      assert.ok(mark, `slack of ${b.id} drawn`);
      const x = (s.end - d.origin) * PX_PER_MINUTE;
      assert.ok(near(mark.left, x), `slack ${b.id} starts at the bar end`);
      assert.ok(near(mark.width, (calendar.add(s.end, s.freeSlack) - d.origin) * PX_PER_MINUTE - x), `slack ${b.id} width ${mark.width} for ${s.freeSlack} work minutes`);
      checked++;
    }
  }
  console.log(`checked ${checked} slack marks`);
  assert.ok(checked > 10);
  await tab.close();
});

test('grid and timeline rows stay aligned after collapse, sort, and filter at several scroll positions', { skip }, async () => {
  const tab = await open();
  const check = async (why) => {
    let n = 0;
    for (const top of [0, 3_000, 40_000, 1e9]) {
      await scrollToRows(tab, top);
      const tops = await tab.evaluate(() => [document.querySelector('.fs-gantt-right').scrollTop, document.querySelector('.fs-grid').scrollTop]);
      assert.ok(Math.abs(tops[0] - tops[1]) < 1, `${why}: scrollTop ${tops}`);
      n += await assertAligned(tab, `${why} at ${top}`);
    }
    assert.ok(n > 40, `${why}: ${n} bars checked`);
  };
  await check('initial');
  // Collapse Discovery and Field season logistics with real clicks on their toggles.
  for (const [name, row] of [['Discovery', 1], ['Field season logistics', 90]]) {
    await scrollTo(tab, row * 32, 0);
    await rowNamed(tab, name).locator('.fs-grid-toggle').click();
    await frames(tab);
  }
  assert.equal(await tab.evaluate(() => window.gantt.isCollapsed('p0.0') && window.gantt.isCollapsed('p1')), true);
  assert.equal(await tab.evaluate(() => Number(document.querySelector('.fs-grid').getAttribute('aria-rowcount'))), 10_000 - 10 - 99 + 1);
  await check('collapsed');
  // Sort by End through the header, then filter by name through the column state.
  await tab.locator('[role=columnheader]', { hasText: 'End' }).click();
  await frames(tab);
  await check('sorted');
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'retrofit' } } }));
  await frames(tab);
  await check('filtered');
  // Expanding again with the keyboard on the tree cell.
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: {}, sort: [] }));
  await scrollTo(tab, 0);
  await rowNamed(tab, 'Discovery').locator('[role=gridcell]').first().click();
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.gantt.isCollapsed('p0.0')), false);
  await check('expanded by keyboard');
  await tab.close();
});

test('zoom keeps the time under the pointer, or the center, in place', { skip }, async () => {
  const tab = await open();
  await scrollTo(tab, 0, 6_000);
  const at = (clientX) =>
    tab.evaluate((cx) => {
      const r = document.querySelector('.fs-gantt-right');
      return { t: window.gantt.timeAt(r.scrollLeft + cx - r.getBoundingClientRect().left), ppm: window.gantt.xOf(1440) - window.gantt.xOf(0), zoom: window.gantt.getZoom() };
    }, clientX);
  const box = await tab.evaluate(() => document.querySelector('.fs-gantt-right').getBoundingClientRect().toJSON());
  const x = box.left + 300;
  await tab.mouse.move(x, 300);
  const seen = [];
  for (const [step, n] of [[1, 3], [-1, 4]]) {
    for (let k = 0; k < n; k++) {
      const before = await at(x);
      await tab.keyboard.down('Control');
      await tab.mouse.wheel(0, 100 * step);
      await tab.keyboard.up('Control');
      await frames(tab);
      const after = await at(x);
      seen.push(after.zoom);
      assert.notEqual(after.zoom, before.zoom);
      // Within one pixel at the new zoom.
      assert.ok(Math.abs(after.t - before.t) <= 1440 / after.ppm, `${before.zoom} -> ${after.zoom}: ${before.t} -> ${after.t}`);
    }
  }
  assert.deepEqual(seen, ['week', 'month', 'quarter', 'month', 'week', 'day', 'hour']);
  const center = box.left + box.width / 2;
  const before = await at(center);
  await tab.click('#zoom-out');
  await frames(tab);
  const after = await at(center);
  assert.equal(after.zoom, 'day');
  assert.ok(Math.abs(after.t - before.t) <= 1440 / after.ppm, 'button zoom keeps the center');
  await tab.close();
});

test('+ and = zoom in, - zooms out, on the timeline: the live region names the level and the focused bar keeps its start in place; a grid editor and a keyboard edit ignore them', { skip }, async () => {
  const tab = await open();
  const id = 't6002';
  await tab.evaluate((id) => window.gantt.focusBar(id), id);
  const state = () =>
    tab.evaluate(() => ({
      zoom: window.gantt.getZoom(),
      id: document.activeElement.dataset.id ?? null,
      left: document.activeElement.getBoundingClientRect().left,
      live: document.querySelector('.fs-gantt-live').textContent,
    }));
  const start = await state();
  assert.deepEqual([start.zoom, start.id], ['day', id]);
  for (const [key, zoom] of [['+', 'hour'], ['-', 'day'], ['-', 'week'], ['-', 'month'], ['=', 'week'], ['+', 'day']]) {
    await tab.keyboard.type(key);
    await frames(tab);
    const now = await state();
    assert.deepEqual([now.zoom, now.id, now.live], [zoom, id, `Zoom level ${zoom}`], `${key} to ${zoom}`);
    assert.ok(Math.abs(now.left - start.left) <= 1, `${key} to ${zoom}: the bar start stays at ${start.left}, is at ${now.left}`);
  }
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, [], 'axe after key zoom');

  await tab.keyboard.press('Enter');
  await tab.keyboard.type('+');
  await frames(tab);
  const moving = await state();
  assert.equal(moving.zoom, 'day', 'the keyboard move mode ignores +');
  assert.match(moving.live, /^Moving Review spec 129\./, 'the bar is in its move mode');
  await tab.keyboard.press('Escape');
  await tab.close();

  // ?messages=custom edits Start through the time editor.
  const edit = await open(undefined, '?messages=custom');
  await edit.evaluate((id) => window.gantt.focusBar(id), id);
  await rowNamed(edit, 'Review spec 129').locator('[aria-colindex="2"]').click();
  await edit.keyboard.press('F2');
  await edit.keyboard.type('-+=');
  await frames(edit);
  assert.deepEqual(
    await edit.evaluate(() => [document.activeElement.closest('.fs-grid-editor') !== null, window.gantt.getZoom(), document.querySelector('.fs-gantt-live').textContent]),
    [true, 'day', ''],
    'the grid editor keeps focus and the zoom stays',
  );
  await edit.keyboard.press('Escape');
  await edit.close();
});

test('keyboard moves from a task row into its bar and back; the bar names the task with its dates and links', { skip }, async () => {
  const tab = await open();
  const name = 'Book vehicle rentals';
  const t = tasks.find((x) => x.name === name);
  const s = oracle.tasks.get(t.id);
  await rowNamed(tab, name).locator('[role=gridcell]').first().click();
  for (let k = 0; k < 4; k++) await tab.keyboard.press('ArrowRight');
  const active = () =>
    tab.evaluate(() => {
      const a = document.activeElement;
      return { role: a.getAttribute('role'), id: a.dataset.id ?? null, label: a.getAttribute('aria-label'), desc: a.getAttribute('aria-describedby') && document.getElementById(a.getAttribute('aria-describedby')).textContent, row: a.closest('[role=row]')?.getAttribute('aria-rowindex') ?? null, col: a.getAttribute('aria-colindex') };
    });
  const bar = await active();
  assert.equal(bar.role, 'button');
  assert.equal(bar.id, t.id);
  // The click on the row selected its task.
  assert.equal(bar.label, `${name}, start ${formatMinute(s.start)}, end ${formatMinute(s.end)}, duration ${t.duration / 480}d, baseline ${formatMinute(t.baseStart)} to ${formatMinute(t.baseEnd)}, selected`);
  for (const p of t.preds) assert.ok(bar.desc.includes(byId.get(p.source).name), `description names ${p.source}: ${bar.desc}`);
  const succ = tasks.filter((x) => x.preds?.some((p) => p.source === t.id));
  assert.ok(succ.length > 0 && succ.every((x) => bar.desc.includes(`Followed by`) && bar.desc.includes(x.name)), bar.desc);
  await tab.keyboard.press('ArrowDown');
  assert.equal((await active()).id, tasks[tasks.indexOf(t) + 1].id, 'ArrowDown moves to the next row bar');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowLeft');
  const back = await active();
  assert.equal(back.role, 'gridcell');
  assert.equal(back.col, '4');
  const rowName = await tab.evaluate(() => document.activeElement.closest('[role=row]').querySelector('.fs-grid-toggle').nextSibling.textContent);
  assert.equal(rowName, name);
  await tab.close();
});

/** Each summary's progress in percent: its leaf tasks' progress weighted by their work, milestones left out, a missing value as 0. */
const summaryShares = (records) => {
  const byKey = new Map(records.map((t) => [t.id, t]));
  const sums = new Map();
  for (const t of records) {
    if (t.kind !== 'task') continue;
    for (let p = t.parent; p !== undefined; p = byKey.get(p).parent) {
      const s = sums.get(p) ?? [0, 0];
      sums.set(p, [s[0] + t.duration, s[1] + t.duration * Math.min(Math.max(t.progress ?? 0, 0), 1)]);
    }
  }
  return new Map([...sums].map(([id, [work, done]]) => [id, (done / work) * 100]));
};

test('summary bars fill to the work-weighted progress of their leaves, read only; a leaf edit refills them', { skip }, async () => {
  const tab = await open();
  const fills = () =>
    tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fs-gantt-bar[data-kind=summary]')].map((b) => [b.dataset.id, parseFloat(b.querySelector('.fs-gantt-progress')?.style.width ?? 'NaN')])));
  const want = summaryShares(tasks);
  const shown = await fills();
  assert.ok(Object.keys(shown).length >= 3, `summaries in view: ${Object.keys(shown)}`);
  for (const [id, w] of Object.entries(shown)) assert.ok(near(w, want.get(id)), `summary ${id} fill ${w}% vs ${want.get(id)}%`);
  // No progress grip and no keyboard progress mode on a summary.
  await tab.locator('.fs-gantt-bar[data-id="p0.0"]').hover();
  assert.equal(await tab.locator('.fs-gantt-grip:not([hidden])').count(), 0, 'no grip over a summary');
  await tab.evaluate(() => window.gantt.focusBar('p0.0'));
  await tab.keyboard.press('p');
  assert.doesNotMatch(await tab.locator('.fs-gantt-live').textContent(), /progress/);
  assert.equal(await tab.evaluate(() => window.store.get('p0.0').progress), undefined, 'nothing written to the summary');
  await tab.evaluate(() => window.store.transact((d) => d.update('t2', { progress: 1 })));
  await frames(tab);
  const records = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
  const after = summaryShares(records);
  const refilled = await fills();
  assert.ok(after.get('p0.0') > want.get('p0.0'), 'the edit raised the phase');
  for (const id of ['p0', 'p0.0']) assert.ok(near(refilled[id], after.get(id)), `summary ${id} refilled ${refilled[id]}% vs ${after.get(id)}%`);
  await tab.close();
});

test('summary fills follow a leaf moved to another phase, and its undo', { skip }, async () => {
  const tab = await open();
  const fills = () => tab.evaluate(() => Object.fromEntries(['p0.0', 'p0.1'].map((id) => [id, parseFloat(document.querySelector(`.fs-gantt-bar[data-id="${id}"] .fs-gantt-progress`)?.style.width ?? 'NaN')])));
  const settle = async () => {
    await frames(tab);
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    await frames(tab);
  };
  const check = async (why) => {
    const want = summaryShares(await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id))));
    const got = await fills();
    for (const id of ['p0.0', 'p0.1']) assert.ok(near(got[id], want.get(id)), `${why}: ${id} fill ${got[id]}% vs ${want.get(id)}%`);
    return got;
  };
  await tab.evaluate(() => window.store.transact((d) => d.update('t2', { progress: 1 }), { origin: 'load' }));
  await settle();
  const before = await check('t2 done in Discovery');
  await tab.evaluate(() => window.store.transact((d) => d.update('t2', { parent: 'p0.1' })));
  await settle();
  const moved = await check('t2 moved to Plan');
  assert.ok(moved['p0.0'] < before['p0.0'] && moved['p0.1'] > before['p0.1'], 'the done leaf left Discovery for Plan');
  await tab.evaluate(() => window.store.undo());
  await settle();
  assert.deepEqual(await check('undo'), before);
  await tab.close();
});

test('in forced colors task and summary progress fills are CanvasText over the canvas, and the summary keeps its band', { skip }, async () => {
  const tab = await open();
  await tab.emulateMedia({ forcedColors: 'active' });
  await frames(tab);
  const look = await tab.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'CanvasText';
    const text = getComputedStyle(probe).color;
    probe.remove();
    return {
      text,
      fills: ['task', 'summary'].map((kind) => {
        const s = getComputedStyle(document.querySelector(`.fs-gantt-bar[data-kind=${kind}] > .fs-gantt-progress`));
        return [s.backgroundColor, s.opacity];
      }),
      canvas: getComputedStyle(document.querySelector('.fs-gantt-bar[data-kind=task]')).backgroundColor,
      band: getComputedStyle(document.querySelector('.fs-gantt-bar[data-kind=summary]')).backgroundImage,
    };
  });
  assert.notEqual(look.text, look.canvas);
  assert.deepEqual(look.fills, [[look.text, '0.45'], [look.text, '0.45']], 'both fills');
  assert.match(look.band, /linear-gradient/, 'the summary band is drawn');
  await tab.close();
});

test('a store edit moves the bar and its links, and autoSchedule moves the successors', { skip }, async () => {
  const tab = await open();
  const id = 't2';
  const result = await tab.evaluate((id) => {
    const r = window.store.get(id);
    const before = { left: parseFloat(document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).style.left) };
    window.store.transact((d) => d.update(id, { start: r.start + 1440 }));
    return before;
  }, id);
  await frames(tab);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const d = await drawn(tab);
  const dates = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, [window.store.get(id).start, window.store.get(id).end]])));
  const moved = d.bars.find((b) => b.id === id);
  assert.ok(near(moved.left - result.left, 1440 * PX_PER_MINUTE), 'bar moved one day');
  let shifted = 0;
  const rowOf = new Map(d.bars.map((b) => [b.id, Math.floor(b.top / ROW)]));
  const reach = new Map(d.bars.filter((b) => b.kind === 'milestone').map((b) => [b.id, b.width * Math.SQRT1_2]));
  for (const b of d.bars) {
    const [start, end] = dates[b.id];
    if (b.kind !== 'milestone') assert.ok(near(b.left, (start - d.origin) * PX_PER_MINUTE), `bar ${b.id} follows the store`);
    if (start !== oracle.tasks.get(b.id).start) shifted++;
    void end;
  }
  assert.ok(shifted > 1, `successors moved: ${shifted}`);
  const touching = d.paths.filter((p) => p.id.startsWith(`${id}:`) || byId.get(p.id.split(':')[0]).preds[Number(p.id.split(':')[1])].source === id);
  assert.ok(touching.length > 0);
  for (const p of touching) {
    const [target, i] = p.id.split(':');
    const pred = byId.get(target).preds[Number(i)];
    const end = (id) => {
      const r = reach.get(id) ?? 0;
      return { x: (dates[id][0] - d.origin) * PX_PER_MINUTE - r, width: (dates[id][1] - dates[id][0]) * PX_PER_MINUTE + 2 * r, rowTop: rowOf.get(id) * ROW, rowHeight: ROW };
    };
    const want = routeLink(pred.type ?? 'FS', end(String(pred.source)), end(target));
    const got = p.d.slice(1).split('L').flatMap((pt) => pt.split(',').map(Number)).map((v, k) => v + (k % 2 ? d.svg.top : d.svg.left));
    assert.ok(onRoute(got, want, near), `link ${p.id} follows the edit`);
  }
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  const undone = await drawn(tab);
  assert.ok(near(undone.bars.find((b) => b.id === id).left, result.left), 'undo puts the bar back');
  await tab.close();
});

test('an inactive task is dimmed, struck through and named inactive, leaves the critical path, and its own edit moves no other task', { skip }, async () => {
  const tab = await open();
  // Each edit goes to the page's store and to a Node store with the page's autoSchedule.
  const twin = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(twin, fields, { project: { start: PROJECT_START }, calendar, calendars });
  const edit = async (id, patch) => {
    await tab.evaluate(([id, patch]) => window.store.transact((d) => d.update(id, (r) => ({ ...r, ...patch }))), [id, patch]);
    twin.transact((d) => d.update(id, (r) => ({ ...r, ...patch })));
    await frames(tab);
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    await frames(tab);
  };
  // An MSO puts t3 on the critical path, as in the constraint test.
  const id = 't3';
  const bar = tab.locator(`.fs-gantt-bar[data-id="${id}"]`);
  await edit(id, { constraint: { type: 'MSO', date: oracle.tasks.get(id).start + 1440 } });
  assert.equal(await bar.getAttribute('data-critical'), '', `${id} is critical`);
  await edit(id, { active: false });
  assert.deepEqual([await bar.getAttribute('data-inactive'), await bar.getAttribute('data-critical')], ['', null]);
  assert.match(await bar.getAttribute('aria-label'), /, inactive(,|$)/);
  const look = await bar.evaluate((el) => ({ filter: getComputedStyle(el).filter, strike: getComputedStyle(el).backgroundImage }));
  assert.ok(look.filter.startsWith('opacity(0.') && look.strike.startsWith('repeating-linear-gradient'), `dimmed and hatched: ${JSON.stringify(look)}`);

  await edit('p0.1', { active: false });
  const under = tasks.filter((t) => t.parent === 'p0.1').map((t) => t.id);
  const marks = (await tab.evaluate((ids) => ids.map((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`)?.hasAttribute('data-inactive')), ['p0.1', ...under])).filter((m) => m !== undefined);
  assert.ok(marks.length > 2 && marks.every(Boolean), `the phase and every task under it drawn are inactive: ${marks}`);

  const others = () => tab.evaluate((id) => window.store.ids().filter((x) => x !== id).map((x) => window.store.get(x)), id);
  const before = await others();
  const { start, end } = twin.get(id);
  await edit(id, { start: start + 7 * 1440, end: end + 7 * 1440 });
  assert.deepEqual(await others(), before, 'its own edit moves no other task');
  assert.deepEqual(await tab.evaluate((id) => [window.store.get(id).start, window.store.get(id).end], id), [start + 7 * 1440, end + 7 * 1440], 'and commits as written');
  assert.deepEqual(await tab.evaluate(() => window.store.ids().map((x) => window.store.get(x))), twin.ids().map((x) => twin.get(x)), 'the store is what autoSchedule makes in Node');
  await tab.close();
});

test('an inactive bar, milestone and one-date mark are hatched off the link line, the grid strikes the name, and forced colors draw it in CanvasText', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() =>
    window.store.transact((d) => {
      for (const id of ['t3', 't5']) d.update(id, (r) => ({ ...r, active: false }));
      // t9 keeps its end alone: a one-date mark.
      d.update('t9', ({ start, duration, ...r }) => ({ ...r, active: false }));
    }),
  );
  await frames(tab);
  const look = () =>
    tab.evaluate(() =>
      Object.fromEntries(
        ['t3', 't5', 't9', 't4'].map((id) => {
          const b = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
          const s = getComputedStyle(b);
          return [id, { single: b.dataset.single, filter: s.filter, image: s.backgroundImage }];
        }),
      ),
    );
  const shown = await look();
  assert.equal(shown.t9.single, 'end', 't9 is a one-date mark');
  for (const id of ['t3', 't5', 't9']) assert.match(shown[id].image, /^repeating-linear-gradient\(-45deg/, `${id} hatched: ${shown[id].image}`);
  assert.match(shown.t9.image, /, linear-gradient\(to right/, 'the mark keeps its fade under the hatch');
  assert.equal(shown.t4.image, 'none', 'an active bar has no hatch');
  const names = await tab.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-toggle + span')].map((el) => [el.textContent, getComputedStyle(el).textDecorationLine])),
  );
  for (const t of ['t3', 't5', 't9']) assert.equal(names[byId.get(t).name], 'line-through', `${t} name struck`);
  assert.equal(names[byId.get('t4').name], 'none');
  // Forced colors: no dimming, the hatch in CanvasText at full strength.
  await tab.emulateMedia({ forcedColors: 'active' });
  await frames(tab);
  const forced = await look();
  for (const id of ['t3', 't5', 't9']) {
    assert.equal(forced[id].filter, 'none', `${id} not dimmed`);
    assert.match(forced[id].image, /^repeating-linear-gradient\(-45deg, rgb\(\d+, \d+, \d+\) 0px/, `${id} hatch: ${forced[id].image}`);
  }
  assert.doesNotMatch(forced.t9.image, /linear-gradient\(to right/, 'no colored fade in forced colors');
  await tab.close();
});

/** Opens the page with `t6` holding only its end and duration, and its start as `calendar` reads it back from the end. */
async function endAndDuration() {
  const tab = await open();
  const id = 't6';
  await tab.evaluate((id) => window.store.transact((d) => d.update(id, ({ start: _, ...rest }) => rest)), id);
  await frames(tab);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const r = await tab.evaluate((id) => window.store.get(id), id);
  assert.equal('start' in r, false);
  return { tab, id, r, start: calendar.add(r.end, -r.duration) };
}

test('a task with only an end and a duration is a bar that ends at its end and starts that duration of work before it', { skip }, async () => {
  const { tab, id, r, start } = await endAndDuration();
  assert.equal(start, byId.get(id).start, 'the scenario dates agree with the calendar');
  const d = await drawn(tab);
  const bar = d.bars.find((b) => b.id === id);
  assert.equal(await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('data-single'), null, 'a full bar, not an end marker');
  assert.ok(near(bar.left, (start - d.origin) * PX_PER_MINUTE), `starts at end minus duration: ${bar.left}`);
  assert.ok(near(bar.width, (r.end - start) * PX_PER_MINUTE), `ends at its end: ${bar.width}`);
  await tab.close();
});

test('dragging a bar with only an end and a duration writes only those fields, never the start it is drawn from', { skip }, async () => {
  const { tab, id, r, start } = await endAndDuration();
  const x = (m) => tab.evaluate((m) => {
    const pane = document.querySelector('.fs-gantt-right');
    return pane.getBoundingClientRect().left - pane.scrollLeft + window.gantt.xOf(m);
  }, m);
  const box = await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).boundingBox();
  const y = box.y + box.height / 2;
  const day = 1440 * PX_PER_MINUTE;
  const changed = async (from, dx) => {
    await tab.mouse.move(from, y);
    await tab.mouse.down();
    for (let k = 1; k <= 8; k++) await tab.mouse.move(from + (dx * k) / 8, y);
    await tab.mouse.up();
    await frames(tab);
    const after = await tab.evaluate((id) => window.store.get(id), id);
    const keys = Object.keys({ ...r, ...after }).filter((k) => JSON.stringify(r[k]) !== JSON.stringify(after[k])).sort();
    if (keys.length) await tab.evaluate(() => window.store.undo());
    await frames(tab);
    return { keys, after };
  };
  const [x0, x1] = [await x(start), await x(r.end)];
  const move = await changed((x0 + x1) / 2, day);
  assert.deepEqual(move.keys, ['end'], 'a move writes the end; the work between start and end stays');
  assert.ok(move.after.end > r.end);
  const resizeStart = await changed(x0 + 2, -day);
  assert.deepEqual(resizeStart.keys, ['duration'], 'a start resize writes the duration');
  assert.ok(resizeStart.after.duration > r.duration);
  const resizeEnd = await changed(x1 - 2, day);
  assert.deepEqual(resizeEnd.keys, ['duration', 'end'], 'an end resize writes the end and the duration');
  for (const after of [move.after, resizeStart.after, resizeEnd.after]) assert.equal('start' in after, false, 'no start written');
  await tab.close();
});

test('after a store edit no bar keeps critical marks of the old schedule while the new ones compute', { skip }, async () => {
  const tab = await open();
  const id = [...oracle.tasks].filter(([, t]) => t.critical).at(-1)[0];
  await tab.evaluate((id) => window.gantt.focusBar(id), id);
  await frames(tab);
  const before = await tab.evaluate(() => {
    window.marked = () => [...document.querySelectorAll('.fs-gantt-bar')].filter((b) => b.hasAttribute('data-critical') || b.getAttribute('aria-label').endsWith(', critical')).length + document.querySelectorAll('.fs-gantt-links path[data-critical]').length;
    return window.marked();
  });
  assert.ok(before > 0, 'critical marks on screen before the edit');
  const busy = await tab.evaluate(
    (id) =>
      new Promise((resolve) => {
        window.store.transact((d) => d.update(id, { start: window.store.get(id).start + 1440, end: window.store.get(id).end + 1440 }));
        // Runs right after the gantt's own frame callback, which repaints the edit.
        requestAnimationFrame(() => resolve({ busy: !!document.querySelector('.fs-gantt-right[aria-busy]'), marked: window.marked() }));
      }),
    id,
  );
  assert.deepEqual(busy, { busy: true, marked: 0 });
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const records = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
  const after = scheduleOf(records);
  assert.ok(after.ok);
  const d = await drawn(tab);
  assert.ok(d.bars.length > 10);
  for (const b of d.bars) {
    assert.equal(b.critical, after.tasks.get(b.id).critical, `critical ${b.id} after the edit`);
  }
  await tab.close();
});

test('axe finds no serious or critical violation, with a bar focused', { skip }, async () => {
  const tab = await open();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const audit = async (why) => {
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], why);
  };
  await audit('initial');
  await tab.evaluate(() => window.gantt.focusBar('t13'));
  await audit('bar focused');
  await tab.close();
});

test('4x CPU wheel scroll on both axes over the timeline has no long task and no slow page frame', { skip }, async (t) => {
  await timingGate(t, 'gantt 4x CPU scroll', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const tab = await open(context);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 900, 400);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      const down = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop);
      assert.ok(down >= 15_000, `scrolled ${down}`);
      let left = 0;
      for (let i = 0; i < 20; i++) {
        await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
        await tab.waitForTimeout(16);
        if (i === 9) left = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollLeft);
      }
      // The grid pane scrolls the same rows.
      await tab.mouse.move(200, 400);
      for (let i = 0; i < 30; i++) {
        await tab.mouse.wheel(0, -400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const [top, gridTop] = await tab.evaluate(() => [document.querySelector('.fs-gantt-right').scrollTop, document.querySelector('.fs-grid').scrollTop]);
      assert.ok(Math.abs(top - gridTop) < 1 && top <= down - 11_000, `grid wheel scrolled both panes: ${top}, ${gridTop}`);
      t.diagnostic(`gantt 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, ended ${top}px down, ${left}px across`);
      assert.ok(left >= 2000, `scrolled across ${left}`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      // Where the wheel stops no bar is on screen, so focusBar on a shown row brings one in, as the variant pages do.
      const focused = await tab.evaluate(() => {
        const ids = window.store.ids();
        for (const span of document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-toggle + span')) {
          const id = ids.find((i) => window.store.get(i).name === span.textContent);
          if (id !== undefined && window.gantt.focusBar(id)) return id;
        }
        return null;
      });
      assert.notEqual(focused, null, 'a shown row has a bar');
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const aligned = await assertAligned(tab, 'after the wheel scroll');
      assert.ok(aligned > 0, `${aligned} bars on screen`);
    } finally {
      await context.close();
    }
  });
});

test('in forced colors the today line, deadlines, baselines, and days off are seen against the page', { skip }, async () => {
  const tab = await open();
  await tab.emulateMedia({ forcedColors: 'active' });
  const look = await tab.evaluate(() => {
    const body = document.querySelector('.fs-gantt-body');
    // One of each, as the demo's first window need not hold all of them.
    const of = (name) => {
      const mark = body.appendChild(Object.assign(document.createElement('div'), { className: name }));
      const { backgroundColor, backgroundImage } = getComputedStyle(mark);
      mark.remove();
      return [backgroundColor, backgroundImage];
    };
    return { page: getComputedStyle(document.querySelector('.fs-gantt')).backgroundColor, marks: ['fs-gantt-today', 'fs-gantt-deadline', 'fs-gantt-baseline'].map((n) => of(n)[0]), shade: of('fs-gantt-shade')[1] };
  });
  for (const color of look.marks) assert.notEqual(color, look.page);
  assert.match(look.shade, /^repeating-linear-gradient/);
  await tab.close();
});
