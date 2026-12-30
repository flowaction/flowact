// The Timeline view's item editor (timeline-view.html): a double click, a double tap or F2 opens the dates and lane of
// one item in a modal dialog, and typing there moves it, resizes it, changes its lane and dates a record that has none,
// with no drag at all (WCAG 2.5.7). Save writes one transaction through the same path as a drop, so `readOnly`,
// `canDrop`, overlap and store refusals hold, and `onOpen` with `preventDefault()` keeps the view's own editor shut.
// `fill` on a date input stands for typing it, as the other editor checks do: the native input takes a different key
// sequence in each browser. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

async function open(search = '', context = undefined) {
  const tab = await (context ? context.newPage() : browser.newPage({ viewport: { width: 1280, height: 720 } }));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/timeline-view.html${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-lane'));
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const task = (id, start, end, who) => ({ id, title: `Task ${id}`, start, end, ...(who && { who: who.map((resource) => ({ resource })) }) });
const seed = (tab, records) => tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
/** Records every transaction as the id and the field names it changed, as the drag checks do. */
const watch = (tab) =>
  tab.evaluate(() => {
    window.txs = [];
    const changed = (c) => Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort();
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: changed(c) }))));
  });
const state = (tab, id) => tab.evaluate((i) => ({ txs: window.txs, record: window.store.get(i), status: document.querySelector('.fs-tl [role=status]').textContent }), id);

const dialog = (tab) =>
  tab.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    if (!d) return null;
    return {
      modal: d.matches(':modal'),
      heading: d.querySelector('h2')?.textContent,
      named: d.querySelector('h2')?.id === d.getAttribute('aria-labelledby'),
      fields: [...d.querySelectorAll('input,select')].map((c) => [c.getAttribute('aria-label') ?? c.labels?.[0]?.textContent, c.value]),
      buttons: [...d.querySelectorAll('button')].filter((b) => b.textContent).map((b) => b.textContent),
      error: d.querySelector('[role=alert]').textContent,
      inside: d.contains(document.activeElement),
    };
  });
const field = (tab, name) => tab.getByLabel(name, { exact: true });
const save = (tab) => tab.getByRole('button', { name: 'Save', exact: true }).click();
const gone = (tab) => tab.waitForSelector('dialog[open]', { state: 'detached' });

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

test('a double click opens the dates and lane of an item, and typing them moves and resizes it in one transaction', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);

  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  assert.deepEqual(await dialog(tab), {
    modal: true,
    heading: 'Edit Task a',
    named: true,
    fields: [
      ['Dates start', '2026-03-05'],
      // The end is the last day the item covers, not the day after it.
      ['Dates end', '2026-03-06'],
      ['Lane', '1'],
    ],
    buttons: ['Remove dates', 'Cancel', 'Save'],
    error: '',
    inside: true,
  });
  assert.deepEqual(await axe(tab), [], 'axe with the editor open');

  await field(tab, 'Dates start').fill('2026-03-09');
  await field(tab, 'Dates end').fill('2026-03-12');
  await save(tab);
  await gone(tab);
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['end', 'start'] }]], 'one transaction, the time fields only');
  assert.deepEqual([s.record.start, s.record.end, s.status], ['2026-03-09', '2026-03-12', 'Moved: Task a, Mar 9 – 12, 2026, Hana Seo']);
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'a')).record, task('a', '2026-03-05', '2026-03-06', ['p0']));

  // The end alone is a resize.
  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Dates end').fill('2026-03-11');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'a');
  assert.deepEqual([s.txs.at(-1), s.record.start, s.record.end], [[{ id: 'a', keys: ['end'] }], '2026-03-05', '2026-03-11'], 'only the end was written');
  await close(tab);
});

test('the lane select moves the item to another lane, and a save with nothing changed writes nothing', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(tab);

  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  await tab.locator('dialog[open] select').selectOption({ label: 'Ola Berg' });
  await save(tab);
  await gone(tab);
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['who'] }]], 'one transaction, the lane field only');
  assert.deepEqual([s.record.who, s.status], [[{ resource: 'p1' }], 'Moved: Task a, Mar 5 – 6, 2026, Ola Berg']);
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');

  // Open and save with nothing touched: no write, and the dialog closes.
  await tab.locator('.fs-tl-item').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  await save(tab);
  await gone(tab);
  s = await state(tab, 'a');
  assert.equal(s.txs.length, 2, 'the undo is the second transaction, the empty save none');
  await close(tab);
});

