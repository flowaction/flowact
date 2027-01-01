// One occurrence of a repeating event moved to another resource: by a pointer drag, by keys, from the units view and in
// the event editor. The scope question decides what is written, "this event" writes an exception record with its own
// resources in one undo step, and the exception moves again as any event does. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MONDAY = Date.UTC(2026, 2, 16);
const SERIES = { id: 's', title: 'Standup', start: MONDAY + 9 * HOUR, end: MONDAY + 10 * HOUR, rrule: 'FREQ=DAILY;COUNT=3', assignees: [{ resource: 'p0' }] };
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
async function open(view) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 700 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/scheduler.html?events=0&resources=4&view=${view}`);
  await tab.waitForFunction(() => window.scheduler?.getRange());
  await tab.evaluate((s) => window.store.transact((d) => d.add(s)), SERIES);
  await frames(tab);
  tab.tx = await tab.evaluate(() => window.txLog.length);
  return tab;
}
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const writes = async (tab) => (await tab.evaluate(() => window.txLog.length)) - tab.tx;
/** The occurrence on `day` of the week, as it is drawn in `row`. */
const sel = (key, row) => `.fs-sched-ev[data-key="${key}"][data-row="${row}"]`;
const second = `s@${SERIES.start + DAY}`;
const choose = (tab, name) => tab.click(`.fs-sched-dialog:not(.fs-sched-editor) button:text-is("${name}")`);
const EXCEPTION = { title: 'Standup', rid: { series: 's', start: SERIES.start + DAY } };

test('a drag to another row moves only that occurrence, as an exception with its own resource, in one undo step', { skip }, async () => {
  const tab = await open('resource-week');
  const from = await tab.locator(sel(second, 1)).boundingBox();
  const to = await tab.locator('.fs-sched-lane[data-row="3"]').boundingBox();
  await tab.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(from.x + from.width / 2, to.y + 10, { steps: 5 });
  assert.equal(await tab.locator('.fs-sched-lane[data-row="3"] .fs-sched-ghost').count(), 1, 'the preview is in the row under the pointer');
  await tab.mouse.up();
  await choose(tab, 'Only this event');
  await frames(tab);
  const [series, own, ...rest] = await records(tab);
  assert.deepEqual(rest, []);
  assert.deepEqual(series, SERIES, 'the series is as it was');
  assert.deepEqual({ ...own, id: '' }, { ...EXCEPTION, id: '', start: SERIES.start + DAY, end: SERIES.end + DAY, assignees: [{ resource: 'p2' }] });
  assert.equal(await writes(tab), 1, 'one undo step');
  assert.deepEqual(await tab.$$eval('.fs-sched-ev', (l) => l.map((e) => Number(e.dataset.row)).sort()), [1, 1, 3]);

  // The exception is moved back by the editor, which writes the record it has.
  await tab.locator(`.fs-sched-ev[data-row="3"]`).dblclick();
  await tab.selectOption('.fs-sched-editor select[name=resource]', { index: 1 });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await choose(tab, 'Only this event');
  await frames(tab);
  const after = await records(tab);
  assert.equal(after.length, 2);
  assert.deepEqual(after[1].assignees, [{ resource: 'p0' }]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('keys: Down goes to the next resource, and "all events" gives the series the new one', { skip }, async () => {
  const tab = await open('resource-week');
  await tab.focus(sel(second, 1));
  await tab.keyboard.press('Enter');
  const live = () => tab.evaluate(() => [...document.querySelectorAll('[aria-live]')].map((e) => e.textContent).join(' '));
  await frames(tab);
  assert.match(await live(), /up and down arrows move to another resource/);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await choose(tab, 'All events');
  await frames(tab);
  assert.deepEqual(await records(tab), [{ ...SERIES, assignees: [{ resource: 'p1' }] }]);
  assert.equal(await writes(tab), 1);
  await tab.close();
});

test('the units view: Right goes to the next column, and a refused question writes nothing', { skip }, async () => {
  const tab = await open('units');
  const first = `s@${SERIES.start}`;
  await tab.focus(sel(first, 1));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.deepEqual(await records(tab), [SERIES]);
  await tab.focus(sel(first, 1));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await choose(tab, 'Only this event');
  await frames(tab);
  const own = (await records(tab))[1];
  assert.deepEqual([own.rid, own.assignees, own.start], [{ series: 's', start: SERIES.start }, [{ resource: 'p1' }], SERIES.start + HOUR / 4]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
