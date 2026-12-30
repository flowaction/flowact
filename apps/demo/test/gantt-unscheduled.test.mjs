// Gantt unscheduled tasks on test/gantt-fixture `?case=unscheduled`: a task with no dates sits in the grid
// with empty date cells and no bar, and links through it are left out of scheduling. Its grid row dropped on the
// timeline gives it a start, and a length only when it has none.
// With `&time` its start cell takes a typed start and the same length. The oracle is the same
// scenario module in Node under its own autoSchedule, with the same write applied. Real mouse and keyboard input.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { at, scenario } from './gantt-fixture/scenario.js';
import { sectionKeys, sections } from './native-sections.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-fixture', { config: true });
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?case=unscheduled${search}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.errors = errors;
  return tab;
}

const all = (store) => store.ids().map((id) => store.get(id));
/** The scenario's store in Node with `write` applied as one user transaction, under its own autoSchedule. */
function oracle(write) {
  const { store } = scenario('unscheduled');
  if (write) store.transact(write);
  return all(store);
}
/** The finish clause a save that moves the project finish appends; here the latest end is always a stored `end`. */
const finishMoved = (before, after) => {
  const finish = (rs) => new Date(Math.max(...rs.filter((r) => r.end !== undefined).map((r) => r.end)) * 60_000).toISOString().slice(0, 16).replace('T', ' ');
  return `, project finish from ${finish(before)} to ${finish(after)}`;
};
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = async (tab) => (await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', '');
/** The middle of the named task's first grid cell. */
async function rowPoint(tab, name) {
  const b = await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${name}")) [aria-colindex="1"]`).boundingBox();
  assert.ok(b, `row ${name} on screen`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** The client x of minute `m` on the timeline. */
const timelineX = (tab, m) =>
  tab.evaluate((m) => {
    const pane = document.querySelector('.fs-gantt-right');
    return pane.getBoundingClientRect().left - pane.scrollLeft + window.gantt.xOf(m);
  }, m);
/** Presses on the row named `name` and moves to minute `m` on the timeline, in its own row; releases unless `hold`. */
async function dropRow(tab, name, m, { hold = false } = {}) {
  const from = await rowPoint(tab, name);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 20, from.y, { steps: 2 });
  await tab.mouse.move(await timelineX(tab, m), from.y, { steps: 10 });
  if (!hold) await tab.mouse.up();
}
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
/** Each grid row's cell texts, in row order. */
const gridRows = (tab) =>
  tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => [...r.querySelectorAll('[aria-colindex]')].map((c) => c.textContent.trim())));

