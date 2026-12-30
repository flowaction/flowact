// Theme tokens on the time value editor, on time-editor.html with the date grid. Without a theme the
// editor takes the default tokens of @flowact/ui-css (the `clean` interface style, default preset): an input group
// around the native input, a popover surface, a filled selected day. With tokens set on an ancestor and fs-themechange
// sent from it, the popover, the selected day, the input group and the clock hand follow them.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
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

const TOKENS = {
  '--fs-bg': '#102030',
  '--fs-pop-bg': '#102030',
  '--fs-fg': '#e0e8f0',
  '--fs-primary': '#ff0000',
  '--fs-field-bg': '#203040',
  '--fs-field-border': '#00ff00',
  '--fs-border': '#00ff00',
  '--fs-radius-field': '6px',
  '--fs-radius-popover': '9px',
  '--fs-font': 'monospace',
  '--fs-control-md': '44px',
  // Colors ease in over the duration; read them settled.
  '--fs-duration': '0s',
};

/** Computed colors and shape of the open Start grid, its selected day, and the Due input group and its input. */
const read = (tab) =>
  tab.evaluate(() => {
    const css = (el) => getComputedStyle(el);
    const popup = document.querySelector('.fs-time-picker:popover-open');
    const day = popup.querySelector('td[aria-selected=true] .fs-day');
    // The closed Due group: the open Start group shows its focus ring.
    const input = document.querySelector('input[aria-label=Due]');
    const field = input.closest('.fs-field');
    return {
      popupBg: css(popup).backgroundColor,
      popupBorder: css(popup).borderTopColor,
      popupRadius: css(popup).borderTopLeftRadius,
      dayBg: css(day).backgroundColor,
      inputBg: css(input).backgroundColor,
      fieldBg: css(field).backgroundColor,
      fieldBorder: css(field).borderTopColor,
      fieldRadius: css(field).borderTopLeftRadius,
      fieldHeight: field.getBoundingClientRect().height,
      inputFont: css(input).fontFamily,
    };
  });

