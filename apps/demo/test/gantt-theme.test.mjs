// Gantt theme tokens on gantt.html and gantt-output.html: with no token set the stylesheet draws its old
// colors; tokens set on an ancestor re-color, re-shape, and re-font the Gantt, a component variable still beats its
// token, the time display-style tokens fade non-critical bars, hide baselines, pattern non-working cells, widen the
// today line, and dash slack; `--fs-density` sets the row height of a Gantt made without `rowHeight`, which still wins
// when given; and ganttScene reads the same token colors; under every preset a scale cell shows its label whole or, cut
// too narrow, not at all. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 500])), name: 'GanttThemeTest' })];
const PATTERN = 'repeating-linear-gradient(45deg, rgb(0, 0, 0) 0px, rgb(0, 0, 0) 1px, rgba(0, 0, 0, 0) 1px, rgba(0, 0, 0, 0) 6px)';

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

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  tab.errors = errors;
  return tab;
}

/** Sets `vars` on `document.body` and sends the theme change event from it, as `applyPreset` does. */
const theme = (tab, vars) =>
  tab.evaluate((vars) => {
    for (const [k, v] of Object.entries(vars)) document.body.style.setProperty(k, v);
    document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  }, vars);

const look = (tab) =>
  tab.evaluate(() => {
    const cs = (sel) => getComputedStyle(document.querySelector(sel) ?? document.createElement('i'));
    const bar = document.querySelector('.fs-gantt-bar[data-kind=task]:not([data-critical]):not([data-split])');
    return {
      bg: cs('.fs-gantt').backgroundColor,
      font: cs('.fs-gantt').fontFamily,
      bar: getComputedStyle(bar).backgroundColor,
      radius: getComputedStyle(bar).borderTopLeftRadius,
      opacity: getComputedStyle(bar).opacity,
      critical: document.querySelector('.fs-gantt-bar[data-critical]') && cs('.fs-gantt-bar[data-critical]').opacity,
      today: cs('.fs-gantt-today').backgroundColor,
      todayWidth: cs('.fs-gantt-today').width,
      baseline: cs('.fs-gantt-baseline').opacity,
      shade: cs('.fs-gantt-shade').backgroundImage,
      slack: cs('.fs-gantt-slack').borderTopStyle,
    };
  });

