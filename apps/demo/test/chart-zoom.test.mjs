// Zoom, pan, the zoom slider and the brush (`?zoom&brush`) on the chart pages. On chart-flow.html
// a drag over the plot must report whole weekly buckets as a half-open wall-clock range to
// `onBrush` and draw the selection on the bucket edges, `+`, `=` and `-` on the
// focused image must zoom around the middle and announce the part shown, and Escape must clear the selection. On the
// other pages a drag over records must snap to the hour cells of the DST day, `persian` month buckets must snap to day
// 1 of their months, the slider must pan by key and by drag and zoom by its grips, new data must keep the zoom, a range
// button must reset it, axe must find no serious or critical violation, and a histogram must neither zoom nor brush.
// Value lines (`kind: 'values'`, grid-chart.html) must take a range button, zoom inside it, and a brush on tick cells,
// and name in the legend only the lines with a point shown, each in its series' color slot. Builds the demo into a temp
// dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WIDTH = 1280;

let dist, server, browser, base;
/** Chrome's date-time text as the browser under test writes it (browser-intl.mjs). */
let local;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  local = await intlText(browser);
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(page, search) {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => window.chart && (window.demo || window.grid) && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** To 0.01, as `state` rounds a brush. */
const r2 = (n) => Math.round(n * 100) / 100;
/** `got` px are `want` px, to the 0.01 px a brush's rounded left edge plus its rounded width can add. */
const close = (got, want, what) => assert.ok(got.length === want.length && got.every((v, i) => Math.abs(v - want[i]) <= 0.011), `${what ?? ''} ${got} is ${want}`);

/** The svg width, less than the page's by the count numbers' gutter, the image's name, minor ticks, rule x, the brush's [left, right], the brushes reported, the live text, and the slider's window. */
const state = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const num = (e, a) => Math.round(Number(e.getAttribute(a)) * 100) / 100;
    const brush = svg.querySelector('.fs-chart-brush');
    const slider = document.querySelector('.fs-chart-zoom');
    const thumb = document.querySelector('.fs-chart-zoom-window');
    const iso = (t) => new Date(t).toISOString().slice(0, 16);
    return {
      width: Number(svg.getAttribute('width')),
      name: svg.getAttribute('aria-label'),
      minor: [...svg.querySelectorAll('.fs-chart-tick')].map((t) => t.textContent),
      rules: [...svg.querySelectorAll('.fs-chart-rule')].map((l) => num(l, 'x1')),
      brush: brush && [num(brush, 'x'), Math.round((num(brush, 'x') + num(brush, 'width')) * 100) / 100],
      brushes: window.brushes.map((r) => r && [iso(r.from), iso(r.to)]),
      live: document.querySelector('.fs-chart-live')?.textContent.replaceAll('\u200B', '') ?? null,
      slider: slider && !slider.hidden ? { left: thumb.style.left, width: thumb.style.width, text: thumb.getAttribute('aria-valuetext'), role: thumb.getAttribute('role') } : null,
    };
  });

