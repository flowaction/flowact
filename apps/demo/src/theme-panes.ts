/**
 * Shared pieces of the theme pages: the demo pages shown as samples, a pane that shows one of them whole, and a swatch
 * strip of a preset's main tokens. Each pane is an existing demo page in an iframe, so it shows the real component.
 */
import { resolvePreset, type Display, type Preset } from '@flowact/theme';

export interface Sample {
  readonly title: string;
  readonly group: string;
  /** A demo page with a data set small enough to show whole. */
  readonly page: string;
  /** Smallest page size in px. The pane grows it until nothing in the page scrolls. */
  readonly size: readonly [width: number, height: number];
  /** Shown under Highlights and in the preset screenshots. */
  readonly highlight?: true;
}

/** Grid columns past the first measures, hidden so the table fits a pane. */
const GRID_STATE = JSON.stringify({
  columns: [['name', 200, 'left'], ['id', 70, 'left'], ['region', 110], ['m1', 110], ['m2', 130], ['m3', 130], ['due', 260], ...Array.from({ length: 23 }, (_, i) => [`m${i + 4}`, 100, null, true])]
    .map(([id, width, pin = null, hidden = false]) => ({ id, width, pin, hidden })),
  sort: [],
  filters: {},
});
const grid = (query: string) => `grid.html?${query}&state=${encodeURIComponent(GRID_STATE)}`;
const control = (title: string, section: string, width = 760): Sample => ({ title, group: 'Controls', page: `ui-kit.html?single&section=${section}`, size: [width, 120] });
/** The components of the UI kit, where `control` shows the styles alone. */
const basic = (title: string, group: string, width = 1040): Sample => ({ title, group: 'Basic UI', page: `ui-gallery.html?group=${group}`, size: [width, 120] });

