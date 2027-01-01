// `SchedulerOptions.filter` and `Scheduler.setFilter` on scheduler.html, the vanilla page and the four wrapper pages
// (scheduler-setup.ts, `?filter=<text>` and `demo.filter(text)`, both over the event title). Fixtures are added
// through the page's store on `?events=0`, in the anchor week of Monday 2026-03-16. The rules: a record that fails the
// filter draws no box in any view, every occurrence of a series goes with its record, an all-day event goes without
// taking the timed ones of its day, the shown range does not move, a selected record it hides stays selected and is
// not reported, focus leaves the box it hid, and the record still books its resource, so `refuseOverlap` still refuses
// a move onto it. A drag or keyboard move goes on through a filter that keeps the event it holds and ends out loud
// through one that hides it, so a React render that passes a new inline filter mid-drag costs the drag nothing.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'scheduler.html' : `scheduler-${fw}.html`);

/**
 * Three events whose title starts with Alpha and two whose title starts with Beta: a timed pair on the Monday, a
 * daily series, an all-day Beta over Wednesday and Thursday, and an Alpha on the Tuesday.
 */
const FIXTURE = [
  { id: 'a1', title: 'Alpha review', start: at(0, 9), end: at(0, 10) },
  { id: 'b1', title: 'Beta sync', start: at(0, 11), end: at(0, 12) },
  { id: 'a2', title: 'Alpha retro', start: at(1, 9), end: at(1, 10) },
  { id: 'b2', title: 'Beta planning', start: at(2), end: at(4), allDay: true },
  { id: 'a3', title: 'Alpha daily', start: at(0, 14), end: at(0, 14.5), rrule: 'FREQ=DAILY' },
];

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

async function open(search = '', fw = 'vanilla') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  tab.errors = errors;
  await tab.goto(`${base}/${pageOf(fw)}?events=0${search}`);
  await tab.waitForFunction(() => window.scheduler && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

/** Adds the fixture in one transaction. */
const seed = (tab, records = FIXTURE) => tab.evaluate((rs) => void window.store.transact((d) => rs.forEach((r) => d.add(r))), records);

/** The record ids drawn now, each once: one record is drawn once per occurrence and per resource row. */
const shown = (tab) =>
  tab.evaluate(() =>
    [...new Set([...document.querySelectorAll('.fs-sched-ev[data-key],.fs-sched-agenda-row[data-key]')].filter((e) => !e.closest('[hidden]')).map((e) => e.dataset.key.split('@')[0]))].sort(),
  );
/** Every drawn box of record `id`, as `data-key`. */
const boxesOf = (tab, id) => tab.evaluate((id) => [...document.querySelectorAll(`.fs-sched-ev[data-key^="${id}@"]`)].filter((e) => !e.closest('[hidden]')).map((e) => e.dataset.key), id);
const setFilter = async (tab, text) => {
  await tab.evaluate((t) => window.demo.filter(t ?? undefined), text ?? null);
  await frames(tab);
};
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);

test('a record that fails the filter draws no box, in every view, and clearing the filter brings it back', { skip }, async () => {
  for (const view of ['week', 'day', 'month', 'agenda', 'week-agenda']) {
    const tab = await open(`&view=${view}`);
    await seed(tab);
    await frames(tab);
    const all = await shown(tab);
    await setFilter(tab, 'Alpha');
    const kept = await shown(tab);
    assert.ok(all.includes('b1'), `${view}: the Beta events are drawn without a filter`);
    assert.deepEqual(kept.filter((id) => id.startsWith('b')), [], `${view}: no Beta box, drawn ${kept.join(',')}`);
    assert.deepEqual(kept, all.filter((id) => id.startsWith('a')), `${view}: the Alpha events stay`);
    await setFilter(tab, undefined);
    assert.deepEqual(await shown(tab), all, `${view}: clearing the filter draws them again`);
    await close(tab);
  }
});

test('the year view marks only the days of the events that pass', { skip }, async () => {
  const tab = await open('&view=year');
  await seed(tab);
  await frames(tab);
  // Marked days and the events each holds, as the year view counts them.
  const days = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ycell[data-count]')].map((e) => Number(e.dataset.count)));
  assert.ok((await days()).length > 3, 'days are marked without a filter');
  await setFilter(tab, 'Beta');
  // Beta sync on the Monday, and the two-day all-day Beta on the Wednesday and Thursday.
  assert.deepEqual(await days(), [1, 1, 1], 'three days, one event each');
  await setFilter(tab, undefined);
  assert.ok((await days()).length > 3, 'clearing the filter marks them again');
  await close(tab);
});

test('a filter given at creation applies to the first draw', { skip }, async () => {
  const tab = await open('&filter=Beta');
  await seed(tab);
  await frames(tab);
  assert.deepEqual(await shown(tab), ['b1', 'b2'], 'only the Beta events');
  await close(tab);
});

