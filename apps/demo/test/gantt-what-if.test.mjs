// What-if on gantt.html?resources=3: Level shows the
// `planLevel` plan as the Gantt's alternative with no store transaction; each drawn alternative bar sits at the scale x
// of its planned dates within 1 px, in the baseline layer under its task bar, and the baseline field bars hide; bar
// names carry the alternative dates; Apply writes the plan in one transaction and one undo restores every record.
// Discard and a store change clear the alternative without a write. On `?branch` partial data Level is refused with
// `partial-data`. axe finds no serious or critical violation while it is shown. Builds the demo into a temp dir. Needs
// Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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
const QUERY = 'resources=3&tasks=200&preview=sync';
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, extra = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?${QUERY}${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => {
    window.txs = 0;
    window.store.subscribe(() => window.txs++);
    window.firstRoot = document.querySelector('.fs-gantt');
  });
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const snapshot = (tab) => tab.evaluate(() => JSON.stringify(window.store.ids().map((id) => window.store.get(id))));
const state = (tab) =>
  tab.evaluate(() => ({
    txs: window.txs,
    alt: document.querySelectorAll('.fs-gantt-baselines .fs-gantt-baseline[data-alt]').length,
    base: document.querySelectorAll('.fs-gantt-baselines .fs-gantt-baseline:not([data-alt])').length,
    live: document.querySelector('.fs-gantt-live').textContent,
    status: document.getElementById('level-status').textContent,
    planned: window.whatIf.plan?.tasks.size ?? 0,
  }));

/** Scrolls to a planned task whose start moves, then reads every drawn alternative bar and its task bar in content px. */
async function overlay(tab) {
  await tab.evaluate(() => {
    const plan = window.whatIf.plan.tasks;
    const id = window.store.ids().find((id) => {
      const r = window.store.get(id);
      return r.kind === 'task' && plan.has(id) && plan.get(id).start !== r.start;
    });
    window.gantt.focusBar(id);
  });
  await frames(tab);
  return tab.evaluate(() => {
    const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
    const box = (el) => {
      const b = el.getBoundingClientRect();
      return { left: b.left - body.left, width: b.width, top: b.top - body.top, bottom: b.bottom - body.top };
    };
    return [...document.querySelectorAll('.fs-gantt-baseline[data-alt]')].map((el) => {
      const id = el.dataset.id;
      const at = window.whatIf.plan.tasks.get(id);
      const bar = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
      return {
        id,
        kind: bar?.dataset.kind,
        alt: box(el),
        bar: bar && box(bar),
        x0: window.gantt.xOf(at.start),
        x1: window.gantt.xOf(at.end),
        moved: at.start !== window.store.get(id).start,
        label: bar?.getAttribute('aria-label'),
      };
    });
  });
}

function assertOverlay(drawn, why) {
  assert.ok(drawn.length >= 5, `${why}: ${drawn.length} alternative bars drawn`);
  assert.ok(drawn.some((d) => d.moved), `${why}: an alternative bar of a moved task is drawn`);
  for (const d of drawn) {
    assert.ok(Math.abs(d.alt.left - d.x0) <= 1, `${why}: ${d.id} alternative at ${d.alt.left}, scale x ${d.x0}`);
    assert.ok(Math.abs(d.alt.width - Math.max(d.x1 - d.x0, 2)) <= 1, `${why}: ${d.id} alternative ${d.alt.width} wide, scale ${d.x1 - d.x0}`);
    if (d.kind !== 'task') continue;
    assert.ok(Math.abs(d.alt.top - d.bar.bottom - 1) <= 1, `${why}: ${d.id} alternative top ${d.alt.top} under its bar ending ${d.bar.bottom}`);
    assert.match(d.label, /, alternative /, `${why}: ${d.id} name carries the alternative`);
    assert.doesNotMatch(d.label, /baseline/, `${why}: ${d.id} name leaves the baseline out`);
  }
}

