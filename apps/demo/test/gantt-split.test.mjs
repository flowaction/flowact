// Split tasks on gantt.html?split: each leaf task `t<i>` with `i % 10 === 3` works in two parts a working day apart
// (`partsOf`). The oracle is the scheduling engine run in Node over the same scenario. A split task is a group named
// after it, holding its whole bar (a line through the gap, the one tab stop) and one named bar per segment at the
// engine's segment times; its grid row shows its stored span and duration. `recalculate()` writes a misplaced split
// task's segment list and only the time fields that hold a value, in one undo. Critical, slack and late belong to the
// whole bar, and the load panel counts each segment. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DEFAULT_MESSAGES, formatWorkDuration, formatMinute } from '../../../packages/gantt/src/index.ts';
import { resourceLoad } from '../../../packages/scheduling/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { assign, calendar, makeResources, makeTasks, scheduleOf } from '../src/gantt-scenario.ts';

const skip = browserSkip();

const tasks = makeTasks(10_000, true);
const byId = new Map(tasks.map((t) => [t.id, t]));
const oracle = scheduleOf(tasks, true);
assert.ok(oracle.ok);
const split = tasks.filter((t) => oracle.tasks.get(t.id).segments);
assert.ok(split.length > 500, `${split.length} split tasks`);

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

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html?split${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Every split task group on screen: its parts' names and boxes in timeline content px, and the x of the engine's times. */
const groups = (tab, want) =>
  tab.evaluate((want) => {
    const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left - body.left, right: r.right - body.left, top: r.top - body.top, bottom: r.bottom - body.top };
    };
    return [...document.querySelectorAll('.fs-gantt-group')].map((g) => {
      const [bar, ...segments] = g.children;
      const at = want[g.dataset.id];
      return {
        id: g.dataset.id,
        role: g.getAttribute('role'),
        label: g.getAttribute('aria-label'),
        bar: { id: bar.dataset.id, role: bar.getAttribute('role'), split: bar.hasAttribute('data-split'), label: bar.getAttribute('aria-label'), tabIndex: bar.tabIndex, ...box(bar) },
        segments: segments.map((s) => ({ role: s.getAttribute('role'), label: s.getAttribute('aria-label'), tabIndex: s.tabIndex, fill: s.firstElementChild?.style.width ?? null, ...box(s) })),
        x: at && { start: window.gantt.xOf(at.start), end: window.gantt.xOf(at.end), segments: at.segments.map((s) => [window.gantt.xOf(s.start), window.gantt.xOf(s.end)]) },
      };
    });
  }, want);

/** Each drawn link path's first and last x in timeline content px. */
const paths = (tab) =>
  tab.evaluate(() => {
    const left = parseFloat(document.querySelector('.fs-gantt-links svg').style.left);
    return [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => {
      const xs = p.getAttribute('d').slice(1).split('L').map((pt) => Number(pt.split(',')[0]) + left);
      return { id: p.dataset.id, first: xs[0], last: xs.at(-1) };
    });
  });

