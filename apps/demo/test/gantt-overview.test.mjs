// `overview` (`ganttOverview`) on test/gantt-plan-fixture: what the strip draws, and the box over the part on the screen,
// moved and resized by drag, press, key and button, in both directions, after a scroll, an edit and a filter, and the
// option through each wrapper. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The plan from the 2nd to the 10th, and one task in the next February, so most of it is out of view. */
async function open({ dir = 'ltr', options = {} } = {}) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 500 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(
    ([dir, options]) => {
      document.getElementById('root').style.direction = dir;
      window.zooms = [];
      window.make({
        overview: window.lib.ganttOverview({ marks: (r) => (r.id === 'B' ? 'rgb(1, 2, 3)' : r.id === 'C'), bars: (list) => list.length }),
        scheduler: undefined,
        onZoomChange: (z) => window.zooms.push(z),
        ...options,
      });
      window.store.transact((d) => d.add({ id: 'F', name: 'Far', start: window.at(1) + 99 * 1440, end: window.at(1, 17) + 101 * 1440 }));
    },
    [dir, options],
  );
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const shown = (tab) => tab.evaluate(() => document.querySelector('.fs-gantt-overview [role=slider]').getAttribute('aria-valuetext'));
const box = (tab, s = '.fs-gantt-overview [role=slider]') => tab.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, w: r.width, y: r.top + r.height / 2 }; }, s);
/** The days at the two edges of the timeline, from the scale itself. */
const edges = (tab) =>
  tab.evaluate(() => {
    const [right, body] = [document.querySelector('.fs-gantt-right'), document.querySelector('.fs-gantt-body')].map((e) => e.getBoundingClientRect());
    const w = document.querySelector('.fs-gantt-right').clientWidth;
    const day = (x) => new Date(window.gantt.timeAt(x) * 60_000).toISOString().slice(0, 10);
    return [day(right.left - body.left + 1), day(right.left - body.left + w - 1)].sort();
  });
const drag = async (tab, from, dx) => {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + dx / 2, from.y);
  await tab.mouse.move(from.x + dx, from.y);
  await tab.mouse.up();
  await frames(tab);
};

for (const dir of ['ltr', 'rtl']) {
  const s = dir === 'rtl' ? -1 : 1;
  test(`the box is the part on the screen, and keys, a drag and a press move it, ${dir}`, { skip }, async () => {
    const tab = await open({ dir });
    const track = await box(tab, '.fs-gantt-overview-track');
    const thumb = await box(tab);
    assert.match(await shown(tab), /^2026-10-3\d to 2026-11-1\d$/);
    assert.ok(Math.abs(dir === 'rtl' ? thumb.x + thumb.w - track.x - track.w : thumb.x - track.x) < 2, 'at the start of the plan');
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'slider', 'the first stop');
    await tab.keyboard.press('End');
    await frames(tab);
    assert.match(await shown(tab), / to 2027-02-1[0-4]$/);
    assert.deepEqual([(await edges(tab))[0]], [(await shown(tab)).slice(0, 10)]);
    await tab.keyboard.press(dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft');
    await tab.keyboard.press('PageDown');
    await frames(tab);
    assert.match(await shown(tab), /^2027-01-/);
    await tab.keyboard.press('Home');
    await frames(tab);
    assert.match(await shown(tab), /^2026-10-3/);

    const was = await box(tab);
    await drag(tab, { x: was.x + was.w / 2, y: was.y }, 200 * s);
    const now = await box(tab);
    assert.ok(Math.abs(now.x - was.x - 200 * s) < 3, `${now.x - was.x}`);
    assert.equal((await edges(tab))[0], (await shown(tab)).slice(0, 10), 'the timeline went along');
    await tab.mouse.click(track.x + track.w / 2, track.y);
    await frames(tab);
    const mid = await box(tab);
    assert.ok(Math.abs(mid.x + mid.w / 2 - track.x - track.w / 2) < 3, 'a press beside the box centers it there');
    // A scroll of the timeline moves the box.
    await tab.evaluate((s) => document.querySelector('.fs-gantt-right').scrollBy(37 * s, 0), s);
    await frames(tab);
    assert.ok(((await box(tab)).x - mid.x) * s > 1);
    await close(tab);
  });

  test(`a grip moves one edge, which is a zoom, ${dir}`, { skip }, async () => {
    const tab = await open({ dir });
    await tab.evaluate(() => window.gantt.scrollToTime(window.at(1) + 39 * 1440));
    await frames(tab);
    const was = await box(tab);
    const [from] = (await shown(tab)).split(' to ');
    const edge = { x: dir === 'rtl' ? was.x : was.x + was.w, y: was.y };
    await drag(tab, edge, 300 * s);
    const now = await box(tab);
    assert.ok(Math.abs(now.w - was.w - 300) < 6, `${now.w - was.w}`);
    assert.equal((await shown(tab)).split(' to ')[0], from, 'the other edge stays');
    assert.deepEqual([(await edges(tab))[0], await tab.evaluate(() => window.zooms.at(-1))], [from, 'week']);
    // Past the other edge, and inside the window, out of which Firefox gives no place, the box stays as wide as the finest zoom shows.
    await drag(tab, { x: dir === 'rtl' ? now.x : now.x + now.w, y: now.y }, -(now.w + 150) * s);
    assert.ok((await box(tab)).w >= 4);
    assert.equal(await tab.evaluate(() => window.zooms.at(-1)), 'hour');
    await close(tab);
  });
}

