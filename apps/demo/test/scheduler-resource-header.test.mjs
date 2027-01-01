// The header of a resource the app draws (`SchedulerOptions.resourceContent`, which each wrapper renders its own way) and
// the columns beside the names (`SchedulerResources.columns`, `minRowHeight`), in the resource timelines and the units
// view: the accessible names, the sticky columns, a drag under them, rows scrolled in and out, folding, and the wrappers.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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
async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 700 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.scheduler?.getRange() && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
/** Every drawn row: what the header shows, its accessible name, its columns and its height. */
const rows = (tab) =>
  tab.$$eval('.fs-sched-lrow:not([hidden])', (list) =>
    list.map((r) => {
      const head = r.querySelector('[role=rowheader]');
      return {
        shown: head.querySelector('[data-parent]')?.textContent ?? null,
        name: [...head.querySelectorAll('span')].filter((s) => !s.closest('[aria-hidden]')).map((s) => s.textContent).join(''),
        columns: [...r.querySelectorAll('.fs-sched-rcell')].map((c) => c.textContent),
        height: r.getBoundingClientRect().height,
      };
    }),
  );

test('a row header is drawn by the app, keeps its name for a screen reader, and has columns that stay in place', { skip }, async () => {
  const tab = await open('scheduler.html?events=60&resources=40&view=resource-month&header=1');
  const drawn = await rows(tab);
  assert.deepEqual([drawn[0].shown, drawn[0].name, drawn[0].columns], [null, 'Unassigned', ['', '']], 'the app is not asked for "Unassigned"');
  const first = await tab.evaluate(() => window.resources.get('p0').name);
  assert.deepEqual([drawn[1].shown, drawn[1].name, drawn[1].columns], [`${first.split(' ').map((w) => w[0]).join('')} ${first}, planner`, first, ['office', 'S0']]);
  assert.ok(drawn.every((r) => r.height >= 46), String(drawn.map((r) => r.height)));
  assert.equal(await tab.getAttribute('.fs-sched-main [role=grid]', 'aria-colcount'), '4');
  assert.deepEqual(await tab.$$eval('.fs-sched-lhead [role=columnheader]', (l) => l.slice(0, 3).map((h) => h.textContent)), ['Resource', 'Hours', 'Seat']);

  // Scrolled both ways: the header stays at the start, and a recycled row shows the resource it now stands for.
  await tab.$eval('.fs-sched-main [role=grid]', (g) => ((g.scrollLeft = 300), (g.scrollTop = 900)));
  await frames(tab);
  await frames(tab);
  const lefts = await tab.evaluate(() => {
    const pane = document.querySelector('.fs-sched-main [role=grid]').getBoundingClientRect().left;
    return [...document.querySelectorAll('.fs-sched-lhead > :not(.fs-sched-ticks)')].map((c) => c.getBoundingClientRect().left - pane);
  });
  assert.deepEqual(lefts, [0, 160, 224]);
  const later = (await rows(tab)).filter((r) => r.shown !== null);
  assert.ok(later.length > 3 && later.every((r) => r.shown.includes(r.name)), JSON.stringify(later));

  // A drag goes by the time axis, which starts after the columns.
  await tab.$eval('.fs-sched-main [role=grid]', (g) => (g.scrollTop = 0));
  await frames(tab);
  const ev = await tab.evaluate(() => {
    for (const e of document.querySelectorAll('.fs-sched-ev')) {
      const r = window.store.get(e.dataset.key.split('@')[0]);
      const b = e.getBoundingClientRect();
      if (r && !r.rrule && !r.allDay && b.left > 400 && b.right < 1100 && b.top > 200 && b.bottom < 640) return { id: r.id, start: r.start, x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
  });
  const day = await tab.$eval('.fs-sched-tick', (t) => t.getBoundingClientRect().width);
  await tab.mouse.move(ev.x, ev.y);
  await tab.mouse.down();
  await tab.mouse.move(ev.x + day, ev.y, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate((id) => window.store.get(id).start, ev.id), ev.start + 86_400_000);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a team folds by the header the app draws', { skip }, async () => {
  const tab = await open('scheduler.html?events=20&resources=6&teams=2&view=resource-week&header=1');
  assert.equal(await tab.getByRole('button', { name: 'Team 1', exact: true }).count(), 1, 'the button is named by the resource alone');
  await tab.click('.fs-sched-fold:has-text("T1 Team 1")');
  await frames(tab);
  assert.equal((await rows(tab)).length, 6);
  assert.equal((await rows(tab))[1].shown, 'T1 Team 1, team');
  await tab.close();
});

test('the units view draws the header over each column, and its slot does not stop under a taller head', { skip }, async () => {
  const tab = await open('scheduler.html?events=40&resources=14&view=units&header=1');
  const heads = await tab.$$eval('.fs-sched-dayhead:not([hidden])', (l) => l.map((h) => h.querySelector('[data-parent]')?.textContent ?? h.textContent));
  assert.equal(heads[0], 'Unassigned');
  assert.match(heads[1], /, planner$/);
  await tab.addStyleTag({ content: '.fs-sched-dayhead [data-parent]{display:block;height:60px}' });
  await frames(tab);
  await frames(tab);
  const [pad, head] = await tab.evaluate(() => [parseFloat(getComputedStyle(document.querySelector('.fs-sched-col > .fs-sched-ev')).scrollMarginBlockStart), document.querySelector('.fs-sched-head').offsetHeight]);
  assert.equal(pad, head);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const page of ['react', 'vue', 'svelte', 'angular']) {
  test(`${page}: the header is a component of the app`, { skip }, async () => {
    const tab = await open(`scheduler-${page}.html?events=20&resources=30&view=resource-week&header=1`);
    await frames(tab);
    const read = () => tab.$$eval('.fs-sched-lrow:not([hidden]) [role=rowheader] [data-parent]', (l) => l.map((s) => [s.dataset.parent, s.textContent]));
    const first = await read();
    assert.ok(first.length > 3 && first.every(([parent, text]) => parent === 'parent' && / .*, planner$/.test(text)), JSON.stringify(first));
    await tab.$eval('.fs-sched-main [role=grid]', (g) => (g.scrollTop = 800));
    await frames(tab);
    await frames(tab);
    assert.ok((await rows(tab)).every((r) => r.shown?.includes(r.name)), 'rows scrolled in show their own resource');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