/** Drags over the plot from x `from` to x `to`, plot px. */
async function drag(tab, from, to) {
  const box = await tab.locator('.fs-chart svg').boundingBox();
  const y = box.y + 60;
  await tab.mouse.move(box.x + from, y);
  await tab.mouse.down();
  await tab.mouse.move(box.x + to, y, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
}

/** Drags `selector` from its middle to `to` client px on the slider's track, from the track's left. */
async function dragOnTrack(tab, selector, to) {
  const box = await tab.locator(selector).boundingBox();
  const track = await tab.locator('.fs-chart-zoom').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(track.x + to, box.y + box.height / 2, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
}

const key = async (tab, selector, name) => {
  await tab.focus(selector);
  await tab.keyboard.press(name);
  await frames(tab);
};

test('the vanilla page brushes whole weeks as a half-open wall-clock range, and zooms with + = - announcing the part shown', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw === 'vanilla' ? 'chart-flow.html' : `chart-flow-${fw}.html`, '?zoom&brush');
    const run = { start: await state(tab) };
    await drag(tab, 560, 880);
    run.brushed = await state(tab);
    for (const k of ['+', '=', '-', '-', 'Escape']) {
      await key(tab, '.fs-chart svg', k);
      run[k === '-' && run['-'] ? '--' : k] = await state(tab);
    }
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  const v = runs.vanilla;
  // The axis spans the svg: the page width less the count numbers' gutter.
  const W = v.start.width;
  const week = W / 8;
  assert.deepEqual(v.start.slider, { left: '0%', width: '100%', text: 'Sep 28, 2026 to Nov 22, 2026', role: 'slider' }, 'the window covers the eight weeks');
  assert.deepEqual([v.start.brush, v.start.brushes, v.start.live], [null, [], '']);

  assert.deepEqual(v.brushed.brushes, [['2026-10-19T00:00', '2026-11-09T00:00']], 'x 560 is in the Oct 19 week and x 880 in the Nov 2 week, across the Nov 1 fall-back');
  close(v.brushed.brush, [3 * week, 6 * week]);
  assert.ok(v.brushed.rules.includes(r2(3 * week)) && v.brushed.rules.includes(r2(6 * week)), 'the selection edges are week rules');

  assert.equal(v['+'].live, 'Oct 12, 2026 to Nov 8, 2026', 'half the weeks around the middle, Oct 26');
  assert.deepEqual([v['+'].slider.left, v['+'].slider.width, v['+'].slider.text], ['25%', '50%', v['+'].live]);
  // The gutter is as wide as the widest count number shown, so each zoom step reads its own svg width.
  close(v['+'].brush, [v['+'].width / 4, v['+'].width], 'the selection stays on its weeks as the axis zooms');
  assert.ok(v['+'].name.startsWith('Issues by status, Oct 12, 2026 to Nov 8, 2026, ending with To Do 6, In Progress 1, In Review 1, Done 2'), v['+'].name);

  assert.equal(v['='].live, 'Oct 19, 2026 to Nov 1, 2026', '= zooms in as + does');
  close(v['='].brush, [0, v['='].width]);
  assert.equal(v['-'].live, 'Oct 12, 2026 to Nov 8, 2026');
  assert.deepEqual([v['--'].live, v['--'].slider.width, v['--'].name], ['Sep 28, 2026 to Nov 22, 2026', '100%', v.start.name], '- back out to the whole range');
  assert.deepEqual([v.Escape.brush, v.Escape.brushes.at(-1), v.Escape.brushes.length], [null, null, 2], 'Escape clears the selection and reports null');
});

