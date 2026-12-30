// Gantt rollup on gantt.html?rollup: a milestone is drawn on its phase row
// at the x of its own bar, stays there while the phase is collapsed and after it is expanded, is hidden from assistive
// tech, and is named in the summary bar's accessible name. Dragging the marker, with the phase open or collapsed, moves
// that milestone only, as dragging its own bar does; clicking it selects the milestone, as clicking its bar does. The
// same holds grouped, around loading rows, above the input row and over a what-if alternative; read-only, a marker
// selects and does not drag. At 10,000 tasks and 4x CPU a marker drag step paints at most once. axe finds no serious or
// critical violation. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const RH = 32;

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

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, query = '&scheduler=0', { context = browser, tasks = '&tasks=200' } = {}) {
  const tab = await context.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?rollup${query}${tasks}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** The first (or `last`) milestone, its phase, and their rows; the demo store is in tree order, so all expanded a row is a store index. */
const pick = (tab, last = false) =>
  tab.evaluate((last) => {
    const ids = [...window.store.ids()];
    const m = ids.map((id) => window.store.get(id))[last ? 'findLast' : 'find']((r) => r.kind === 'milestone');
    const phase = window.store.get(m.parent);
    return { id: m.id, start: m.start, phase: phase.id, phaseName: phase.name, row: ids.indexOf(m.id), phaseRow: ids.indexOf(phase.id) };
  }, last);

const markerOn = (tab, id, summary) =>
  tab.evaluate(([id, summary]) => {
    const el = document.querySelector(`.fs-gantt-rollup[data-id="${id}"][data-summary="${summary}"]`);
    return el && { left: parseFloat(el.style.left), top: parseFloat(el.style.top), hidden: el.getAttribute('aria-hidden'), kind: el.dataset.kind };
  }, [id, summary]);
const ownBar = (tab, id) =>
  tab.evaluate((id) => {
    const el = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    return el && { left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
  }, id);

async function toggle(tab, name) {
  const row = tab.locator('.fs-grid-body [role=row]:not([hidden])').filter({ has: tab.locator('.fs-grid-toggle + span', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}$`) }) });
  await row.locator('.fs-grid-toggle').click();
  await frames(tab);
}

for (const fw of FRAMEWORKS)
  test(`${fw}: a rollup milestone sits on its phase row at its own x, kept through collapse and expand`, { skip }, async () => {
    const tab = await open(fw);
    const m = await pick(tab);
    await tab.evaluate(([t, row]) => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
      r.scrollTop = row * 32;
    }, [m.start, m.phaseRow]);
    await frames(tab);

    const own = await ownBar(tab, m.id);
    const marker = await markerOn(tab, m.id, m.phase);
    assert.ok(own && marker, `milestone ${m.id} bar and marker on ${m.phase} drawn`);
    assert.equal(marker.left, own.left, 'the marker x is the own bar x');
    assert.equal(marker.top - own.top, (m.phaseRow - m.row) * RH, 'the marker is on the phase row');
    assert.equal(marker.kind, 'milestone');
    assert.equal(marker.hidden, 'true', 'markers are aria-hidden');
    const label = await tab.evaluate((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('aria-label'), m.phase);
    assert.match(label, /, includes /, 'the summary name lists its markers');
    assert.ok(label.includes(await tab.evaluate((id) => window.store.get(id).name, m.id)), `summary name names the milestone: ${label}`);

    await toggle(tab, m.phaseName);
    assert.equal(await ownBar(tab, m.id), null, 'collapsed: the own row is gone');
    assert.deepEqual(await markerOn(tab, m.id, m.phase), marker, 'collapsed: the marker stays where it was');
    await toggle(tab, m.phaseName);
    assert.deepEqual(await markerOn(tab, m.id, m.phase), marker, 'expanded again: the marker stays');
    assert.deepEqual(await ownBar(tab, m.id), own, 'expanded again: the own bar is back');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a milestone link is drawn on its own row only; collapsed, it is not drawn and not moved to the marker', { skip }, async () => {
  const tab = await open('vanilla');
  const m = await tab.evaluate(() => {
    const ids = [...window.store.ids()];
    const all = ids.map((id) => window.store.get(id));
    const links = all.flatMap((r) => (r.preds ?? []).map((p, i) => ({ id: `${r.id}:${i}`, source: p.source, target: r.id })));
    const r = all.find((r) => r.kind === 'milestone' && links.some((l) => l.source === r.id || l.target === r.id));
    const phase = window.store.get(r.parent);
    return { id: r.id, start: r.start, phase: phase.id, phaseName: phase.name, phaseRow: ids.indexOf(phase.id), links: links.filter((l) => l.source === r.id || l.target === r.id).map((l) => l.id) };
  });
  await tab.evaluate(([t, row]) => {
    const r = document.querySelector('.fs-gantt-right');
    r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
    r.scrollTop = row * 32;
  }, [m.start, m.phaseRow]);
  await frames(tab);
  const drawnLinks = () => tab.evaluate((ids) => [...document.querySelectorAll('.fs-gantt-links path[data-id]')].map((p) => p.dataset.id).filter((id) => ids.includes(id)), m.links);
  const open1 = await drawnLinks();
  assert.ok(open1.length > 0, `milestone ${m.id} links ${m.links} drawn while its row shows`);
  await toggle(tab, m.phaseName);
  assert.ok(await markerOn(tab, m.id, m.phase), 'collapsed: the marker is drawn');
  assert.deepEqual(await drawnLinks(), [], 'collapsed: no link of the milestone, on the marker or anywhere');
  await toggle(tab, m.phaseName);
  assert.deepEqual(await drawnLinks(), open1, 'expanded again: the links are back');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const records = (tab) => tab.evaluate(() => Object.fromEntries([...window.store.ids()].map((id) => [id, JSON.stringify(window.store.get(id))])));
/** The ids and fields that differ between two `records` snapshots. */
function diff(before, after) {
  const out = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[id] === after[id]) continue;
    const a = JSON.parse(before[id] ?? '{}');
    const b = JSON.parse(after[id] ?? '{}');
    out[id] = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
  }
  return out;
}
async function showRow(tab, m) {
  await tab.evaluate(([t, row]) => {
    const r = document.querySelector('.fs-gantt-right');
    r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
    r.scrollTop = row * 32;
  }, [m.start, m.phaseRow]);
  await frames(tab);
}
/** Drags the element `selector` by `dx` px in steps; returns its left mid-drag, before the release. */
async function drag(tab, selector, dx) {
  const box = await tab.locator(selector).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const hit = await tab.evaluate(([x, y, selector]) => document.elementFromPoint(x, y) === document.querySelector(selector), [x, y, selector]);
  assert.ok(hit, `the pointer over ${selector} reaches it first`);
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  for (let k = 1; k <= 8; k++) await tab.mouse.move(x + (dx * k) / 8, y);
  await frames(tab);
  const mid = await tab.evaluate((selector) => parseFloat(document.querySelector(selector)?.style.left), selector);
  await tab.mouse.up();
  await frames(tab);
  return mid;
}
const markerSel = (m) => `.fs-gantt-rollup[data-id="${m.id}"][data-summary="${m.phase}"]`;

for (const fw of FRAMEWORKS)
  test(`${fw}: dragging a rollup marker moves that milestone only, open or collapsed`, { skip }, async () => {
    const tab = await open(fw);
    const m = await pick(tab);
    await showRow(tab, m);
    const marker = await markerOn(tab, m.id, m.phase);
    let before = await records(tab);
    const mid = await drag(tab, markerSel(m), 120);
    assert.ok(mid > marker.left, `the held marker follows the pointer: ${mid} vs ${marker.left}`);
    let after = await records(tab);
    assert.deepEqual(Object.keys(diff(before, after)), [String(m.id)], 'open: only the milestone is written');
    assert.ok(diff(before, after)[m.id].every((k) => k === 'start' || k === 'end'), `open: only dates written: ${diff(before, after)[m.id]}`);
    const moved = await tab.evaluate((id) => window.store.get(id).start, m.id);
    assert.ok(moved > m.start, 'open: moved later');
    const own = await ownBar(tab, m.id);
    assert.equal((await markerOn(tab, m.id, m.phase)).left, own.left, 'open: the marker and the own bar are at the new x');

    await toggle(tab, m.phaseName);
    assert.equal(await ownBar(tab, m.id), null, 'collapsed: the own row is gone');
    before = after;
    const left = (await markerOn(tab, m.id, m.phase)).left;
    const mid2 = await drag(tab, markerSel(m), 120);
    assert.ok(mid2 > left, `collapsed: the held marker follows the pointer: ${mid2} vs ${left}`);
    after = await records(tab);
    assert.deepEqual(Object.keys(diff(before, after)), [String(m.id)], 'collapsed: only the milestone is written');
    assert.ok(diff(before, after)[m.id].every((k) => k === 'start' || k === 'end'), `collapsed: only dates written: ${diff(before, after)[m.id]}`);
    assert.ok((await tab.evaluate((id) => window.store.get(id).start, m.id)) > moved, 'collapsed: moved later again');
    assert.ok((await markerOn(tab, m.id, m.phase)).left > left, 'collapsed: the marker is redrawn at the new x');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

/** The selected tasks as the bars, the grid rows and the rollup markers show them. */
const chosen = (tab) =>
  tab.evaluate(() => {
    const idOf = new Map(window.store.ids().map((id) => [window.store.get(id).name, id]));
    const ids = (sel, read) => [...new Set([...document.querySelectorAll(sel)].map(read))].sort();
    return {
      bars: ids('.fs-gantt-bar[data-selected]', (b) => b.dataset.id),
      rows: ids('.fs-grid-body [role=row]:not([hidden])[aria-selected=true]', (r) => idOf.get(r.querySelector('.fs-grid-toggle + span').textContent)),
      markers: ids('.fs-gantt-rollup[data-selected]', (b) => b.dataset.id),
    };
  });
/** Clicks the middle of the element `selector`, which must be the element the pointer reaches there. */
async function clickOn(tab, selector, modifiers = []) {
  const box = await tab.locator(selector).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  assert.ok(await tab.evaluate(([x, y, selector]) => document.elementFromPoint(x, y) === document.querySelector(selector), [x, y, selector]), `the pointer over ${selector} reaches it first`);
  for (const k of modifiers) await tab.keyboard.down(k);
  await tab.mouse.click(x, y);
  for (const k of modifiers) await tab.keyboard.up(k);
  await frames(tab);
}

test('a marker click selects its task as a bar click does, open or collapsed, and writes nothing', { skip }, async () => {
  const tab = await open('vanilla');
  const m = await pick(tab);
  await showRow(tab, m);
  const before = await records(tab);
  const id = String(m.id);
  const phase = String(m.phase);
  await clickOn(tab, markerSel(m));
  assert.deepEqual(await chosen(tab), { bars: [id], rows: [id], markers: [id] }, 'a click selects the marker task');
  await clickOn(tab, `.fs-gantt-bar[data-id="${phase}"]`, ['ControlOrMeta']);
  assert.deepEqual((await chosen(tab)).bars, [id, phase].sort(), 'Ctrl/Cmd+click on the summary adds it');
  await clickOn(tab, markerSel(m));
  assert.deepEqual(await chosen(tab), { bars: [id], rows: [id], markers: [id] }, 'a click without a drag on a selected marker selects only its task');
  await clickOn(tab, markerSel(m), ['ControlOrMeta']);
  assert.deepEqual(await chosen(tab), { bars: [], rows: [], markers: [] }, 'Ctrl/Cmd+click on a selected marker removes its task');

  await toggle(tab, m.phaseName);
  await clickOn(tab, `.fs-gantt-bar[data-id="${phase}"]`);
  await clickOn(tab, markerSel(m));
  assert.deepEqual(await chosen(tab), { bars: [], rows: [], markers: [id] }, 'collapsed: the summary is no longer selected, the marker shows its task is');
  await toggle(tab, m.phaseName);
  assert.deepEqual(await chosen(tab), { bars: [id], rows: [id], markers: [id] }, 'expanded again: the task is the selection');
  assert.deepEqual(diff(before, await records(tab)), {}, 'clicks write nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a marker drag inside a multi-task selection moves only the marker task, not the rest of the selection', { skip }, async () => {
  const tab = await open('vanilla');
  const m = await pick(tab);
  await showRow(tab, m);
  // Another task bar on screen, outside the milestone's phase, that the pointer reaches.
  const other = await tab.evaluate(([mid, phase]) => {
    const view = document.querySelector('.fs-gantt-right').getBoundingClientRect();
    for (const b of document.querySelectorAll('.fs-gantt-bar[data-kind=task]')) {
      const r = b.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (b.dataset.id === String(mid) || String(window.store.get(b.dataset.id)?.parent) === String(phase) || x < view.left || x > view.right || y < view.top + 40 || y > view.bottom - 20) continue;
      if (document.elementFromPoint(x, y) === b) return b.dataset.id;
    }
    return null;
  }, [m.id, m.phase]);
  assert.ok(other, 'another task bar is on screen');
  await clickOn(tab, markerSel(m));
  await clickOn(tab, `.fs-gantt-bar[data-id="${other}"]`, ['ControlOrMeta']);
  assert.deepEqual((await chosen(tab)).bars, [String(m.id), other].sort(), 'the milestone and the other task are selected');
  const before = await records(tab);
  const marker = await markerOn(tab, m.id, m.phase);
  const mid = await drag(tab, markerSel(m), 120);
  assert.ok(mid > marker.left, `the held marker follows the pointer: ${mid} vs ${marker.left}`);
  const changed = diff(before, await records(tab));
  assert.deepEqual(Object.keys(changed), [String(m.id)], 'only the milestone is written');
  assert.ok(changed[m.id].every((k) => k === 'start' || k === 'end'), `only dates written: ${changed[m.id]}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Drawn markers whose task or summary is no store record, or that are not on their summary bar's row. */
const misplaced = (tab) =>
  tab.evaluate((RH) => {
    const band = (el) => Math.floor(parseFloat(el.style.top) / RH);
    return [...document.querySelectorAll('.fs-gantt-rollup')].flatMap((el) => {
      const sum = document.querySelector(`.fs-gantt-bar[data-id="${el.dataset.summary}"]`);
      const ok = window.store.get(el.dataset.id) && window.store.get(el.dataset.summary) && sum && band(sum) === band(el);
      return ok ? [] : [`${el.dataset.id} on ${el.dataset.summary}`];
    });
  }, RH);
/**
 * Scrolls milestone `m`'s phase row and date into view by the Gantt's own row order. Then: every marker is on its
 * summary's row, `m`'s marker at its own bar's x; a marker drag writes `m`'s dates only; a click selects `m`.
 */
async function markerCase(tab, m, why) {
  await tab.evaluate(([phase, t, row]) => {
    window.gantt.focusBar(phase);
    const r = document.querySelector('.fs-gantt-right');
    r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
    // The summary row mid-pane, not at the edge focusBar leaves it: WebKit's overlay scroll bar takes presses there.
    r.scrollTop = Math.max(0, row * 32 - r.clientHeight / 2);
  }, [m.phase, m.start, m.phaseRow]);
  await frames(tab);
  assert.deepEqual(await misplaced(tab), [], `${why}: every marker sits on its summary row`);
  const marker = await markerOn(tab, m.id, m.phase);
  assert.ok(marker, `${why}: the marker of ${m.id} on ${m.phase} is drawn`);
  const own = await ownBar(tab, m.id);
  if (own) assert.equal(marker.left, own.left, `${why}: the marker x is the own bar x`);
  const before = await records(tab);
  const mid = await drag(tab, markerSel(m), 120);
  assert.ok(mid > marker.left, `${why}: the held marker follows the pointer: ${mid} vs ${marker.left}`);
  const changed = diff(before, await records(tab));
  assert.deepEqual(Object.keys(changed), [String(m.id)], `${why}: only the milestone is written`);
  assert.ok(changed[m.id].every((k) => k === 'start' || k === 'end'), `${why}: only dates written: ${changed[m.id]}`);
  assert.deepEqual(await misplaced(tab), [], `${why}: after the drag every marker sits on its summary row`);
  await clickOn(tab, markerSel(m));
  assert.deepEqual((await chosen(tab)).markers, [String(m.id)], `${why}: a click selects the milestone`);
}

test('grouped: markers sit on their summary rows under the group rows, and drag and select their task', { skip }, async () => {
  const tab = await open('vanilla', '&scheduler=0&group');
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-group').length > 0), 'group rows drawn');
  await markerCase(tab, await pick(tab), 'grouped');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('branch loading: no marker on a loading row; loaded children mark their summaries, and drag and select', { skip }, async () => {
  const tab = await open('vanilla', '&scheduler=0&branch');
  const settled = () => tab.waitForFunction(() => !document.querySelector('.fs-gantt-more')).then(() => frames(tab));
  await toggle(tab, 'Greenhouse retrofit');
  await settled();
  await tab.evaluate(() => (window.branchServer.delay = 400));
  await toggle(tab, 'Discovery');
  assert.ok(await tab.evaluate(() => !!document.querySelector('.fs-gantt-more')), 'a loading row under Discovery');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-rollup')].map((el) => el.dataset.id)), [], 'no marker while the children load');
  await settled();
  const m = await pick(tab);
  assert.equal(m.phaseName, 'Discovery');
  await markerCase(tab, m, 'loaded branch');
  const project = await tab.evaluate((id) => window.store.get(id).parent, m.phase);
  assert.ok(await markerOn(tab, m.id, project), 'the project row marks it too');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('input row: markers stay on the summaries above the input row, and a marker drag adds no task', { skip }, async () => {
  const tab = await open('vanilla', '&scheduler=0&create');
  await markerCase(tab, await pick(tab, true), 'input row');
  assert.ok(await tab.evaluate(() => !!document.querySelector('.fs-grid-body [role=row]:not([hidden]) .fs-gantt-new')), 'the input row is on screen');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('what-if overlay: a marker keeps the stored dates over the alternative bars, and drags and selects', { skip }, async () => {
  const tab = await open('vanilla', '&scheduler=0&alternative');
  const m = await pick(tab);
  const alt = () => tab.evaluate((id) => parseFloat(document.querySelector(`.fs-gantt-baseline[data-alt][data-id="${id}"]`)?.style.left), m.id);
  await markerCase(tab, m, 'what-if');
  const want = await tab.evaluate((t) => window.gantt.xOf(t), m.start + 2 * 1440);
  const at = await alt();
  assert.ok(Math.abs(at - want) <= 1, `the alternative bar stays at the alternative date: ${at} vs ${want}`);
  assert.notEqual(at, (await markerOn(tab, m.id, m.phase)).left, 'the marker is not drawn at the alternative date');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('read-only: a marker takes the press and selects its task, and a drag on it moves nothing', { skip }, async () => {
  const tab = await open('vanilla', '&scheduler=0&readonly');
  const m = await pick(tab);
  await showRow(tab, m);
  const marker = await markerOn(tab, m.id, m.phase);
  const before = await records(tab);
  const mid = await drag(tab, markerSel(m), 120);
  assert.equal(mid, marker.left, 'the marker does not follow the pointer');
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 0, 'no ghost');
  assert.deepEqual(await markerOn(tab, m.id, m.phase), marker, 'the marker stays');
  assert.deepEqual(diff(before, await records(tab)), {}, 'nothing written');
  assert.equal(await tab.evaluate((sel) => getComputedStyle(document.querySelector(sel)).cursor, markerSel(m)), 'default');
  await clickOn(tab, markerSel(m));
  assert.deepEqual(await chosen(tab), { bars: [String(m.id)], rows: [String(m.id)], markers: [String(m.id)] }, 'a click selects the milestone');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('4x CPU: a marker drag at 10,000 tasks paints once a step, with no long task and no slow page frame', { skip }, async (t) => {
  await timingGate(t, 'gantt marker drag 4x CPU', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const tab = await open('vanilla', '&layer', { context, tasks: '' });
      await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
      const m = await pick(tab);
      await showRow(tab, m);
      await tab.evaluate(() => {
        window.__steps = { ms: [], paints: [] };
        let t0 = 0;
        let p0 = 0;
        addEventListener('pointermove', () => ((t0 = performance.now()), (p0 = window.layerCalls.length)), true);
        addEventListener('pointermove', () => {
          window.__steps.ms.push(performance.now() - t0);
          window.__steps.paints.push(window.layerCalls.length - p0);
        });
      });
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const out = {};
      for (const [name, sel] of [['own bar', `.fs-gantt-bar[data-id="${m.id}"]`], ['marker', markerSel(m)]]) {
        const box = await tab.locator(sel).boundingBox();
        const x0 = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await watchFrames(tab, 900, 400);
        await tab.mouse.move(x0, y);
        await tab.evaluate(() => ((window.__steps = { ms: [], paints: [] }), (window.__paints0 = window.layerCalls.length), (window.__previews0 = window.previews.calls)));
        await tab.mouse.down();
        const t0 = Date.now();
        while (Date.now() - t0 < 2000) {
          await tab.mouse.move(x0 + ((Date.now() - t0) / 2000) * 400, y);
          await tab.waitForTimeout(16);
        }
        await tab.waitForTimeout(500);
        const v = frameVerdict(await stopFrames(tab));
        const steps = await tab.evaluate(() => ({ ...window.__steps, all: window.layerCalls.length - window.__paints0, previews: window.previews.calls - window.__previews0 }));
        await tab.keyboard.press('Escape');
        await tab.mouse.up();
        await frames(tab);
        const sorted = (list) => [...list].sort((a, b) => a - b);
        const q = (list, p) => (list.length ? list[Math.min(list.length - 1, Math.floor(list.length * p))].toFixed(2) : '-');
        const ms = sorted(steps.ms);
        const painting = sorted(steps.ms.filter((_, k) => steps.paints[k] > 0));
        const inSteps = steps.paints.reduce((a, b) => a + b, 0);
        out[name] = { v, steps, ms, inSteps };
        t.diagnostic(`gantt ${name} drag 4x CPU: ${ms.length} steps, step ms median ${q(ms, 0.5)} p95 ${q(ms, 0.95)} max ${q(ms, 1)}; ${painting.length} steps painted, their ms median ${q(painting, 0.5)} max ${q(painting, 1)}; paints ${steps.all} (in steps ${inSteps}, most in one step ${Math.max(...steps.paints)}), ${steps.previews} previews; ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}`);
      }
      const { v, steps, ms, inSteps } = out.marker;
      assert.ok(inSteps > 0, 'a marker step that changes the dates paints');
      assert.ok(steps.paints.every((p) => p <= 1), `a marker step paints at most once: ${steps.paints}`);
      // Outside the steps: one paint per preview answer, and one at the press (the selection, or the focus leaving a bar).
      assert.ok(steps.all - inSteps <= steps.previews + 1, `paints outside the steps: ${steps.all - inSteps}, ${steps.previews} previews`);
      timing.ok(ms[Math.floor(ms.length * 0.95)] < 16, `marker step p95 ${ms[Math.floor(ms.length * 0.95)]} ms fits a 60 Hz frame`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
    } finally {
      await context.close();
    }
  });
});

test('with autoSchedule, a marker drag saves what the same drag of the own bar saves', { skip }, async () => {
  const saved = [];
  for (const target of ['marker', 'own']) {
    const tab = await open('vanilla', '');
    const m = await pick(tab);
    await showRow(tab, m);
    const before = await records(tab);
    await drag(tab, target === 'marker' ? markerSel(m) : `.fs-gantt-bar[data-id="${m.id}"]`, 120);
    const after = await records(tab);
    assert.ok(diff(before, after)[m.id]?.includes('start'), `${target}: the milestone moved`);
    saved.push(after);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
  assert.deepEqual(saved[0], saved[1], 'the store after a marker drag equals the store after an own bar drag');
});

test('collapsed, with autoSchedule: a held marker ghosts and badges on its summary row, and Escape keeps the store', { skip }, async () => {
  const tab = await open('vanilla', '');
  const m = await pick(tab);
  await showRow(tab, m);
  await toggle(tab, m.phaseName);
  const before = await records(tab);
  const sel = markerSel(m);
  const rowTop = (await markerOn(tab, m.id, m.phase)).top - (RH - 12) / 2;
  const hold = async (dx, ready) => {
    const box = await tab.locator(sel).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    for (let k = 1; k <= 8; k++) await tab.mouse.move(x + (dx * k) / 8, y);
    await tab.waitForFunction(ready, m.id);
    const got = await tab.evaluate((id) => {
      const ghost = document.querySelector(`.fs-gantt-ghost[data-id="${id}"]`);
      const badge = document.querySelector('.fs-gantt-badge');
      return { ghost: ghost && parseFloat(ghost.style.top), badge: badge.hidden ? null : parseFloat(badge.style.top) };
    }, m.id);
    await tab.keyboard.press('Escape');
    await tab.mouse.up();
    await frames(tab);
    return got;
  };
  // Earlier than its predecessor allows, the engine keeps the milestone where it was and ghosts it there.
  const early = await hold(-200, (id) => document.querySelector(`.fs-gantt-ghost[data-id="${id}"]`));
  assert.equal(early.ghost, rowTop + (RH - 12) / 2, 'the ghost is on the summary row');
  const late = await hold(200, () => !document.querySelector('.fs-gantt-badge').hidden);
  assert.ok(late.badge >= rowTop && late.badge < rowTop + RH, `the badge is on the summary row: ${late.badge} vs ${rowTop}`);
  assert.deepEqual(diff(before, await records(tab)), {}, 'Escape writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with rollup markers drawn', { skip }, async () => {
  const tab = await open('vanilla');
  const m = await pick(tab);
  await tab.evaluate(([t, row]) => {
    const r = document.querySelector('.fs-gantt-right');
    r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
    r.scrollTop = row * 32;
  }, [m.start, m.phaseRow]);
  await frames(tab);
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-rollup').length > 0), 'markers drawn');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
