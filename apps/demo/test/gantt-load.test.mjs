// Resource load panel on gantt.html?resources=50: 10,000 tasks, every third leaf assigned to one of 50 resources
// without calendars. The oracle for each bucket is `resourceLoad` run in Node over `loadItems` of the store's own
// records, at their stored dates and assignment intervals, so a bucket is right only if the panel reads the same
// records the bars do. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { DEFAULT_MESSAGES } from '../../../packages/gantt/src/index.ts';
import { loadItems, resourceLoad } from '../../../packages/scheduling/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { calendar, calendars, makeResources } from '../src/gantt-scenario.ts';
import { person } from '../src/sample-names.ts';

const skip = browserSkip();
const DAY = 1440;
const names = new Map(makeResources(50).map((r) => [r.id, r.name]));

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

async function open(search = '?resources=50&preview=sync', page = 'gantt.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** The buckets as drawn. */
const BUCKETS = () =>
  [...document.querySelectorAll('.fs-gantt-bucket')].map((b) => ({
    resource: b.dataset.resource,
    start: Number(b.dataset.start),
    over: b.hasAttribute('data-over'),
    label: b.getAttribute('aria-label'),
    color: getComputedStyle(b).backgroundColor,
  }));
const buckets = (tab) => tab.evaluate(BUCKETS);

/** The store's records assigned to `ids`, as the page holds them now, each with `cal`: its calendar, or with `inherit` its nearest ancestor's. */
const assignedTo = (tab, ids, inherit = false) =>
  tab.evaluate(
    ([ids, inherit]) =>
      window.store
        .ids()
        .map((id) => window.store.get(id))
        .filter((r) => r.kind === 'task' && r.assigned?.some((a) => ids.includes(a.resource)))
        .map((r) => {
          let a = r;
          while (inherit && a.calendar === undefined && a.parent !== undefined) a = window.store.get(a.parent);
          return { ...r, cal: a.calendar };
        }),
    [ids, inherit],
  );

/** What each drawn bucket should say: `resourceLoad` over the assignments to its resource, in its day cell. */
async function expectFor(tab, drawn, inherit = false) {
  const ids = [...new Set(drawn.map((b) => b.resource))];
  const records = await assignedTo(tab, ids, inherit);
  return drawn.map((b) => {
    const items = records
      .filter((r) => r.start !== undefined && r.end > r.start)
      .flatMap((r) => r.assigned.filter((a) => a.resource === b.resource).flatMap((a) => loadItems(r, a, (r.cal && calendars.get(r.cal)) || calendar)));
    const [{ load, available }] = resourceLoad(items, [{ start: b.start, end: b.start + DAY }], calendar, 1);
    const over = load > available;
    return { over, label: DEFAULT_MESSAGES.load({ resource: names.get(b.resource), start: b.start, end: b.start + DAY, load, available, over }) };
  });
}

async function assertLoad(tab, why, inherit = false) {
  const drawn = await buckets(tab);
  assert.ok(drawn.length > 40, `${why}: ${drawn.length} buckets drawn`);
  const want = await expectFor(tab, drawn, inherit);
  drawn.forEach((b, i) => {
    assert.equal(b.label, want[i].label, `${why}: ${b.resource} at ${b.start}`);
    assert.equal(b.over, want[i].over, `${why}: over-allocation mark of ${b.resource} at ${b.start}`);
  });
  return drawn;
}

test('each bucket shows resourceLoad of its resource and day; over-allocated buckets are marked and red', { skip }, async () => {
  const tab = await open();
  const drawn = await assertLoad(tab, 'first paint');
  const over = drawn.filter((b) => b.over);
  const under = drawn.filter((b) => !b.over && !b.label.includes(', 0m of'));
  assert.ok(over.length > 0, 'some bucket is over-allocated');
  assert.ok(under.length > 0, 'some bucket with load is within capacity');
  assert.ok(over.every((b) => b.color === 'rgb(220, 38, 38)'), 'over-allocated buckets are red');
  assert.ok(drawn.filter((b) => !b.over).every((b) => b.color !== 'rgb(220, 38, 38)'), 'other buckets are not');
  assert.ok(over.every((b) => b.label.endsWith(', over-allocated')), 'the accessible name says over-allocated');
  await tab.close();
});

test('the panel follows the timeline horizontally and draws only the resource rows in view', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollLeft = 3000));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-load').scrollLeft), await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollLeft), 'same scrollLeft');
  await assertLoad(tab, 'scrolled right');
  await tab.evaluate(() => (document.querySelector('.fs-gantt-load').scrollTop = 1e6));
  await frames(tab);
  const rows = await tab.evaluate(() => [...new Set([...document.querySelectorAll('.fs-gantt-bucket')].map((b) => b.dataset.resource))]);
  assert.ok(rows.includes('r49'), 'the last resource is drawn at the bottom');
  assert.ok(!rows.includes('r0') && rows.length < 20, `only rows near the view are drawn: ${rows.length}`);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-names').scrollTop), await tab.evaluate(() => document.querySelector('.fs-gantt-load').scrollTop), 'names follow');
  await assertLoad(tab, 'scrolled down');
  await tab.close();
});