for (const fw of FRAMEWORKS)
  test(`${fw}: Level overlays the plan with no write, Apply writes it in one transaction, one undo restores`, { skip }, async () => {
    const tab = await open(fw);
    const before = await snapshot(tab);
    const shown = await state(tab);
    assert.ok(shown.base > 0 && shown.alt === 0, `baseline field bars drawn first: ${JSON.stringify(shown)}`);

    await tab.click('#level');
    await frames(tab);
    const planned = await state(tab);
    assert.equal(planned.txs, 0, 'planning and showing write nothing');
    assert.equal(await snapshot(tab), before, 'store records unchanged');
    assert.ok(planned.planned > 10, `${planned.planned} tasks planned`);
    assert.equal(planned.base, 0, 'baseline field bars hide while the alternative is shown');
    assert.match(planned.live, /^Alternative schedule shown, \d+ tasks$/);
    assert.match(planned.status, /^Leveling would move \d+ tasks/);
    assertOverlay(await overlay(tab), fw);
    assert.equal((await state(tab)).txs, 0, 'scrolling the overlay writes nothing');

    const plan = await tab.evaluate(() => [...window.whatIf.plan.tasks]);
    await tab.click('#apply');
    await frames(tab);
    const applied = await state(tab);
    assert.equal(applied.txs, 1, 'Apply is one transaction');
    assert.equal(applied.alt, 0, 'the alternative is cleared');
    assert.ok(applied.base > 0, 'baseline field bars come back');
    assert.match(applied.status, /^Moved \d+ tasks/);
    const off = await tab.evaluate((plan) => plan.filter(([id, at]) => window.store.get(id).start !== at.start || window.store.get(id).end !== at.end).map(([id]) => id), plan);
    assert.deepEqual(off, [], 'applied dates are the planned ones');

    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.equal((await state(tab)).txs, 2, 'one undo');
    assert.equal(await snapshot(tab), before, 'one undo restores every record');
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt') === window.firstRoot), true, 'the alternative goes through the setter, not a new Gantt');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const extra of ['&hide', '&group', '&zoom=week'])
  test(`alternative bars sit at their planned x with ${extra.slice(1)}`, { skip }, async () => {
    const tab = await open('vanilla', extra);
    await tab.click('#level');
    await frames(tab);
    assertOverlay(await overlay(tab), extra);
    assert.equal((await state(tab)).txs, 0);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('Discard and a store change clear the alternative without a write', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.click('#level');
  await frames(tab);
  await tab.click('#discard');
  await frames(tab);
  let s = await state(tab);
  assert.deepEqual([s.txs, s.alt, s.planned, s.status, s.live], [0, 0, 0, 'Alternative discarded', 'Alternative schedule cleared']);
  assert.ok(s.base > 0);

  await tab.click('#level');
  await frames(tab);
  assert.ok((await state(tab)).alt > 0);
  await tab.evaluate(() => window.store.transact((d) => d.update(window.store.ids().find((id) => window.store.get(id).kind === 'task'), { name: 'Renamed' })));
  await frames(tab);
  s = await state(tab);
  assert.deepEqual([s.txs, s.alt, s.planned, s.status], [1, 0, 0, 'Alternative cleared: the schedule changed']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without resources Level reports the refusal and shows nothing', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html?tasks=200&preview=sync`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const version = await tab.evaluate(() => window.store.version);
  await tab.click('#level');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.getElementById('level-status').textContent), 'Not leveled: unsupported');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-baseline[data-alt]').length), 0);
  assert.equal(await tab.evaluate(() => window.store.version), version);
  await tab.close();
});

test('on ?branch partial data Level reports the partial-data refusal, shows nothing and leaves Apply off', { skip }, async () => {
  const tab = await open('vanilla', '&branch');
  assert.equal(await tab.evaluate(() => window.connection.complete), false, 'the children are not loaded');
  const before = await snapshot(tab);
  await tab.click('#level');
  await frames(tab);
  const s = await state(tab);
  assert.deepEqual([s.txs, s.alt, s.planned, s.status], [0, 0, 0, 'Not leveled: partial-data']);
  assert.equal(await tab.evaluate(() => document.getElementById('apply').disabled), true);
  assert.equal(await snapshot(tab), before, 'store records unchanged');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the alternative shown', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.click('#level');
  await frames(tab);
  await overlay(tab);
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