test('a drag over records snaps to the hour cells of the DST day, and a click clears it', { skip }, async () => {
  const tab = await open('chart.html', '?zoom&brush');
  const hour = WIDTH / 24;
  await drag(tab, 1.33 * hour, 3.17 * hour);
  const brushed = await state(tab);
  assert.deepEqual(brushed.brushes, [['2026-03-08T01:00', '2026-03-08T04:00']], '1:20 AM to 3:10 AM is the 1, 2 and 3 AM cells: three wall-clock hours, two elapsed');
  assert.deepEqual(brushed.brush, [Math.round(hour * 100) / 100, Math.round(4 * hour * 100) / 100]);
  await drag(tab, 600, 601);
  const clicked = await state(tab);
  assert.deepEqual([clicked.brush, clicked.brushes.at(-1)], [null, null], 'a press that does not move is a click');
  await drag(tab, 600, 601);
  assert.equal((await state(tab)).brushes.length, 2, 'a click with nothing selected reports nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the slider pans by key and by drag, zooms by its grips, and keeps the zoom across new data', { skip }, async () => {
  const tab = await open('chart.html', '?zoom');
  await key(tab, '.fs-chart svg', '+');
  const zoomed = await state(tab);
  assert.equal(zoomed.live, local('Mar 8, 2026, 6:00 AM to Mar 8, 2026, 6:00 PM'));
  assert.deepEqual([zoomed.minor[0], zoomed.minor.length], ['6 AM', 12]);
  assert.equal(zoomed.name, local('Status changes, 12 values from Mar 8, 2026, 6:30 AM to Mar 8, 2026, 5:30 PM'), 'the name counts the values shown');
  assert.deepEqual(zoomed.slider, { left: '25%', width: '50%', text: zoomed.live, role: 'slider' });

  const steps = [];
  for (const k of ['ArrowRight', 'End', 'Home']) {
    await key(tab, '.fs-chart-zoom-window', k);
    const s = await state(tab);
    steps.push([s.slider.left, s.slider.text]);
  }
  assert.deepEqual(steps, [
    ['30%', local('Mar 8, 2026, 7:12 AM to Mar 8, 2026, 7:12 PM')],
    ['50%', local('Mar 8, 2026, 12:00 PM to Mar 9, 2026, 12:00 AM')],
    ['0%', local('Mar 8, 2026, 12:00 AM to Mar 8, 2026, 12:00 PM')],
  ]);
  assert.equal((await state(tab)).live, zoomed.live, 'the slider value is the announcement for slider keys, so the live region stays');

  await dragOnTrack(tab, '.fs-chart-zoom-grip:last-child', 0.75 * WIDTH);
  assert.deepEqual((await state(tab)).slider.text, local('Mar 8, 2026, 12:00 AM to Mar 8, 2026, 6:00 PM'), 'the end grip moves the end');
  const thumb = await tab.locator('.fs-chart-zoom-window').boundingBox();
  await dragOnTrack(tab, '.fs-chart-zoom-window', thumb.width / 2 + WIDTH / 8);
  const panned = await state(tab);
  assert.deepEqual([panned.slider.left, panned.slider.text], ['12.5%', local('Mar 8, 2026, 3:00 AM to Mar 8, 2026, 9:00 PM')], 'dragging the window pans by the px moved');

  await tab.evaluate(() => window.demo.record());
  await frames(tab);
  const recorded = await state(tab);
  assert.deepEqual([recorded.slider.left, recorded.slider.width, recorded.slider.text], ['6.25%', '37.5%', panned.slider.text], 'new data on Mar 9 widens the range; the zoom stays');
  assert.equal(recorded.name, local('Status changes, 18 values from Mar 8, 2026, 3:30 AM to Mar 8, 2026, 8:30 PM'));
  await key(tab, '.fs-chart svg', '-');
  assert.equal((await state(tab)).live, local('Mar 8, 2026, 12:00 AM to Mar 9, 2026, 12:00 PM'), '36 hours, moved into the range');
  await key(tab, '.fs-chart svg', '-');
  assert.equal((await state(tab)).live, 'Mar 8, 2026 to Mar 9, 2026', 'the whole range is written in days');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a range button resets the zoom and zoom stays inside the pressed range', { skip }, async () => {
  const tab = await open('chart.html', '?zoom&marks');
  await key(tab, '.fs-chart svg', '+');
  await tab.getByRole('button', { name: 'Period 2' }).click();
  await frames(tab);
  const pressed = await state(tab);
  assert.deepEqual([pressed.minor, pressed.slider.width, pressed.slider.text], [['6 AM', '7 AM', '8 AM', '9 AM', '10 AM', '11 AM'], '100%', local('Mar 8, 2026, 6:00 AM to Mar 8, 2026, 12:00 PM')]);
  await key(tab, '.fs-chart svg', '+');
  assert.equal((await state(tab)).live, local('Mar 8, 2026, 7:30 AM to Mar 8, 2026, 10:30 AM'), 'half of Period 2 around 9 AM');
  await key(tab, '.fs-chart svg', '-');
  await key(tab, '.fs-chart svg', '-');
  assert.equal((await state(tab)).live, local('Mar 8, 2026, 6:00 AM to Mar 8, 2026, 12:00 PM'), 'zoom out stops at the pressed range');
  await key(tab, '.fs-chart svg', '+');
  await tab.getByRole('button', { name: 'Period 2' }).click();
  await frames(tab);
  assert.deepEqual((await state(tab)).slider, { left: '0%', width: '100%', text: 'Mar 8, 2026 to Mar 8, 2026', role: 'slider' }, 'releasing the button shows the whole day');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('persian month buckets snap a brush to day 1 of their months', { skip }, async () => {
  const tab = await open('chart-flow.html', '?unit=month&calendarSystem=persian&brush');
  const W = (await state(tab)).width;
  const day = W / 60;
  await drag(tab, 4 * day, 42 * day);
  await drag(tab, 700, 701);
  await drag(tab, 33 * day, 38 * day);
  const s = await state(tab);
  assert.deepEqual(s.brushes, [['2026-09-23T00:00', '2026-11-22T00:00'], null, ['2026-10-23T00:00', '2026-11-22T00:00']], 'Mehr and Aban, then Aban alone: 1 Mehr, 1 Aban, 1 Azar 1405');
  const persian = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', day: 'numeric' });
  assert.deepEqual(s.brushes.flat().filter(Boolean).map((t) => persian.format(Date.parse(`${t}Z`))), ['1', '1', '1', '1']);
  close(s.brush, [W / 2, W], '1 Aban is 30 days into the 60');
  assert.equal(s.slider, null, 'no slider without zoom');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the slider, a zoom and a brush', { skip }, async () => {
  const tab = await open('chart-flow.html', '?zoom&brush');
  await drag(tab, 200, 600);
  await key(tab, '.fs-chart svg', '+');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

test('a histogram neither zooms nor brushes', { skip }, async () => {
  const tab = await open('chart-lead-time.html', '?zoom&brush');
  const start = await state(tab);
  await key(tab, '.fs-chart svg', '+');
  await drag(tab, 200, 600);
  const after = await state(tab);
  assert.deepEqual([start.slider, after.name, after.minor, after.brush, after.brushes, after.live], [null, start.name, start.minor, null, [], '']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/**
 * Value lines on grid-chart.html: A has a value each day from Oct 2 to Oct 8, Empty none, and B on Oct 2, 4 and 8, so
 * only A has points from Oct 5 to 7.
 */
const setValues = (tab) =>
  tab.evaluate(() => {
    const rows = [['02', 1, 5], ['03', 4, null], ['04', 2, 3], ['05', 6, null], ['06', 3, null], ['07', 8, null], ['08', 5, 2]];
    window.chart.setData({
      kind: 'values',
      records: rows.map(([d, a, b]) => ({ d, a, b })),
      time: { read: (r) => ({ wall: Date.parse(`2026-10-${r.d}T00:00:00Z`), dateOnly: true }) },
      series: [
        { label: 'A', value: (r) => r.a },
        { label: 'Empty', value: () => null },
        { label: 'B', value: (r) => r.b },
      ],
    });
  });

/** The legend's entries with their swatch colors, and each line's stroke with its point count. */
const lines = (tab) =>
  tab.evaluate(() => ({
    legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => [li.textContent, li.querySelector('.fs-chart-swatch').style.background]),
    lines: [...document.querySelectorAll('.fs-chart svg .fs-chart-line')].map((l) => [l.getAttribute('stroke'), l.points.length]),
  }));

test('value lines take a range button, zoom inside it, brush whole tick cells, and name only the lines with points in the legend', { skip }, async () => {
  const tab = await open('grid-chart.html', '?zoom&brush&ranges');
  await setValues(tab);
  await frames(tab);
  const [blue, green] = ['var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'var(--fs-chart-series-3,var(--fs-chart-3,#00b894))'];
  assert.deepEqual(await lines(tab), {
    legend: [['A', blue], ['B', green]],
    lines: [[blue, 7], ['var(--fs-chart-series-2,var(--fs-chart-2,#f47230))', 0], [green, 3]],
  }, 'Empty has no point and no legend entry; B keeps slot 3, its place in series');
  const start = await state(tab);
  assert.equal(start.name, 'Selected cells, 10 values from Oct 2, 2026 to Oct 8, 2026');
  assert.deepEqual(start.slider, { left: '0%', width: '100%', text: 'Oct 2, 2026 to Oct 8, 2026', role: 'slider' });

  await tab.getByRole('button', { name: 'Oct 5 to 7' }).click();
  await frames(tab);
  const pressed = await state(tab);
  assert.deepEqual([pressed.name, pressed.slider.text, pressed.slider.width], ['Selected cells, 3 values from Oct 5, 2026 to Oct 7, 2026', 'Oct 5, 2026 to Oct 7, 2026', '100%'], 'the axis and the name are the pressed range');
  assert.deepEqual((await lines(tab)).legend, [['A', blue]], 'B has no point from Oct 5 to 7');
  await key(tab, '.fs-chart svg', '+');
  const zoomed = await state(tab);
  assert.equal(zoomed.live, local('Oct 5, 2026, 6:00 PM to Oct 7, 2026, 6:00 AM'), 'half of the 3 days around Oct 6 12:00');
  assert.equal(zoomed.name, 'Selected cells, 2 values from Oct 6, 2026 to Oct 7, 2026', 'the name counts the values shown');
  await key(tab, '.fs-chart svg', '-');
  await key(tab, '.fs-chart svg', '-');
  assert.equal((await state(tab)).live, 'Oct 5, 2026 to Oct 7, 2026', 'zoom out stops at the pressed range');
  await tab.getByRole('button', { name: 'Oct 5 to 7' }).click();
  await frames(tab);
  assert.equal((await state(tab)).name, start.name, 'releasing the button shows every value again');

  const day = start.width / 7;
  await drag(tab, 1.3 * day, 3.6 * day);
  const brushed = await state(tab);
  assert.deepEqual(brushed.brushes, [['2026-10-03T00:00', '2026-10-06T00:00']], 'x 1.3 days is in the Oct 3 cell and x 3.6 days in the Oct 5 cell: three whole day cells');
  close(brushed.brush, [day, 4 * day]);
  assert.ok(brushed.brush.every((b) => brushed.rules.some((r) => Math.abs(r - b) <= 0.011)), 'the selection edges are day rules');
  await key(tab, '.fs-chart svg', 'Escape');
  assert.deepEqual([(await state(tab)).brush, (await state(tab)).brushes.at(-1)], [null, null]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a pressed range of more than 100,000 buckets draws no band and throws nothing, and zooming into it draws them again', { skip }, async () => {
  const tab = await open('chart-flow.html', '?zoom');
  await tab.evaluate(() => window.chart.setRangeButtons([{ from: Date.parse('0001-01-01T00:00Z'), to: Date.parse('9999-01-01T00:00Z'), label: 'Years 1 to 9998' }]));
  await tab.getByRole('button', { name: 'Years 1 to 9998' }).click();
  await frames(tab);
  const bands = () => tab.evaluate(() => document.querySelectorAll('.fs-chart svg .fs-chart-band').length);
  assert.deepEqual([(await state(tab)).name.split('.')[0], await bands()], ['Issues by status, no values', 0], 'about 521,000 week buckets: none drawn');
  const names = [];
  for (let i = 0; i < 3; i++) {
    await key(tab, '.fs-chart svg', '+');
    names.push([(await state(tab)).live, await bands()]);
  }
  assert.deepEqual(names.map(([, n]) => n > 0), [false, false, true], `each + halves the weeks shown, and an eighth of them is under 100,000: ${JSON.stringify(names)}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