test('the editor takes the default tokens without a theme and follows the tokens after a theme change', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/time-editor.html?dateGrid`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await tab.getByRole('button', { name: 'Choose Start date', exact: true }).click();

  const was = await read(tab);
  assert.equal(was.popupBg, 'rgb(253, 253, 253)', 'popover surface: the default --fs-bg');
  assert.equal(was.dayBg, 'rgb(39, 110, 225)', 'selected day: the default --fs-primary');
  assert.equal(was.inputBg, 'rgba(0, 0, 0, 0)', 'the native input is the group\'s keyboard field, without a box of its own');
  assert.equal(was.fieldBg, 'rgb(253, 253, 253)');
  assert.equal(was.fieldRadius, '8px');
  assert.equal(was.fieldHeight, 36, 'control md of the clean style');

  await tab.evaluate((tokens) => {
    const form = document.getElementById('form');
    for (const [k, v] of Object.entries(tokens)) form.style.setProperty(k, v);
    form.dataset.fsMode = 'dark';
    form.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  }, TOKENS);
  const now = await read(tab);
  assert.equal(now.popupBg, 'rgb(16, 32, 48)');
  assert.equal(now.popupBorder, 'rgb(0, 255, 0)');
  assert.equal(now.popupRadius, '9px');
  assert.equal(now.dayBg, 'rgb(255, 0, 0)');
  assert.equal(now.fieldBg, 'rgb(32, 48, 64)');
  assert.equal(now.fieldBorder, 'rgb(0, 255, 0)');
  assert.equal(now.fieldRadius, '6px');
  assert.equal(now.inputFont, 'monospace');
  assert.equal(now.fieldHeight, 44, 'the group height follows --fs-control-md');

  await tab.goto(`${base}/time-editor.html?picker=clock`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => document.getElementById('form').style.setProperty('--fs-primary', '#ff0000'));
  await tab.getByRole('button', { name: 'Choose Start time', exact: true }).click();
  const hand = await tab.evaluate(() => getComputedStyle(document.querySelector('.fs-time-picker:popover-open .fs-time-clock-hand'), '::after').backgroundColor);
  assert.equal(hand, 'rgb(255, 0, 0)');

  assert.deepEqual(errors, []);
  await context.close();
});

/** Each picker button: how far its vertical center is from its input's, and whether it lies inside its input group. */
const rows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-time-picker-button')].map((b) => {
      const i = b.parentElement.querySelector('input').getBoundingClientRect();
      const f = b.closest('.fs-field').getBoundingClientRect();
      const r = b.getBoundingClientRect();
      return { name: b.getAttribute('aria-label'), inside: r.top >= f.top && r.bottom <= f.bottom, dc: Math.abs(i.top + i.height / 2 - (r.top + r.height / 2)) };
    }),
  );
const theme = (tab, tokens) =>
  tab.evaluate((tokens) => {
    const form = document.getElementById('form');
    for (const [k, v] of Object.entries(tokens)) form.style.setProperty(k, v);
    form.dataset.fsMode = 'light';
    form.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  }, tokens);

test('a picker button sits inside its input group on its input\'s center, with and without a theme', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.goto(`${base}/time-editor.html?dateGrid&picker=list`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  for (const pass of ['no theme', 'theme']) {
    if (pass === 'theme') await theme(tab, { '--fs-radius': '16px', '--fs-density': '1.3' });
    const all = await rows(tab);
    assert.ok(all.length >= 5, `${pass}: buttons found`);
    for (const r of all) assert.ok(r.inside && r.dc <= 0.5, `${pass}: ${r.name} inside ${r.inside}, center off by ${r.dc}`);
  }
  await tab.close();
});

test('under a round preset icon buttons stay square and weekday chips take the control corner', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.goto(`${base}/time-editor.html?dateGrid`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await theme(tab, { '--fs-radius': '16px', '--fs-radius-sm': '5px', '--fs-density': '1.3' });
  const shapes = await tab.evaluate(() => ({
    icons: [...document.querySelectorAll('.fs-time-picker-button, .fs-recurrence li>button')].map((b) => {
      const r = b.getBoundingClientRect();
      // A corner of min(R, 50%) stays unresolved in the computed value: the px part counts against half the height.
      // A pill corner (999px) draws as half the height too.
      const corner = getComputedStyle(b).borderTopLeftRadius;
      const px = parseFloat(corner.replace(/^min\(/, ''));
      return { name: b.getAttribute('aria-label'), w: r.width, h: r.height, radius: corner.includes('50%') || px >= 999 ? Math.min(px, r.height / 2) : px };
    }),
    chips: [...document.querySelectorAll('.fs-recurrence-day > label')].map((c) => getComputedStyle(c).borderTopLeftRadius),
    control: getComputedStyle(document.querySelector('.fs-recurrence-add > .fs-btn')).borderTopLeftRadius,
  }));
  assert.ok(shapes.icons.length >= 3);
  for (const b of shapes.icons) {
    assert.ok(Math.abs(b.w - b.h) <= 0.5, `${b.name} is square: ${b.w} x ${b.h}`);
    assert.ok(b.radius <= b.h / 2 + 0.5, `${b.name} radius ${b.radius} is at most a circle`);
  }
  assert.ok(shapes.chips.length === 7 && shapes.chips.every((r) => r === shapes.control), `chip corners ${shapes.chips}, button ${shapes.control}`);
  await tab.close();
});

test('the minute hand stops short of the 12 and each month title centers over its table', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.goto(`${base}/time-editor.html?picker=clock`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await tab.getByRole('button', { name: 'Choose Start time', exact: true }).click();
  const gap = await tab.evaluate(() => {
    const face = document.querySelector('.fs-time-picker:popover-open .fs-time-clock-face');
    const twelve = [...face.querySelectorAll(':scope>span')].find((s) => s.textContent === '12').getBoundingClientRect();
    const hand = face.querySelector('.fs-time-clock-minute');
    const was = hand.style.transform;
    hand.style.transform = 'rotate(0deg)';
    const top = hand.getBoundingClientRect().top;
    hand.style.transform = was;
    return top - twelve.bottom;
  });
  assert.ok(gap > 0, `minute hand ends ${gap}px below the 12`);

  await tab.goto(`${base}/time-editor.html?dateGrid&months=2`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await tab.locator('button[aria-haspopup=dialog]').nth(3).click();
  const offsets = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-time-picker:popover-open .fs-date-grid-months>div')].map((m) => {
      const t = document.createRange();
      t.selectNodeContents(m.querySelector('h2'));
      const text = t.getBoundingClientRect();
      const table = m.querySelector('table').getBoundingClientRect();
      return text.left + text.width / 2 - (table.left + table.width / 2);
    }),
  );
  assert.equal(offsets.length, 2);
  for (const o of offsets) assert.ok(Math.abs(o) <= 1, `title off its table center by ${o}px`);
  await tab.close();
});