/** The grid row naming `name`: its cell texts in column order. */
const rowCells = (tab, name) =>
  tab.evaluate((name) => {
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].find((r) => r.querySelector('.fs-grid-toggle')?.nextSibling?.textContent === name);
    return row && [...row.querySelectorAll('[role=gridcell]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((c) => c.textContent);
  }, name);

const date = (t) => new Date(t * 60_000).toISOString().slice(0, 10);
const close = (a, b, why) => assert.ok(Math.abs(a - b) <= 1, `${why}: ${a} vs ${b}`);

test('a split task is a group of its whole bar across its span and one named bar per segment at the engine segments', { skip }, async () => {
  const tab = await open();
  const want = Object.fromEntries(split.map((t) => {
    const s = oracle.tasks.get(t.id);
    return [t.id, { start: s.start, end: s.end, segments: s.segments }];
  }));
  let checked = 0;
  let links = 0;
  for (const id of [split[0].id, split[1].id, split[300].id, split.at(-1).id]) {
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    await frames(tab);
    const focus = await tab.evaluate(() => ({ id: document.activeElement.dataset.id, split: document.activeElement.hasAttribute('data-split'), stops: document.querySelectorAll('.fs-gantt-layer [tabindex="0"]').length }));
    assert.deepEqual(focus, { id, split: true, stops: 1 }, 'the whole bar takes focus and is the one tab stop');
    const drawn = await groups(tab, want);
    assert.ok(drawn.some((g) => g.id === id), `${id} drawn`);
    for (const g of drawn) {
      const t = byId.get(g.id);
      const s = oracle.tasks.get(g.id);
      assert.ok(s.segments, `${g.id} is split in the oracle`);
      const work = s.segments.map((p) => calendar.workBetween(p.start, p.end));
      const total = work.reduce((a, b) => a + b, 0);
      assert.deepEqual([g.role, g.label, g.bar.id, g.bar.role, g.bar.split], ['group', t.name, g.id, 'button', true]);
      assert.ok(g.bar.label.startsWith(`${t.name}, start ${formatMinute(s.start)}, end ${formatMinute(s.end)}, duration ${formatWorkDuration(total)}, 2 segments`), g.bar.label);
      close(g.bar.left, g.x.start, `${g.id} whole bar start`);
      close(g.bar.right, g.x.end, `${g.id} whole bar end`);
      assert.equal(g.segments.length, s.segments.length, `${g.id} segment count`);
      let done = t.progress * total;
      g.segments.forEach((seg, k) => {
        const p = s.segments[k];
        assert.equal(seg.role, 'button');
        assert.equal(seg.tabIndex, -1);
        assert.equal(seg.label, `Segment ${k + 1} of 2, start ${formatMinute(p.start)}, end ${formatMinute(p.end)}, duration ${formatWorkDuration(work[k])}`);
        close(seg.left, g.x.segments[k][0], `${g.id} segment ${k + 1} start`);
        close(seg.right, g.x.segments[k][1], `${g.id} segment ${k + 1} end`);
        assert.deepEqual([seg.top, seg.bottom], [g.bar.top, g.bar.bottom], `${g.id} segment ${k + 1} in the bar's band`);
        assert.ok(Math.abs(parseFloat(seg.fill) - Math.min(Math.max(done / work[k], 0), 1) * 100) < 0.01, `${g.id} segment ${k + 1} fill ${seg.fill}`);
        done -= work[k];
      });
      assert.ok(g.segments[1].left - g.segments[0].right > 5, `${g.id}: a gap shows between the segments`);
      checked++;
    }
    const ends = Object.fromEntries(drawn.map((g) => [g.id, g.x]));
    for (const p of await paths(tab)) {
      const [target, i] = p.id.split(':');
      const pred = byId.get(target).preds[Number(i)];
      const type = pred.type ?? 'FS';
      const from = ends[pred.source];
      const to = ends[target];
      if (from) close(p.first, type === 'FS' || type === 'FF' ? from.end : from.start, `link ${p.id} leaves the split task ${pred.source} at its span`);
      if (to) close(p.last, type === 'FF' || type === 'SF' ? to.end : to.start, `link ${p.id} reaches the split task ${target} at its span`);
      if (from || to) links++;
    }
    const t = byId.get(id);
    assert.deepEqual((await rowCells(tab, t.name)).slice(1, 4), [date(t.start), date(t.end), String(t.duration / 480)], `${id}: the grid shows the stored span and segment work`);
  }
  assert.ok(checked >= 8 && links >= 4, `${checked} groups and ${links} links checked`);
  const plain = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar:not([data-split])')].every((b) => b.parentElement.classList.contains('fs-gantt-layer')));
  assert.ok(plain, 'a task that is not split keeps its bar outside any group');
  await tab.close();
});

test('axe finds no serious or critical violation with split tasks drawn and one focused', { skip }, async () => {
  const tab = await open();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const audit = async (why) => {
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], why);
  };
  assert.ok(await tab.locator('.fs-gantt-group').count() > 0, 'split tasks on screen');
  await audit('initial');
  await tab.evaluate((id) => window.gantt.focusBar(id), split[1].id);
  await frames(tab);
  await audit('split task focused');
  await tab.keyboard.press(']');
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-gantt-segment');
  await audit('segment focused');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  await audit('segment in move mode');
  await tab.keyboard.press('Escape');
  await tab.close();
});