test('changing a task resource in the grid moves its load and one undo puts it back', { skip }, async () => {
  const tab = await open();
  // Pick vent supplier is t3, the first assigned leaf: r1 (Ola Berg).
  assert.deepEqual(await tab.evaluate(() => window.store.get('t3').assigned), [{ resource: 'r1' }]);
  const col = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].find((h) => h.textContent.includes('Resource')).getAttribute('aria-colindex'));
  const cell = tab.locator(`.fs-grid-body [role=row]:has(.fs-grid-toggle + span:text-is("Pick vent supplier")) [aria-colindex="${col}"]`);
  assert.equal(await cell.textContent(), 'Ola Berg');
  const before = await buckets(tab);
  await cell.click();
  await tab.keyboard.press('F2');
  await tab.locator('.fs-grid select').selectOption({ label: 'Ines Varga' });
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.evaluate(() => window.store.get('t3').assigned), [{ resource: 'r4' }], 'written through the assignments field');
  await frames(tab);
  assert.equal(await cell.textContent(), 'Ines Varga');
  const after = await assertLoad(tab, 'after the edit');
  const t3 = await tab.evaluate(() => window.store.get('t3'));
  const inT3 = (b) => b.start < t3.end && b.start + DAY > t3.start;
  const changed = (r) => after.filter((b) => b.resource === r && inT3(b)).some((b) => before.find((x) => x.resource === r && x.start === b.start)?.label !== b.label);
  assert.ok(changed('r1') && changed('r4'), 'both resources show a different load over the task');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.get('t3').assigned), [{ resource: 'r1' }]);
  assert.deepEqual((await buckets(tab)).map((b) => b.label), before.map((b) => b.label), 'undo restores every bucket');
  await tab.close();
});

test('Gantt refuses an overlapping assignment and keeps the edit: refuseOverlap on the store refuses a Resource cell change with messages.overlap', { skip }, async () => {
  const tab = await open('?resources=50&preview=sync&refuse=store');
  // The resource of a leaf on t3's calendar whose dates overlap t3's (t102, Minji Kim 3, over t3's last working hours):
  // giving it t3 books it twice at once.
  const { busy, version } = await tab.evaluate(() => {
    const s = window.store;
    const t3 = s.get('t3');
    const other = s.ids().map((id) => s.get(id)).find((r) => r.id !== 't3' && r.kind === 'task' && r.assigned?.[0] && r.assigned[0].resource !== 'r1' && (r.calendar ?? null) === (t3.calendar ?? null) && r.start < t3.end && r.end > t3.start);
    return { busy: other.assigned[0].resource, version: s.version };
  });
  const name = person(Number(busy.slice(1)));
  const col = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].find((h) => h.textContent.includes('Resource')).getAttribute('aria-colindex'));
  const cell = tab.locator(`.fs-grid-body [role=row]:has(.fs-grid-toggle + span:text-is("Pick vent supplier")) [aria-colindex="${col}"]`);
  await cell.click();
  await tab.keyboard.press('F2');
  const select = tab.locator('.fs-grid select');
  await select.selectOption({ label: name });
  await tab.keyboard.press('Enter');
  assert.match(await tab.locator('.fs-grid-edit-msg').textContent(), new RegExp(`^Not saved: Pick vent supplier would overlap on ${name}, .+ to .+$`), 'the editor says why');
  assert.equal(await select.evaluate((e) => e.selectedOptions[0].textContent), name, 'the editor stays open with the chosen resource');
  assert.deepEqual(await tab.evaluate(() => [window.store.get('t3').assigned, window.store.version]), [[{ resource: 'r1' }], version], 'nothing written');
  await tab.keyboard.press('Escape');

  // Loaded data may already overlap; a bar move that keeps the overlap is refused like the cell edit.
  await tab.evaluate((busy) => window.store.transact((d) => d.update('t3', { assigned: [{ resource: busy }] }), { origin: 'load' }), busy);
  const t3 = await tab.evaluate(() => window.store.get('t3'));
  await tab.evaluate(() => window.gantt.focusBar('t3'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.match(await tab.locator('.fs-gantt-badge:not([hidden])').textContent(), new RegExp(`^Not saved: Pick vent supplier would overlap on ${name}, `), 'a bar move is refused beside the bar');
  assert.deepEqual(await tab.evaluate(() => window.store.get('t3')), t3, 'nothing written');
  await tab.close();
});

test('a task with assignment intervals loads each resource only over its own interval', { skip }, async () => {
  const tab = await open();
  const before = await buckets(tab);
  const shown = new Set(before.map((b) => b.resource));
  const tasks = (await assignedTo(tab, [...shown])).filter((r) => r.end - r.start >= 3 * DAY).slice(0, 3);
  assert.equal(tasks.length, 3, 'three assigned tasks of three days or more');
  const intervals = [{ delay: 960 }, { delay: 480, duration: 480 }, { start: tasks[2].start + DAY, end: tasks[2].start + 2 * DAY }];
  await tab.evaluate(
    ([tasks, intervals]) => window.store.transact((d) => tasks.forEach((t, k) => d.update(t.id, { assigned: [{ ...t.assigned[0], ...intervals[k] }] }))),
    [tasks, intervals],
  );
  await frames(tab);
  const after = await assertLoad(tab, 'with intervals');
  const moved = tasks.map((t) => after.filter((b) => b.resource === t.assigned[0].resource && b.start < t.end && b.start + DAY > t.start).some((b) => before.find((x) => x.resource === b.resource && x.start === b.start)?.label !== b.label));
  assert.deepEqual(moved, [true, true, true], 'each interval changes its resource load over the task');
  await tab.close();
});

