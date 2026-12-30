// Preset accessibility and CSP gate. The preset gallery, the theme editor, and the base page of each
// component, under the presets default, dark (default in dark mode), high-contrast, and color-safe, served under a strict
// Content-Security-Policy (no 'unsafe-inline' for styles or scripts): no CSP block in any frame, no request outside the
// page's origin, and axe finds no serious or critical violation in any frame. In forced colors every tab stop draws a
// focus indicator (an outline, border, fill, or opacity on the focused element or an ancestor that goes away when focus
// moves on), and a selected Gantt bar, Kanban card, and Grid row (on grid-selection.html: the base grid page selects
// nothing) look different from unselected; the other base pages hold no selection. Pages read the preset from
// `?theme=<name>&mode=<brightness>`; the theme editor ignores the query and takes the preset from its own controls. axe
// is served from the page's origin, so the policy lets it in. WebKit matches `(forced-colors: active)` under emulation
// but draws no forced colors, so there the forced-colors part checks the page's own forced-colors rules only. Builds the
// demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CSP = "default-src 'self'; style-src 'self'; script-src 'self'";
const AXE = new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname;

/** Name, then preset and brightness. */
const PRESETS = [
  ['default', 'default', ''],
  ['dark', 'default', 'dark'],
  ['high-contrast', 'high-contrast', ''],
  ['color-safe', 'color-safe', ''],
];
const COMPONENTS = ['grid', 'gantt', 'scheduler', 'kanban', 'timeline-view', 'graph', 'time-editor', 'chart-plot'];
const PAGES = ['theme-gallery', 'theme-editor', ...COMPONENTS];
/** Tab stops checked per page, from the top of the document. */
const STOPS = 12;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist(), { 'content-security-policy': CSP });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Opens `page` under `preset`, with violations in every frame recorded in `window.__violations` and requests outside 127.0.0.1 in `external`. */
async function open(page, [, name, mode]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const tab = await context.newPage();
  const external = [];
  const blocked = [];
  await tab.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname === '127.0.0.1' && url.pathname === '/__axe.js') return r.fulfill({ path: AXE, contentType: 'text/javascript' });
    if (url.hostname === '127.0.0.1' || url.protocol === 'blob:' || url.protocol === 'data:') return r.continue();
    external.push(url.href);
    return r.abort();
  });
  // Chrome fires no securitypolicyviolation event for a style attribute set while its element is out of the document,
  // but logs the block, as Firefox and WebKit do.
  tab.on('console', (m) => /Content[- ]Security[- ]Policy/i.test(m.text()) && blocked.push(m.text()));
  await tab.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(`${e.violatedDirective} ${e.blockedURI} at ${e.sourceFile}:${e.lineNumber}`));
  });
  const want = page === 'theme-editor' ? `${name}-custom` : name;
  if (page === 'theme-editor') {
    await tab.goto(`${base}/theme-editor.html`);
    await tab.waitForFunction(() => document.documentElement.dataset.fsPreset === 'default-custom');
    await tab.selectOption('select:not([name])', name);
    if (mode) await tab.selectOption('select[name=mode]', mode);
  } else {
    await tab.goto(`${base}/${page}.html?theme=${name}${mode ? `&mode=${mode}` : ''}`);
  }
  // Every frame drawn and themed: the editor's preview frames take the editor's preset.
  await tab.waitForFunction((want) => [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument)].every((d) => d?.readyState === 'complete' && d.documentElement.dataset.fsPreset === want), want);
  if (!page.startsWith('theme-')) await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // The preset lands after the first style pass, so colors transition into it; axe would read them half way.
  for (const frame of tab.frames()) await frame.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}))));
  return { tab, external, blocked, done: () => context.close() };
}

/** In the page: the focused element, inside same-origin frames too. */
const DEEP_ACTIVE = `(() => { let el = document.activeElement; while (el?.contentDocument) el = el.contentDocument.activeElement; return el; })()`;
/**
 * In the page: the drawn look of `el` (and `up` ancestors): fill, text color, shadow, opacity, and the outline and each border
 * side only when drawn (a style other than none and a width), so an outline color under `outline-style: none` does not
 * count as a change.
 */
