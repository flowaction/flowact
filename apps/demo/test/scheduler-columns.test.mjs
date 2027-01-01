// The `units-period` view (`SchedulerOptions.unitsPeriod`): a time grid with a column for each resource on each day. Its
// header rows and names in both orders, a drag to another day and another person as one undo step, the keys, what is
// announced, a blocked day, `readOnly`, `hideEmpty`, `showDay`, teams, an event past midnight, right to left, the
// columns drawn among many, and the option through each wrapper. Fixtures are added on `?events=0` in the anchor week
// of Monday 2026-03-16. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
/** People of the demo: p0 Hana Seo, p1 Ola Berg, p2 and on. Column 0 of each day is "Unassigned". */
const ev = (id, start, end, who, more = {}) => ({ id, title: id, start, end, assignees: who.map((resource) => ({ resource })), ...more });
const FIXTURE = [ev('Alpha', at(0, 9), at(0, 10), ['p0']), ev('Beta', at(1, 11), at(1, 12), ['p1']), ev('Offsite', at(2), at(4), ['p0'], { allDay: true }), ev('Night', at(3, 22), at(4, 2), ['p1'])];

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
async function open(search, records = FIXTURE, page = 'scheduler', width = 1280) {
  const tab = await browser.newPage({ viewport: { width, height: 760 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && tab.errors.push(m.text()));
  await tab.goto(`${base}/${page}.html?events=0&${search.includes('view=') ? '' : 'view=units-period&'}${search}`);
  await tab.waitForSelector('.fs-sched-tg');
  await tab.waitForFunction(() => window.scheduler && window.store);
  await tab.evaluate((rs) => void window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\u200b/g, ''));
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
const tx = (tab) => tab.evaluate(() => window.txLog.length);
/** The header rows, each head as `text (columns)`, and each head's accessible name. */
const heads = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-head > [role=row]:not(.fs-sched-allday)')].map((row) =>
      [...row.querySelectorAll('.fs-sched-dayhead')].map((h) => ({ role: h.getAttribute('role'), text: h.textContent, name: h.getAttribute('aria-label') ?? h.textContent, span: Number(h.getAttribute('aria-colspan') ?? 1), col: Number(h.getAttribute('aria-colindex')), today: h.getAttribute('aria-current') })),
    ),
  );
