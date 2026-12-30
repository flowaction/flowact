// `filter` and `setFilter` of the Timeline view: a record that fails is out of the items, the undated list, the
// dependency lines and the scene, and still in the load; the focus and a running move on it end in a known place; the
// four wrappers change it without making the view again. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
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

const task = (id, title, day, more) => ({ id, title, ...(day && { start: `2026-03-${day}T00:00:00Z`, end: `2026-03-${day + 2}T00:00:00Z` }), who: [{ resource: 'p0' }], ...more });
const RECORDS = [
  task('a', 'Red one', 10),
  task('b', 'Blue two', 13, { preds: [{ source: 'a', type: 'FS' }] }),
  task('c', 'Red three', 17, { preds: [{ source: 'a', type: 'FS' }] }),
  task('u', 'Blue later'),
  task('v', 'Red later'),
  task('w', 'Red last'),
];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function open(search = '', page = 'timeline-view.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  tab.setDefaultTimeout(8000);
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}?tasks=0&people=2&calendar=0&${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-lane') && window.store);
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), RECORDS);
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const shown = (tab) =>
  tab.evaluate(() => ({
    items: [...document.querySelectorAll('.fs-tl-item')].map((e) => e.dataset.key),
    list: [...document.querySelectorAll('.fs-tl-ud')].filter((e) => !e.closest('[hidden]')).map((e) => e.dataset.undated),
    links: document.querySelectorAll('.fs-tl-links g path').length,
    load: [...document.querySelectorAll('.fs-tl-cell')].map((e) => e.getAttribute('aria-label')),
  }));
const only = async (tab, text) => {
  await tab.evaluate((t) => window.demo.filter(t), text);
  await frames(tab);
};
const focus = (tab) => tab.evaluate(() => ((e) => e.dataset.key ?? e.dataset.undated ?? e.className ?? e.tagName)(document.activeElement));

test('a record that fails is out of the items, the lines and the list, not moved into the list, and still in the load', { skip }, async () => {
  const tab = await open('load=1');
  const all = await shown(tab);
  assert.deepEqual([all.items, all.list, all.links], [['a', 'b', 'c'], ['u', 'v', 'w'], 2]);
  await only(tab, 'Red');
  const red = await shown(tab);
  assert.deepEqual([red.items, red.list, red.links], [['a', 'c'], ['v', 'w'], 1]);
  assert.ok(red.load.length > 0);
  assert.deepEqual(red.load, all.load, 'the load counts every record');
  await only(tab, 'Blue');
  assert.equal((await shown(tab)).links, 0, 'a line with a filtered end is not drawn');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'n', title: 'Red new', start: '2026-03-20T00:00:00Z', end: '2026-03-21T00:00:00Z' })));
  assert.deepEqual((await shown(tab)).items, ['b'], 'a record added later is filtered too');
  await only(tab, 'nothing');
  const none = await shown(tab);
  assert.deepEqual([none.items, none.list], [[], []]);
  await only(tab);
  assert.deepEqual((await shown(tab)).items.sort(), ['a', 'b', 'c', 'n']);
  await close(tab);
});

test('the option filters the first draw', { skip }, async () => {
  const tab = await open('filter=Blue');
  const now = await shown(tab);
  assert.deepEqual([now.items, now.list], [['b'], ['u']]);
  await close(tab);
});

test('focus on a filtered item or list entry goes to the Tab stop beside it, not to the body', { skip }, async () => {
  const tab = await open();
  await tab.locator('.fs-tl-item[data-key=b]').focus();
  await only(tab, 'Red');
  assert.equal(await focus(tab), 'fs-tl-grid', 'from an item to the grid, as when its record is removed');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await focus(tab), 'a', 'whose keys go on to an item');
  await only(tab, 'nothing');
  assert.equal(await focus(tab), 'fs-tl-grid', 'no item left: the grid');
  await only(tab);
  await tab.locator('[data-undated=u]:visible').focus();
  await only(tab, 'Red');
  assert.equal(await focus(tab), 'v', 'from a list entry to the first one left');
  await tab.locator('[data-undated=w]:visible').focus();
  await only(tab, 'last');
  assert.equal(await focus(tab), 'w', 'an entry that stays keeps the focus');
  await only(tab, 'one');
  assert.equal(await focus(tab), 'a', 'an empty list: the grid');
  assert.equal(await tab.evaluate(() => [...document.querySelectorAll('.fs-tl-body [tabindex="0"]')].filter((e) => e.checkVisibility()).length), 1, 'one Tab stop');
  await close(tab);
});

