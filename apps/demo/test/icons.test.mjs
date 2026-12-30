// Icon map: component buttons and toggles draw SVG icons, not text glyphs;
// a preset applied to a mounted page swaps them (`applyPreset` hands its icon set to the root); and a component's own
// `icons` option draws its path. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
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
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector(ready, { state: 'attached' });
  return { tab, errors };
}

const GLYPHS = /[▾▸◂▴▲▼⋮⋯×‹›↑↓⟳↻<>]/;

test('no component button, toggle, or sort mark shows a text glyph as its icon', { skip }, async () => {
  const pages = [
    ['grid.html', '.fs-grid-toggle'],
    ['grid-pivot-panel.html', '.fs-pivot-panel [role=toolbar] button'],
    ['gantt.html', '.fs-gantt-bar'],
    ['scheduler-sheet.html', '.fs-sched-ev[data-recurring]'],
    ['kanban.html', '.fs-kb-toggle'],
    ['timeline-view.html', '.fs-tl-bar button'],
    ['time-editor.html?dateGrid', '.fs-recurrence li>button'],
    ['graph-mind-map.html', '.fs-graph-toggle'],
    ['chart-plot-zoom.html', '.fs-plot-toolbar button'],
  ];
  for (const [page, ready] of pages) {
    const { tab, errors } = await open(page, ready);
    const found = await tab.evaluate((source) => {
      const glyphs = new RegExp(source);
      const roots = [...document.querySelectorAll('[class^="fs-"],[class*=" fs-"]')].filter((e) => !e.parentElement?.closest('[class^="fs-"],[class*=" fs-"]'));
      const out = [];
      for (const root of roots) {
        for (const el of root.querySelectorAll('button,summary,[role=button],.fs-grid-toggle,.fs-grid-sort,.fs-kb-toggle,.fs-graph-toggle')) {
          // A button's own text, not a card's or event's title inside it.
          const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
          const before = getComputedStyle(el, '::before').content;
          if (glyphs.test(own) || (before !== 'none' && glyphs.test(before))) out.push(`${el.className || el.tagName}: ${own || before}`);
        }
        // The sort marks and toggles hold an icon each.
        for (const el of root.querySelectorAll('.fs-grid-menu,.fs-kb-toggle,.fs-pivot-panel [role=toolbar] button,.fs-plot-toolbar button')) {
          if (!el.querySelector('svg.fs-icon path')) out.push(`${el.className || el.tagName}: no icon`);
        }
      }
      return out;
    }, GLYPHS.source);
    assert.deepEqual(found, [], page);
    assert.deepEqual(errors, [], page);
    await tab.close();
  }
});

test('a preset applied to a mounted page swaps the icons of its components', { skip }, async () => {
  const { tab, errors } = await open('theme-editor.html', 'iframe');
  const kanban = async () => {
    const frame = tab.frames().find((f) => f.url().includes('kanban.html'));
    await frame.waitForSelector('.fs-kb-toggle svg path', { state: 'attached' });
    return frame.$eval('.fs-kb-toggle svg', (s) => ({ html: s.innerHTML, stroke: getComputedStyle(s).strokeWidth }));
  };
  await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'default-custom');
  const line = await kanban();
  assert.match(line.html, /^<path d="M9 18l6-6-6-6"><\/path>$/, 'the default preset keeps the thin outline chevron');
  assert.equal(line.stroke, '2px', "the clean interface style's stroke");
  await tab.selectOption('select:not([name])', 'soft');
  await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'soft-custom');
  const filled = await kanban();
  assert.match(filled.html, /fill="currentColor"/, 'soft draws the filled set');
  await tab.selectOption('select:not([name])', 'terminal');
  await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'terminal-custom');
  const bold = await kanban();
  assert.match(bold.html, /^<path d="M9 6l6 6l-6 6"><\/path>$/, 'terminal draws the bold outline set');
  assert.equal(bold.stroke, '2.25px');
  await tab.selectOption('select:not([name])', 'default');
  await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'default-custom');
  assert.equal((await kanban()).html, line.html, 'a preset without icons brings the default back');
  assert.deepEqual(errors, []);
  await tab.close();
});

test("a component's icons option draws its own path over the preset's set", { skip }, async () => {
  for (const [icons, html] of [
    ['custom', '<path d="M5 12h14"></path>'],
    ['markup', '<g fill="none"><path d="M5 12h14" stroke-linecap="round"></path></g>'],
  ]) {
    const { tab, errors } = await open(`kanban.html?icons=${icons}&theme=soft`, '.fs-kb-toggle svg path');
    await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'soft');
    const drawn = await tab.$$eval('.fs-kb-toggle svg', (all) => [...new Set(all.map((s) => s.innerHTML))]);
    assert.deepEqual(drawn, [html], icons);
    assert.deepEqual(errors, [], icons);
    await tab.close();
  }
});