const focused = (tab) => tab.evaluate(() => (document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent).replace(/[\u00a0\u202f]/g, ' '));
/** The middle of column `c` at `hour`, scrolled into view. */
const spot = (tab, c, hour) =>
  tab.evaluate(([c, hour]) => {
    const r = document.querySelector(`.fs-sched-col[data-day="${c}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + (r.height / 24) * hour };
  }, [c, hour]);
async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await tab.mouse.move(to.x, to.y, { steps: 4 });
}
/** Columns an event has a box in, and how each is named. */
const boxes = (tab, id) => tab.$$eval(`.fs-sched-ev[data-key^="${id}@"]`, (l) => l.map((b) => Number(b.dataset.row)));

test('each day stands over its people, and each person over the days, with names that say both', { skip }, async () => {
  const tab = await open('resources=2&columns=date,3&date=2026-03-16');
  const [days, people] = await heads(tab);
  assert.deepEqual(days.map((h) => [h.text, h.span, h.col, h.today]), [['Mon, Mar 16', 3, 2, 'date'], ['Tue, Mar 17', 3, 5, null], ['Wed, Mar 18', 3, 8, null]]);
  assert.deepEqual(people.map((h) => h.text), Array(3).fill(['Unassigned', 'Hana Seo', 'Ola Berg']).flat());
  assert.equal(people[4].name, 'Hana Seo, Tuesday, March 17, 2026');
  assert.ok([...days, ...people].every((h) => h.role === 'columnheader'));
  assert.equal(await tab.getAttribute('.fs-sched-tg', 'aria-colcount'), '10');
  const edges = await tab.evaluate(() => {
    const left = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().left);
    return [left('.fs-sched-over'), left('.fs-sched-col').filter((_, i) => i % 3 === 0)];
  });
  edges[0].forEach((x, i) => assert.ok(Math.abs(x - edges[1][i]) < 1, `day ${i} starts at its first column: ${x}, ${edges[1][i]}`));
  assert.equal(await tab.$$eval('.fs-sched-now', (l) => l.length), 3, 'the now line is in the columns of today alone');
  await tab.addScriptTag({ content: axeSource });
  const axe = await tab.evaluate(() => window.axe.run(document.querySelector('.fs-sched'), { resultTypes: ['violations'] }));
  assert.deepEqual(axe.violations.map((v) => `${v.id}: ${v.nodes[0].html}`), []);
  await close(tab);

  const other = await open('resources=2&columns=resource,3&date=2026-03-16');
  const [who, when] = await heads(other);
  assert.deepEqual(who.map((h) => [h.text, h.span]), [['Unassigned', 3], ['Hana Seo', 3], ['Ola Berg', 3]]);
  assert.deepEqual(when.slice(3, 6).map((h) => [h.text, h.name, h.today]), [['Mon 16', 'Monday, March 16, 2026, Hana Seo', 'date'], ['Tue 17', 'Tuesday, March 17, 2026, Hana Seo', null], ['Wed 18', 'Wednesday, March 18, 2026, Hana Seo', null]]);
  assert.deepEqual(await boxes(other, 'Beta'), [7], 'Tuesday of Ola Berg');
  await close(other);

  const week = await open('resources=2&columns=date,0,40');
  assert.equal((await heads(week))[0].length, 7, 'the week without a range');
  assert.ok((await week.$$eval('.fs-seg-item[data-view]', (l) => l.map((b) => b.textContent))).includes('Resource columns'));
  await week.click('button[aria-label="Next period"]');
  assert.equal((await heads(week))[0][0].text, 'Mon, Mar 23');
  await close(week);
  const plain = await open('resources=2&view=units');
  assert.ok(!(await plain.$$('.fs-seg-item[data-view="units-period"]')).length, 'no button without the option');
  await close(plain);
});

for (const order of ['date', 'resource']) {
  test(`${order}: a drag to another day and another person writes both once, and one undo takes both back`, { skip }, async () => {
    const tab = await open(`resources=2&columns=${order},3`);
    const col = (day, person) => (order === 'date' ? day * 3 + person : person * 3 + day);
    const was = await record(tab, 'Alpha');
    const n = await tx(tab);
    await drag(tab, await spot(tab, col(0, 1), 9.5), await spot(tab, col(2, 2), 11.5));
    const ghost = await tab.$$eval('.fs-sched-ghost', (l) => l.map((g) => [Number(g.parentElement.dataset.day), g.textContent.replace(/\u202f/g, ' ')]));
    assert.deepEqual(ghost, [[col(2, 2), '11:00 AM to 12:00 PM']]);
    await tab.mouse.up();
    await frames(tab);
    const now = await record(tab, 'Alpha');
    assert.deepEqual([now.start, now.end, now.assignees.map((a) => a.resource)], [at(2, 11), at(2, 12), ['p1']]);
    assert.equal(await tx(tab), n + 1, 'one transaction');
    assert.equal(await live(tab), 'Moved Alpha to Ola Berg, Wednesday, March 18, 11:00 AM to 12:00 PM');
    assert.equal(await tab.evaluate(() => Number(document.activeElement.dataset.row)), col(2, 2), 'focus follows it');
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await record(tab, 'Alpha'), was);

    await drag(tab, await spot(tab, col(0, 1), 9.5), await spot(tab, col(1, 1), 9.5));
    await tab.mouse.up();
    await frames(tab);
    const day = await record(tab, 'Alpha');
    assert.deepEqual([day.start, day.assignees.map((a) => a.resource)], [at(1, 9), ['p0']], 'another day of the same person leaves the person');
    await close(tab);
  });
}

test('the keys: the slot and events go across columns, with Control to the next day, and a move takes both', { skip }, async () => {
  const tab = await open('resources=2&columns=date,3');
  await tab.focus('.fs-sched-slot');
  assert.equal(await focused(tab), 'Time slot, Unassigned, Monday, March 16, 7:00 AM to 7:15 AM');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await focused(tab), 'Time slot, Hana Seo, Monday, March 16, 7:00 AM to 7:15 AM');
  await tab.keyboard.press('Control+ArrowRight');
  assert.equal(await focused(tab), 'Time slot, Hana Seo, Tuesday, March 17, 7:00 AM to 7:15 AM');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await focused(tab), 'Time slot, Ola Berg, Monday, March 16, 7:00 AM to 7:15 AM');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^New event, Ola Berg, Monday, March 16, .*left and right arrows move to the next column, with Control or Command to the same column of the next day or resource\. Enter/);
  await tab.keyboard.press('Control+ArrowRight');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const made = await tab.evaluate(() => window.store.get('new0'));
  assert.deepEqual([made.start, made.assignees.map((a) => a.resource)], [at(1, 7), ['p1']]);

  await tab.focus('.fs-sched-ev[data-key^="Alpha@"]');
  await tab.keyboard.press('ArrowRight');
  assert.match(await focused(tab), /Tuesday, March 17, .*, Ola Berg/, 'the nearest event of the next column that has one');
  await tab.keyboard.press('ArrowLeft');
  assert.match(await focused(tab), /Alpha/);
  const n = await tx(tab);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Control+ArrowRight');
  assert.equal(await live(tab), 'Alpha, Hana Seo, Tuesday, March 17, 9:00 AM to 10:00 AM');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await live(tab), 'Alpha, Ola Berg, Tuesday, March 17, 9:15 AM to 10:15 AM');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const moved = await record(tab, 'Alpha');
  assert.deepEqual([moved.start, moved.assignees.map((a) => a.resource), await tx(tab)], [at(1, 9.25), ['p1'], n + 1]);
  await tab.evaluate(() => window.store.undo());
  assert.equal((await record(tab, 'Alpha')).start, at(0, 9));

  // Up past midnight would leave the column's day.
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), ev('Early', at(1, 0), at(1, 1), ['p0']));
  await tab.focus('.fs-sched-ev[data-key^="Early@"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  assert.match(await live(tab), /^Start of the units-period view\. Early/);
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Move cancelled');
  await close(tab);
});

test('a blocked time of another day is refused by key and by drop', { skip }, async () => {
  const tab = await open('resources=1&columns=date,3&blocked=1', [ev('Alpha', at(0, 9), at(0, 10), ['p0']), ev('Late', at(0, 13.5), at(0, 14.5), ['p0'])]);
  const blocked = await tab.$$eval('.fs-sched-col', (l) => l.map((c) => c.querySelectorAll('.fs-sched-blocked').length));
  assert.ok(blocked.some(Boolean), 'the block is hatched in its columns');
  const n = await tx(tab);
  const hatch = await tab.evaluate(() => {
    const b = document.querySelector('.fs-sched-blocked');
    const c = b.parentElement.getBoundingClientRect();
    return { col: Number(b.parentElement.dataset.day), hour: ((b.getBoundingClientRect().top - c.top) / c.height) * 24 };
  });
  await drag(tab, await spot(tab, 1, 9.5), await spot(tab, hatch.col, hatch.hour + 0.5));
  await tab.mouse.up();
  await frames(tab);
  assert.match(await live(tab), /^Not available: /);
  await tab.focus('.fs-sched-ev[data-key^="Late@"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  assert.match(await live(tab), /^Late, Unassigned, Monday/, 'another resource on its own day');
  await tab.keyboard.press('Control+ArrowRight');
  assert.match(await live(tab), /^Not available: .*March 18/);
  await tab.keyboard.press('Escape');
  assert.equal(await tx(tab), n, 'nothing written');
  await close(tab);
});

test('readOnly fixes an event, and the whole view', { skip }, async () => {
  const tab = await open('resources=2&columns=date,3&lock=Alpha');
  const n = await tx(tab);
  await drag(tab, await spot(tab, 1, 9.5), await spot(tab, 5, 9.5));
  await tab.mouse.up();
  await tab.focus('.fs-sched-ev[data-key^="Alpha@"]');
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Alpha is read only');
  assert.equal(await tx(tab), n);
  await close(tab);
  const all = await open('resources=2&columns=date,3&lock=all');
  const m = await tx(all);
  await all.focus('.fs-sched-slot');
  await all.keyboard.press('Enter');
  await all.keyboard.press('Enter');
  assert.equal(await tx(all), m, 'no event is made');
  await close(all);
});

test('whole days and the hours past midnight are drawn in each day they reach', { skip }, async () => {
  const tab = await open('resources=2&columns=date,5,80');
  assert.deepEqual(await boxes(tab, 'Offsite'), [7, 10], 'Wednesday and Thursday of Hana Seo');
  assert.deepEqual(await boxes(tab, 'Night'), [11, 14], 'Thursday and Friday of Ola Berg');
  const box = await tab.evaluate(() => {
    const r = document.querySelector('.fs-sched-allday .fs-sched-ev[data-row="7"]').getBoundingClientRect();
    const to = document.querySelector('.fs-sched-col[data-day="2"]').getBoundingClientRect();
    return { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, to: { x: to.left + to.width / 2, y: r.top + r.height / 2 } };
  });
  await drag(tab, box.from, box.to);
  assert.deepEqual(await tab.$$eval('.fs-sched-allday .fs-sched-ghost', (l) => l.map((g) => [...g.parentElement.parentElement.children].indexOf(g.parentElement) - 1)), [2, 5]);
  await tab.mouse.up();
  await frames(tab);
  const moved = await record(tab, 'Offsite');
  assert.deepEqual([moved.start, moved.end, moved.assignees.map((a) => a.resource)], [at(0), at(2), ['p1']]);
  // The part after midnight carries the whole event.
  await tab.evaluate(() => (document.querySelector('.fs-sched-tg').scrollTop = 0));
  await drag(tab, await spot(tab, 14, 1), await spot(tab, 10, 1));
  await tab.mouse.up();
  await frames(tab);
  const night = await record(tab, 'Night');
  assert.deepEqual([night.start, night.assignees.map((a) => a.resource)], [at(2, 22), ['p0']]);
  await close(tab);
});

test('hideEmpty, showDay, hiddenWeekdays and teams choose the columns and their header rows', { skip }, async () => {
  const tab = await open('resources=4&columns=date,0,0,hide&only=16,17,20');
  const [days, people] = await heads(tab);
  assert.deepEqual(days.map((h) => h.text), ['Mon, Mar 16', 'Tue, Mar 17', 'Fri, Mar 20']);
  assert.deepEqual(people.slice(0, 2).map((h) => h.text), ['Hana Seo', 'Ola Berg'], 'the two with an event on those days');
  assert.equal(people.length, 6);
  // The move takes Hana Seo's last event there, so her column goes, and focus stays with the event.
  await tab.focus('.fs-sched-ev[data-key^="Alpha@"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual((await heads(tab))[1].map((h) => h.text), ['Ola Berg', 'Ola Berg', 'Ola Berg']);
  assert.match(await focused(tab), /^.*Alpha/);
  await tab.evaluate(() => window.scheduler.next());
  assert.equal((await heads(tab))[0]?.length, 0, 'a week with none of the days draws no column');
  await tab.evaluate(() => window.scheduler.previous());
  assert.equal(await tab.$$eval('.fs-sched-slot', (l) => l.length), 1);
  await close(tab);

  const teams = await open('resources=4&teams=2&columns=date,0,30&hide=6,0');
  const [d, t, p] = await heads(teams);
  assert.equal(d.length, 5, 'no weekend');
  assert.deepEqual(t.slice(0, 3).map((h) => [h.role, h.text, h.span]), [['gridcell', '', 1], ['columnheader', 'Team 1', 3], ['columnheader', 'Team 2', 3]]);
  assert.equal(p.length, 35);
  await close(teams);
  const turned = await open('resources=4&teams=2&columns=resource,2,60');
  const rows = await heads(turned);
  assert.deepEqual(rows.map((r) => r.length), [3, 7, 14]);
  assert.deepEqual(rows[0].map((h) => [h.text, h.span]), [['', 2], ['Team 1', 6], ['Team 2', 6]]);
  await close(turned);
});

test('140 columns scroll across, only those near the window are drawn, and a key brings the next into view', { skip }, async () => {
  const tab = await open('resources=19&columns=date');
  const drawn = () => tab.evaluate(() => [[...document.querySelectorAll('.fs-sched-col')].map((c) => Number(c.dataset.day)), [...document.querySelectorAll('.fs-sched-over')].map((h) => h.textContent)]);
  const [cols, days] = await drawn();
  assert.ok(cols.length < 16, `${cols.length} of 140 columns`);
  assert.deepEqual(days, ['Mon, Mar 16']);
  await tab.evaluate(() => (document.querySelector('.fs-sched-tg').scrollLeft = 55 * 120));
  await frames(tab);
  const [mid, over] = await drawn();
  assert.ok(mid.includes(55) && mid.length < 16, String(mid));
  assert.deepEqual(over, ['Wed, Mar 18', 'Thu, Mar 19']);
  const at55 = await tab.evaluate(() => {
    const g = document.querySelector('.fs-sched-tg').getBoundingClientRect();
    return { label: document.querySelector('.fs-sched-over > span').getBoundingClientRect().left - g.left, col: document.querySelector('.fs-sched-col[data-day="60"]').getBoundingClientRect().left, head: document.querySelectorAll('.fs-sched-over')[1].getBoundingClientRect().left };
  });
  assert.ok(at55.label >= 56 && at55.label < 70, `the day stays readable at the edge: ${at55.label}`);
  assert.ok(Math.abs(at55.col - at55.head) < 1, 'Thursday starts at its first column');
  await tab.evaluate(() => (document.querySelector('.fs-sched-tg').scrollLeft = 0));
  await frames(tab);
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('Control+ArrowRight');
  await tab.keyboard.press('Control+ArrowRight');
  assert.match(await focused(tab), /^Time slot, Unassigned, Wednesday/);
  assert.ok((await drawn())[0].includes(40));
  await close(tab);
  const wide = await open('resources=2&columns=date,3,200');
  assert.equal(await wide.$eval('.fs-sched-col', (c) => c.offsetWidth), 200, 'minColumnWidth');
  await close(wide);
});

test('right to left: the first column is at the right and Left goes to the next', { skip }, async () => {
  const tab = await open('resources=2&columns=date,3', FIXTURE, 'scheduler-rtl');
  const x = await tab.$$eval('.fs-sched-over', (l) => l.map((h) => h.getBoundingClientRect().left));
  assert.ok(x[0] > x[1] && x[1] > x[2], String(x));
  const [from, to] = [await spot(tab, 1, 9.5), await spot(tab, 5, 9.5)];
  assert.ok(from.x > to.x);
  await drag(tab, from, to);
  await tab.mouse.up();
  await frames(tab);
  const moved = await record(tab, 'Alpha');
  assert.deepEqual([moved.start, moved.assignees.map((a) => a.resource)], [at(1, 9), ['p1']]);
  await tab.focus('.fs-sched-slot');
  const before = await tab.evaluate(() => Number(document.activeElement.closest('.fs-sched-col').dataset.day));
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.evaluate(() => Number(document.activeElement.closest('.fs-sched-col').dataset.day)), before + 1);
  await close(tab);
});

for (const page of ['react', 'vue', 'svelte', 'angular']) {
  test(`${page}: unitsPeriod reaches the view`, { skip }, async () => {
    const tab = await open('resources=2&columns=resource,2', FIXTURE, `scheduler-${page}`);
    assert.deepEqual((await heads(tab)).map((r) => r.length), [3, 6]);
    await close(tab);
  });
}
