// The month view of weeks (`monthWeeks`): the days and the title it shows, its steps, keys and texts, what the scene, the
// sheet and a provider of ranges get, right to left, and the option through each wrapper. The vanilla page is the package
// source bundled by esbuild (vite's); the wrappers are the demo build's pages.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const FONT = Array.from(testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 500])), name: 'TestSans' }));
const DAY = 86_400_000;
const day = (month, date) => Date.UTC(2026, month - 1, date);

let browser, server;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { createScheduler, schedulerScene, schedulerSheet } from './packages/scheduler/src/index.ts';", "export { connect, createStore } from './packages/data/src/index.ts';", "export { readFont } from './packages/export/src/index.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Events `[id, month, day, hour, length in days]`, without an hour all day; the scheduler opens on March 25, 2026. */
async function open({ events = [], options = {}, dir = 'ltr', size = [1000, 700], touch = false, served = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setContent(`<body style="margin:0"><div id="c" dir="${dir}" style="height:${size[1]}px;font:14px sans-serif"></div>`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(
    ({ events, options, served, H }) => {
      const { connect, createScheduler, createStore } = globalThis.FS;
      const records = events.map(([id, month, date, hour, days = 1, more]) => {
        const start = Date.UTC(2026, month - 1, date, hour ?? 0);
        return { id, title: id, start, end: start + (hour === undefined || hour === null ? days * 24 * H : H), allDay: hour === undefined || hour === null, ...more };
      });
      const store = createStore({ getId: (r) => r.id, records: served ? [] : records });
      Object.assign(globalThis, { store, said: [], dates: [], asked: [] });
      const provider = { async loadPeriod({ period }) { globalThis.asked.push([period.from, period.to]); return records.filter((r) => r.start < period.to && r.end > period.from); }, async save() {} };
      globalThis.scheduler = createScheduler(document.getElementById('c'), {
        store,
        fields: { start: (r) => r.start, end: (r) => r.end, allDay: (r) => r.allDay, rrule: (r) => r.rrule, exdate: (r) => r.exdate, recurrenceId: (r) => r.rid },
        writer: { newId: () => 'new', write: (r, v) => ({ ...r, ...v }) },
        title: (r) => r.title,
        create: (range) => ({ id: 'made', title: 'made', ...range }),
        locale: 'en-US',
        zone: 'UTC',
        view: 'month',
        date: Date.UTC(2026, 2, 25),
        now: () => Date.UTC(2026, 2, 25, 10),
        onDateChange: (d) => globalThis.dates.push(d),
        ...(served && { connection: connect(store, provider, { getId: (r) => r.id }) }),
        ...options,
      });
      const live = document.querySelector('[role=status]');
      new MutationObserver(() => live.textContent && globalThis.said.push(live.textContent)).observe(live, { childList: true, characterData: true, subtree: true });
    },
    { events, options, served, H: 3_600_000 },
  );
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const range = (page) => page.evaluate(() => { const r = globalThis.scheduler.getRange(); return [r.from, r.to]; });
const heard = (page, text) => page.waitForFunction((t) => globalThis.said.some((s) => s.includes(t)), text).catch(async () => assert.fail(`not said: ${text}\n${(await page.evaluate(() => globalThis.said)).join('\n')}`));
const numbers = (page) => page.$$eval('.fs-sched-num > [aria-hidden]', (all) => all.map((e) => e.textContent));
const focused = (page) => page.evaluate(() => document.activeElement.querySelector('.fs-sched-sr')?.textContent);

test('two weeks from the week of the date: the days, the title, the texts, and a step of two weeks', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 2 }, events: [['trip', 4, 4, null, 3]] });
  assert.deepEqual(await range(page), [day(3, 23), day(4, 6)]);
  assert.match(await page.textContent('.fs-toolbar-title'), /^Mar 23\s–\sApr 5, 2026$/);
  assert.deepEqual(await numbers(page), ['Mar 23', '24', '25', '26', '27', '28', '29', '30', '31', 'Apr 1', '2', '3', '4', '5']);
  assert.equal(await page.locator('[data-out]').count(), 0, 'no day is outside');
  assert.equal(await page.locator('[data-view=month]').textContent(), '2 weeks');
  await page.click('[aria-label="Next 2 weeks"]');
  assert.deepEqual(await range(page), [day(4, 6), day(4, 20)]);
  await heard(page, '2 weeks, Apr 6');
  assert.deepEqual(await page.evaluate(() => globalThis.dates), [day(4, 8)]);
  assert.equal(await page.locator('.fs-sched-ev[data-key^=trip]').count(), 1, 'the end of a trip that began before');
  await page.click('[aria-label="Previous 2 weeks"]');
  assert.deepEqual(await range(page), [day(3, 23), day(4, 6)]);
  await done(page);
});