test('an undated task sits in the grid with empty dates and its duration, with no bar and no link line; its successor names the link not scheduled', { skip }, async () => {
  const tab = await open();
  const { store } = scenario('unscheduled');
  assert.deepEqual(await records(tab), all(store), 'the page holds the scenario');
  assert.deepEqual(
    ['U', 'N', 'M'].map((id) => [store.get(id).start, store.get(id).end]),
    [
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined],
    ],
    'no pass dates an undated task',
  );
  assert.equal(store.get('B').start, at(2), 'B is not bound to A through U');
  assert.deepEqual(
    await gridRows(tab),
    [
      ['Task A', '2026-11-02', '2026-11-03', '2'],
      ['Task U', '', '', '3'],
      ['Task B', '2026-11-02', '2026-11-02', '1'],
      ['Task N', '', '', ''],
      ['Milestone M', '', '', ''],
    ],
    'every task has a grid row; an undated one shows empty dates and its duration',
  );
  const drawn = await tab.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('.fs-gantt-bar')].map((b) => [b.dataset.id, document.getElementById(b.getAttribute('aria-describedby')).textContent])),
  );
  assert.deepEqual(Object.keys(drawn).sort(), ['A', 'B'], 'only dated tasks have bars');
  assert.deepEqual(await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id)), [], 'no link line touches an undated task');
  assert.equal(drawn.B, 'Depends on Task U (finish to start, not scheduled).');
  assert.equal(drawn.A, 'Followed by Task U (finish to start, not scheduled).');
  await tab.evaluate(() => window.store.transact((d) => d.update('B', (r) => ({ ...r, preds: [...r.preds, { source: 'X' }] }))));
  await frames(tab);
  assert.equal(
    await tab.evaluate(() => document.getElementById(document.querySelector('.fs-gantt-bar[data-id="B"]').getAttribute('aria-describedby')).textContent),
    drawn.B,
    'a link from a task not in the store is not described, so it never reads not scheduled',
  );
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an undated row dropped on the timeline gets the snapped start only; its successor follows in the same undo step', { skip }, async () => {
  const tab = await open();
  const before = await records(tab);
  await dropRow(tab, 'Task U', at(9, 10), { hold: true });
  await frames(tab);
  const ghost = await tab.evaluate(() => {
    const g = document.querySelector('.fs-gantt-ghost[data-id="U"]');
    return g && { left: parseFloat(g.style.left), right: parseFloat(g.style.left) + parseFloat(g.style.width) };
  });
  const [x0, x1] = [await tab.evaluate((m) => window.gantt.xOf(m), at(9)), await tab.evaluate((m) => window.gantt.xOf(m), at(11, 17))];
  assert.ok(ghost && Math.abs(ghost.left - x0) < 0.01 && Math.abs(ghost.right - x1) < 0.01, `ghost ${JSON.stringify(ghost)} spans Monday 08:00 to Wednesday 17:00 (${x0}..${x1})`);
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 0, 'no row drop marker over the timeline');
  await tab.mouse.up();
  const want = oracle((d) => d.update('U', { start: at(9) }));
  assert.deepEqual(await records(tab), want, 'the same store as writing the start in Node');
  assert.deepEqual(want.find((r) => r.id === 'U'), { ...before.find((r) => r.id === 'U'), start: at(9) }, 'U gets its start and nothing else');
  assert.equal(want.find((r) => r.id === 'B').start, at(12), 'B follows U');
  assert.equal(await live(tab), `Saved Task U, start 2026-11-09 08:00, end 2026-11-11 17:00, 1 other task moved${finishMoved(before, want)}`);
  assert.equal(await tab.locator('.fs-gantt-bar[data-id="U"]').count(), 1, 'U has a bar');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before, 'one undo reverts the start and the move');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/**
 * Waits for the ghost of `id` at x `x`. Previews run at most one per PREVIEW_GAP_MS, so the first ghost can be from a
 * point the pointer passed on its way. A timeout names where the ghost stayed.
 */
async function ghostAt(tab, id, x) {
  const sel = `.fs-gantt-ghost[data-id="${id}"]`;
  await tab.waitForFunction(([sel, x]) => Math.abs(parseFloat(document.querySelector(sel)?.style.left) - x) < 0.01, [sel, x], { timeout: 10_000 }).catch(async (e) => {
    throw new Error(`the ${id} ghost stays at ${await tab.evaluate((sel) => document.querySelector(sel)?.style.left, sel)}, not ${x}px: ${e.message}`);
  });
}