test('recalculate moves a split task placed before its predecessor back, writing its segments and only its valued fields, in one undo', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, 'a store at its schedule needs no change');
  const id = 't13';
  const s = oracle.tasks.get(id);
  assert.ok(s.segments && byId.get(id).preds.some((p) => (p.type ?? 'FS') === 'FS'), `${id} is a split task with a finish-to-start predecessor`);
  // A week earlier, before its predecessor ends, and without its end field.
  const moved = await tab.evaluate((id) => {
    const week = 7 * 1440;
    window.store.transact((d) => d.update(id, ({ end, ...r }) => ({ ...r, start: r.start - week, segments: r.segments.map((p) => ({ start: p.start - week, end: p.end - week })) })), { origin: 'load' });
    window.before = new Map(window.store.ids().map((i) => [i, window.store.get(i)]));
    return window.store.get(id);
  }, id);
  assert.equal(moved.end, undefined);
  const v0 = await tab.evaluate(() => window.store.version);
  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 1);
  const diff = await tab.evaluate(() =>
    window.store.ids().filter((i) => window.store.get(i) !== window.before.get(i)).map((i) => {
      const a = window.before.get(i);
      const b = window.store.get(i);
      return { id: i, keys: [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort(), after: b };
    }),
  );
  assert.deepEqual(diff.map((d) => [d.id, d.keys]), [[id, ['segments', 'start']]], 'only the split task, its segments and its start: no end field is made, the duration holds');
  assert.deepEqual([diff[0].after.segments, diff[0].after.start], [s.segments, s.start], 'back at the engine segments');
  assert.equal(await tab.evaluate(() => window.store.version), v0 + 1, 'one transaction');
  const box = await tab.evaluate((id) => {
    const g = document.querySelector(`.fs-gantt-group[data-id="${id}"]`);
    return g && [...g.children].slice(1).map((e) => parseFloat(e.style.left));
  }, id);
  const xs = await tab.evaluate((xs) => xs.map((p) => window.gantt.xOf(p.start)), s.segments);
  box?.forEach((x, k) => close(x, xs[k], `segment ${k + 1} bar follows`));
  await tab.locator('.fs-gantt-right').focus();
  await tab.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  assert.deepEqual(await tab.evaluate((id) => window.store.get(id), id), moved, 'one undo puts the record back');
  await tab.close();
});

test('with slack shown, a split task has the engine critical flag on its whole bar, its slack from the last segment end and none in a gap, and late past its deadline', { skip }, async () => {
  const tab = await open('&slack');
  const late = split.find((t) => t.deadline !== undefined && oracle.tasks.get(t.id).end > t.deadline && oracle.tasks.get(t.id).freeSlack > 0);
  const critical = split.find((t) => oracle.tasks.get(t.id).critical);
  assert.ok(late && critical, 'the scenario has a late split task with slack and a critical one');
  const seen = { critical: 0, plain: 0, slack: 0, none: 0, late: 0 };
  for (const id of [late.id, critical.id]) {
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    await frames(tab);
    const drawn = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-gantt-group')].map((g) => {
        const [bar, ...parts] = g.children;
        const slack = document.querySelector(`.fs-gantt-slack[data-id="${g.dataset.id}"]`);
        const s = window.store.get(g.dataset.id);
        return {
          id: g.dataset.id,
          critical: bar.hasAttribute('data-critical'),
          late: bar.hasAttribute('data-late'),
          label: bar.getAttribute('aria-label'),
          slack: slack && [parseFloat(slack.style.left), parseFloat(slack.style.left) + parseFloat(slack.style.width)],
          gap: [parseFloat(parts[0].style.left) + parseFloat(parts[0].style.width), parseFloat(parts.at(-1).style.left)],
          end: window.gantt.xOf(s.end),
        };
      }),
    );
    assert.ok(drawn.some((g) => g.id === id), `${id} drawn`);
    for (const g of drawn) {
      const s = oracle.tasks.get(g.id);
      const t = byId.get(g.id);
      assert.equal(g.critical, s.critical, `${g.id}: data-critical as the engine says`);
      const isLate = t.deadline !== undefined && s.end > t.deadline;
      assert.equal(g.late, isLate, `${g.id}: data-late`);
      assert.equal(g.label.endsWith(', late'), isLate, `${g.id}: ${g.label}`);
      if (s.freeSlack <= 0) {
        assert.equal(g.slack, null, `${g.id}: no slack mark, its gap is not slack`);
        seen.none++;
      } else {
        const want = await tab.evaluate(([a, b]) => [window.gantt.xOf(a), window.gantt.xOf(b)], [s.end, calendar.add(s.end, s.freeSlack)]);
        close(g.slack[0], want[0], `${g.id}: slack starts at the last segment end`);
        close(g.slack[1], want[1], `${g.id}: slack is the engine free slack in work time`);
        close(g.slack[0], g.end, `${g.id}: slack starts at the drawn end`);
        assert.ok(g.slack[0] > g.gap[1], `${g.id}: no slack inside the gap`);
        seen.slack++;
      }
      seen[s.critical ? 'critical' : 'plain']++;
      if (isLate) seen.late++;
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 0), `checked ${JSON.stringify(seen)}`);
  await tab.close();
});

