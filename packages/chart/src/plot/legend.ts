/**
 * The plot's interactive legend, a factory value (`plotLegend`): where it sits, its items as plain entries or buttons
 * that hide and show, and a continuous color map's ramp. A plot without it draws the plain list of `parts/legend.ts`
 * and never carries this file. The plot owns the hidden state; this file draws it and asks the plot to change it.
 */
import { activeIn } from '@flowact/dom/internal';
import { adoptStyle } from '../adopt-style.ts';
import type { PlotItem } from './points.ts';
import type { LegendItem } from './layout.ts';

/** How `plotLegend` shows the legend. */
export interface PlotLegendOptions {
  /** The side of the plot it sits on; `start` and `end` follow the host's direction. Default `top`. */
  readonly position?: 'top' | 'bottom' | 'start' | 'end';
  /** `row` wraps the items across, `column` stacks them. Default `row` at the top or bottom, `column` at a side. */
  readonly direction?: 'row' | 'column';
  /** Makes each series' item, and each category's for a kind colored by category, a button that hides and shows it. Default false. */
  readonly toggle?: boolean;
}

// A side legend lays the root out as a grid, so a toolbar keeps the top row whichever side the legend takes and the zoom
// sliders stay under the plot box.
// Limit: rows for two x axis sliders; a third overlaps the second, add rows if a plot ever zooms three x axes.
export const LEGEND_STYLE = `
.fs-plot-bottom>.fs-chart-legend{order:1;padding:calc(4px * var(--fs-density,1)) 0 0}
.fs-plot-start,.fs-plot-end{display:grid;grid-template-rows:auto minmax(0,1fr)}
.fs-plot-start{grid-template-columns:fit-content(40%) minmax(0,1fr)}
.fs-plot-end{grid-template-columns:minmax(0,1fr) fit-content(40%)}
.fs-plot-start>*,.fs-plot-end>*{grid-row:2}
.fs-plot-start>.fs-plot-toolbar,.fs-plot-end>.fs-plot-toolbar{grid-row:1;grid-column:1/-1}
.fs-plot-start>.fs-chart-legend,.fs-plot-end>.fs-plot-box,.fs-plot-end>.fs-chart-zoom{grid-column:1}
.fs-plot-end>.fs-chart-legend,.fs-plot-start>.fs-plot-box,.fs-plot-start>.fs-chart-zoom{grid-column:2}
.fs-plot-start>.fs-chart-zoom,.fs-plot-end>.fs-chart-zoom{grid-row:3}
.fs-plot-start>.fs-chart-zoom+.fs-chart-zoom,.fs-plot-end>.fs-chart-zoom+.fs-chart-zoom{grid-row:4}
.fs-plot-start>.fs-chart-legend,.fs-plot-end>.fs-chart-legend{align-self:center;max-height:100%;overflow:auto;padding:0 calc(8px * var(--fs-density,1))}
.fs-plot .fs-plot-column{flex-direction:column;flex-wrap:nowrap}
.fs-plot-item{display:flex;align-items:center;gap:4px;min-height:calc(24px * var(--fs-density,1));margin:0 -6px;padding:0 6px;border:0;border-radius:var(--fs-radius-item,4px);background:none;font:inherit;letter-spacing:var(--fs-letter-spacing,normal);color:inherit;cursor:pointer;outline:none;transition:background-color var(--fs-duration,150ms),color var(--fs-duration,150ms)}
.fs-plot-item:hover{background:color-mix(in oklab,currentColor 8%,transparent)}
.fs-plot-item:focus-visible{box-shadow:var(--fs-focus-ring,0 0 0 3px #6b94d773)}
.fs-plot-item[aria-pressed=false] .fs-chart-swatch{background:none!important;box-shadow:inset 0 0 0 1.5px var(--_c,currentColor)}
@media (forced-colors:active){.fs-plot-item:focus-visible{outline:2px solid Highlight}}
.fs-plot .fs-plot-line{height:2px;width:14px;border-radius:1px}
.fs-plot .fs-plot-ramp-item{flex-direction:column;align-items:stretch;gap:2px}
.fs-plot-ramp{height:10px;min-width:120px;border-radius:var(--fs-radius-sm,2px)}
.fs-plot-ticks{display:flex;justify-content:space-between;gap:8px;font-size:calc(11px * var(--fs-text-scale,1))}
`;

/** The root classes for `legend`: where the legend sits, and whether its list runs in a column. */
export function legendClasses(legend: PlotLegendOptions): { readonly root: string; readonly list: string } {
  const position = legend.position ?? 'top';
  const side = position === 'start' || position === 'end';
  return { root: position === 'top' ? '' : `fs-plot-${position}`, list: (legend.direction ?? (side ? 'column' : 'row')) === 'column' ? 'fs-plot-column' : '' };
}

/**
 * Shows `items` in `list`, hidden while there are none. An item is a button when `toggle` makes it one (pressed while
 * shown) or when `click` is set; `on` gets each press. A button that had focus keeps it across the redraw.
 */