export const SAMPLES: readonly Sample[] = [
  { title: 'Gantt', group: 'Gantt', page: 'gantt.html?tasks=12&zoom=week', size: [1180, 300], highlight: true },
  { title: 'Gantt with resource load', group: 'Gantt', page: 'gantt.html?tasks=12&zoom=week&resources=4&gridWidth=570', size: [1180, 480] },
  { title: 'Gantt with groups, split tasks and WBS', group: 'Gantt', page: 'gantt.html?tasks=12&zoom=week&group&split&rollup&wbs&gridWidth=545', size: [1180, 300] },
  { title: 'Gantt with an alternative schedule', group: 'Gantt', page: 'gantt.html?tasks=12&zoom=week&alternative', size: [1180, 300] },
  { title: 'Gantt, right to left', group: 'Gantt', page: 'gantt-rtl.html?tasks=12&zoom=week', size: [1180, 300] },
  { title: 'Kanban', group: 'Kanban', page: 'kanban.html?card=rich&rows=8&lanes=1', size: [1200, 300], highlight: true },
  { title: 'Kanban with a full board', group: 'Kanban', page: 'kanban.html?card=rich&rows=18&lanes=1&even', size: [1200, 300] },
  { title: 'Kanban with short cards', group: 'Kanban', page: 'kanban.html?rows=16&lanes=2', size: [1200, 300] },
  { title: 'Scheduler week', group: 'Scheduler', page: 'scheduler.html?events=60&hours=8-18', size: [960, 500], highlight: true },
  { title: 'Scheduler units', group: 'Scheduler', page: 'scheduler.html?events=60&resources=6&view=units&hours=8-18', size: [960, 500] },
  { title: 'Scheduler month', group: 'Scheduler', page: 'scheduler.html?events=60&view=month', size: [1000, 720] },
  { title: 'Scheduler year', group: 'Scheduler', page: 'scheduler.html?events=60&view=year', size: [1280, 500] },
  { title: 'Scheduler resource timeline', group: 'Scheduler', page: 'scheduler.html?events=60&resources=6&view=resource-day', size: [1200, 300] },
  { title: 'Scheduler agenda', group: 'Scheduler', page: 'scheduler.html?events=12&view=agenda', size: [900, 300] },
  { title: 'Grid', group: 'Grid', page: grid('rows=10'), size: [1030, 300], highlight: true },
  { title: 'Grid with aggregates', group: 'Grid', page: grid('rows=20&aggregate'), size: [1030, 300] },
  { title: 'Grid with checkboxes', group: 'Grid', page: grid('rows=20&select=all'), size: [1080, 300] },
  { title: 'Grid time columns', group: 'Grid', page: 'grid-time.html', size: [1280, 300] },
  { title: 'Grid sparklines', group: 'Grid', page: 'grid-sparkline.html?rows=12', size: [560, 300] },
  { title: 'Pivot with its panel', group: 'Grid', page: 'grid-pivot-panel.html?rows=400&unit=year', size: [1000, 400] },
  { title: 'Grid range and its chart', group: 'Grid', page: 'grid-chart.html?selected', size: [1000, 400] },
  { title: 'Pivot and its chart', group: 'Grid', page: 'grid-pivot-chart.html', size: [1000, 400] },
  { title: 'Timeline', group: 'Timeline', page: 'timeline-view.html?tasks=16&people=4', size: [1180, 300], highlight: true },
  { title: 'Workload', group: 'Timeline', page: 'workload.html', size: [1180, 300] },
  { title: 'Bars', group: 'Chart', page: 'chart-bar.html', size: [640, 200], highlight: true },
  { title: 'Bars over and under plan', group: 'Chart', page: 'chart-bar.html?view=stacked', size: [640, 200] },
  { title: 'Horizontal bars', group: 'Chart', page: 'chart-bar.html?view=horizontal', size: [640, 200] },
  { title: 'Range bars', group: 'Chart', page: 'chart-bar.html?view=range', size: [640, 200] },
  { title: 'Lines', group: 'Chart', page: 'chart-line.html', size: [640, 200] },
  { title: 'Stacked area', group: 'Chart', page: 'chart-line.html?view=stack', size: [640, 200] },
  { title: 'Bars, lines and candlesticks', group: 'Chart', page: 'chart-plot-combo.html', size: [640, 200] },
  { title: 'Donut', group: 'Chart', page: 'chart-pie.html', size: [640, 200], highlight: true },
  { title: 'Scatter', group: 'Chart', page: 'chart-scatter.html', size: [640, 200] },
  { title: 'Bubbles', group: 'Chart', page: 'chart-scatter.html?view=bubble', size: [640, 200] },
  { title: 'Radar', group: 'Chart', page: 'chart-radar.html', size: [640, 200] },
  { title: 'Radial bars', group: 'Chart', page: 'chart-radial.html', size: [640, 200] },
  { title: 'Gauge', group: 'Chart', page: 'chart-gauge.html', size: [640, 200] },
  { title: 'Funnel', group: 'Chart', page: 'chart-funnel.html', size: [640, 200] },
  { title: 'Sankey', group: 'Chart', page: 'chart-sankey.html', size: [640, 200] },
  { title: 'Treemap', group: 'Chart', page: 'chart-treemap.html', size: [640, 200] },
  { title: 'Candlesticks', group: 'Chart', page: 'chart-candlestick.html', size: [640, 200] },
  { title: 'Cell heatmap', group: 'Chart', page: 'chart-cell-heatmap.html', size: [640, 200] },
  { title: 'Reference lines and ranges', group: 'Chart', page: 'chart-plot-reference.html', size: [640, 200] },
  { title: 'Legend with a hidden series', group: 'Chart', page: 'chart-plot-legend.html?hidden=build', size: [640, 200] },
  { title: 'Zoom slider', group: 'Chart', page: 'chart-plot-zoom.html', size: [640, 200] },
  { title: 'Cumulative flow', group: 'Chart', page: 'chart-flow.html?generate=300', size: [720, 200] },
  { title: 'Burndown and burnup', group: 'Chart', page: 'chart-burn.html?generate=300', size: [720, 200] },
  { title: 'Throughput', group: 'Chart', page: 'chart-throughput.html?generate=300', size: [720, 200] },
  { title: 'Lead time', group: 'Chart', page: 'chart-lead-time.html?generate=300', size: [720, 200] },
  { title: 'Date heatmap', group: 'Chart', page: 'chart-heatmap.html?generate=300', size: [480, 200] },
  { title: 'Sparkline forms', group: 'Chart', page: 'chart-sparkline.html', size: [480, 200] },
  { title: 'PERT network', group: 'Graph', page: 'graph.html?pert&tasks=14', size: [900, 300] },
  { title: 'Flowchart', group: 'Graph', page: 'graph-flowchart.html', size: [640, 300] },
  { title: 'Org chart', group: 'Graph', page: 'graph-org-chart.html', size: [900, 300], highlight: true },
  { title: 'Mind map', group: 'Graph', page: 'graph-mind-map.html', size: [900, 300] },
  { title: 'Node shapes', group: 'Graph', page: 'graph-shapes.html', size: [900, 300] },
  { title: 'Time editors', group: 'Time editor', page: 'time-editor.html', size: [900, 300] },
  { title: 'Controls in context', group: 'Controls', page: 'ui-kit.html?single&section=context', size: [1040, 300], highlight: true },
  control('Buttons', 'buttons'),
  control('Groups and toggles', 'groups'),
  control('Inputs', 'fields'),
  control('Select and menu', 'select'),
  control('Checkbox, radio, switch', 'choice'),
  control('Badges', 'badges'),
  control('Tabs', 'tabs'),
  control('Toolbar', 'toolbar', 1400),
  control('Calendar', 'calendar'),
  control('Card', 'card'),
  control('Popover, tooltip, dialog', 'overlay'),
  control('Small parts', 'parts'),
  basic('Forms', 'forms'),
  basic('Dates and times', 'dates', 1200),
  basic('Dialog', 'dialogs', 640),
  basic('Menu, popover, command list', 'menus'),
  basic('Navigation', 'navigation'),
  basic('Notices and progress', 'notices'),
  basic('Data display', 'display'),
  basic('Chat', 'chat'),
];