test('a split task loaded with fields that disagree with its segments shows the stored fields in the grid; the load panel counts each segment and not the gap', { skip }, async () => {
  const tab = await open('&resources=50&preview=sync');
  const assigned = assign(tasks, 50);
  const t = assigned.find((r) => r.assigned && oracle.tasks.get(r.id).segments);
  const [S1, S2] = oracle.tasks.get(t.id).segments;
  const resource = t.assigned[0].resource;
  const stale = { start: S1.start - 2 * 1440, end: S2.end + 2 * 1440, duration: t.duration + 960 };
  await tab.evaluate(([id, stale]) => window.store.transact((d) => d.update(id, stale), { origin: 'load' }), [t.id, stale]);
  await tab.evaluate((id) => window.gantt.focusBar(id), t.id);
  await frames(tab);
  assert.deepEqual((await rowCells(tab, t.name)).slice(1, 4), [date(stale.start), date(stale.end), String(stale.duration / 480)], 'the grid shows the stored fields');
  const drawn = await tab.evaluate((id) => [...document.querySelectorAll(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`)].map((e) => parseFloat(e.style.left)), t.id);
  const xs = await tab.evaluate((xs) => xs.map((p) => window.gantt.xOf(p.start)), [S1, S2]);
  drawn.forEach((x, k) => close(x, xs[k], `segment ${k + 1} bar stays at its segment`));

  const cells = await tab.evaluate((r) => [...document.querySelectorAll(`.fs-gantt-bucket[data-resource="${r}"]`)].map((b) => ({ start: Number(b.dataset.start), label: b.getAttribute('aria-label') })), resource);
  const names = new Map(makeResources(50).map((r) => [r.id, r.name]));
  const records = await tab.evaluate((r) => window.store.ids().map((id) => window.store.get(id)).filter((x) => x.kind === 'task' && x.assigned?.some((a) => a.resource === r)), resource);
  const say = (items, start) => {
    const [{ load, available }] = resourceLoad(items, [{ start, end: start + 1440 }], calendar, 1);
    return DEFAULT_MESSAGES.load({ resource: names.get(resource), start, end: start + 1440, load, available, over: load > available });
  };
  // `whole` counts the split task as one item across its span, as if its gap had load.
  const itemsOf = (whole) =>
    records.flatMap((r) => (r.id === t.id ? (whole ? [{ start: S1.start, end: S2.end }] : [S1, S2]) : (r.segments ?? [r]))).map((p) => ({ units: 1, start: p.start, end: p.end, calendar }));
  const inSpan = cells.filter((c) => c.start + 1440 > S1.start && c.start < S2.end);
  assert.ok(inSpan.length >= 3, `${inSpan.length} buckets of ${resource} across ${t.id}`);
  for (const c of cells) assert.equal(c.label, say(itemsOf(false), c.start), `bucket at ${date(c.start)}: one load item per segment`);
  const gap = inSpan.filter((c) => say(itemsOf(true), c.start) !== c.label);
  assert.ok(gap.length > 0 && gap.every((c) => c.start + 1440 > S1.end && c.start < S2.start), 'the gap days are where a whole-span item would differ: the gap has no load');
  await tab.close();
});