test('in a shadow root too, the focus goes on to the grid or the list', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    const host = document.createElement('div');
    const inner = document.getElementById('root');
    inner.style.height = '600px';
    document.body.prepend(host);
    host.attachShadow({ mode: 'open' }).append(inner);
    window.remount({});
    window.shadow = host.shadowRoot;
  });
  await frames(tab);
  const inside = () => tab.evaluate(() => ((e) => e && (e.dataset.key ?? e.dataset.undated ?? e.className))(window.shadow.activeElement));
  const filter = async (text) => {
    await tab.evaluate((t) => window.timeline.setFilter((r) => r.title.includes(t)), text);
    await frames(tab);
  };
  await tab.locator('[data-undated=u]:visible').focus();
  await filter('Red');
  assert.equal(await inside(), 'v');
  await tab.locator('.fs-tl-item[data-key=c]').focus();
  await filter('one');
  assert.equal(await inside(), 'fs-tl-grid');
  await close(tab);
});

test('a keyboard move and a drag of a record that is filtered out end without a write', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.writes = 0;
    window.store.subscribe(() => window.writes++);
  });
  const marks = () => tab.evaluate(() => [document.querySelectorAll('[data-drag], .fs-tl-ghost').length, window.writes]);
  await tab.locator('.fs-tl-item[data-key=b]').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await only(tab, 'Red');
  assert.match(await tab.locator('.fs-tl [role=status]').textContent(), /cancel/i);
  await tab.keyboard.press('Escape');
  assert.deepEqual(await marks(), [0, 0], 'the keyboard move');
  await only(tab);
  for (const sel of ['.fs-tl-item[data-key=b]', '[data-undated=u]:visible']) {
    const from = await tab.locator(sel).boundingBox();
    const lane = await tab.locator('.fs-tl-lane[data-lane="2"]').boundingBox();
    await tab.mouse.move(from.x + 15, from.y + 8);
    await tab.mouse.down();
    await tab.mouse.move(lane.x + 300, lane.y + 8, { steps: 5 });
    assert.equal(await tab.locator('.fs-tl-ghost').count(), 1, sel);
    await only(tab, 'Red');
    await tab.mouse.up();
    assert.deepEqual(await marks(), [0, 0], sel);
    await only(tab);
  }
  await close(tab);
});

test('a record dropped by keyboard that then fails the filter leaves the focus in the view', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.timeline.setFilter((t) => !t.start));
  await tab.locator('[data-undated=u]:visible').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  const now = await shown(tab);
  assert.deepEqual([now.items, now.list, await focus(tab)], [[], ['v', 'w'], 'v']);
  await close(tab);
});

test('the scene draws the shown records only', { skip }, async () => {
  const tab = await open('', 'timeline-view-output.html');
  const names = await tab.evaluate(async (bytes) => {
    window.timeline.setFilter((t) => t.title.includes('Red'));
    const { scene } = await window.output.draw(new Uint8Array(bytes));
    const out = [];
    const walk = (items) => items.forEach((i) => (i.role === 'figure' ? out.push(i.name) : i.items && walk(i.items)));
    walk(scene.items);
    return { records: out.filter((n) => /^(Red|Blue)/.test(n)).map((n) => n.split(',')[0]), links: scene.items[2]?.items[0].items.length ?? 0 };
  }, [...testFont({ widths: Object.fromEntries([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…'].map((c) => [c, 560])) })]);
  assert.deepEqual(names, { records: ['Red one', 'Red three'], links: 1 });
  await close(tab);
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`the ${fw} wrapper changes the filter without making the view again`, { skip }, async () => {
    const tab = await open('filter=Blue', `timeline-view-${fw}.html`);
    assert.deepEqual((await shown(tab)).items, ['b']);
    await tab.evaluate(() => (window.first = document.querySelector('.fs-tl')));
    await only(tab, 'Red');
    assert.deepEqual((await shown(tab)).items, ['a', 'c']);
    await only(tab);
    assert.deepEqual((await shown(tab)).items, ['a', 'b', 'c']);
    assert.equal(await tab.evaluate(() => window.first === document.querySelector('.fs-tl')), true);
    await close(tab);
  });
