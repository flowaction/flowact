// `itemColor` and `defaultDuration` as a function on timeline-view.html, timeline-view-output.html and the four wrapper
// pages: one record's color reaches its box, its one-value and milestone forms, its undated entry and the scene, the
// text stays readable in light and dark, a record without a color keeps the theme's; a dropped record lasts as long as
// its own length says, in the drop box, by pointer and by keyboard. Needs Chrome (CHROME_PATH or the macOS default).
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

/** The page with its own tasks gone and `records` in. An odd number in the id takes `?color=`. */
async function open(search, records, { page = 'timeline-view.html', dark = false } = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, colorScheme: dark ? 'dark' : 'light' });
  tab.setDefaultTimeout(8000);
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}?tasks=0&people=2&calendar=0&zone=UTC&${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-tl-lane') && window.store);
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const task = (id, start, end, more) => ({ id, title: `Task ${id}`, start, end, who: [{ resource: 'p0' }], ...more });
const RECORDS = [
  task('t1', '2026-03-03T00:00:00Z', '2026-03-06T00:00:00Z'),
  task('t2', '2026-03-10T00:00:00Z', '2026-03-13T00:00:00Z'),
  task('t3', undefined, '2026-03-17T00:00:00Z'),
  task('t5', '2026-03-24T00:00:00Z', '2026-03-24T00:00:00Z'),
  task('t7'),
  task('t8'),
];

/** What each record's box is painted with, colors as the canvas reads them: [r, g, b]. */
const look = (tab) =>
  tab.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (c) => {
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, 1, 1);
      pen.fillStyle = c;
      pen.fillRect(0, 0, 1, 1);
      return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const of = (sel) => {
      const e = document.querySelector(sel);
      const s = getComputedStyle(e);
      return { shape: e.dataset.shape, fill: rgb(s.backgroundColor), text: rgb(s.color), bar: rgb(s.boxShadow.match(/(?:rgba?|color|oklch|oklab)\([^)]*\)/)?.[0] ?? '#000'), border: rgb(s.borderTopColor), mark: rgb(getComputedStyle(e, '::before').backgroundColor) };
    };
    return { t1: of('[data-key=t1]'), t2: of('[data-key=t2]'), t3: of('[data-key=t3]'), t5: of('[data-key=t5]'), t7: of('[data-undated=t7]'), t8: of('[data-undated=t8]') };
  });
const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const OWN = [180, 83, 9];

test('itemColor paints one record in every shape and leaves the others and the text as they were, in light and dark', { skip }, async () => {
  for (const dark of [false, true]) {
    const theme = dark ? 'theme=default&mode=dark&' : '';
    const plain = await open(theme, RECORDS, { dark });
    const was = await look(plain);
    await close(plain);
    const tab = await open(`${theme}color=%23b45309`, RECORDS, { dark });
    const now = await look(tab);
    assert.deepEqual([now.t1.shape, now.t3.shape, now.t5.shape], ['bar', 'point', 'milestone']);
    assert.deepEqual([now.t1.bar, now.t3.border, now.t5.mark, now.t7.bar], [OWN, OWN, OWN, OWN], 'the color as written on the bar, the border, the diamond and the list entry');
    assert.notDeepEqual(now.t1.fill, was.t1.fill, 'the fill is a tint of it');
    assert.notDeepEqual(now.t1.fill, OWN);
    assert.deepEqual([now.t2, now.t8], [was.t2, was.t8], 'a record without a color keeps the theme color');
    for (const key of ['t1', 't7']) assert.ok(contrast(now[key].text, now[key].fill) >= 4.5, `${key} dark ${dark}: ${contrast(now[key].text, now[key].fill)}:1`);
    await close(tab);
  }
});

test('an item color name reads the theme variable, and a changed record is painted again', { skip }, async () => {
  const tab = await open('color=violet', RECORDS);
  await tab.evaluate(() => document.documentElement.style.setProperty('--fs-item-violet', 'rgb(1, 2, 3)'));
  assert.deepEqual((await look(tab)).t1.bar, [1, 2, 3]);
  await tab.evaluate(() => window.store.transact((d) => d.update('t1', (t) => ({ ...t, end: '2026-03-05T00:00:00Z' }))));
  assert.deepEqual((await look(tab)).t1.bar, [1, 2, 3]);
  await close(tab);
});