test('while an undated row is held over the timeline, the successor it would move has a ghost where the drop puts it and a count badge', { skip }, async () => {
  const tab = await open();
  await dropRow(tab, 'Task U', at(9, 10), { hold: true });
  await ghostAt(tab, 'B', await tab.evaluate((m) => window.gantt.xOf(m), oracle((d) => d.update('U', { start: at(9) })).find((r) => r.id === 'B').start));
  await frames(tab);
  const box = (sel) =>
    tab.evaluate((sel) => {
      const el = document.querySelector(sel);
      return el && [parseFloat(el.style.left), parseFloat(el.style.width)];
    }, sel);
  const ghost = await box('.fs-gantt-ghost[data-id="B"]');
  const badge = await tab.evaluate(() => {
    const b = document.querySelector('.fs-gantt-badge');
    return { hidden: b.hidden, text: b.textContent, refused: b.hasAttribute('data-refused'), left: parseFloat(b.style.left) };
  });
  assert.deepEqual([badge.hidden, badge.text, badge.refused], [false, '1 task moves', false], 'the badge counts the successor');
  const end = await tab.evaluate((m) => window.gantt.xOf(m), at(11, 17));
  assert.ok(Math.abs(badge.left - (end + 6)) < 0.01, `the badge at ${badge.left} sits past the dropped row ghost ending at ${end}`);
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 2, 'the dropped row ghost and the successor ghost');
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await records(tab), oracle((d) => d.update('U', { start: at(9) })), 'the drop writes what it wrote before');
  assert.deepEqual(await box('.fs-gantt-bar[data-id="B"]'), ghost, 'B lands where its ghost was');
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 0, 'no ghost after the drop');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-badge').hidden), true, 'no badge after the drop');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an undated row held before its link bound has its ghost where the engine puts it, and its bar lands there', { skip }, async () => {
  const tab = await open();
  await dropRow(tab, 'Task U', at(2, 10), { hold: true });
  const bound = await tab.evaluate((m) => window.gantt.xOf(m), at(4));
  await ghostAt(tab, 'U', bound);
  await tab.waitForSelector('.fs-gantt-ghost[data-id="B"]');
  await frames(tab);
  const left = (sel) => tab.evaluate((sel) => parseFloat(document.querySelector(sel).style.left), sel);
  assert.equal(await tab.locator('.fs-gantt-ghost[data-id="U"]').count(), 1, 'one ghost for the dropped row');
  const ghost = await left('.fs-gantt-ghost[data-id="U"]');
  assert.ok(Math.abs(ghost - bound) < 0.01, `the U ghost at ${ghost} sits at the link bound ${bound}, not at the snapped Monday`);
  const end = await tab.evaluate((m) => window.gantt.xOf(m), at(6, 17));
  const badge = await left('.fs-gantt-badge');
  assert.ok(Math.abs(badge - (end + 6)) < 0.01, `the badge at ${badge} sits past the engine ghost ending at ${end}`);
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await left('.fs-gantt-bar[data-id="U"]'), ghost, 'U lands where its ghost was');
  assert.deepEqual(await records(tab), oracle((d) => d.update('U', { start: at(2) })), 'the drop writes the snapped start');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an undated summary row dropped on the timeline is cancelled and writes nothing', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() =>
    window.store.transact((d) => {
      d.add({ id: 'S', name: 'Summary S', kind: 'summary' });
      d.add({ id: 'C', name: 'Task C', kind: 'task', parent: 'S' });
    }),
  );
  await frames(tab);
  const before = await records(tab);
  assert.deepEqual([before.at(-2).start, before.at(-2).end], [undefined, undefined], 'S has no dates');
  const version = await tab.evaluate(() => window.store.version);
  await dropRow(tab, 'Summary S', at(9, 10));
  await frames(tab);
  assert.equal(await live(tab), 'Cancelled, Summary S unchanged');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');
  assert.deepEqual(await records(tab), before);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const wrapper of ['']) {
  const via = wrapper ? `&wrapper=${wrapper}` : '';
  test(`${wrapper || 'vanilla'}: a task with no length gets defaultDuration as its duration, or as its end with no duration field; a milestone gets its start alone, Saturday snapping to Monday`, { skip }, async () => {
    const cases = [
      ['', { duration: 480 }],
      ['&defaultDuration=960', { duration: 960 }],
      ['&endonly', { end: at(10, 17) }],
    ];
    for (const [search, length] of wrapper ? cases.slice(1, 2) : cases) {
      const tab = await open(search + via);
      const before = await records(tab);
      await dropRow(tab, 'Task N', at(10, 10));
      await frames(tab);
      assert.deepEqual(await records(tab), oracle((d) => d.update('N', { start: at(10), ...length })), `${search}: N`);
      assert.deepEqual((await records(tab)).find((r) => r.id === 'N'), { ...before.find((r) => r.id === 'N'), start: at(10), ...length }, `${search}: N gets a start and one length field`);
      await dropRow(tab, 'Milestone M', at(7, 10));
      await frames(tab);
      assert.deepEqual((await records(tab)).find((r) => r.id === 'M'), { ...before.find((r) => r.id === 'M'), start: at(9) }, `${search}: M gets Monday 08:00 alone`);
      assert.deepEqual(tab.errors, [], search);
      await tab.close();
    }
  });
}

