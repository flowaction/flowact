// The plot bundle budgets: esbuild (vite's) minified ESM bundles of named exports
// of packages/chart/src/index.ts, workspace packages resolved to their src/index.ts, gzipped with node zlib. Fails when
// `createPlot` with `bar` passes 20.5 KiB (17 KiB before the icons, +855 B; 18 KiB before the scene colors, +378 B;
// 18.5 KiB before `onPress`, +351 B of the press on a mark: the element under the pointer read back to its point, the
// row its kind read it from, and Enter on the keyboard cursor; 19 KiB before `onMenu`, the menu gestures the views hold; 20 KiB before `drill`, whose calls are in every plot and whose code is not) or holds a plug's module, a kind adds more than 5 KiB to `createPlot` alone, `bullet`, `boxPlot`,
// `waterfall` or `histogram`, which draw on `bar`, adds more than 2 KiB to `createPlot` with `bar`, a
// plug (a factory value for a plot option, such as `plotZoom`) adds more than 5 KiB to `createPlot` with `bar`, a kind's
// or a plug's bundle holds a time module (time, timeline, data, recurrence, scheduling), or `createChart` alone moves
// past 8 B over 26,112 B (21,503 B before the theme tokens, +283 B of `var()` text, +512 B of the input
// part rules, +177 B of the count numbers' gutter and density spacing, +293 B of `onPress` (the press on a point and
// the record the `records` and `values` forms report with it), +739 B of the icons, +2,787 B of the @flowact/ui-css range segmented control: BASE_CSS, TABS_CSS, and
// the default TOKENS_CSS, +22 B of the shared BASE_CSS and TABS_CSS rules: aria-pressed segments, the inner radius
// cap, the unchecked check hidden, +25 B of the ghost button fill and link underline tokens, +64 B of the letter spacing on chart text and native controls, +152 B of the icon markup builder, which builds an icon set's markup tag by tag because a page that enforces Trusted Types blocks `innerHTML`). A new plug goes in PLUGS and its modules in PLUG_MODULES.
// No browser: runs in the Chrome pass only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserName } from '../../../tools/browser-gate.mjs';
import { bundle as gzipBundle, slack } from './bundle-gzip.mjs';

const skip = browserName() === 'chromium' ? false : 'node only: runs in the Chrome pass';
const PLOT_WITH_BAR = 20.5 * 1024;
const PER_KIND = 5 * 1024;
const PER_BAR_KIND = 2 * 1024;
const PER_PLUG = 5 * 1024;
// +44 B since 26_580 B: the live region goes through the shared `announce` of `@flowact/dom` (WCAG 4.1.3).
// -2,887 B: the alias table of time zones comes only with a key field or `zoneName`.
// +167 B: a today line that follows the clock, and the check of a time passed as `today`.
// +850 B: `onMenu`, the menu gestures the views hold, on a point.
// +584 B: two fingers that zoom and pan, and one that pans a zoomed chart.
const CHART = 25_505;
const BAR_KINDS = ['bullet', 'boxPlot', 'waterfall', 'histogram'];
const KINDS = ['bar', 'rangeBar', 'sunburst', 'line', 'trendLine', 'rangeArea', 'scatter', 'pie', 'heatmap', 'treemap', 'sankey', 'candlestick', 'funnel', 'gauge', 'radar', 'radialBar', 'radialLine'];
const PLUGS = ['plotLegend', 'plotZoom', 'plotHighlight', 'plotAnimation', 'plotTooltip', 'plotCanvas', 'plotToolbar', 'plotCursor', 'plotDrill', 'plotOverview', 'errorBars', 'referenceLine', 'referenceArea', 'referencePoint'];
/** Modules only a plug brings: none may be in a plot that does not pass the plug. */
const PLUG_MODULES = /chart\/src\/(plot\/(legend|zoom|highlight|hit|animate|cursor|tooltip|pointer|canvas|toolbar|reference|drill|overview)\.ts|parts\/(slider|pinch)\.ts|kinds\/error-bars\.ts|zoom\.ts)$/;
const TIME = /packages\/(time|timeline|data|recurrence|scheduling)\//;

/** gzip bytes of a bundle of `names`, and the modules that put bytes in it. */
const bundle = (names) => gzipBundle(`export { ${names.join(', ')} } from './packages/chart/src/index.ts';`);

test('createPlot with bar stays within 20.5 KiB gzip and has no time or plug module', { skip }, async (t) => {
  const { gzip, modules } = await bundle(['createPlot', 'bar']);
  t.diagnostic(`createPlot + bar ${gzip} B gzip, budget ${PLOT_WITH_BAR} B`);
  assert.ok(gzip <= PLOT_WITH_BAR, `createPlot + bar ${gzip} B over ${PLOT_WITH_BAR} B`);
  assert.deepEqual(modules.filter((m) => TIME.test(m)), []);
  assert.deepEqual(modules.filter((m) => PLUG_MODULES.test(m)), []);
});

test('each plug adds at most 5 KiB gzip to createPlot with bar and brings no time module', { skip }, async (t) => {
  const base = (await bundle(['createPlot', 'bar'])).gzip;
  for (const plug of PLUGS) {
    const { gzip, modules } = await bundle(['createPlot', 'bar', plug]);
    t.diagnostic(`${plug} +${gzip - base} B (${gzip} B)`);
    assert.ok(gzip - base <= PER_PLUG, `${plug} adds ${gzip - base} B, over ${PER_PLUG} B`);
    assert.deepEqual(modules.filter((m) => TIME.test(m)), [], plug);
  }
});

test('each kind adds at most 5 KiB gzip to createPlot alone and brings no time module', { skip }, async (t) => {
  const base = (await bundle(['createPlot'])).gzip;
  t.diagnostic(`createPlot ${base} B gzip`);
  for (const kind of KINDS) {
    const { gzip, modules } = await bundle(['createPlot', kind]);
    t.diagnostic(`${kind} +${gzip - base} B (${gzip} B)`);
    assert.ok(gzip - base <= PER_KIND, `${kind} adds ${gzip - base} B, over ${PER_KIND} B`);
    assert.deepEqual(modules.filter((m) => TIME.test(m)), [], kind);
  }
});

test('each kind on bar adds at most 2 KiB gzip to createPlot with bar and brings no time module', { skip }, async (t) => {
  const base = (await bundle(['createPlot', 'bar'])).gzip;
  for (const kind of BAR_KINDS) {
    const { gzip, modules } = await bundle(['createPlot', 'bar', kind]);
    t.diagnostic(`${kind} +${gzip - base} B (${gzip} B)`);
    assert.ok(gzip - base <= PER_BAR_KIND, `${kind} adds ${gzip - base} B, over ${PER_BAR_KIND} B`);
    assert.deepEqual(modules.filter((m) => TIME.test(m)), [], kind);
  }
});

test('createChart alone stays at its recorded gzip and has no plot module', { skip }, async (t) => {
  const { gzip, modules } = await bundle(['createChart']);
  t.diagnostic(`createChart ${gzip} B gzip, base ${CHART} B`);
  assert.ok(Math.abs(gzip - CHART) <= slack(CHART), `createChart ${gzip} B, ${gzip - CHART} B from ${CHART} B`);
  assert.deepEqual(modules.filter((m) => /chart\/src\/(plot|kinds)\//.test(m)), []);
});
