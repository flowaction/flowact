/**
 * The plot toolbar: a factory value, so a plot without one never carries this file. Its buttons run consumer code with
 * the plot: a zoom or range button calls the plot's setters, an export button an output function.
 */
import { BASE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { adoptStyle } from '../adopt-style.ts';
import { icon, ICON_STYLE, type IconMap } from '../icons.ts';
import { visibleKey } from '../parts/cursor.ts';
import type { Plot } from './plot.ts';
import { DEFAULT_TOOLBAR_MESSAGES, type ToolbarMessages } from './toolbar-messages.ts';

/** One toolbar button. */
export interface PlotTool<R> {
  /** The button's text and name; with `icon`, its name and hover title. */
  readonly label: string;
  /** Shows this icon in place of the label text. */
  readonly icon?: PlotToolIcon;
  /** Runs on a click, Enter, or Space. */
  run(plot: Plot<R>): void;
}

/** The icons a toolbar button can show. */
export type PlotToolIcon = 'zoom-in' | 'zoom-out' | 'reset' | 'download';

export interface PlotToolbarOptions {
  readonly messages?: Partial<ToolbarMessages>;
  /** Replaces the buttons' icons with SVG path data or markup. Other icons follow the preset's icon set. */
  readonly icons?: IconMap;
}

declare const TOOLBAR: unique symbol;
/** A toolbar `plotToolbar` makes. Pass it in `toolbar`; it has no members to read. */
export interface PlotToolbar<R> {
  readonly [TOOLBAR]: (plot: Plot<R>) => void;
}

/** What the container reads of a toolbar. */
export interface ToolbarPlug {
  /** Called once, before the first draw: the toolbar element for the root. `plot` gives the plot once it is made, and `messages` are the plot's for it. */
  mount(container: HTMLElement, name: string, plot: () => unknown, messages?: Partial<ToolbarMessages>): HTMLElement;
}

// A toolbar surface of ghost `.fs-btn` buttons from @flowact/ui-css, with its default tokens on the
// document for a page without a theme.
const STYLE = `
.fs-plot-toolbar{display:flex;flex:none;flex-wrap:wrap;align-self:flex-end;justify-self:end;gap:2px;max-width:100%;box-sizing:border-box;margin:0 0 calc(4px * var(--fs-density,1));padding:2px;border:var(--fs-toolbar-border-width) solid var(--fs-border);border-radius:calc(var(--fs-radius-control) + 2px);background:var(--fs-toolbar-bg);box-shadow:var(--fs-toolbar-shadow)}
.fs-plot-toolbar .fs-btn{--_h:max(24px,calc(var(--fs-control-sm) - 4px));box-sizing:border-box}
`;
const STEP: Readonly<Record<string, (i: number, n: number) => number>> = {
  ArrowRight: (i, n) => (i + 1) % n,
  ArrowLeft: (i, n) => (i - 1 + n) % n,
  Home: () => 0,
  End: (_, n) => n - 1,
};

/**
 * A `role=toolbar` row of `tools` above the legend. One button is in the tab order; arrow keys move between the buttons
 * in their visible order, wrapping, and Home and End go to the ends. Throws RangeError for an empty list.
 */
export function plotToolbar<R>(tools: readonly PlotTool<R>[], options: PlotToolbarOptions = {}): PlotToolbar<R> {
  if (tools.length === 0) throw new RangeError('a toolbar needs a tool');
  const mount: ToolbarPlug['mount'] = (container, name, plot, messages) => {
    const msgs = { ...DEFAULT_TOOLBAR_MESSAGES, ...messages, ...options.messages };
    const doc = container.ownerDocument;
    adoptStyle(doc.documentElement, TOKENS_CSS);
    adoptStyle(container, BASE_CSS);
    adoptStyle(container, STYLE + ICON_STYLE);
    const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
    const bar = doc.createElement('div');
    bar.className = 'fs-plot-toolbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', msgs.toolbar(name));
    const buttons = tools.map((tool, i) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'fs-btn';
      b.dataset['variant'] = 'ghost';
      b.dataset['size'] = 'sm';
      if (tool.icon) {
        b.dataset['icon'] = '';
        b.title = tool.label;
        b.setAttribute('aria-label', tool.label);
        b.append(icon(container, tool.icon, options.icons));
      } else b.textContent = tool.label;
      b.tabIndex = i === 0 ? 0 : -1;
      b.addEventListener('click', () => tool.run(plot() as Plot<R>));
      // A click or focus moves the tab stop too, so Tab comes back to the last button used.
      b.addEventListener('focus', () => buttons.forEach((o) => (o.tabIndex = o === b ? 0 : -1)));
      return b;
    });
    bar.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(e.target as HTMLButtonElement);
      const step = STEP[visibleKey(e.key, rtl)];
      if (i < 0 || !step || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      buttons[step(i, buttons.length)]!.focus();
    });
    bar.append(...buttons);
    return bar;
  };
  const plug: ToolbarPlug = { mount };
  return plug as unknown as PlotToolbar<R>;
}