test('a summary whose only child loses its dates keeps its stored dates but loses its bar; its successor names the link not scheduled', { skip }, async () => {
  const tab = await open();
  const day = (m) => new Date(m * 60_000).toISOString().slice(0, 10);
  await tab.evaluate(() =>
    window.store.transact((d) => {
      d.add({ id: 'S', name: 'Summary S', kind: 'summary' });
      d.add({ id: 'C', name: 'Task C', kind: 'task', parent: 'S', start: window.store.get('A').start, duration: 480 });
      d.update('B', (r) => ({ ...r, preds: [...r.preds, { source: 'S' }] }));
    }),
  );
  await frames(tab);
  const dated = (await records(tab)).find((r) => r.id === 'S');
  assert.ok(dated.start !== undefined && dated.end !== undefined, 'scheduling gave S dates while C had them');
  assert.equal(await tab.locator('.fs-gantt-bar[data-id="S"]').count(), 1, 'S has a bar while C is dated');
  await tab.evaluate(() => window.store.transact((d) => d.update('C', ({ start, end, ...r }) => r)));
  await frames(tab);
  const after = await records(tab);
  assert.deepEqual(after.find((r) => r.id === 'S'), dated, 'no pass writes S once it is unscheduled');
  assert.deepEqual(
    (await gridRows(tab)).slice(-2),
    [
      ['Summary S', day(dated.start), day(dated.end), ''],
      ['Task C', '', '', '1'],
    ],
    'both keep their grid rows; S shows the dates it holds',
  );
  assert.deepEqual(await tab.$$eval('.fs-gantt-bar', (bs) => bs.map((b) => b.dataset.id).sort()), ['A', 'B'], 'no bar for S or C');
  assert.match(
    await tab.evaluate(() => document.getElementById(document.querySelector('.fs-gantt-bar[data-id="B"]').getAttribute('aria-describedby')).textContent),
    /Summary S \(finish to start, not scheduled\)/,
  );
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The scenario's store in Node with each of `writes` applied as its own user transaction. */
function oracleOf(...writes) {
  const { store } = scenario('unscheduled');
  for (const w of writes) store.transact(w);
  return all(store);
}
const version = (tab) => tab.evaluate(() => window.store.version);
const COL = { start: 2, end: 3, duration: 4 };
/** Opens the editor of a task's cell with F2, types `keys` (an array is pressed key by key), and commits with Enter. */
async function commit(tab, name, col, ...keys) {
  await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("${name}")) [aria-colindex="${COL[col]}"]`).click();
  await tab.keyboard.press('F2');
  for (const k of keys) {
    if (Array.isArray(k)) for (const p of k) await tab.keyboard.press(p);
    else await tab.keyboard.type(k);
  }
  await tab.keyboard.press('Enter');
  await frames(tab);
}
/** Month, day and year, then the time: the keys of a datetime-local editor with no value in en-US. */
const typed = (day, hour) => sectionKeys(sections(`11${String(day).padStart(2, '0')}2026`, `${String(hour).padStart(2, '0')}00A`), 'ArrowRight');
const single = (tab, id) => tab.evaluate((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`)?.dataset.single ?? (document.querySelector(`.fs-gantt-bar[data-id="${id}"]`) ? 'none' : null), id);

test('the start cell of an undated row takes a typed start: a task with a duration gets its bar and moves its successor, one without also gets defaultDuration', { skip }, async () => {
  const tab = await open('&time');
  const before = await records(tab);
  const v0 = await version(tab);
  await commit(tab, 'Task U', 'start', ...typed(9, 8));
  const u = oracleOf((d) => d.update('U', { start: at(9) }));
  assert.deepEqual(await records(tab), u, 'the same store as writing the start in Node');
  assert.deepEqual(u.find((r) => r.id === 'U'), { ...before.find((r) => r.id === 'U'), start: at(9) }, 'U gets its start and nothing else');
  assert.equal(u.find((r) => r.id === 'B').start, at(12), 'B follows U');
  assert.equal(await version(tab), v0 + 1, 'one transaction');
  assert.equal(await single(tab, 'U'), 'none', 'U has a full bar');
  await commit(tab, 'Task U', 'start');
  assert.equal(await version(tab), v0 + 1, 'a commit of the same value writes nothing');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before, 'one undo reverts the start and the move');

  // A task with no length takes the length a drop gives it in the same transaction.
  const v1 = await version(tab);
  await commit(tab, 'Task N', 'start', ...typed(10, 8));
  const n = oracleOf((d) => d.update('N', { start: at(10), duration: 480 }));
  assert.deepEqual(await records(tab), n, 'N gets its start and defaultDuration');
  assert.deepEqual(n.find((r) => r.id === 'N'), { ...before.find((r) => r.id === 'N'), start: at(10), duration: 480 });
  assert.equal(await version(tab), v1 + 1, 'one transaction');
  await frames(tab);
  assert.equal(await single(tab, 'N'), 'none', 'N has a full bar');
  await commit(tab, 'Task N', 'duration', ['End', 'Shift+Home', 'Backspace'], '2d');
  const both = oracleOf((d) => d.update('N', { start: at(10), duration: 480 }), (d) => d.update('N', { duration: 960 }));
  assert.deepEqual(await records(tab), both, 'then its duration alone');
  assert.deepEqual(both.find((r) => r.id === 'N'), { ...before.find((r) => r.id === 'N'), start: at(10), duration: 960 });
  await frames(tab);
  assert.equal(await single(tab, 'N'), 'none', 'N has a full bar');

  await commit(tab, 'Milestone M', 'start', ...typed(11, 8));
  assert.deepEqual((await records(tab)).find((r) => r.id === 'M'), { ...before.find((r) => r.id === 'M'), start: at(11) }, 'M gets its start alone');
  assert.equal(await tab.locator('.fs-gantt-bar[data-id="M"]').getAttribute('data-kind'), 'milestone');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), both, 'one undo takes the milestone start back');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the start cell of a task with no length writes the length a drop gives, defaultDuration or the end with no duration field, undone in one step', { skip }, async () => {
  for (const [search, length] of [
    ['&defaultDuration=960', { duration: 960 }],
    ['&endonly', { end: at(10, 17) }],
  ]) {
    const tab = await open(`&time${search}`);
    const before = await records(tab);
    const v0 = await version(tab);
    await commit(tab, 'Task N', 'start', ...typed(10, 8));
    assert.deepEqual(await records(tab), before.map((r) => (r.id === 'N' ? { ...r, start: at(10), ...length } : r)), `${search}: N gets its start and one length field`);
    assert.equal(await version(tab), v0 + 1, `${search}: one transaction`);
    assert.equal(await single(tab, 'N'), 'none', `${search}: N has a full bar`);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await records(tab), before, `${search}: one undo takes both back`);
    assert.deepEqual(tab.errors, [], search);
    await tab.close();
  }
});