test('a record with no dates is dated by typing in the same editor, and leaves the list', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('u', undefined, undefined, ['p1'])]);
  await watch(tab);
  assert.equal(await tab.locator('.fs-tl-ud').count(), 1, 'listed with no dates');

  await tab.locator('.fs-tl-ud').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  const shown = await dialog(tab);
  // The page's fields hold a date or a date and time, so an empty one opens as a date and time, as a drop writes one.
  assert.deepEqual([shown.heading, shown.fields.map(([name]) => name), shown.fields[2][1]], ['Edit Task u', ['Times start', 'Times end', 'Lane'], '2'], 'the lane it reads, and the times a drop would give it');
  assert.match(shown.fields[0][1], /^2026-03-\d\dT/, 'the times start in the shown month');

  await field(tab, 'Times start').fill('2026-03-18T09:00');
  await field(tab, 'Times end').fill('2026-03-20T17:00');
  await save(tab);
  await gone(tab);
  const s = await state(tab, 'u');
  assert.deepEqual(s.txs, [[{ id: 'u', keys: ['end', 'start'] }]], 'one transaction, the empty time fields only');
  assert.deepEqual([s.record.start, s.record.end, s.record.who], ['2026-03-18T09:00:00+00:00', '2026-03-20T17:00:00+00:00', [{ resource: 'p1' }]], 'dated in its own lane');
  assert.deepEqual([await tab.locator('.fs-tl-ud:visible').count(), await tab.locator('.fs-tl-item').count()], [0, 1], 'off the list, drawn in its lane');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  await close(tab);
});