/** The query keys `theme-query.ts` reads. */
const THEME_KEYS = ['theme', 'ui', 'mode', 'contrast', 'vision', 'density', 'size', 'textSize', 'motion', 'output', 'a11y'];

/** `page` with the theme keys of `query` added to its own query. */
export function paneUrl(page: string, query: URLSearchParams): string {
  const url = new URL(page, location.href);
  for (const key of THEME_KEYS) if (query.get(key)) url.searchParams.set(key, query.get(key)!);
  return url.pathname.split('/').pop()! + url.search;
}

/** px past which a page is taken as endless and shown at the size it has. */
const LIMIT = 4000;

/** How far the page scrolls on each axis, itself and in the boxes inside it: the longest scroll and the sum of all. */
function overflow(doc: Document): { most: [number, number]; sum: [number, number] } {
  const most: [number, number] = [0, 0];
  const sum: [number, number] = [0, 0];
  for (const el of [doc.scrollingElement!, ...doc.body.querySelectorAll('*')]) {
    const by = [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight] as const;
    if (by[0] < 2 && by[1] < 2) continue;
    const style = getComputedStyle(el);
    for (const axis of [0, 1] as const) {
      if (by[axis] < 2 || !(el === doc.scrollingElement || /auto|scroll/.test(axis ? style.overflowY : style.overflowX))) continue;
      most[axis] = Math.max(most[axis], by[axis]);
      sum[axis] += by[axis];
    }
  }
  return { most, sum };
}

const redraw = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 30))));

/**
 * The size at which the page in `frame` shows whole: from `size`, grown by what still scrolls until nothing does. An axis
 * where growing does not shorten the scroll (a box of fixed size inside the page) goes back and stays. A scroll that got
 * longer is a page that drew more meanwhile, so the measuring starts over, three times at most.
 * undefined when `live` turns false on the way.
 */