test('a series goes with its record: every occurrence of it, not one', { skip }, async () => {
  const tab = await open('&view=week');
  await seed(tab);
  await frames(tab);
  assert.equal((await boxesOf(tab, 'a3')).length, 7, 'the daily series draws one box a day');
  await setFilter(tab, 'Beta');
  assert.deepEqual(await boxesOf(tab, 'a3'), [], 'the whole series goes, not one occurrence');
  await setFilter(tab, 'Alpha daily');
  assert.equal((await boxesOf(tab, 'a3')).length, 7, 'and comes back whole');
  await close(tab);
});

test('an all-day event goes without taking the timed events of its days', { skip }, async () => {
  const tab = await open('&view=week');
  await seed(tab);
  await frames(tab);
  const allDay = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-allday .fs-sched-ev[data-key]')].map((e) => e.dataset.key.split('@')[0]));
  assert.deepEqual(await allDay(), ['b2'], 'the all-day row holds the Beta event');
  await setFilter(tab, 'Alpha');
  assert.deepEqual(await allDay(), [], 'the all-day row is empty');
  assert.ok((await shown(tab)).includes('a3'), 'the timed events of the same days stay');
  await close(tab);
});

test('the shown range does not move, and the next range is filtered too', { skip }, async () => {
  const tab = await open('&view=week');
  await seed(tab, [...FIXTURE, { id: 'b3', title: 'Beta next week', start: at(8, 9), end: at(8, 10) }]);
  await frames(tab);
  const where = () => tab.evaluate(() => [window.scheduler.getView(), window.scheduler.getDate(), window.scheduler.getRange().from, window.scheduler.getRange().to]);
  const before = await where();
  await setFilter(tab, 'Alpha');
  assert.deepEqual(await where(), before, 'the view, date and range are the ones it had');
  await tab.evaluate(() => window.scheduler.next());
  await frames(tab);
  assert.deepEqual(await shown(tab), ['a3'], 'the next week shows only the series, not the Beta event in it');
  await close(tab);
});

test('a selected record the filter hides stays selected, is not reported, and is marked again when it comes back', { skip }, async () => {
  const tab = await open('&view=week');
  await seed(tab);
  await frames(tab);
  await tab.evaluate(() => window.scheduler.setSelection(['a1', 'b1']));
  await frames(tab);
  const marked = () => tab.evaluate(() => [...new Set([...document.querySelectorAll('.fs-sched-ev[data-selected]')].map((e) => e.dataset.key.split('@')[0]))].sort());
  assert.deepEqual(await marked(), ['a1', 'b1'], 'both are marked');
  const reported = await tab.evaluate(() => window.selections.length);
  await setFilter(tab, 'Alpha');
  assert.deepEqual(await tab.evaluate(() => window.scheduler.getSelection()), ['a1', 'b1'], 'the selection is the one it had');
  assert.deepEqual(await marked(), ['a1'], 'only the box still drawn carries the mark');
  assert.equal(await tab.evaluate(() => window.selections.length), reported, 'onSelectionChange is not fired');
  await setFilter(tab, undefined);
  assert.deepEqual(await marked(), ['a1', 'b1'], 'the record comes back marked');
  await close(tab);
});

test('focus on an event the filter hides moves inside the scheduler, and a keyboard move of it ends', { skip }, async () => {
  const tab = await open('&view=week');
  await seed(tab);
  await frames(tab);
  await tab.click('.fs-sched-ev[data-key^="b1@"]');
  assert.match(await tab.evaluate(() => document.activeElement?.dataset.key ?? ''), /^b1@/, 'the Beta box has focus');
  // Enter picks the event up for a keyboard move; the filter then takes the box it was drawn in.
  await tab.keyboard.press('Enter');
  await setFilter(tab, 'Alpha');
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-sched')?.contains(document.activeElement)), 'focus is still in the scheduler');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0, 'the move ended with no ghost left');
  assert.deepEqual(await tab.evaluate(() => window.store.get('b1')), FIXTURE[1], 'the move wrote nothing');
  await close(tab);
});