for (const color of ['#b45309', 'oklch(0.6 0.2 30)', 'color-mix(in oklab, red, blue)', 'rgb(180 83 9 / .5)', 'var(--fs-item-teal, #0d9488)'])
test(`the scene draws the colors the screen shows, and a PDF: ${color}`, { skip }, async () => {
  const tab = await open(`color=${encodeURIComponent(color)}`, RECORDS, { page: 'timeline-view-output.html' });
  const screen = await look(tab);
  const font = [...testFont({ widths: Object.fromEntries([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…'].map((c) => [c, 560])) })];
  const figures = await tab.evaluate(async (bytes) => {
    const { scene, pdf } = await window.output.draw(new Uint8Array(bytes));
    const found = {};
    const colors = (items) => items.flatMap((i) => [i.fill, i.stroke, ...(i.items ? colors(i.items) : [])]).filter(Boolean);
    const walk = (items) => {
      for (const i of items) {
        const key = i.role === 'figure' && /Task (t\d)/.exec(i.name)?.[1];
        if (key) found[key] = colors(i.items);
        else if (i.items) walk(i.items);
      }
    };
    walk(scene.items);
    return { found, pdf };
  }, font);
  const near = (list, want) => list.some((c) => /^#[\da-f]{6}$/i.test(c) && [1, 3, 5].every((i, k) => Math.abs(parseInt(c.slice(i, i + 2), 16) - want[k]) <= 2));
  // The page has no theme, so an alpha shows the white card through.
  const line = screen.t1.bar;
  for (const key of ['t1', 't3', 't5']) assert.ok(near(figures.found[key], line), `${key} ${line}: ${figures.found[key]}`);
  assert.ok(near(figures.found.t1, screen.t1.fill), `the tint ${screen.t1.fill}: ${figures.found.t1}`);
  assert.ok(near(figures.found.t2, screen.t2.fill) && !near(figures.found.t2, line), `the plain item: ${figures.found.t2}`);
  assert.ok(figures.pdf > 0, `a PDF: ${figures.pdf}`);
  await close(tab);
});

test('paintedColor does not depend on the call before it', { skip }, async () => {
  const tab = await browser.newPage();
  await tab.goto(`${base}/output.html`);
  await tab.waitForFunction(() => window.paintedColor);
  const got = await tab.evaluate(() => {
    const paint = window.paintedColor(document.body);
    const over = 'rgb(0 0 255 / .5)';
    const first = paint('rgb(255 0 0 / .5)', over);
    paint('#000000', '#000000');
    return [first, paint('rgb(255 0 0 / .5)', over), paint('#123456', 'no color'), paint('no color', '#123456')];
  });
  assert.equal(got[0], got[1]);
  assert.deepEqual(got.slice(2), ['#123456', '#123456']);
  await tab.close();
});

/** Drags undated `key` over March 12 in the first person's lane; the width of the drop box and of one day. */
async function drag(tab, key) {
  const from = await tab.locator(`[data-undated=${key}]:visible`).boundingBox();
  const to = await tab.locator('.fs-tl-lane[data-lane="1"]').boundingBox();
  const day = to.width / 31;
  await tab.mouse.move(from.x + 20, from.y + 10);
  await tab.mouse.down();
  await tab.mouse.move(to.x + 11.5 * day, to.y + to.height / 2, { steps: 6 });
  const width = (await tab.locator('.fs-tl-ghost').boundingBox()).width;
  await tab.mouse.up();
  return Math.round(width / day);
}
const days = (tab, key) => tab.evaluate((k) => ((t) => (Date.parse(t.end) - Date.parse(t.start)) / 86_400_000)(window.store.get(k)), key);

test('defaultDuration as a function gives each dropped record its own length, by pointer and by keyboard; a bad one is a day', { skip }, async () => {
  const lengths = { u1: 3, u2: 5, u3: undefined, u4: 0, u5: -2, u6: 4 };
  const tab = await open('length=1', Object.entries(lengths).map(([id, points]) => task(id, undefined, undefined, { points })));
  for (const [key, want] of [['u1', 3], ['u2', 5], ['u3', 1], ['u4', 1], ['u5', 1]]) {
    assert.equal(await drag(tab, key), want, `${key}: the drop box`);
    assert.equal(await days(tab, key), want, `${key}: what is written`);
  }
  await tab.locator('[data-undated=u6]:visible').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  assert.equal(await days(tab, 'u6'), 4, 'by keyboard');
  await close(tab);
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`the ${fw} wrapper takes both options`, { skip }, async () => {
    const tab = await open('color=%23b45309&length=1', [...RECORDS, task('u2', undefined, undefined, { points: 3 })], { page: `timeline-view-${fw}.html` });
    assert.deepEqual((await look(tab)).t1.bar, OWN);
    assert.equal(await drag(tab, 'u2'), 3);
    assert.equal(await days(tab, 'u2'), 3);
    await close(tab);
  });

// `defaultDuration` takes a number or a function, and the wrapper passes a function as one stable function of its own:
// a render that writes it inline must not cost a new view, and the length must still come from the latest prop.
for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`a new inline defaultDuration keeps the ${fw} wrapper's view`, { skip }, async () => {
    const tab = await open('length=1', [task('u2', undefined, undefined, { points: 3 }), task('u3')], { page: `timeline-view-${fw}.html` });
    await tab.evaluate(() => {
      window.firstRoot = document.querySelector('.fs-tl');
      window.demo.bump();
    });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(() => ({ same: document.querySelector('.fs-tl') === window.firstRoot, count: document.querySelectorAll('.fs-tl').length })), { same: true, count: 1 });
    // The function the render after the bump wrote, and a result that is no length, which is a day as on the vanilla page.
    assert.equal(await drag(tab, 'u2'), 3);
    assert.equal(await days(tab, 'u2'), 3);
    assert.equal(await drag(tab, 'u3'), 1);
    assert.equal(await days(tab, 'u3'), 1);
    await close(tab);
  });
