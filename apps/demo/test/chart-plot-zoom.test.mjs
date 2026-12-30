// Zoom, pan, and brush on chart-plot-zoom.html. `+` (`=`) must halve the band axis's view around its middle in whole
// categories and announce it, `-` and `0` must widen and reset it, toolbar zoom buttons must call `setZoom`, the zoom slider's window must pan by arrow keys and by
// drag and its grips must move one edge, a drag and Shift with an arrow key must select whole categories and Escape or a
// click must clear them, ctrl+wheel must zoom around the pointer and a horizontal wheel pan, a drag must pan a number
// axis when no axis brushes, `filter: 'discard'` must fit the y axis and the table to the rows in view, a time axis must
// zoom and brush on its tick cells, a log, symlog, or sqrt axis must zoom, pan, and wheel in its drawn space, two plots must follow each other through `onZoomChange` and `setZoom`, `setZoom`
// must call no `onZoomChange`, the keyboard cursor must pan the view to its point, `?dir=rtl` must mirror the slider and
// the selection, and axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAY = 86_400_000;
const month = (i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-zoom.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The last `onZoomChange` and `onBrush` payloads, how many there were, the live text, and the drawn x tick texts of plot `n`. */
const state = (tab, n = 0) =>
  tab.evaluate((n) => {
    const svg = document.querySelectorAll('svg.fs-chart-svg[tabindex]')[n];
    const thumb = document.querySelectorAll('.fs-chart-zoom-window')[n];
    const rect = svg.querySelector('.fs-plot-brush');
    return {
      zoom: window.zooms.at(-1),
      zooms: window.zooms.length,
      brush: window.brushes.at(-1),
      brushes: window.brushes.length,
      live: document.querySelectorAll('.fs-chart-live')[n].textContent,
      ticks: [...svg.querySelectorAll('text')].map((t) => t.textContent).filter((t) => /^\d{4}-\d{2}$/.test(t)),
      slider: thumb && { text: thumb.getAttribute('aria-valuetext'), left: thumb.style.left, right: thumb.style.right, width: thumb.style.width },
      rect: rect && ['x', 'y', 'width', 'height'].map((a) => Number(rect.getAttribute(a))),
    };
  }, n);

/** Client px of category `i`'s band middle on plot `n`'s x axis, and the band step, as drawn (mirrored in rtl). */
const bandAt = (tab, i, n = 0) =>
  tab.evaluate(
    ({ cats, n }) => {
      const l = (n === 0 ? window.plot : window.other).layout();
      const box = document.querySelectorAll('svg.fs-chart-svg[tabindex]')[n].getBoundingClientRect();
      const [ltr, x0, x1] = cats.map((c) => l.x()(c));
      return { x: box.left + (l.rtl ? box.width - ltr : ltr), y: box.top + l.area.y + l.area.height / 2, step: x1 - x0, ltr, width: box.width, area: l.area };
    },
    { cats: [month(i), month(0), month(1)], n },
  );

const drag = async (tab, from, to, y) => {
  await tab.mouse.move(from, y);
  await tab.mouse.down();
  await tab.mouse.move(to, y, { steps: 6 });
  await tab.mouse.up();
};

test('plus halves the visible domain around its center, minus widens it, and 0 resets the zoom', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const all = await state(tab);
    assert.equal(all.slider.width, '100%', `${query}: the slider window covers the axis`);
    await tab.focus('.fs-plot svg:not(.fs-icon)');
    await tab.keyboard.press('+');
    let s = await state(tab);
    assert.deepEqual(s.zoom, [{ axis: 'x', from: 6, to: 18 }], `${query}: twelve of 24 months around the middle`);
    assert.equal(s.live, '2025-07 to 2026-06', `${query}: announces the months shown`);
    assert.deepEqual(s.ticks, Array.from({ length: 12 }, (_, i) => month(6 + i)), `${query}: the months in view only`);
    assert.equal(s.slider.text, '2025-07 to 2026-06');
    assert.equal(s.slider.width, '50%');
    assert.equal(s.slider[query ? 'right' : 'left'], '25%', `${query}: the window sits over the view, from the axis start`);
    const first = await bandAt(tab, 6);
    const step = first.area.width / 12.2;
    assert.ok(Math.abs(first.ltr - (first.area.x + step * 0.6)) < 0.01, `${query}: 2025-07 is the first band: ${first.ltr}`);
    await tab.keyboard.press('=');
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 9, to: 15 }], `${query}: = zooms as + does`);
    await tab.keyboard.press('-');
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 6, to: 18 }], `${query}: - doubles the view`);
    await tab.keyboard.press('0');
    s = await state(tab);
    assert.deepEqual(s.zoom, [], `${query}: 0 reports no zoom`);
    assert.equal(s.live, '2025-01 to 2026-12');
    assert.equal(s.slider.width, '100%');
    const count = s.zooms;
    await tab.keyboard.press('0');
    assert.equal((await state(tab)).zooms, count, `${query}: 0 at the whole axis reports nothing`);
    await tab.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 0, to: 4 }]));
    s = await state(tab);
    assert.deepEqual(s.ticks, ['2025-01', '2025-02', '2025-03', '2025-04'], `${query}: setZoom draws its view`);
    assert.equal(s.zooms, count, `${query}: setZoom calls no onZoomChange`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('toolbar zoom buttons call setZoom from the last view, and a slider pan moves the view they start from', { skip }, async () => {
  const tab = await open();
  const press = (name) => tab.getByRole('button', { name, exact: true }).click();
  await press('Zoom in');
  let s = await state(tab);
  assert.equal(s.zooms, 0, 'setZoom calls no onZoomChange');
  assert.equal(s.slider.text, `${month(6)} to ${month(17)}`);
  await press('Zoom in');
  assert.equal((await state(tab)).slider.text, `${month(9)} to ${month(14)}`);
  await tab.focus('.fs-chart-zoom-window');
  await tab.keyboard.press('End');
  s = await state(tab);
  assert.deepEqual(s.zoom, [{ axis: 'x', from: 18, to: 24 }]);
  await press('Zoom out');
  assert.equal((await state(tab)).slider.text, `${month(12)} to ${month(23)}`);
  await press('Reset zoom');
  s = await state(tab);
  assert.equal(s.slider.width, '100%', 'the window covers the axis again');
  assert.equal(s.ticks[0], month(0));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a highlight fades the bars inside the zoom clip', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('+');
  const at = await bandAt(tab, 8);
  // 2 px above the bottom of the plot area, in page coordinates (at.y is the area's middle).
  await tab.mouse.move(at.x, at.y + at.area.height / 2 - 2);
  const faded = await tab.evaluate(() => {
    const clip = document.querySelector('svg.fs-chart-svg[tabindex] svg');
    return [...clip.querySelectorAll('rect')].map((r) => r.getAttribute('opacity'));
  });
  assert.equal(faded.filter((o) => o === null).length, 1, `one bar keeps its opacity: ${faded}`);
  assert.ok(faded.filter((o) => o !== null).length >= 11, 'the other bars fade');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the slider window pans with arrow keys and by drag, and its grips move one edge', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tab.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 6, to: 18 }]));
    await tab.focus('.fs-chart-zoom-window');
    const forward = query ? 'ArrowLeft' : 'ArrowRight';
    await tab.keyboard.press(forward);
    let s = await state(tab);
    assert.deepEqual(s.zoom, [{ axis: 'x', from: 7, to: 19 }], `${query}: a tenth of twelve months is one month, the way the axis runs`);
    assert.equal(s.slider.text, '2025-08 to 2026-07');
    await tab.keyboard.press('ArrowDown');
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 6, to: 18 }], `${query}: ArrowDown pans back`);
    await tab.keyboard.press('End');
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 12, to: 24 }], `${query}: End goes to the last month`);
    await tab.keyboard.press('PageDown');
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 0, to: 12 }], `${query}: PageDown pans a whole window`);
    const track = await tab.$eval('.fs-chart-zoom', (e) => e.getBoundingClientRect().toJSON());
    const thumb = await tab.$eval('.fs-chart-zoom-window', (e) => e.getBoundingClientRect().toJSON());
    const per = track.width / 24;
    const y = thumb.y + thumb.height / 2;
    await drag(tab, thumb.x + thumb.width / 2, thumb.x + thumb.width / 2 + (query ? -3 : 3) * per, y);
    assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 3, to: 15 }], `${query}: a drag of three months' width pans three months`);
    const grip = await tab.$eval('.fs-chart-zoom-grip:last-child', (e) => e.getBoundingClientRect().toJSON());
    await drag(tab, grip.x + grip.width / 2, grip.x + grip.width / 2 + (query ? -2 : 2) * per, y);
    const z = (await state(tab)).zoom[0];
    assert.equal(z.from, 3, `${query}: the start stays`);
    assert.ok(z.to === 17 || z.to === 18, `${query}: the end grip moves about two months: ${z.to}`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('a brush on a band axis snaps to whole categories', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const [a, b] = [await bandAt(tab, 2), await bandAt(tab, 5)];
    await drag(tab, a.x + a.step * 0.3 * (query ? -1 : 1), b.x, a.y);
    let s = await state(tab);
    assert.deepEqual(s.brush, { axis: 'x', from: 2, to: 6 }, `${query}: from the start of 2025-03 to the end of 2025-06`);
    assert.equal(s.brushes, 1, `${query}: one call for one drag`);
    const [l, r] = [a.ltr - a.step / 2, b.ltr + b.step / 2];
    const x = query ? a.width - r : l;
    assert.ok(Math.abs(s.rect[0] - x) < 0.02 && Math.abs(s.rect[2] - (r - l)) < 0.02, `${query}: the selection covers the four bands' cells: ${s.rect}`);
    assert.deepEqual([s.rect[1], s.rect[3]], [a.area.y, a.area.height].map((v) => Math.round(v * 100) / 100), `${query}: the selection spans the area's height`);
    await tab.mouse.click(b.x, b.y);
    s = await state(tab);
    assert.equal(s.brush, null, `${query}: a click clears the selection`);
    assert.equal(s.rect, null);
    await tab.focus('.fs-plot svg:not(.fs-icon)');
    const forward = query ? 'ArrowLeft' : 'ArrowRight';
    await tab.keyboard.press(forward);
    await tab.keyboard.press(`Shift+${forward}`);
    await tab.keyboard.press(`Shift+${forward}`);
    s = await state(tab);
    assert.deepEqual(s.brush, { axis: 'x', from: 0, to: 3 }, `${query}: Shift and an arrow select from the first point's month`);
    assert.equal(s.live, '2025-03, Closed: 36. Selected 2025-01 to 2025-03');
    await tab.keyboard.press('Shift+End');
    assert.deepEqual((await state(tab)).brush, { axis: 'x', from: 0, to: 24 }, `${query}: Shift+End selects to the last month`);
    await tab.keyboard.press('Escape');
    s = await state(tab);
    assert.equal(s.brush, null, `${query}: Escape clears the selection`);
    assert.equal(s.rect, null);
    await tab.keyboard.press(forward);
    assert.equal((await state(tab)).brush, null, `${query}: an arrow without Shift selects nothing`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('ctrl+wheel zooms around the pointer and a horizontal wheel pans a zoomed axis', { skip }, async () => {
  const tab = await open();
  const at = await bandAt(tab, 3);
  await tab.mouse.move(at.x, at.y);
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, -100);
  await tab.keyboard.up('Control');
  await tab.waitForFunction(() => window.zooms.length > 0);
  let s = await state(tab);
  assert.deepEqual(s.zoom, [{ axis: 'x', from: 2, to: 14 }], 'half the months, 2025-04 kept under the pointer');
  const after = await bandAt(tab, 3);
  assert.ok(Math.abs(after.x - at.x) < after.step, `2025-04 stays within a band of the pointer: ${at.x} ${after.x}`);
  await tab.mouse.wheel(after.step * 3, 0);
  await tab.waitForFunction(() => window.zooms.at(-1)[0].from !== 2);
  s = await state(tab);
  assert.deepEqual(s.zoom, [{ axis: 'x', from: 5, to: 17 }], 'three bands of wheel pan three months');
  await tab.mouse.wheel(0, 200);
  assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 5, to: 17 }], 'a vertical wheel without ctrl scrolls the page and keeps the zoom');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a drag pans a zoomed number axis; discard fits the y axis and the table to the samples in view', { skip }, async () => {
  const tab = await open('?view=number');
  // The y tick labels sit left of the area.
  const top = () =>
    tab.evaluate(() => {
      const { area } = window.plot.layout();
      const ys = [...document.querySelectorAll('.fs-plot svg:not(.fs-icon) text')].filter((t) => Number(t.getAttribute('x')) < area.x);
      return Math.max(...ys.map((t) => Number(t.textContent.replace(/,/g, ''))).filter(Number.isFinite));
    });
  const whole = await top();
  assert.ok(whole >= 200, `the y axis reaches the high samples: ${whole}`);
  await tab.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 0, to: 1000 }]));
  const fitted = await top();
  assert.ok(fitted < whole, `the y axis fits the first thousand samples: ${fitted} below ${whole}`);
  const box = await tab.$eval('.fs-plot svg:not(.fs-icon)', (e) => e.getBoundingClientRect().toJSON());
  const area = await tab.evaluate(() => window.plot.layout().area);
  await drag(tab, box.x + area.x + area.width / 2, box.x + area.x + area.width / 4, box.y + area.y + area.height / 2);
  const z = (await state(tab)).zoom[0];
  assert.equal(z.axis, 'x');
  assert.ok(Math.abs(z.from - 250) < 1 && Math.abs(z.to - z.from - 1000) < 1e-6, `dragging a quarter of the area left pans a quarter of the view: ${JSON.stringify(z)}`);
  await tab.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 1600, to: 2000 }]));
  assert.ok((await top()) > fitted, 'the y axis fits the high samples');
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table tbody tr');
  const rows = await tab.$$eval('.fs-chart-table tbody tr', (r) => [r.length, r[0].firstElementChild.textContent]);
  assert.deepEqual(rows, [400, '1,600'], 'the table holds the samples in view');
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('+');
  assert.deepEqual((await state(tab)).zoom.map((r) => r.axis), ['x', 'y'], '+ zooms every zoomable axis');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a zoomed time axis draws its view and a brush snaps to its tick cells', { skip }, async () => {
  const tab = await open('?view=time');
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('+');
  const { zoom, live } = await state(tab);
  assert.equal(zoom[0].to - zoom[0].from, 14 * DAY, 'half of 28 days');
  assert.equal(zoom[0].from % DAY, 0, 'on a day');
  assert.match(live, /^Feb 9, 2026 to Feb 23, 2026$/);
  const box = await tab.$eval('.fs-plot svg:not(.fs-icon)', (e) => e.getBoundingClientRect().toJSON());
  const area = await tab.evaluate(() => window.plot.layout().area);
  const y = box.y + area.y + area.height / 2;
  await drag(tab, box.x + area.x + area.width * 0.22, box.x + area.x + area.width * 0.48, y);
  const { brush } = await state(tab);
  assert.equal(brush.axis, 'x');
  assert.ok(brush.from % DAY === 0 && brush.to % DAY === 0 && brush.to - brush.from >= 3 * DAY, `whole day cells: ${new Date(brush.from).toISOString()} ${new Date(brush.to).toISOString()}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Px of each value in `values` on the x axis as drawn now, or, with `before`, as drawn when `keep` stored the axis. */
const xs = (tab, values, before = false) => tab.evaluate(({ values, before }) => values.map((v) => (before ? window.kept : window.plot.layout().x())(v)), { values, before });
const keep = (tab) => tab.evaluate(() => (window.kept = window.plot.layout().x()));
const area = (tab) => tab.evaluate(() => window.plot.layout().area);
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) < d, `${what}: ${a} vs ${b}`);

test('a zooming time plot can be hidden and shown again, as in a tab that closes', { skip }, async () => {
  const tab = await open('?view=time');
  const marks = () => tab.evaluate(() => document.querySelectorAll('svg.fs-chart-svg[tabindex] path').length);
  const before = await marks();
  for (const display of ['none', '']) {
    await tab.evaluate((display) => new Promise((done) => {
      document.getElementById('root').style.display = display;
      requestAnimationFrame(() => requestAnimationFrame(done));
    }), display);
  }
  assert.deepEqual(tab.errors, []);
  assert.equal(await marks(), before);
  await tab.close();
});

test('plus halves a log axis around the middle of its drawn view', { skip }, async () => {
  const tab = await open('?view=log');
  const a = await area(tab);
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('+');
  let s = await state(tab);
  const [{ from, to }] = s.zoom;
  near(Math.log10(from), 1.5, 1e-4, 'the view starts 1.5 decades in');
  near(Math.log10(to), 4.5, 1e-4, 'and ends 1.5 decades before the end');
  near((await xs(tab, [1000]))[0], a.x + a.width / 2, 0.5, '1,000 ms, the drawn middle, stays in the middle');
  near(parseFloat(s.slider.left), 25, 0.01, 'the slider window starts a quarter along');
  near(parseFloat(s.slider.width), 50, 0.01, 'and covers half the track');
  await keep(tab);
  await tab.focus('.fs-chart-zoom-window');
  await tab.keyboard.press('ArrowRight');
  s = await state(tab);
  const [f, t] = await xs(tab, [s.zoom[0].from, s.zoom[0].to], true);
  near(f - a.x, a.width * 0.1, 0.5, 'ArrowRight pans a tenth of the drawn view');
  near(t - a.x, a.width * 1.1, 0.5, 'and keeps its drawn width');
  const track = await tab.$eval('.fs-chart-zoom', (e) => e.getBoundingClientRect().toJSON());
  const grip = await tab.$eval('.fs-chart-zoom-grip:last-child', (e) => e.getBoundingClientRect().toJSON());
  const end = grip.x + grip.width / 2 - track.width / 12;
  await drag(tab, grip.x + grip.width / 2, end, grip.y + grip.height / 2);
  s = await state(tab);
  near(Math.log10(s.zoom[0].to), (6 * (end - track.x)) / track.width, 0.01, 'the end grip moves to the decade under the pointer, the track evenly in decades');
  near(Math.log10(s.zoom[0].from), 1.8, 1e-4, 'and the start stays');
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('0');
  await tab.keyboard.press('+');
  await tab.keyboard.press('-');
  assert.deepEqual((await state(tab)).zoom, [], 'minus after plus is the whole axis');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('ctrl+wheel on a log axis keeps the value under the pointer in place', { skip }, async () => {
  const tab = await open('?view=log');
  const box = await tab.$eval('.fs-plot svg:not(.fs-icon)', (e) => e.getBoundingClientRect().toJSON());
  const a = await area(tab);
  const [at] = await xs(tab, [100]);
  await tab.mouse.move(box.x + at, box.y + a.y + a.height / 2);
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, -100);
  await tab.keyboard.up('Control');
  await tab.waitForFunction(() => window.zooms.length > 0);
  const [{ from, to }] = (await state(tab)).zoom;
  assert.ok(Math.log10(to) - Math.log10(from) < 6 - 0.5, `the view narrows in decades: ${from} ${to}`);
  near((await xs(tab, [100]))[0], at, 0.5, '100 ms stays under the pointer');
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, 100);
  await tab.keyboard.up('Control');
  await tab.waitForFunction(() => window.zooms.at(-1).length === 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a symlog and a sqrt axis zoom in their drawn space', { skip }, async () => {
  for (const scale of ['symlog', 'sqrt']) {
    const tab = await open(`?view=log&scale=${scale}`);
    const a = await area(tab);
    await keep(tab);
    await tab.focus('.fs-plot svg:not(.fs-icon)');
    await tab.keyboard.press('+');
    let [{ from, to }] = (await state(tab)).zoom;
    let [f, t] = await xs(tab, [from, to], true);
    near(f - a.x, a.width / 4, 0.5, `${scale}: the view starts a quarter along the drawn axis`);
    near(t - a.x, (a.width * 3) / 4, 0.5, `${scale}: and ends three quarters along`);
    await tab.focus('.fs-chart-zoom-window');
    await tab.keyboard.press('ArrowLeft');
    [{ from, to }] = (await state(tab)).zoom;
    [f, t] = await xs(tab, [from, to], true);
    near(f - a.x, a.width * 0.2, 0.5, `${scale}: ArrowLeft pans a twentieth of the drawn axis`);
    near(t - f, a.width / 2, 0.5, `${scale}: and keeps the drawn width`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('two plots follow each other through onZoomChange and setZoom', { skip }, async () => {
  const tab = await open('?view=sync');
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('+');
  const [one, two] = [await state(tab, 0), await state(tab, 1)];
  assert.deepEqual(one.ticks, two.ticks, 'the linked plot shows the same months');
  assert.equal(two.slider.text, '2025-07 to 2026-06');
  await tab.focus('.fs-chart-zoom-window >> nth=1');
  await tab.keyboard.press('End');
  assert.deepEqual((await state(tab, 0)).slider.text, '2026-01 to 2026-12', 'the first plot follows the second');
  assert.equal((await state(tab)).zooms, 1, 'setZoom on each side called no onZoomChange back');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the keyboard cursor pans a zoomed axis to the point it moves to', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 0, to: 4 }]));
  await tab.focus('.fs-plot svg:not(.fs-icon)');
  await tab.keyboard.press('End');
  let s = await state(tab);
  assert.deepEqual(s.zoom, [{ axis: 'x', from: 20, to: 24 }], 'End pans to the last month');
  assert.equal(s.live, '2026-12, Closed: 30');
  await tab.keyboard.press('ArrowLeft');
  assert.deepEqual((await state(tab)).zoom, [{ axis: 'x', from: 20, to: 24 }], 'a point in view does not pan');
  const cursor = await tab.$eval('.fs-chart-cursor', (c) => Number(c.getAttribute('x')));
  const area = await tab.evaluate(() => window.plot.layout().area);
  assert.ok(cursor >= area.x && cursor <= area.x + area.width, 'the cursor is inside the area');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, zoomed, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl', '?view=number', '?view=time&dir=rtl', '?view=sync']) {
    const tab = await open(query);
    await tab.focus('.fs-plot svg:not(.fs-icon)');
    await tab.keyboard.press('+');
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