test('with inheritCalendar, a task with no calendar of its own loads its resource on its summary calendar', { skip }, async () => {
  const run = async (inherit) => {
    const tab = await open(`?resources=50&preview=sync&scheduler=0${inherit ? '&inherit' : ''}`);
    const before = await buckets(tab);
    const tasks = (await assignedTo(tab, [...new Set(before.map((b) => b.resource))])).filter((r) => r.calendar === undefined && r.end - r.start >= 2 * DAY).slice(0, 3);
    assert.equal(tasks.length, 3, 'three assigned tasks of two days or more, no calendar of their own');
    await tab.evaluate((parents) => window.store.transact((d) => parents.forEach((id) => d.update(id, { calendar: 'all-day' }))), [...new Set(tasks.map((t) => t.parent))]);
    await frames(tab);
    const after = await assertLoad(tab, inherit ? 'inherited' : 'not inherited', inherit);
    const changed = after.filter((b) => before.find((x) => x.resource === b.resource && x.start === b.start)?.label !== b.label).length;
    await tab.close();
    return changed;
  };
  assert.ok((await run(true)) > 0, 'the summary calendar changes the load of its tasks');
  assert.equal(await run(false), 0, 'without inheritCalendar the summary calendar changes no bucket');
});

test('after a bar drag the load is redrawn before the next frame', { skip }, async () => {
  const tab = await open();
  const bar = tab.locator('.fs-gantt-bar[data-id="t3"]');
  const box = await bar.boundingBox();
  const before = await tab.evaluate(() => window.store.get('t3').start);
  await tab.evaluate((fn) => {
    window.__afterUp = new Promise((resolve) => document.addEventListener('pointerup', () => resolve(new Function(`return (${fn})()`)()), { once: true }));
  }, BUCKETS.toString());
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  for (let k = 1; k <= 8; k++) await tab.mouse.move(box.x + box.width / 2 + k * 10, box.y + box.height / 2);
  await tab.mouse.up();
  const atUp = await tab.evaluate(() => window.__afterUp);
  assert.ok((await tab.evaluate(() => window.store.get('t3').start)) > before, 'the drag moved the task');
  assert.ok(atUp.length > 40, `${atUp.length} buckets at pointerup`);
  const want = await expectFor(tab, atUp);
  atUp.forEach((b, i) => assert.equal(b.label, want[i].label, `in the pointerup task: ${b.resource} at ${b.start}`));
  await tab.close();
});

test('axe finds no serious or critical violation with the load panel', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.getByRole('group', { name: 'Resource load' }).count(), 1, 'the panel is there');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

test('first render cost of the panel with all 50 resources and 90 days in view, measured and reported', { skip }, async (t) => {
  // 90 day cells of 40 px beside the 460 px grid, and a panel tall enough for 50 rows of 32 px.
  const median = async (search) => {
    const times = [];
    for (let k = 0; k < 5; k++) {
      const tab = await browser.newPage({ viewport: { width: 466 + 90 * 40, height: 2400 } });
      // Runs when parsing ends, before the page's module script.
      await tab.addInitScript(() =>
        document.addEventListener('readystatechange', () => {
          if (document.readyState !== 'interactive') return;
          const s = document.createElement('style');
          s.textContent = '#root{height:2300px}:root{--fs-gantt-load-h:1620px}';
          document.head.append(s);
        }),
      );
      await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      await tab.goto(`${base}/gantt.html${search}`);
      await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
      times.push(await tab.evaluate(() => performance.measure('r', 'fs:render-start', 'fs:first-render').duration));
      if (search.includes('resources')) {
        const shown = await tab.evaluate(() => {
          const b = [...document.querySelectorAll('.fs-gantt-bucket')];
          const starts = b.map((x) => Number(x.dataset.start));
          return { rows: new Set(b.map((x) => x.dataset.resource)).size, days: (Math.max(...starts) - Math.min(...starts)) / 1440 + 1 };
        });
        assert.ok(shown.rows === 50 && shown.days >= 90, `in view: ${JSON.stringify(shown)}`);
      }
      await tab.close();
    }
    return times.sort((a, b) => a - b)[2];
  };
  const without = await median('?preview=sync');
  const withLoad = await median('?preview=sync&resources=50');
  t.diagnostic(`gantt 10k first render, 90 days x 50 resources in view: ${without.toFixed(1)} ms without the panel, ${withLoad.toFixed(1)} ms with it, +${(withLoad - without).toFixed(1)} ms`);
});
