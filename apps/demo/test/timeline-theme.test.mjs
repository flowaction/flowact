// Timeline view theme tokens on timeline-view-output.html in Workload mode: with no token set the screen and
// its scene keep the old colors, radius and item height; after tokens and `--fs-density` are set on an ancestor and
// `fs-themechange` is sent from it, the screen colors, radius, font and item height follow, and the scene reads the
// same colors and height. Under every preset the head row's lane header and tick labels show whole. Builds the demo
// into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…'];
const FONT = [...testFont({ widths: Object.fromEntries(CHARS.map((c) => [c, 560])) })];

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

/** The screen's computed look and the scene's colors and first item box. */
const read = (tab) =>
  tab.evaluate(async (font) => {
    const { scene } = await window.output.draw(new Uint8Array(font));
    const root = getComputedStyle(document.querySelector('.fs-tl'));
    // A color-mix() fill computes to color(srgb ...): read it back as hex, as the scene writes it.
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const hex = (c) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      return `#${[...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    };
    const item = document.querySelector('.fs-tl-item[data-shape=bar]');
    const s = getComputedStyle(item);
    const over = document.querySelector('.fs-tl-cell[data-over]');
    const figures = [];
    const walk = (items) => {
      for (const i of items) {
        if (i.kind === 'group' && i.role === 'figure' && i.name === item.getAttribute('aria-label')) figures.push(i.items);
        else if (i.items) walk(i.items);
      }
    };
    walk(scene.items);
    return {
      bg: root.backgroundColor,
      color: root.color,
      font: root.fontFamily,
      bar: s.getPropertyValue('--_c').trim(),
      fill: hex(s.backgroundColor),
      radius: s.borderTopLeftRadius,
      height: item.getBoundingClientRect().height,
      over: over && getComputedStyle(over).backgroundColor,
      sceneBg: scene.items[0].items[0].fill,
      // The event box: its fill rect, then the leading bar.
      sceneItem: figures[0] && { fill: figures[0][0].fill, bar: figures[0][1]?.items[0].fill, height: figures[0][0].height },
    };
  }, FONT);

test('the timeline follows theme tokens and density sent with fs-themechange', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
  try {
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/timeline-view-output.html?load=1`);
    await tab.waitForFunction(() => window.output && document.querySelector('.fs-tl-item[data-shape=bar]'), null, { timeout: 60_000 });

    const plain = await read(tab);
    assert.ok(plain.over, 'the page has an over-allocated cell');
    // Without a theme the view adopts the ui-css default tokens (clean).
    assert.deepEqual(
      { ...plain, font: undefined },
      { bg: 'rgb(253, 253, 253)', color: 'rgb(38, 38, 38)', font: undefined, bar: '#2563eb', fill: '#dae4fa', radius: '4px', height: 20, over: 'rgb(248, 113, 113)', sceneBg: '#fdfdfd', sceneItem: { fill: '#dae4fa', bar: '#2563eb', height: 20 } },
    );

    await tab.evaluate(() => {
      const s = document.documentElement.style;
      s.setProperty('--fs-bg', '#101820');
      s.setProperty('--fs-fg', '#eeeeee');
      s.setProperty('--fs-primary', '#ff0000');
      s.setProperty('--fs-item-blue', '#223344');
      s.setProperty('--fs-radius-event', '7px');
      s.setProperty('--fs-font', 'monospace');
      s.setProperty('--fs-time-overallocated', '#00ff00');
      s.setProperty('--fs-density', '1.5');
      document.documentElement.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
    });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const themed = await read(tab);
    assert.equal(themed.font, 'monospace');
    assert.deepEqual(
      { ...themed, font: undefined },
      { bg: 'rgb(16, 24, 32)', color: 'rgb(238, 238, 238)', font: undefined, bar: '#223344', fill: '#131c26', radius: '7px', height: 30, over: 'rgb(0, 255, 0)', sceneBg: '#101820', sceneItem: { fill: '#131c26', bar: '#223344', height: 30 } },
      'the item takes the item color and the radius, its height follows density, and the scene matches',
    );
    assert.deepEqual(errors, []);
  } finally {
    await tab.close();
  }
});

test('the head row shows its lane header and tick labels whole under every preset', { skip }, async () => {
  for (const query of ['', 'theme=dense&density=compact', 'theme=touch&density=spacious', 'theme=terminal&mode=dark']) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    try {
      await tab.goto(`${base}/timeline-view.html${query && `?${query}`}`);
      await tab.waitForFunction(() => document.querySelector('.fs-tl-tick'));
      await tab.evaluate(() => document.fonts.ready);
      const cut = await tab.evaluate(() =>
        [...document.querySelectorAll('.fs-tl-head>.fs-tl-name, .fs-tl-tick')].filter((e) => e.scrollHeight > e.clientHeight).map((e) => `${e.textContent}: ${e.scrollHeight} > ${e.clientHeight}`),
      );
      assert.deepEqual(cut, [], `${query || 'no theme'}: no head label is cut`);
    } finally {
      await tab.close();
    }
  }
});
