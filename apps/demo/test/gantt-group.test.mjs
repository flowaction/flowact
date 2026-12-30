// Gantt grouping on gantt.html?group: group rows by the root's team (Team 2 listed and empty), each
// group row's band spans its dated members, Enter on a focused group row collapses it, a bar dragged inside a group
// writes only its dates, and axe finds no serious or critical violation. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PX_PER_DAY = 40;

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
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.01, `${msg}: ${a} vs ${b}`);
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?group&scheduler=0&tasks=200`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Each team's span from the store, the way the page groups: by the root project's id. */
const expected = (tab) =>
  tab.evaluate(() => {
    const team = (id) => `Team ${Number(id.replace(/\D/g, '')) % 3}`;
    const out = {};
    for (const id of window.store.ids()) {
      let r = window.store.get(id);
      const own = r;
      while (r.parent !== undefined) r = window.store.get(r.parent);
      if (own.start === undefined) continue;
      const g = (out[team(r.id)] ??= { start: own.start, end: own.end ?? own.start });
      g.start = Math.min(g.start, own.start);
      g.end = Math.max(g.end, own.end ?? own.start);
    }
    return out;
  });

const band = (tab, team) =>
  tab.evaluate((key) => {
    const el = document.querySelector(`.fs-gantt-group[data-group='${key}']`);
    return el && { left: parseFloat(el.style.left), width: parseFloat(el.style.width), top: parseFloat(el.style.top), hidden: el.getAttribute('aria-hidden') };
  }, JSON.stringify([team]));

const wall = (t) => new Date(t * 60_000).toISOString().slice(0, 16).replace('T', ' ');
const spanText = (g) => `${wall(g.start)} to ${wall(g.end)}`;
const groupName = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group').title);

const groupRows = (tab) =>
  tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].filter((r) => r.querySelector('.fs-grid-group')).map((r) => ({ name: r.textContent, expanded: r.getAttribute('aria-expanded'), level: r.getAttribute('aria-level') })));

for (const fw of FRAMEWORKS)
  test(`${fw}: three team rows, two with spans,, collapsed from the keyboard`, { skip }, async () => {
    const tab = await open(fw);
    const want = await expected(tab);
    assert.deepEqual(Object.keys(want).sort(), ['Team 0', 'Team 1'], 'two projects, so Team 2 is listed but empty');
    const first = await groupRows(tab);
    assert.equal(first[0]?.expanded, 'true', 'row 0 is the expanded Team 0 group');
    assert.match(first[0].name, /Team 0/);
    assert.equal(first[0].level, '1');
    assert.equal(await groupName(tab), `Team 0 (100) · ${spanText(want['Team 0'])}`, "the group row's name carries its span");

    await tab.evaluate((t) => {
      document.querySelector('.fs-gantt-right').scrollLeft = Math.max(0, window.gantt.xOf(t) - 100);
    }, want['Team 0'].start);
    await frames(tab);
    const b = await band(tab, 'Team 0');
    const x0 = await tab.evaluate((t) => window.gantt.xOf(t), want['Team 0'].start);
    const x1 = await tab.evaluate((t) => window.gantt.xOf(t), want['Team 0'].end);
    assert.ok(b, 'Team 0 band drawn');
    near(b.left, x0, 'the band starts at the earliest member start');
    near(b.width, Math.max(x1 - x0, 2), 'the band ends at the latest member end');
    assert.equal(b.top, 13, 'the band is centered on row 0');
    assert.equal(b.hidden, 'true', 'the band is hidden from assistive tech');

    await tab.locator('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group').first().click();
    for (const key of ['Enter', 'ArrowDown', 'Enter', 'ArrowDown', ' ']) {
      await tab.keyboard.press(key);
      await frames(tab);
    }
    const rows = await groupRows(tab);
    assert.deepEqual(rows.map((r) => [r.name.match(/Team \d/)[0], r.expanded]), [['Team 0', 'false'], ['Team 1', 'false'], ['Team 2', 'false']], 'Enter and Space collapse; three group rows left');
    assert.equal(await band(tab, 'Team 2'), null, 'the empty Team 2 row has no band');
    for (const [i, t] of ['Team 0', 'Team 1'].entries()) {
      const x = await tab.evaluate((m) => window.gantt.xOf(m), want[t].start);
      await tab.evaluate((x) => (document.querySelector('.fs-gantt-right').scrollLeft = Math.max(0, x - 100)), x);
      await frames(tab);
      const g = await band(tab, t);
      assert.ok(g && Math.abs(g.left - x) < 0.01 && g.top === i * 32 + 13, `collapsed ${t} keeps its band on row ${i}`);
    }
    assert.equal(await tab.locator('.fs-gantt-bar').count(), 0, 'all collapsed: no task bars');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a bar dragged inside a group writes only its dates and stays in the group', { skip }, async () => {
  const tab = await open('vanilla');
  const pick = await tab.evaluate(() => {
    const el = [...document.querySelectorAll('.fs-gantt-bar')].find((b) => window.store.get(b.dataset.id)?.kind === 'task');
    el.scrollIntoView({ block: 'center', inline: 'center' });
    return el.dataset.id;
  });
  await frames(tab);
  const before = await tab.evaluate((id) => window.store.get(id), pick);
  const bar = await tab.locator(`.fs-gantt-bar[data-id="${pick}"]`).boundingBox();
  const y = bar.y + bar.height / 2;
  await tab.mouse.move(bar.x + bar.width / 2, y);
  await tab.mouse.down();
  for (let k = 1; k <= 8; k++) await tab.mouse.move(bar.x + bar.width / 2 + (7 * PX_PER_DAY * k) / 8, y);
  await tab.mouse.up();
  await frames(tab);
  const after = await tab.evaluate((id) => window.store.get(id), pick);
  const changed = Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  assert.ok(changed.length > 0 && changed.every((k) => k === 'start' || k === 'end'), `only dates written: ${changed}`);
  assert.ok(after.start > before.start, 'moved later');
  const groupRow = await tab.evaluate(() => document.querySelector('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group')?.textContent);
  assert.match(groupRow ?? '', /Team 0/, 'the group rows are unchanged');
  assert.ok((await groupName(tab)).endsWith(` · ${spanText((await expected(tab))['Team 0'])}`), 'the group name follows the drag');

  const nameCell = tab.locator('.fs-grid-body [role=row]:not([hidden])').nth(2);
  const snap = () => tab.evaluate(() => JSON.stringify([...window.store.ids()].map((id) => window.store.get(id))));
  const ids = await snap();
  const box = await nameCell.boundingBox();
  await tab.mouse.move(box.x + 40, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(box.x + 40, box.y + box.height * 4, { steps: 6 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await snap(), ids, 'no grid row drag while grouped');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a header filter narrows the group count, not its span', { skip }, async () => {
  const tab = await open('vanilla');
  const want = await expected(tab);
  await tab.evaluate((t) => {
    document.querySelector('.fs-gantt-right').scrollLeft = Math.max(0, window.gantt.xOf(t) - 100);
  }, want['Team 0'].start);
  await frames(tab);
  const whole = await band(tab, 'Team 0');
  const name = await tab.evaluate(() => window.store.get(window.store.ids().find((id) => window.store.get(id).kind === 'task')).name);
  await tab.evaluate((value) => {
    const s = window.gantt.getColumnState();
    window.gantt.setColumnState({ ...s, filters: { name: { kind: 'text', op: 'equals', value } } });
  }, name);
  await frames(tab);
  assert.equal(await groupName(tab), `Team 0 (1) · ${spanText(want['Team 0'])}`, 'the count is the one matching task; the span is every member');
  assert.deepEqual(await band(tab, 'Team 0'), whole, 'the band is the same');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with group rows', { skip }, async () => {
  const tab = await open('vanilla');
  const want = await expected(tab);
  await tab.evaluate((t) => (document.querySelector('.fs-gantt-right').scrollLeft = Math.max(0, window.gantt.xOf(t) - 100)), want['Team 0'].start);
  await frames(tab);
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-group').length > 0), 'bands drawn');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