test('six weeks keep the keys of the month, and its rows hold the events that fit', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 6 } });
  assert.equal(await page.locator('.fs-sched-week').count(), 6);
  await page.locator('.fs-sched-cell[tabindex="0"]').focus();
  for (const key of ['ArrowDown', 'ArrowDown', 'End']) await page.keyboard.press(key);
  assert.equal(await focused(page), 'Sunday, April 12');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => [globalThis.store.get('new') ?? globalThis.store.get('made')].map((r) => [r.start, r.end])), [[day(4, 13), day(4, 14)]]);
  await done(page);

  const many = await open({ options: { monthWeeks: 2 }, events: Array.from({ length: 9 }, (_, i) => [`e${i}`, 3, 25, 8 + i]) });
  assert.equal(await many.locator('.fs-sched-more').count(), 0, 'nine events fit in a tall week');
  await many.setViewportSize({ width: 1000, height: 420 });
  await many.evaluate(() => void (document.getElementById('c').style.height = '420px'));
  await many.waitForSelector('.fs-sched-more');
  await done(many);
});

test('the keys stop at the end of the weeks and say so', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 2 }, events: [['call', 4, 5, 9]] });
  await page.locator('.fs-sched-ev').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await heard(page, 'End of the 2 weeks. call, Sunday, April 5');
  await page.keyboard.press('Escape');
  await done(page);
});

test('right to left, the weeks start at the right', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 2 }, dir: 'rtl' });
  const [first, second] = await page.$$eval('.fs-sched-cell', (all) => all.slice(0, 2).map((c) => c.getBoundingClientRect().x));
  assert.ok(first > second);
  await page.locator('.fs-sched-cell[tabindex="0"]').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await focused(page), 'Thursday, March 26');
  await done(page);
});

test('the picture and the sheet hold the weeks shown, and no other day', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 2, hiddenWeekdays: [1] }, events: [['before', 3, 20, 9], ['first', 3, 24, 9], ['last', 4, 5, 9], ['after', 4, 7, 9]] });
  const out = await page.evaluate((font) => {
    const { readFont, schedulerScene, schedulerSheet } = globalThis.FS;
    const names = { cell: [], figure: [] };
    const texts = [];
    const walk = (i) => {
      if (i.role in names) names[i.role].push(i.name);
      if (i.text !== undefined) texts.push(i.text);
      i.items?.forEach(walk);
    };
    const scene = schedulerScene(globalThis.scheduler, { fonts: [readFont(new Uint8Array(font))] });
    scene.items.forEach(walk);
    const sheet = schedulerSheet(globalThis.scheduler);
    return { ...names, texts, title: scene.title, rows: sheet.rows.slice(1).map((r) => r[0]), name: sheet.name };
  }, FONT);
  assert.equal(out.cell.length, 12);
  assert.equal(out.cell.at(-1), 'Sunday, April 5');
  assert.deepEqual(out.figure.map((n) => n.split(',')[0]), ['first', 'last']);
  assert.ok(out.texts.includes('Mar 24') && out.texts.includes('Apr 1'), 'the month is on the first day and on the first of April');
  assert.match(out.title, /^Mar 23\s–\sApr 5, 2026$/);
  assert.deepEqual(out.rows, ['first', 'last']);
  assert.match(out.name, /^Mar 23/);
  await done(page);
});

test('a provider of ranges is asked for the weeks shown, then for those before and after', { skip }, async () => {
  const page = await open({ options: { monthWeeks: 2 }, served: true, events: [['far', 4, 15, 9]] });
  await page.waitForFunction(() => globalThis.asked.length >= 3);
  const asked = await page.evaluate(() => globalThis.asked);
  assert.deepEqual(asked[0], [day(3, 23), day(4, 6)]);
  assert.equal(Math.min(...asked.map(([from]) => from)), day(3, 9));
  assert.equal(Math.max(...asked.map(([, to]) => to)), day(4, 20));
  await page.click('[aria-label="Next 2 weeks"]');
  await page.waitForSelector('.fs-sched-ev[data-key^=far]');
  await done(page);
});

test('a number of weeks that is none is refused', { skip }, async () => {
  for (const monthWeeks of [0, 1.5]) await assert.rejects(open({ options: { monthWeeks } }), /whole number from 1/);
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrapper passes the options`, { skip }, async () => {
    if (!server) server = await serve(demoDist());
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/scheduler-${fw}.html?events=20&view=month&weeks=2`);
    await page.waitForFunction(() => window.scheduler?.getRange());
    assert.deepEqual(await range(page), [day(3, 16), day(3, 30)]);
    assert.equal(await page.locator('.fs-sched-week').count(), 2);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