test('the editor empties the dates and the lane of an item with keys alone, and a field that will not empty keeps the dialog open and says why', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u', undefined, undefined, ['p1'])]);
  await watch(tab);

  // Keys alone: F2 on the item, then Tab to the button the list has no need of.
  await tab.locator('.fs-tl-item').first().focus();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  await tab.getByRole('button', { name: 'Remove dates', exact: true }).press('Enter');
  await gone(tab);
  let s = await state(tab, 'a');
  assert.deepEqual(s.txs, [[{ id: 'a', keys: ['end', 'start', 'who'] }]], 'one transaction: the time fields and the lane');
  assert.deepEqual([s.record.start, s.record.end, s.record.who, s.status], [null, null, [], 'Moved: Task a has no dates']);
  assert.deepEqual(await tab.locator('.fs-tl-ud:visible').allInnerTexts(), ['Task a', 'Task u'], 'on the list, in store order');
  assert.equal(await tab.evaluate(() => window.store.undo()?.changes.length), 1, 'one undo step');
  assert.deepEqual((await state(tab, 'a')).record, task('a', '2026-03-05', '2026-03-06', ['p0']));

  await tab.locator('.fs-tl-ud').first().dblclick();
  await tab.waitForSelector('dialog[open]');
  assert.deepEqual((await dialog(tab)).buttons, ['Cancel', 'Save'], 'a record that has no dates is offered none to remove');
  await tab.keyboard.press('Escape');
  await gone(tab);
  assert.deepEqual(await axe(tab), [], 'axe after the edits');
  await close(tab);

  // `?fields=keep`: the start keeps its value when written empty, as a column a database marks NOT NULL.
  const kept = await open('?tasks=0&people=2&fields=keep');
  await seed(kept, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(kept);
  await kept.locator('.fs-tl-item').first().dblclick();
  await kept.waitForSelector('dialog[open]');
  await kept.getByRole('button', { name: 'Remove dates', exact: true }).click();
  assert.deepEqual([(await dialog(kept)).error, await kept.evaluate(() => window.txs.length)], ['Not moved: Task a keeps its dates', 0], 'the dialog stays open with the reason and writes nothing');
  s = await state(kept, 'a');
  assert.deepEqual([s.record.start, s.record.end, s.record.who], ['2026-03-05', '2026-03-06', [{ resource: 'p0' }]], 'the lane is not written either');
  await close(kept);

  // `?block=undated`: `canDrop` refuses the place with no dates and allows every other.
  const blocked = await open('?tasks=0&people=2&block=undated');
  await seed(blocked, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(blocked);
  await blocked.locator('.fs-tl-item').first().dblclick();
  await blocked.waitForSelector('dialog[open]');
  await blocked.getByRole('button', { name: 'Remove dates', exact: true }).click();
  assert.deepEqual([(await dialog(blocked)).error, await blocked.evaluate(() => window.txs.length)], ['Task a cannot go here', 0], 'canDrop refuses it');
  assert.deepEqual(await blocked.evaluate(() => window.drops.at(-1)), { record: 'a', to: { lane: null } }, 'asked with no times and no lane');
  await close(blocked);
});

test('F2 opens the editor from an item and from the list, Escape closes it without a write, and focus goes back', { skip }, async () => {
  const tab = await open('?tasks=0&people=2');
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0']), task('u', undefined, undefined, ['p1'])]);
  await watch(tab);

  await tab.locator('.fs-tl-item').first().focus();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  assert.equal((await dialog(tab)).heading, 'Edit Task a');
  await tab.keyboard.press('Escape');
  await gone(tab);
  assert.deepEqual(await tab.evaluate(() => [window.txs.length, document.activeElement?.className]), [0, 'fs-tl-item'], 'nothing written, focus back on the item');

  // The whole move by keys alone: F2, type, Tab to Save, Enter.
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  await field(tab, 'Dates start').fill('2026-03-07');
  await field(tab, 'Dates end').fill('2026-03-08');
  await tab.getByRole('button', { name: 'Save', exact: true }).focus();
  await tab.keyboard.press('Enter');
  await gone(tab);
  let s = await state(tab, 'a');
  assert.deepEqual([s.txs, s.record.start, s.record.end], [[[{ id: 'a', keys: ['end', 'start'] }]], '2026-03-07', '2026-03-08']);

  await tab.locator('.fs-tl-ud').first().focus();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('dialog[open]');
  assert.equal((await dialog(tab)).heading, 'Edit Task u');
  await tab.keyboard.press('Escape');
  await gone(tab);
  s = await state(tab, 'u');
  assert.deepEqual([s.txs.length, s.record.start], [1, undefined], 'the list entry wrote nothing');
  await close(tab);
});

test('a double tap opens the editor on a touch screen', { skip: skip || browserName() !== 'chromium' }, async () => {
  // Chrome alone: Firefox under Playwright has no touch emulation, and its WebKit never raises a click's `detail`
  // past 1 for a tap, so two taps there fire no `dblclick` at all (a real iOS Safari does). `touch.test.mjs` drives
  // every other touch gesture through Chrome's CDP for the same reason.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const tab = await open('?tasks=0&people=2', context);
  await seed(tab, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  const box = tab.locator('.fs-tl-item').first();
  await box.tap();
  await box.tap();
  await tab.waitForSelector('dialog[open]');
  assert.equal((await dialog(tab)).heading, 'Edit Task a');
  await tab.keyboard.press('Escape');
  await gone(tab);
  await close(tab);
  await context.close();
});

test('the editor honours readOnly, canDrop and overlap: a locked item opens none, a refused save stays open and says why', { skip }, async () => {
  const locked = await open('?tasks=0&people=2&lock=a');
  await seed(locked, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(locked);
  await locked.locator('.fs-tl-item').first().dblclick();
  assert.equal(await dialog(locked), null, 'no editor on a locked record');
  await locked.locator('.fs-tl-item').first().focus();
  await locked.keyboard.press('F2');
  assert.deepEqual([await dialog(locked), (await state(locked, 'a')).status], [null, 'Task a is read only'], 'F2 says why');
  await close(locked);

  // `?block=<wall minute>`: every place at or after March 20 is refused.
  const blocked = await open(`?tasks=0&people=2&block=${Date.UTC(2026, 2, 20) / 60000}`);
  await seed(blocked, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await watch(blocked);
  await blocked.locator('.fs-tl-item').first().dblclick();
  await blocked.waitForSelector('dialog[open]');
  await field(blocked, 'Dates start').fill('2026-03-21');
  await field(blocked, 'Dates end').fill('2026-03-22');
  await save(blocked);
  assert.deepEqual([(await dialog(blocked)).error, await blocked.evaluate(() => window.txs.length)], ['Task a cannot go here', 0], 'the dialog stays open with the reason and writes nothing');
  // The same editor still saves a place `canDrop` allows.
  await field(blocked, 'Dates start').fill('2026-03-10');
  await field(blocked, 'Dates end').fill('2026-03-11');
  await save(blocked);
  await gone(blocked);
  assert.deepEqual((await state(blocked, 'a')).record.start, '2026-03-10');
  await close(blocked);
});

test('onOpen reports the gesture, and its preventDefault keeps the view from opening the editor', { skip }, async () => {
  const reported = await open('?tasks=0&people=2&open');
  await seed(reported, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await reported.locator('.fs-tl-item').first().dblclick();
  await reported.waitForSelector('dialog[open]');
  assert.deepEqual(await reported.evaluate(() => window.opens.map((o) => [o.id, o.part, o.type])), [['a', 'item', 'dblclick']], 'the app heard the gesture, and the editor opened too');
  await reported.keyboard.press('Escape');
  await close(reported);

  const prevented = await open('?tasks=0&people=2&open=prevent');
  await seed(prevented, [task('a', '2026-03-05', '2026-03-06', ['p0'])]);
  await prevented.locator('.fs-tl-item').first().dblclick();
  assert.deepEqual([await dialog(prevented), await prevented.evaluate(() => window.opens.length)], [null, 1], 'the app took the gesture: no editor');
  await close(prevented);
});