async function wholeSize(frame: HTMLIFrameElement, size: readonly [number, number], live: () => boolean): Promise<[number, number] | undefined> {
  const now: [number, number] = [...size];
  const left = [Infinity, Infinity];
  let restarts = 3;
  const added = [0, 0];
  const set = () => {
    frame.style.width = `${now[0]}px`;
    frame.style.height = `${now[1]}px`;
  };
  set();
  for (let i = 0; i < 10; i++) {
    await redraw();
    const doc = frame.contentDocument;
    if (!live() || !doc?.body) return undefined;
    const { most, sum } = overflow(doc);
    if (restarts && sum.some((by, axis) => left[axis]! > 0 && by > left[axis]!)) {
      restarts--;
      i = -1;
      [now[0], now[1]] = size;
      left.fill(Infinity);
      set();
      continue;
    }
    let grew = false;
    for (const axis of [0, 1] as const) {
      if (left[axis] === 0) continue;
      if (sum[axis] >= left[axis]!) {
        now[axis] -= added[axis]!;
        left[axis] = 0;
      } else if (most[axis]) {
        added[axis] = Math.min(most[axis], LIMIT - now[axis]);
        now[axis] += added[axis]!;
        left[axis] = sum[axis];
        grew = true;
      }
    }
    set();
    if (!grew) break;
  }
  return now;
}

/**
 * A pane that shows all of `sample`, scaled down to the width it gets and never up. `refit` measures the page again,
 * after a theme change. `level` is the heading of the pane. `data-fitted` marks a pane whose page is drawn and measured.
 */
export function samplePane(sample: Sample, heading: string, src: string, lazy: boolean, onLoad: (frame: HTMLIFrameElement) => void, level: 'h2' | 'h3' = 'h2'): { pane: HTMLElement; frame: HTMLIFrameElement; refit(): Promise<void> } {
  const pane = document.createElement('section');
  pane.className = 'pane sample';
  const title = document.createElement(level);
  const link = document.createElement('a');
  link.textContent = heading;
  link.href = src;
  title.append(link);
  const box = document.createElement('div');
  const frame = document.createElement('iframe');
  frame.title = `${heading} sample`;
  if (lazy) frame.loading = 'lazy';
  frame.src = src;
  box.append(frame);
  pane.append(title, box);
  const shape = ([w, h]: readonly [number, number]) => {
    pane.style.setProperty('--w', String(w));
    pane.style.setProperty('--h', String(h));
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;
    scale();
  };
  const scale = () => void (frame.style.scale = String(box.clientWidth / parseFloat(frame.style.width)));
  shape(sample.size);
  new ResizeObserver(scale).observe(box);
  let run = 0;
  const refit = async () => {
    const mine = ++run;
    delete pane.dataset.fitted;
    const size = await wholeSize(frame, sample.size, () => mine === run);
    if (!size) return;
    shape(size);
    pane.dataset.fitted = '';
  };
  frame.addEventListener('load', () => {
    onLoad(frame);
    void frame.contentDocument?.fonts.ready.then(refit);
  });
  return { pane, frame, refit };
}

const SWATCHES = ['--fs-bg', '--fs-surface-2', '--fs-fg', '--fs-primary', '--fs-accent', '--fs-danger', '--fs-warning', '--fs-success', '--fs-info', '--fs-chart-1', '--fs-chart-2', '--fs-chart-3', '--fs-chart-4', '--fs-chart-5'];

/** A row of color chips for `preset` under `display`, each titled with its token name and value. */
export function swatchStrip(doc: Document, preset: Preset, display: Partial<Display>): HTMLElement {
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const tokens = resolvePreset(preset, display.mode === 'system' ? { ...display, mode: system } : display);
  const strip = doc.createElement('div');
  strip.className = 'swatches';
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', `${preset.name} colors`);
  for (const name of SWATCHES) {
    const chip = doc.createElement('span');
    chip.title = `${name} ${tokens[name]}`;
    chip.style.setProperty('background', tokens[name]!);
    strip.append(chip);
  }
  return strip;
}
