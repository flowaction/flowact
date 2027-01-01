// Gantt and Timeline view on the UI kit: the Timeline view toolbar is previous, Today and
// next joined, the period title, and the presets as a radio group with one Tab stop; its items draw the event rule and
// its today line has a head dot; the Gantt page picks zoom levels in a segmented control, its summary bar is a bottom
// band with end marks, its milestone a rounded square, and its head's upper row is set in 600. Under the compact and
// touch presets no toolbar control is cut and the controls of one toolbar are one height. Builds the demo first.
// Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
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

async function open(page, ready) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector(ready);
  await tab.evaluate(() => document.fonts.ready);
  tab.done = async () => {
    assert.deepEqual(errors, []);
    await tab.close();
  };
  return tab;
}

test('Timeline view: toolbar anatomy, the preset radio group by keys, event items, and the today line with its dot', { skip }, async () => {
  const tab = await open('timeline-view.html', '.fs-tl-item');
  const bar = await tab.evaluate(() => {
    const t = document.querySelector('.fs-tl-bar.fs-toolbar');
    const nav = [...t.querySelector('.fs-group').children];
    const radios = [...t.querySelectorAll('.fs-seg[role=radiogroup] > .fs-seg-item[role=radio]')];
    return {
      nav: nav.map((b) => [b.classList.contains('fs-btn'), b.dataset.variant, b.hasAttribute('data-icon') ? b.getAttribute('aria-label') : b.textContent]),
      title: t.querySelector('h2.fs-toolbar-title').textContent,
      checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent),
      stops: radios.filter((r) => r.tabIndex === 0).length,
    };
  });
  assert.deepEqual(bar.nav, [[true, 'outline', 'Previous month'], [true, 'outline', 'Today'], [true, 'outline', 'Next month']]);
  assert.equal(bar.title, 'March 2026');
  assert.deepEqual([bar.checked, bar.stops], [['Month'], 1]);
  const item = await tab.evaluate(() => {
    const e = document.querySelector('.fs-tl-item[data-shape=bar]');
    const cs = getComputedStyle(e);
    return { weight: cs.fontWeight, border: cs.borderTopWidth, shadow: cs.boxShadow.includes('inset'), radius: cs.borderTopLeftRadius };
  });
  assert.deepEqual(item, { weight: '600', border: '0px', shadow: true, radius: '4px' }, 'an item is a filled event box with a leading bar');

  await tab.focus('.fs-seg-item[aria-checked=true]');
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual(
    await tab.evaluate(() => [window.timeline.getPreset(), document.activeElement.dataset.preset, document.activeElement.getAttribute('aria-checked')]),
    ['quarter', 'quarter', 'true'],
    'ArrowRight picks and focuses the next preset',
  );
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.evaluate(() => window.timeline.getPreset()), 'month');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-tl-today').hidden), true, 'the shown month is before today');

  await tab.evaluate(() => window.timeline.today());
  const today = await tab.evaluate(() => {
    const line = document.querySelector('.fs-tl-today');
    const dot = document.querySelector('.fs-tl-today-dot');
    const [l, d] = [line.getBoundingClientRect(), dot.getBoundingClientRect()];
    return { shown: !line.hidden && !dot.hidden, width: l.width, dot: d.width, centred: Math.abs(l.left + l.width / 2 - (d.left + d.width / 2)) <= 0.5, under: d.bottom >= l.top };
  });
  assert.deepEqual(today, { shown: true, width: 2, dot: 8, centred: true, under: true }, 'the today line is 2 px with an 8 px dot on its head');
  await tab.done();
});

