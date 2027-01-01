// Theme tokens in @flowact/chart. Without tokens the plot and the chart draw their old colors and shapes. Tokens
// set on an ancestor, followed by `fs-themechange` from it, reach the svg marks, the legend, the toolbar, the range
// buttons, and a canvas series layer (painted again); a component variable on the container still
// wins over the token. `--fs-motion: 0` turns plot animation off. Bundles the package source with esbuild (vite's).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();

let browser, bundle;
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = "export * from './packages/chart/src/index.ts';";
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

async function open() {
  const tab = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.setContent('<!doctype html><div id="page"><div id="svg" style="width:600px"></div><div id="canvas" style="width:600px"></div><div id="chart" style="width:600px"></div></div>');
  await tab.addScriptTag({ content: bundle });
  await tab.evaluate(() => {
    const { bar, createChart, createPlot, plotCanvas, plotToolbar } = window.FS;
    const options = { label: 'Hours', dataset: [{ w: 'A', v: 3 }, { w: 'B', v: 5 }], x: [{ field: 'w' }], y: [{}], series: [bar({ value: 'v', label: 'V' })] };
    const DAY = 86_400_000;
    window.made = {
      svg: createPlot(document.getElementById('svg'), { ...options, toolbar: plotToolbar([{ label: 'Reset', run() {} }]) }),
      canvas: createPlot(document.getElementById('canvas'), { ...options, renderer: plotCanvas({ rects: 0 }) }),
      chart: createChart(document.getElementById('chart'), {
        data: { kind: 'records', records: [0, 3 * DAY], time: { read: (r) => ({ wall: r, dateOnly: true }) } },
        rangeButtons: [{ from: 0, to: 7 * DAY, label: 'Week' }],
        now: () => 0,
      }),
    };
    document.querySelector('#chart .fs-chart-ranges button').click();
  });
  // The pressed button's colors ease in over --fs-duration.
  await tab.waitForTimeout(300);
  tab.errors = errors;
  return tab;
}

/** Computed values of the parts the tokens reach, and the canvas px in the middle of the second bar. */
const read = (tab) =>
  tab.evaluate(() => {
    const css = (sel, prop) => getComputedStyle(document.querySelector(sel)).getPropertyValue(prop);
    const canvas = document.querySelector('#canvas canvas');
    const layout = window.made.canvas.layout();
    const ratio = canvas.width / canvas.clientWidth;
    const px = canvas.getContext('2d').getImageData(Math.floor(layout.x()('B') * ratio), Math.floor(layout.y()(2) * ratio), 1, 1).data;
    return {
      bar: getComputedStyle(document.querySelector('#svg .fs-chart-svg rect[fill^="var(--fs-chart-series-1"]')).fill,
      legend: css('#svg .fs-chart-legend', 'color'),
      font: css('#svg .fs-chart-legend', 'font-family'),
      buttonRadius: css('#svg .fs-plot-toolbar button', 'border-top-left-radius'),
      pressed: css('#chart .fs-chart-ranges button', 'background-color'),
      canvas: [...px].join(','),
    };
  });

const theme = (tab, vars, on = '#page') =>
  tab.evaluate(
    async ([vars, on]) => {
      const el = document.querySelector(on);
      for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
      el.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    [vars, on],
  );

test('without tokens the chart keeps its colors; tokens on an ancestor and a theme change reach every part', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await read(tab), {
    bar: 'rgb(37, 125, 224)',
    legend: 'rgb(99, 99, 99)',
    font: 'system-ui, sans-serif',
    buttonRadius: '8px',
    pressed: 'rgb(253, 253, 253)',
    canvas: '37,125,224,255',
  });
  await theme(tab, { '--fs-chart-1': '#112233', '--fs-muted-fg': '#223344', '--fs-primary': '#334455', '--fs-bg': '#000000', '--fs-radius-control': '9px', '--fs-seg-active-bg': '#334455', '--fs-font': 'monospace' });
  await tab.waitForTimeout(300);
  assert.deepEqual(await read(tab), {
    bar: 'rgb(17, 34, 51)',
    legend: 'rgb(34, 51, 68)',
    font: 'monospace',
    buttonRadius: '9px',
    pressed: 'rgb(51, 68, 85)',
    canvas: '17,34,51,255',
  });
  // A component variable on the container wins over the token.
  await theme(tab, { '--fs-chart-series-1': '#445566' }, '#canvas');
  assert.equal((await read(tab)).canvas, '68,85,102,255', 'the canvas paints the component variable');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('--fs-motion 0 turns plot animation off', { skip }, async () => {
  const tab = await open();
  const running = (motion) =>
    tab.evaluate(async (motion) => {
      const { bar, createPlot, plotAnimation } = window.FS;
      const el = document.createElement('div');
      el.style.width = '400px';
      if (motion !== null) el.style.setProperty('--fs-motion', motion);
      document.body.append(el);
      const plot = createPlot(el, { label: 'M', dataset: [{ w: 'A', v: 3 }], x: [{ field: 'w' }], y: [{}], series: [bar({ value: 'v' })], animation: plotAnimation() });
      const n = el.getAnimations({ subtree: true }).length;
      plot.destroy();
      el.remove();
      return n;
    }, motion);
  assert.ok((await running(null)) > 0, 'animates without the token');
  assert.equal(await running('0'), 0, 'no animation at --fs-motion 0');
  await tab.close();
});