test('the buttons and + - 0 zoom around the middle, say the days, and stop at the ends', { skip }, async () => {
  const tab = await open();
  const live = () => tab.evaluate(() => document.querySelector('.fs-gantt-live').textContent.replace(/\u200b/g, ''));
  await tab.evaluate(() => window.gantt.scrollToTime(window.at(1) + 39 * 1440));
  await frames(tab);
  const wide = (await box(tab)).w;
  await tab.getByRole('button', { name: 'Zoom out' }).click();
  await frames(tab);
  assert.ok(Math.abs((await box(tab)).w - 2 * wide) < 4);
  assert.equal(await live(), await shown(tab));
  await tab.locator('.fs-gantt-overview [role=slider]').focus();
  await tab.keyboard.press('+');
  await frames(tab);
  assert.ok(Math.abs((await box(tab)).w - wide) < 4);
  await tab.keyboard.press('0');
  await frames(tab);
  assert.ok(Math.abs((await box(tab)).w - (await box(tab, '.fs-gantt-overview-track')).w) < 1);
  assert.equal(await tab.getByRole('button', { name: 'Zoom out' }).getAttribute('aria-disabled'), 'true');
  for (let i = 0; i < 12; i++) await tab.keyboard.press('=');
  await frames(tab);
  assert.equal(await tab.getByRole('button', { name: 'Zoom in' }).getAttribute('aria-disabled'), 'true');
  await close(tab);
});

test('marks and bars follow the filter and the store, and `timeRange` cuts the strip', { skip }, async () => {
  const tab = await open();
  const drawn = () =>
    tab.evaluate(() => {
      const paths = [...document.querySelectorAll('.fs-gantt-overview path')];
      const width = document.querySelector('.fs-gantt-overview-track').clientWidth;
      return paths.map((p) => [p.getAttribute('class') ?? getComputedStyle(p).fill, p.getAttribute('d').split('M').length - 1, Math.round((Number(p.getAttribute('d').slice(1).split(' ')[0]) / width) * 100)]);
    });
  const first = await drawn();
  assert.deepEqual(first.map((p) => p[0]), ['fs-gantt-overview-bars', 'rgb(1, 2, 3)', 'rgb(124, 58, 237)']);
  assert.ok(first[1][2] < first[2][2], 'B is before C');
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'Cut' } } }));
  await frames(tab);
  assert.deepEqual((await drawn()).map((p) => p[0]), ['fs-gantt-overview-bars', 'rgb(124, 58, 237)']);
  await tab.evaluate(() => window.store.transact((d) => d.remove('C')));
  await frames(tab);
  assert.deepEqual(await drawn(), []);
  await tab.evaluate(() => window.gantt.update({ timeRange: { from: window.at(1, 0), to: window.at(30, 0) } }));
  await frames(tab);
  await tab.locator('.fs-gantt-overview [role=slider]').focus();
  await tab.keyboard.press('End');
  await frames(tab);
  assert.match(await shown(tab), / to 2026-11-29$/);
  await close(tab);
});

test('each wrapper passes the option on', { skip }, async () => {
  const demo = await serve(demoDist());
  for (const page of ['gantt-react', 'gantt-vue', 'gantt-svelte', 'gantt-angular']) {
    const tab = await browser.newPage();
    await tab.goto(`http://127.0.0.1:${demo.address().port}/${page}.html?tasks=40&overview`);
    await tab.waitForFunction(() => document.querySelector('.fs-gantt-overview [role=slider]')?.hasAttribute('aria-valuetext'));
    await tab.close();
  }
  demo.close();
});