export function fillPlotLegend(list: HTMLUListElement, items: readonly LegendItem[], o: { readonly toggle: boolean; readonly click: boolean; readonly rtl: boolean }, on: (index: number) => void): void {
  const doc = list.ownerDocument;
  const buttons = (): HTMLButtonElement[] => [...list.querySelectorAll('button')];
  const focused = buttons().indexOf(activeIn(list) as HTMLButtonElement);
  list.hidden = items.length === 0;
  list.replaceChildren(
    ...items.map((item, i) => {
      const li = doc.createElement('li');
      const { entry } = item;
      if (entry.ramp) {
        li.className = 'fs-plot-ramp-item';
        const bar = doc.createElement('span');
        bar.className = 'fs-plot-ramp';
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', entry.text);
        bar.style.background = `linear-gradient(${o.rtl ? 270 : 90}deg,${entry.ramp.colors.join(',')})`;
        const ticks = doc.createElement('span');
        ticks.className = 'fs-plot-ticks';
        ticks.setAttribute('aria-hidden', 'true');
        ticks.append(...entry.ramp.ticks.map((t) => Object.assign(doc.createElement('span'), { textContent: t, dir: 'auto' })));
        li.append(bar, ticks);
        return li;
      }
      const swatch = doc.createElement('span');
      swatch.className = `fs-chart-swatch${entry.fill === undefined ? ' fs-chart-empty' : ''}${entry.swatch === 'line' ? ' fs-plot-line' : ''}`;
      if (entry.fill !== undefined) {
        swatch.style.background = entry.fill;
        // A hidden item's hollow ring takes the series color.
        swatch.style.setProperty('--_c', entry.fill);
      }
      // Its own direction, so "30 to 40" in a right-to-left list does not show as "to 40 30".
      const label = Object.assign(doc.createElement('span'), { textContent: entry.text, dir: 'auto' });
      const pressable = o.toggle && item.toggle;
      if (!pressable && !o.click) {
        li.append(swatch, label);
        return li;
      }
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'fs-plot-item';
      if (pressable) button.setAttribute('aria-pressed', String(item.shown));
      button.append(swatch, label);
      button.addEventListener('click', () => on(i));
      li.append(button);
      return li;
    }),
  );
  if (focused >= 0) buttons()[focused]?.focus();
}

declare const LEGEND: unique symbol;
/** A legend `plotLegend` makes. Pass it in the plot's `legend`; it has no members to read. */
export interface PlotLegend {
  readonly [LEGEND]: true;
}

/** What the plot gives its legend. */
export interface LegendHost {
  readonly container: HTMLElement;
  readonly root: HTMLElement;
  readonly list: HTMLUListElement;
  readonly rtl: boolean;
  /** Whether the plot has `onLegendClick`, which makes every item a button. */
  readonly click: boolean;
  /** The last read legend items. */
  items(): readonly LegendItem[];
  /** The plot's hidden series and points. */
  hidden(): readonly (string | PlotItem)[];
  /** `item`, the `index`th of its series' items, was pressed: the plot calls `onLegendClick`. */
  clicked(item: LegendItem, index: number): void;
  /** A toggle changed the hidden list: the plot draws it and calls `onHiddenChange`. */
  hide(next: readonly (string | PlotItem)[]): void;
}

/** What the container reads of a legend. */
export interface LegendPlug {
  /** Called once, before the first draw: places the list and gives the function that fills it with items. */
  mount(h: LegendHost): (items: readonly LegendItem[]) => void;
  /** Whether its items are toggles, which `plotScene` draws hidden as a hollow ring. */
  readonly toggle: boolean;
}

/**
 * Places the legend on a side of the plot, in a row or a column, draws a continuous color map's ramp, and with
 * `toggle` makes each item a button that hides and shows its series or category (`hidden`, `onHiddenChange`). Without
 * it a plot shows a plain row of items above the plot. Its items are buttons for `onLegendClick` too.
 */
export function plotLegend(options: PlotLegendOptions = {}): PlotLegend {
  const plug: LegendPlug = { mount: (h) => legendOf(h, options), toggle: options.toggle ?? false };
  return plug as unknown as PlotLegend;
}

function legendOf(h: LegendHost, o: PlotLegendOptions): (items: readonly LegendItem[]) => void {
  adoptStyle(h.container, LEGEND_STYLE);
  const classes = legendClasses(o);
  if (classes.root) h.root.classList.add(classes.root);
  if (classes.list) h.list.classList.add(classes.list);
  const press = (i: number): void => {
    const items = h.items();
    const item = items[i]!;
    h.clicked(item, items.filter((l) => l.series === item.series).indexOf(item));
    if (!o.toggle || !item.toggle) return;
    const target = item.point === undefined ? item.series : { series: item.series, index: item.point };
    const same = (x: string | PlotItem): boolean => (typeof x === 'string' || typeof target === 'string' ? x === target : x.series === target.series && x.index === target.index);
    const hidden = h.hidden();
    h.hide(hidden.some(same) ? hidden.filter((x) => !same(x)) : [...hidden, target]);
  };
  return (items) => fillPlotLegend(h.list, items, { toggle: o.toggle ?? false, click: h.click, rtl: h.rtl }, press);
}