const LOOK = `(el, up) => {
  const out = [];
  for (let e = el, i = 0; e && e.nodeType === 1 && i <= up; e = e.parentElement, i++) {
    const s = getComputedStyle(e);
    const line = (style, width, ...rest) => s.getPropertyValue(style) === 'none' || s.getPropertyValue(style) === 'hidden' || parseFloat(s.getPropertyValue(width)) === 0 ? 'none' : [style, width, ...rest].map((p) => s.getPropertyValue(p)).join(' ');
    out.push([
      line('outline-style', 'outline-width', 'outline-color', 'outline-offset'),
      ...['top', 'right', 'bottom', 'left'].map((side) => line('border-' + side + '-style', 'border-' + side + '-width', 'border-' + side + '-color')),
      ...['box-shadow', 'background-color', 'background-image', 'color', 'text-decoration-line', 'opacity', 'visibility'].map((p) => s.getPropertyValue(p)),
    ].join(';'));
  }
  return out.join('|');
}`;

/** Tabs through the first STOPS stops; returns the stops whose element and ancestors look the same focused and unfocused. */
async function unseenFocus(tab) {
  await tab.evaluate(`window.__look = ${LOOK}; document.activeElement?.blur()`);
  const unseen = [];
  let seen = 0;
  for (let i = 0; i < STOPS; i++) {
    await tab.keyboard.press('Tab');
    const stop = await tab.evaluate(`(() => {
      const el = ${DEEP_ACTIVE};
      if (!el || el === el.ownerDocument.body || el === window.__stop?.el) return null;
      const prev = window.__stop;
      window.__stop = { el, look: window.__look(el, 3), name: el.tagName + '.' + el.className + ' ' + (el.getAttribute('aria-label') ?? el.textContent).slice(0, 40) };
      return { name: window.__stop.name, prev: prev && prev.el.isConnected && prev.look === window.__look(prev.el, 3) ? prev.name : null };
    })()`);
    if (!stop) break;
    seen++;
    if (stop.prev) unseen.push(stop.prev);
  }
  const last = await tab.evaluate(`(() => { const s = window.__stop; if (!s) return null; s.el.blur(); return s.el.isConnected && s.look === window.__look(s.el, 3) ? s.name : null; })()`);
  if (last) unseen.push(last);
  return { seen, unseen };
}

for (const preset of PRESETS)
  for (const page of PAGES)
    test(`${page} under ${preset[0]}: no CSP violation or external request, axe serious and critical 0, focus seen in forced colors`, { skip, timeout: 120_000 }, async () => {
      const { tab, external, blocked, done } = await open(page, preset);
      try {
        // axe first: forced colors on and off starts color transitions again.
        for (const frame of tab.frames()) await frame.addScriptTag({ url: '/__axe.js' });
        const axe = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' >> ')).join(', ')}`));
        await tab.emulateMedia({ forcedColors: 'active' });
        const { seen, unseen } = await unseenFocus(tab);
        const violations = [];
        for (const frame of tab.frames()) violations.push(...(await frame.evaluate(() => window.__violations)));
        assert.deepEqual(violations, [], 'no CSP violation in any frame');
        assert.deepEqual(blocked, [], 'no CSP block logged in any frame');
        assert.deepEqual(external, [], 'no request outside the page origin');
        assert.deepEqual(axe, [], 'axe serious and critical');
        assert.ok(seen > 0, 'Tab reaches the page');
        assert.deepEqual(unseen, [], 'every tab stop shows focus in forced colors');
      } finally {
        await done();
      }
    });

/** Page, the first element of its kind that is not selected, how to select it, and what it matches selected. */
const SELECTIONS = [
  ['gantt', '.fs-gantt-bar[data-kind=task]:not([data-selected])', (tab, el) => el.click(), '[data-selected]'],
  ['kanban', '.fs-kb-card:not(.fs-selected)', (tab, el) => el.click(), '.fs-selected'],
  ['grid-selection', '.fs-grid-body [role=row][aria-selected=false] .fs-grid-cell[aria-colindex="3"]', async (tab, el) => (await el.click(), tab.keyboard.press('Space')), '[aria-selected=true] > *'],
];

for (const preset of PRESETS)
  for (const [page, selector, select, selected] of SELECTIONS)
    test(`${page} under ${preset[0]}: a selected item looks different from unselected in forced colors`, { skip, timeout: 60_000 }, async () => {
      const { tab, done } = await open(page, preset);
      try {
        await tab.emulateMedia({ forcedColors: 'active' });
        await tab.evaluate(`window.__look = ${LOOK}`);
        const el = await tab.locator(selector).first().elementHandle();
        const look = () => el.evaluate((el) => (document.activeElement?.blur(), window.__look(el, 0)));
        const before = await look();
        await select(tab, el);
        await tab.waitForFunction(([el, m]) => el.matches(m), [el, selected]);
        assert.notEqual(await look(), before, `${selector} shows it is selected`);
      } finally {
        await done();
      }
    });
