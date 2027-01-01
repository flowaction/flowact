// Every component page under a strict Content-Security-Policy header (no 'unsafe-inline' for styles): no
// securitypolicyviolation event fires, and a rule of the component's own stylesheet is in effect. A `<style>` element
// and a `style` attribute are blocked there; constructed sheets in adoptedStyleSheets, CSSOM writes, and SVG
// presentation attributes are not. Angular pages run ahead-of-time compiled code, so they need no 'unsafe-eval'.
// `printPages` keeps the scene fonts, and `toPng` needs `img-src blob:`. Builds the demo first.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CSP = "default-src 'self'; style-src 'self'; script-src 'self'";

/** Page, then an element and one computed property its component's stylesheet sets, with the value it gives. */
const PAGES = [
  ['grid', '.fs-grid-row:not(.fs-grid-head)', 'height', '32px'],
  ['gantt', '.fs-gantt-bar[data-kind=summary]', 'background-repeat', 'no-repeat, no-repeat, no-repeat'],
  ['scheduler', '.fs-sched', 'display', 'flex'],
  ['kanban', '.fs-kb-grid', 'display', 'grid'],
  ['timeline-view', '.fs-tl', 'display', 'flex'],
  ['graph', '.fs-graph-stage', 'position', 'absolute'],
  ['time-editor', '.fs-time-editor', 'display', 'inline-grid'],
  ['chart', '.fs-chart', 'display', 'flex'],
  ['chart-burn', '.fs-chart-line', 'stroke', 'rgb(37, 125, 224)'],
  ['chart-sparkline', '.fs-chart-sparkline polyline', 'stroke', 'rgb(37, 125, 224)'],
  ['chart-bar', '.fs-plot', 'display', 'flex'],
  ['chart-line', '.fs-plot', 'display', 'flex'],
  ['chart-gauge', '.fs-plot', 'display', 'flex'],
  ['chart-candlestick', '.fs-plot', 'display', 'flex'],
  ['chart-cell-heatmap', '.fs-plot', 'display', 'flex'],
  ['chart-pie', '.fs-plot', 'display', 'flex'],
  ['chart-treemap', '.fs-plot', 'display', 'flex'],
  ['chart-radar', '.fs-plot', 'display', 'flex'],
  ['chart-radial', '.fs-plot', 'display', 'flex'],
  ['chart-funnel', '.fs-plot', 'display', 'flex'],
  ['chart-sankey', '.fs-plot', 'display', 'flex'],
  ['chart-plot-legend', '.fs-plot', 'display', 'flex'],
  ['chart-plot-zoom', '.fs-chart-zoom', 'height', '16px'],
  ['chart-drill', '.fs-plot', 'display', 'flex'],
  ['chart-overview', '.fs-plot-overview', 'height', '40px'],
  ['chart-plot-output', '.fs-plot', 'display', 'flex'],
  ['chart-plot-reference', '.fs-plot-toolbar', 'display', 'flex'],
  ['chart-plot-server', '.fs-plot', 'display', 'flex'],
  ['grid-plot', '.fs-plot', 'display', 'flex'],
  ['chart-scatter', '.fs-plot', 'display', 'flex'],
  ['chart-plot-combo', '.fs-plot', 'display', 'flex'],
  ['chart-plot-canvas', '.fs-plot-canvas', 'position', 'absolute'],
  ['chart-plot-highlight', '.fs-plot', 'display', 'flex'],
  ['chart-plot-animate', '.fs-plot', 'display', 'flex'],
  ['chart-plot-tooltip', '.fs-chart-tooltip:not([hidden])', 'position', 'absolute'],
  ['chart-plot-rtl', '.fs-plot text', 'unicode-bidi', 'plaintext'],
  ['grid-svelte', '.fs-grid-row:not(.fs-grid-head)', 'height', '32px'],
  ['grid-angular', 'fs-grid', 'display', 'block'],
  ['grid-pivot-panel-angular', 'fs-pivot-panel', 'display', 'block'],
  ['gantt-angular', 'fs-gantt', 'display', 'block'],
  ['scheduler-angular', 'fs-scheduler', 'display', 'block'],
  ['kanban-angular', 'fs-kanban', 'display', 'block'],
  ['timeline-view-angular', 'fs-timeline-view', 'display', 'block'],
  ['graph-angular', 'fs-graph', 'display', 'block'],
  ['time-editor-angular', 'fs-recurrence-editor', 'display', 'block'],
  ['chart-angular', 'fs-chart', 'display', 'block'],
  ['chart-plot-react', '.fs-plot', 'display', 'flex'],
  ['chart-plot-vue', '.fs-plot', 'display', 'flex'],
  ['chart-plot-svelte', '.fs-plot', 'display', 'flex'],
  ['chart-plot-angular', 'fs-plot', 'display', 'block'],
];
// output.html reads these system fonts for its scene, as output.test.mjs does.
const FONTS = { '/fonts/arial.ttf': '/System/Library/Fonts/Supplemental/Arial.ttf', '/fonts/gothic.ttc': '/System/Library/Fonts/AppleSDGothicNeo.ttc' };
const fonts = Object.values(FONTS).every((f) => existsSync(f));