test('Gantt page: zoom levels as a segmented control, summary band, rounded milestone, two-tier head', { skip }, async () => {
  const tab = await open('gantt.html', '.fs-gantt-bar');
  await tab.click('#zoom-levels [data-zoom=week]');
  const got = await tab.evaluate(() => {
    const summary = getComputedStyle(document.querySelector('.fs-gantt-bar[data-kind=summary]'));
    const milestone = getComputedStyle(document.querySelector('.fs-gantt-bar[data-kind=milestone]'));
    const cells = [...document.querySelectorAll('.fs-gantt-cell')];
    return {
      zoom: window.gantt.getZoom(),
      checked: [...document.querySelectorAll('#zoom-levels [aria-checked=true]')].map((b) => b.dataset.zoom),
      summary: [summary.borderTopWidth, summary.backgroundRepeat.split(',').length, summary.backgroundColor],
      milestone: milestone.borderTopLeftRadius,
      upper: [...new Set(cells.filter((c) => c.hasAttribute('data-upper')).map((c) => getComputedStyle(c).fontWeight))],
      lower: [...new Set(cells.filter((c) => !c.hasAttribute('data-upper')).map((c) => getComputedStyle(c).fontWeight))],
    };
  });
  assert.deepEqual(got, { zoom: 'week', checked: ['week'], summary: ['0px', 3, 'rgba(0, 0, 0, 0)'], milestone: '4px', upper: ['600'], lower: ['400'] });
  await tab.click('#zoom-out');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('#zoom-levels [aria-checked=true]')].map((b) => b.dataset.zoom)), ['month'], 'the control follows the zoom buttons');
  await tab.done();
});

for (const query of ['theme=dense&density=compact', 'theme=touch']) {
  test(`${query}: no toolbar control is cut and each toolbar's controls are one height`, { skip }, async () => {
    for (const [page, ready, bar] of [
      ['timeline-view.html', '.fs-tl-item', '.fs-tl-bar'],
      ['gantt.html', '.fs-gantt-bar', '.demo-toolbar'],
    ]) {
      const tab = await open(`${page}?${query}`, ready);
      const got = await tab.evaluate((sel) => {
        const t = document.querySelector(sel);
        const parts = [...t.querySelectorAll('.fs-btn, .fs-seg')];
        return {
          cut: [...t.querySelectorAll('.fs-btn, .fs-seg-item, h2')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent),
          heights: [...new Set(parts.map((e) => Math.round(e.getBoundingClientRect().height)))],
          over: t.scrollWidth > t.clientWidth + 1,
        };
      }, bar);
      assert.deepEqual(got.cut, [], `${page}: cut controls`);
      assert.equal(got.heights.length, 1, `${page}: control heights ${got.heights}`);
      assert.equal(got.over, false, `${page}: the toolbar overflows`);
      await tab.done();
    }
  });
}

test('soft: every Timeline view title shown whole under clean is whole under soft, its dot in the start padding', { skip }, async () => {
  for (const [clean, soft] of [
    ['theme=default&ui=clean', 'theme=default&ui=soft'],
    ['theme=soft&ui=clean', 'theme=soft'],
  ]) {
    for (const dir of ['', '&dir=rtl']) {
      const whole = async (query) => {
        const tab = await open(`timeline-view.html?${query}${dir}`, '.fs-tl-item');
        const got = await tab.evaluate(() => ({
          dot: document.querySelector('.fs-tl').hasAttribute('data-dot'),
          whole: [...document.querySelectorAll('.fs-tl-item[data-shape=bar], .fs-tl-band, .fs-tl-ud')].filter((e) => e.scrollWidth <= e.clientWidth).map((e) => e.dataset.key ?? e.textContent),
        }));
        await tab.done();
        return got;
      };
      const [c, s] = [await whole(clean), await whole(soft)];
      assert.deepEqual([c.dot, s.dot], [false, true], `${soft}${dir}: only soft draws the dot`);
      assert.ok(c.whole.length > 10, `${clean}${dir}: ${c.whole.length} whole titles`);
      assert.deepEqual(c.whole.filter((k) => !s.whole.includes(k)), [], `${soft}${dir}: titles cut under soft but whole under clean`);
    }
  }
});