test('a start pasted into an undated task takes the same length, but a start and end pasted together write those two alone', { skip }, async () => {
  const tab = await open('&time');
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const before = await records(tab);
  const paste = async (text) => {
    await tab.evaluate((t) => navigator.clipboard.writeText(t), text);
    await tab.locator(`.fs-grid-body [role=row]:has(span:text-is("Task N")) [aria-colindex="${COL.start}"]`).click();
    await tab.keyboard.press('ControlOrMeta+v');
    await frames(tab);
  };
  const n = async () => (await records(tab)).find((r) => r.id === 'N');
  await paste('2026-11-10T08:00');
  assert.deepEqual(await n(), { ...before.find((r) => r.id === 'N'), start: at(10), duration: 480 }, 'a start alone gets defaultDuration');
  await tab.evaluate(() => window.store.undo());
  await paste('2026-11-10T08:00\t2026-11-11T17:00');
  assert.deepEqual(await n(), { ...before.find((r) => r.id === 'N'), start: at(10), end: at(11, 17) }, 'the pasted end is its length');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an undated row dropped before its predecessor ends is pushed to the link bound, as the Node oracle', { skip }, async () => {
  const tab = await open();
  const before = await records(tab);
  await dropRow(tab, 'Task U', at(2, 10));
  const pushed = oracleOf((d) => d.update('U', { start: at(2) }));
  assert.deepEqual(await records(tab), pushed, 'the same store as writing the snapped start in Node');
  assert.equal(pushed.find((r) => r.id === 'U').start, at(4), 'U starts when A ends, the next working minute');
  assert.equal(await live(tab), `Saved Task U, start 2026-11-04 08:00, end 2026-11-06 17:00, 1 other task moved${finishMoved(before, pushed)}`);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before, 'one undo');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Escape during a row drag over the timeline or the grid cancels it: no ghost, no drop mark, nothing written', { skip }, async () => {
  const tab = await open();
  const v0 = await version(tab);
  const before = await records(tab);
  await dropRow(tab, 'Task U', at(9, 10), { hold: true });
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-ghost[data-id="U"]').count(), 1, 'a ghost while held over the timeline');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 0, 'the ghost is gone');
  assert.equal(await live(tab), 'Cancelled, Task U unchanged');
  await tab.mouse.up();
  assert.equal(await version(tab), v0, 'nothing written, also on release');

  const from = await rowPoint(tab, 'Task U');
  const to = await rowPoint(tab, 'Task N');
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(to.x, to.y, { steps: 10 });
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 2, 'drop marks in both panes while held over the grid');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 0, 'the drop marks are gone');
  assert.equal(await live(tab), 'Cancelled, Task U unchanged');
  await tab.mouse.up();
  assert.equal(await version(tab), v0, 'nothing written');
  assert.deepEqual(await records(tab), before);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation on the unscheduled page and during a row drag over the timeline', { skip }, async () => {
  const tab = await open();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const audit = async (why) => {
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], why);
  };
  await audit('first screen');
  await dropRow(tab, 'Task U', at(9, 10), { hold: true });
  await frames(tab);
  assert.equal(await tab.locator('.fs-gantt-ghost[data-id="U"]').count(), 1, 'held with a ghost');
  await audit('row drag held over the timeline');
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