let server, blobServer, browser, base, blobBase;
before(async () => {
  if (skip) return;
  server = await serve(demoDist(), { 'content-security-policy': CSP });
  blobServer = await serve(demoDist(), { 'content-security-policy': `${CSP}; img-src 'self' blob:` });
  base = `http://127.0.0.1:${server.address().port}`;
  blobBase = `http://127.0.0.1:${blobServer.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  blobServer?.close();
});

/** Opens `path` with every securitypolicyviolation recorded in `window.__violations`. */
async function open(path, origin = base) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (FONTS[url.pathname]) return r.fulfill({ path: FONTS[url.pathname] });
    // WebKit routes the blob: URL `toPng` draws from.
    return url.hostname === '127.0.0.1' || url.protocol === 'blob:' ? r.continue() : r.abort();
  });
  await tab.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(`${e.violatedDirective} at ${e.sourceFile}:${e.lineNumber}`));
  });
  await tab.goto(`${origin}/${path}`);
  return tab;
}

for (const [page, selector, property, value] of PAGES)
  test(`${page}: no CSP violation under style-src 'self', and its stylesheet applies`, { skip }, async () => {
    const tab = await open(`${page}.html`);
    await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(() => window.__violations), [], 'no inline style or style element blocked');
    const got = await tab.evaluate(([s, p]) => getComputedStyle(document.querySelector(s)).getPropertyValue(p), [selector, property]);
    assert.equal(got, value, `${selector} ${property} comes from the component stylesheet`);
    await tab.close();
  });

test(`printPages under style-src 'self': no CSP violation, and the printed text has its fonts`, { skip: skip || (!fonts && 'needs Arial and Apple SD Gothic Neo') }, async () => {
  const tab = await open(`output.html?${Object.keys(FONTS).map((f) => `font=${f}`).join('&')}`);
  await tab.waitForSelector('body[data-ready]');
  await tab.evaluate(() => {
    window.print = () => dispatchEvent(new Event('beforeprint'));
    window.printed = window.printPages(window.pages());
  });
  await tab.emulateMedia({ media: 'print' });
  const faces = await tab.evaluate(async () => {
    const families = [...new Set([...document.querySelectorAll('.fs-print [font-family]')].map((e) => e.getAttribute('font-family')))];
    await Promise.all(families.map((f) => document.fonts.load(`12px ${f}`)));
    return families.map((f) => [f, [...document.fonts].find((x) => x.family.replace(/"/g, '') === f)?.status ?? 'no @font-face']);
  });
  await tab.evaluate(() => (dispatchEvent(new Event('afterprint')), window.printed));
  assert.ok(faces.length > 0, 'the printed text names its fonts');
  for (const [family, status] of faces) assert.equal(status, 'loaded', `${family} draws from its @font-face`);
  assert.deepEqual(await tab.evaluate(() => window.__violations), [], 'no style element blocked');
  await tab.close();
});

test(`toPng needs img-src blob:, and draws with it`, { skip }, async () => {
  const png = async (origin) => {
    const tab = await open('output.html', origin);
    await tab.waitForSelector('body[data-ready]');
    const got = await tab.evaluate(() => window.toPng(window.scene).then((b) => b.type, (e) => e.name));
    const violations = await tab.evaluate(() => window.__violations.map((v) => v.split(' ')[0]));
    await tab.close();
    return [got, violations];
  };
  assert.deepEqual(await png(base), ['EncodingError', ['img-src']], 'without blob: the SVG image is blocked');
  assert.deepEqual(await png(blobBase), ['image/png', []], `img-src 'self' blob: is enough`);
});