test('a record the filter hides still books its resource, so refuseOverlap still refuses a move onto it', { skip }, async () => {
  // `?overlap=1` refuses a write that books a person past their capacity at once; p0 and p1 take one event each.
  const tab = await open('&view=resource-day&resources=4&overlap=1&filter=Alpha');
  const assigned = (id, title, who) => ({ id, title, start: at(0, 13), end: at(0, 14), assignees: who.map((resource) => ({ resource })) });
  await seed(tab, [assigned('a1', 'Alpha review', ['p0']), assigned('b1', 'Beta sync', ['p1'])]);
  await frames(tab);
  assert.deepEqual(await shown(tab), ['a1'], 'only the Alpha event is drawn');
  // The editor's resource field makes the move with no drag, judged by the same rules as a drop.
  await tab.dblclick('.fs-sched-ev[data-key^="a1@"]');
  await tab.selectOption('.fs-sched-editor select[name=resource]', { index: 2 });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.match(await tab.$eval('.fs-sched-editor [role=alert]', (e) => e.textContent), /would overlap/, 'the hidden event still books p1');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await tab.evaluate(() => window.store.get('a1').assignees), [{ resource: 'p0' }], 'nothing written');
  await close(tab);
});

test('the four wrappers pass filter through the setter: the same scheduler, its scroll and its selection kept', { skip }, async () => {
  for (const fw of WRAPPERS) {
    const tab = await open('&view=week', fw);
    await seed(tab);
    await frames(tab);
    await tab.evaluate(() => {
      window.firstRoot = document.querySelector('.fs-sched');
      document.querySelector('.fs-sched-tg').scrollTop = 120;
      window.scheduler.setSelection(['a1', 'b1']);
    });
    await frames(tab);
    await setFilter(tab, 'Alpha');
    const out = await tab.evaluate(() => ({
      same: document.querySelector('.fs-sched') === window.firstRoot,
      count: document.querySelectorAll('.fs-sched').length,
      scroll: document.querySelector('.fs-sched-tg').scrollTop,
      selection: window.scheduler.getSelection(),
    }));
    assert.deepEqual([out.same, out.count, out.scroll], [true, 1, 120], `${fw}: one scheduler, its scroll kept`);
    assert.deepEqual(out.selection, ['a1', 'b1'], `${fw}: the selection is kept`);
    assert.deepEqual(await shown(tab), ['a1', 'a2', 'a3'], `${fw}: only the Alpha events`);
    await setFilter(tab, undefined);
    assert.deepEqual(await shown(tab), ['a1', 'a2', 'a3', 'b1', 'b2'], `${fw}: clearing the prop draws them again`);
    assert.deepEqual(tab.errors, [], fw);
    await tab.close();
  }
});

/** Picks `a1` up for a keyboard move in the week view. */
async function holding(tab) {
  await seed(tab);
  await frames(tab);
  await tab.click('.fs-sched-ev[data-key^="a1@"]');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /Alpha review/, 'the move announced the event');
}
const ghosts = (tab) => tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length);

test('a move goes on through a filter that keeps the event it holds', { skip }, async () => {
  const tab = await open('&view=week');
  await holding(tab);
  await setFilter(tab, 'Alpha');
  assert.equal(await ghosts(tab), 1, 'the move kept its ghost through the redraw');
  // The pick-up text itself offers Escape to cancel, so the cancelled text is what must be absent.
  assert.match(await live(tab), /^Moving Alpha review\./, 'the move is still announced as running');
  // The move still takes keys and still writes, so the filter cost it nothing.
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.notEqual(await tab.evaluate(() => window.store.get('a1').start), FIXTURE[0].start, 'the move wrote the new time');
  await close(tab);
});

test('a move ends out loud when the filter hides the event it holds', { skip }, async () => {
  const tab = await open('&view=week');
  await holding(tab);
  await setFilter(tab, 'Beta');
  assert.equal(await live(tab), 'Move cancelled', 'the move was cancelled out loud');
  assert.equal(await ghosts(tab), 0, 'no ghost is left');
  assert.deepEqual(await shown(tab), ['b1', 'b2'], 'the moved event is gone');
  assert.deepEqual(await tab.evaluate(() => window.store.get('a1')), FIXTURE[0], 'the move wrote nothing');
  await close(tab);
});

test('a React render that passes a new inline filter does not end a drag', { skip }, async () => {
  // The React page writes `filter={titleHas(text)}`, so every render passes a new function, as an app's markup does.
  const tab = await open('&view=week&filter=Alpha', 'react');
  await seed(tab);
  await frames(tab);
  const box = await (await tab.$('.fs-sched-ev[data-key^="a1@"]')).boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x, y + 60, { steps: 4 });
  assert.equal(await ghosts(tab), 1, 'the drag drew a ghost');
  // The parent renders again with no prop value changed, only the filter's identity.
  await tab.evaluate(() => window.demo.bump());
  await frames(tab);
  assert.equal(await ghosts(tab), 1, 'the render left the drag running');
  await tab.mouse.up();
  await frames(tab);
  assert.notEqual(await tab.evaluate(() => window.store.get('a1').start), FIXTURE[0].start, 'the drop wrote the new time');
  assert.deepEqual(await shown(tab), ['a1', 'a2', 'a3'], 'the filter still holds');
  await close(tab);
});
