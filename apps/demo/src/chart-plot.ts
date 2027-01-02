/**
 * Plot, vanilla: the plot pages' options through `createPlot`, the reference the wrapper pages are compared with.
 * `window.twin` is the setup's `twin`, for the tests to call `update` with.
 */
import { createPlot } from '@flowact/chart';
import { brushes, highlights, next, options, overlays, plotEvents, tooltipItems, twin, zooms, type PlotDemo } from './chart-plot-setup.ts';

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
let plot = createPlot(root, options);
performance.mark('fs:first-render');

const demo: PlotDemo = {
  dataset: () => plot.setDataset(next.dataset),
  series: () => plot.setSeries(next.series),
  x: () => plot.setAxes({ x: next.x }),
  y: () => plot.setAxes({ y: next.y }),
  rotation: () => plot.setAxes({ rotation: next.rotation }),
  radius: () => plot.setAxes({ radius: next.radius }),
  tooltipItem: () => plot.setTooltipItem(next.tooltipItem),
  cursor: () => plot.update({ cursor: next.cursor }),
  drilled: () => plot.setDrill(next.drilled),
  loading: () => plot.setLoading(true),
  hidden: () => plot.setHidden(next.hidden),
  zoomed: () => plot.setZoom(next.zoomed),
  highlighted: () => plot.setHighlight(next.highlighted),
  references: () => plot.update({ references: next.references }),
  animation: () => plot.update({ animation: undefined }),
  twin: (on) => plot.update(twin[on ? 'on' : 'off']),
  label(name) {
    plot.destroy();
    plot = createPlot(root, { ...options, label: name });
    Object.assign(window, { plot });
  },
  unmount: () => plot.destroy(),
};
Object.assign(window, { plot, demo, overlays, tooltipItems, twin, highlights, zooms, brushes, plotEvents });
