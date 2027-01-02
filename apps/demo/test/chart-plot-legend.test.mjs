// The plot legend on chart-plot-legend.html: a toggle legend over Build and Test bars and Plan and Actual lines, a two-
// ring donut, and a heatmap with a continuous or piecewise color map. A press must hide its series and refit the value
// axis, Enter and Space must toggle and keep focus, hiding the last line must keep the other, a pie category must leave
// both rings, `hidden` at creation and `setHidden` must draw without an event, the legend must sit where `position`
// puts it in either direction with a toolbar kept on top and a zoom slider under the plot, the continuous ramp's ticks
// must be the color map's stops, a step press must report its place, and axe must find no serious or critical
// violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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
  await tab.goto(`${base}/chart-plot-legend.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The legend items as [text, aria-pressed], the y tick texts, and the drawn bars and line strokes. */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const area = window.plot.layout()?.area;
    return {
      items: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => [li.textContent, li.querySelector('button')?.getAttribute('aria-pressed') ?? null]),
      ticks: [...svg.querySelectorAll('text[text-anchor=end]')].map((t) => t.textContent),
      bars: area ? [...svg.querySelectorAll('rect')].filter((r) => !r.classList.contains('fs-chart-cursor') && Number(r.getAttribute('y')) >= area.y).length : 0,
      lines: [...svg.querySelectorAll('path[fill=none][stroke]:not(.fs-chart-cursor)')].length,
      name: svg.getAttribute('aria-label'),
      events: window.events,
    };
  });
const item = (tab, text) => tab.locator('.fs-chart-legend button', { hasText: text });

test('hiding a series refits the value axis to the visible series', { skip }, async () => {
  const tab = await open();
  const before = await read(tab);
  assert.deepEqual(before.items, [['Build', 'true'], ['Test', 'true'], ['Plan', 'true'], ['Actual', 'true']]);
  assert.equal(before.ticks.at(-1), '200', 'Build sets the top');
  assert.equal(before.bars, 8, 'two bars a week');
  await item(tab, 'Build').click();
  const after = await read(tab);
  assert.deepEqual(after.items[0], ['Build', 'false'], 'the hidden item stays, not pressed');
  assert.equal(after.ticks.at(-1), '20', 'the axis refits to Test and the lines');
  assert.equal(after.bars, 4, 'Build draws no bar');
  assert.ok(!after.name.includes('Build'), 'the image name leaves Build out');
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table thead th');
  const heads = await tab.$$eval('.fs-chart-table thead th', (els) => els.map((e) => e.textContent));
  assert.deepEqual(heads, ['Week', 'Test', 'Plan', 'Actual'], 'the table leaves Build out');
  assert.deepEqual(after.events, [['hidden', ['build']]]);
  await item(tab, 'Build').click();
  assert.equal((await read(tab)).ticks.at(-1), '200', 'shown again, Build sets the top again');
  assert.deepEqual((await read(tab)).events.at(-1), ['hidden', []]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Enter on a legend item toggles it and keeps focus', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Build', 'the first legend button comes first in tab order');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  const focus = () => tab.evaluate(() => [document.activeElement.textContent, document.activeElement.getAttribute('aria-pressed')]);
  assert.deepEqual(await focus(), ['Test', 'false'], 'Enter hid Test and the redrawn button has focus');
  await tab.keyboard.press('Space');
  assert.deepEqual(await focus(), ['Test', 'true'], 'Space shows it again, focus kept');
  assert.deepEqual((await read(tab)).events, [['hidden', ['test']], ['hidden', []]]);
  await tab.close();
});

test('hiding the last line series keeps the other line drawn', { skip }, async () => {
  const tab = await open();
  assert.equal((await read(tab)).lines, 2);
  await item(tab, 'Actual').click();
  assert.equal((await read(tab)).lines, 1, 'Plan still draws');
  await item(tab, 'Plan').click();
  assert.equal((await read(tab)).lines, 0);
  const swatches = await tab.$$eval('.fs-chart-legend .fs-chart-swatch', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  assert.deepEqual(swatches, [10, 10, 2, 2], 'bars have square swatches, lines line swatches');
  await tab.close();
});

test('hidden at creation and setHidden draw without an event, and hiding everything leaves the legend', { skip }, async () => {
  const tab = await open('?hidden=build,plan');
  const r = await read(tab);
  assert.deepEqual(r.items.map((i) => i[1]), ['false', 'true', 'false', 'true']);
  assert.equal(r.ticks.at(-1), '20');
  await tab.evaluate(() => window.plot.setHidden(['build', 'test', 'plan', 'actual']));
  const all = await read(tab);
  assert.deepEqual(all.items.map((i) => i[1]), ['false', 'false', 'false', 'false']);
  assert.deepEqual([all.bars, all.lines, await tab.$eval('.fs-plot-note', (e) => e.hidden)], [0, 0, false], 'the empty note, the legend kept');
  assert.deepEqual(all.events, [], 'no event for options and setters');
  await tab.close();
});

test('a hidden pie category leaves both rings', { skip }, async () => {
  const tab = await open('?kind=pie');
  const slices = () => tab.$$eval('.fs-plot svg path:not([fill=none])', (els) => els.length);
  assert.equal(await slices(), 8);
  await item(tab, 'Build').click();
  assert.equal(await slices(), 6, 'one slice fewer in each ring');
  assert.deepEqual((await read(tab)).events, [['hidden', [{ series: 'last', index: 1 }]]]);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table tbody tr');
  const shares = await tab.$$eval('.fs-chart-table tbody tr', (rows) => rows.map((r) => r.textContent));
  assert.ok(!shares.some((s) => s.includes('Build')), 'the tables leave Build out');
  await tab.close();
});

/** The legend's box against the svg's: which side it is on. */
const side = (tab) =>
  tab.evaluate(() => {
    const l = document.querySelector('.fs-chart-legend').getBoundingClientRect();
    const s = document.querySelector('.fs-plot svg').getBoundingClientRect();
    const items = [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.getBoundingClientRect());
    return {
      side: l.bottom <= s.top + 1 ? 'above' : l.top >= s.bottom - 1 ? 'below' : l.right <= s.left + 1 ? 'left' : l.left >= s.right - 1 ? 'right' : 'over',
      column: items.every((b) => Math.abs(b.left - items[0].left) < 1) && items[1].top > items[0].top,
    };
  });

test('the legend sits where position puts it, start and end following the direction', { skip }, async () => {
  const cases = [
    ['', { side: 'above', column: false }],
    ['?position=bottom', { side: 'below', column: false }],
    ['?position=start', { side: 'left', column: true }],
    ['?position=end', { side: 'right', column: true }],
    ['?position=end&dir=rtl', { side: 'left', column: true }],
    ['?position=start&direction=row', { side: 'left', column: false }],
    ['?direction=column', { side: 'above', column: true }],
  ];
  for (const [query, want] of cases) {
    const tab = await open(query);
    assert.deepEqual(await side(tab), want, query || 'default');
    assert.ok((await tab.evaluate(() => window.plot.layout().area.width)) > 300, `${query}: the plot keeps its width`);
    await tab.close();
  }
});

test('a toolbar keeps the top row and a zoom slider stays under the plot beside a side legend', { skip }, async () => {
  for (const query of ['?toolbar&zoom&position=end&hidden=plan', '?toolbar&zoom&position=start&dir=rtl&hidden=plan', '?toolbar&zoom&position=bottom&hidden=plan', '?zoom&position=start&hidden=plan']) {
    const tab = await open(query);
    const box = (sel) => tab.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
    const [root, plot, track] = [await box('.fs-plot'), await box('.fs-plot-box'), await box('.fs-chart-zoom')];
    if (query.includes('toolbar')) {
      const bar = await box('.fs-plot-toolbar');
      assert.ok(Math.abs(bar.top - root.top) < 1 && bar.bottom <= plot.top + 0.5, `${query}: the toolbar is the top row`);
      const end = query.includes('rtl') ? Math.abs(bar.left - root.left) : Math.abs(bar.right - root.right);
      assert.ok(end < 1, `${query}: the toolbar sits at the row's end`);
    } else assert.ok(Math.abs(plot.top - root.top) < 1, `${query}: the plot box starts at the top`);
    assert.ok(track.top >= plot.bottom - 0.5 && track.left >= plot.left - 0.5 && track.right <= plot.right + 0.5 && track.right - track.left > (plot.right - plot.left) / 2, `${query}: the slider is under the plot box`);
    if (!query.includes('toolbar')) {
      await tab.close();
      continue;
    }
    await tab.getByRole('button', { name: 'Show all' }).click();
    assert.deepEqual(await tab.$$eval('.fs-chart-legend button', (els) => els.map((e) => e.getAttribute('aria-pressed'))), ['true', 'true', 'true', 'true'], `${query}: the tool shows every series`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('the continuous legend ticks equal the color map stops', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const tab = await open(`?kind=heatmap${dir}`);
    const ramp = await tab.evaluate(() => {
      const bar = document.querySelector('.fs-plot-ramp');
      return { label: bar.getAttribute('aria-label'), ticks: [...document.querySelectorAll('.fs-plot-ticks span')].map((t) => t.textContent), background: getComputedStyle(bar).backgroundImage, buttons: document.querySelectorAll('.fs-chart-legend button').length };
    });
    assert.deepEqual([ramp.label, ramp.ticks], ['0 to 30', ['0', '15', '30']], 'a tick at each of the three colors');
    assert.match(ramp.background, dir ? /^linear-gradient\(270deg, rgb\(239, 246, 255\)/ : /^linear-gradient\(90deg, rgb\(239, 246, 255\)/, 'low at the start side');
    assert.equal(ramp.buttons, 0, 'a ramp is not a button');
    await tab.close();
  }
});

test('a piecewise step press reports its place and hides nothing', { skip }, async () => {
  const tab = await open('?kind=heatmap&map=piecewise');
  const r = await read(tab);
  assert.deepEqual(r.items, [['0 to 10', null], ['10 to 20', null], ['20 to 30', null]].map(([t]) => [t, null]), 'buttons without a pressed state');
  const cells = () => tab.$$eval('.fs-plot svg rect:not(.fs-chart-cursor)', (els) => els.length);
  const before = await cells();
  await tab.focus('.fs-chart-legend button >> nth=1');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await read(tab)).events, [['legendClick', { series: 'load', index: 1, label: '10 to 20' }]]);
  assert.equal(await cells(), before, 'every cell still drawn');
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, a series hidden, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl', '?kind=pie&hidden=last:0', '?kind=heatmap&position=end', '?kind=heatmap&map=piecewise&dir=rtl']) {
    const tab = await open(query);
    if (!query) await item(tab, 'Test').click();
    await tab.click('.fs-chart-table summary');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query || 'default');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('legend toggles mark a hidden series with a hollow dot, not a strike, and the toolbar is a bordered surface of ghost buttons', { skip }, async () => {
  for (const query of ['?toolbar&hidden=build', '?toolbar&hidden=build&theme=dense&density=compact', '?toolbar&hidden=build&theme=touch']) {
    const tab = await open(query);
    const look = await tab.evaluate(() => {
      const items = [...document.querySelectorAll('.fs-chart-legend button')].map((b) => {
        const sw = getComputedStyle(b.querySelector('.fs-chart-swatch'));
        return { pressed: b.getAttribute('aria-pressed'), fill: sw.backgroundColor, ring: sw.boxShadow, strike: getComputedStyle(b.querySelector('span[dir]')).textDecorationLine, opacity: getComputedStyle(b).opacity };
      });
      const bar = document.querySelector('.fs-plot-toolbar');
      const tools = [...bar.querySelectorAll('button')].map((b) => ({ ghost: b.matches('.fs-btn[data-variant=ghost]'), h: b.offsetHeight, inside: b.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom }));
      const cs = getComputedStyle(bar);
      return { items, tools, bar: parseFloat(cs.borderTopWidth) === parseFloat(cs.getPropertyValue('--fs-toolbar-border-width')) };
    });
    const [build, test] = look.items;
    assert.equal(build.pressed, 'false');
    assert.equal(build.fill, 'rgba(0, 0, 0, 0)', `${query}: the hidden series' dot is hollow`);
    assert.match(build.ring, /inset/, `${query}: a ring in its color`);
    assert.equal(build.strike, 'none', `${query}: no strike`);
    assert.equal(build.opacity, '1', `${query}: not faded as a whole`);
    assert.notEqual(test.fill, 'rgba(0, 0, 0, 0)', `${query}: a shown series' dot is filled`);
    assert.ok(look.tools.length > 0 && look.tools.every((t) => t.ghost && t.inside && t.h >= 20), `${query}: ${JSON.stringify(look.tools)}`);
    assert.ok(look.bar, `${query}: the toolbar border follows the toolbar token`);
    await tab.close();
  }
});

test('opening the data table and a redraw keep the focus on its toggle', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-chart-table summary');
  const focused = () => tab.evaluate(() => document.activeElement.tagName);
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('.fs-chart-table table');
  assert.equal(await focused(), 'SUMMARY');
  await tab.evaluate(() => window.plot.setHidden(['build']));
  assert.equal(await focused(), 'SUMMARY', 'after a redraw');
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('.fs-chart-table table', { state: 'detached' });
  assert.equal(await focused(), 'SUMMARY', 'closed again');
  await tab.close();
});

test('in forced colors a legend swatch keeps the color of its series', { skip }, async () => {
  const tab = await open();
  const swatches = () => tab.$$eval('.fs-chart-legend .fs-chart-swatch', (all) => all.map((s) => getComputedStyle(s).backgroundColor));
  const was = await swatches();
  await tab.emulateMedia({ forcedColors: 'active' });
  assert.deepEqual(await swatches(), was);
  await tab.close();
});