test('tokens on an ancestor re-theme the Gantt, and density sets the default row height', { skip }, async () => {
  const tab = await open('gantt.html?tasks=200&slack');
  // Slack comes after the first render, with the critical path.
  const marks = ['.fs-gantt-slack', '.fs-gantt-today', '.fs-gantt-baseline', '.fs-gantt-shade'];
  await tab.waitForFunction((marks) => marks.every((m) => document.querySelector(m)), marks, { timeout: 5000 }).catch(async () => {
    assert.fail(`missing: ${await tab.evaluate((marks) => marks.filter((m) => !document.querySelector(m)).join(' '), marks)}`);
  });
  const before = await look(tab);
  // The page's toolbar adopts the ui-css default tokens (clean), which the Gantt reads too.
  assert.equal(before.bg, 'rgb(253, 253, 253)');
  assert.equal(before.bar, 'rgb(39, 110, 225)', 'the clean primary without a theme');
  assert.equal(before.today, 'rgb(234, 88, 12)');
  assert.equal(before.radius, '4px');
  assert.equal(before.opacity, '1');
  assert.equal(before.todayWidth, '2px');
  assert.equal(before.baseline, '1');
  assert.equal(before.shade, 'none');
  assert.equal(before.slack, 'solid');

  await theme(tab, {
    '--fs-bg': '#101418',
    '--fs-primary': '#112233',
    '--fs-time-today': '#445566',
    '--fs-radius-event': '1px',
    '--fs-font': 'monospace',
    '--fs-time-noncritical-opacity': '0.45',
    '--fs-time-baseline-opacity': '0',
    '--fs-time-nonworking-pattern': PATTERN,
    '--fs-time-today-width': '4px',
    '--fs-time-slack-style': 'dashed',
    '--fs-density': '1.25',
  });
  const after = await look(tab);
  assert.equal(after.bg, 'rgb(16, 20, 24)');
  assert.equal(after.bar, 'rgb(17, 34, 51)');
  assert.equal(after.today, 'rgb(68, 85, 102)');
  assert.equal(after.radius, '1px');
  assert.equal(after.font, 'monospace');
  assert.equal(after.opacity, '0.45', 'fade-others dims a non-critical bar');
  assert.equal(after.baseline, '0', 'baseline hide draws none');
  assert.equal(after.shade, PATTERN);
  assert.equal(after.todayWidth, '4px');
  assert.equal(after.slack, 'dashed');
  // The critical path runs late in the project: focus bars from the last task back until one is critical.
  await tab.evaluate(async () => {
    for (const id of [...window.store.ids()].reverse()) {
      if (document.querySelector('.fs-gantt-bar[data-critical]')) return;
      window.gantt.focusBar(id);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  });
  const late = await look(tab);
  assert.equal(late.critical, '1', 'fade-others keeps a critical bar at full color');
  assert.equal(late.opacity, '0.45');

  // A component variable still beats the token it falls back to.
  await tab.evaluate(() => document.body.style.setProperty('--fs-gantt-bar', '#abcdef'));
  assert.equal((await look(tab)).bar, 'rgb(171, 205, 239)');

  const heights = await tab.evaluate(() => {
    const make = (rowHeight) => {
      const host = document.createElement('div');
      host.style.height = '300px';
      document.body.append(host);
      const g = window.createGantt(host, { ...window.ganttOptions, readOnly: true, ...(rowHeight && { rowHeight }) });
      const h = host.querySelector('.fs-grid-body [role=row]').getBoundingClientRect().height;
      g.destroy();
      host.remove();
      return h;
    };
    return [make(), make(28)];
  });
  assert.deepEqual(heights, [40, 28], 'density 1.25 makes 32 px rows 40 px; an explicit rowHeight wins');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('ganttScene takes the token colors the screen shows', { skip }, async () => {
  const tab = await open('gantt-output.html?tasks=200');
  const fills = (vars) =>
    tab.evaluate(
      ({ bytes, vars }) => {
        for (const [k, v] of Object.entries(vars)) document.body.style.setProperty(k, v);
        const out = new Set();
        const walk = (items) => {
          for (const i of items) {
            if (i.fill) out.add(i.fill);
            if (i.items) walk(i.items);
          }
        };
        walk(window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] }).items);
        return [...out];
      },
      { bytes: FONT, vars },
    );
  const plain = await fills({});
  assert.ok(plain.includes('#276ee1') && plain.includes('#ea580c'), 'the clean primary and the old today color without a theme');
  const themed = await fills({ '--fs-primary': '#112233', '--fs-time-today': '#445566' });
  assert.ok(themed.includes('#112233') && themed.includes('#445566'), 'token colors');
  assert.ok(!themed.includes('#276ee1') && !themed.includes('#ea580c'), 'no default bar or today color left');
  assert.ok((await fills({ '--fs-gantt-bar': '#abcdef' })).includes('#abcdef'), 'a component variable still wins');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a scale cell shows its label whole or not at all under every preset', { skip }, async () => {
  for (const query of ['', '?theme=dense&density=compact', '?theme=touch&density=spacious', '?theme=terminal&mode=dark']) {
    const tab = await open(`gantt.html${query}`);
    await tab.evaluate(() => document.fonts.ready);
    const out = await tab.evaluate(() => {
      const cells = [...document.querySelectorAll('.fs-gantt-scale .fs-gantt-cell')];
      const hidden = cells.filter((c) => c.firstElementChild.hidden);
      return { cut: cells.filter((c) => c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1).map((c) => c.textContent), hidden: hidden.map((c) => c.textContent) };
    });
    assert.deepEqual(out.cut, [], `${query || 'no theme'}: no scale label is cut`);
    // The page opens with a partial first month too narrow for "2026-10".
    assert.deepEqual(out.hidden, ['2026-10'], `${query || 'no theme'}: the label too wide for its cut cell is left out`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});
