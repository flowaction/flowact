/**
 * Drill down: a press on a mark opens the level under it, and the path above the plot goes back. `plotDrill` is a
 * factory value, so a plot without it carries none of this. The app's options stay the first level while another shows:
 * the control keeps them in `top` and gives the plot the level's options over them.
 */
import { activeIn, announce as sayIn, reportFault } from '@flowact/dom/internal';
import { adoptStyle } from '../adopt-style.ts';
import { icon, type IconMap } from '../icons.ts';
import type { PressInfo } from '../parts/press.ts';
import type { PlotAxis } from './axes.ts';
import { DEFAULT_DRILL_MESSAGES, type DrillMessages } from './drill-messages.ts';
import type { Series } from './draw.ts';
import type { PlotUpdate } from './plot.ts';
import type { PlotItem } from './points.ts';
import type { RadiusAxis, RotationAxis } from './polar.ts';
import type { PlotReference } from './reference.ts';
import type { TimeAxis } from './time-axis.ts';

/** One step of the path to a level. Plain data, so an app can save the path and set it again. */
export interface DrillStep {
  /** What was opened, such as a row's key. */
  readonly id: string | number;
  /** Its name in the path, in the plot's name, and in announcements. */
  readonly label: string;
}

/** What a level draws. Rows and series may be of another type on every level. An option left out is the plot's own. */
export interface DrillLevel {
  readonly series?: readonly Series<any>[];
  readonly dataset?: readonly any[];
  readonly x?: readonly (PlotAxis<any, 'bottom' | 'top'> | TimeAxis<any>)[];
  readonly y?: readonly PlotAxis<any, 'start' | 'end'>[];
  readonly rotation?: readonly RotationAxis<any>[];
  readonly radius?: readonly RadiusAxis<any>[];
  readonly references?: readonly PlotReference[];
}

export interface PlotDrillOptions<R> {
  /**
   * What a press on `mark` opens, or null for a mark with nothing under it, whose press goes to `onPress`. `path` is the
   * level the mark is on, empty on the first.
   */
  into(mark: Omit<PressInfo<R>, 'event'>, path: readonly DrillStep[]): DrillStep | null;
  /**
   * The level at `path`, which is never empty: from `rows`, the plot's own `dataset`, or from elsewhere as a Promise.
   * A Promise that fails shows its error with a button that calls this again. `signal` aborts when the reader leaves.
   */
  load(path: readonly DrillStep[], from: { readonly rows: readonly R[]; readonly signal: AbortSignal }): DrillLevel | Promise<DrillLevel>;
  readonly messages?: Partial<DrillMessages>;
}

declare const DRILL: unique symbol;
/** A drill down `plotDrill` makes. Pass it in the plot's `drill`; it has no members to read. */
export interface PlotDrill<R> {
  readonly [DRILL]: (rows: readonly R[]) => void;
}

type Change = PlotUpdate<never>;
type Mark = Omit<PressInfo<never>, 'event'>;

/** What the container gives the drill down. */
export interface DrillHost {
  readonly container: HTMLElement;
  readonly root: HTMLElement;
  readonly box: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly live: HTMLElement;
  /** The plot's own name. */
  readonly name: string;
  readonly icons: IconMap | undefined;
  readonly messages: Partial<DrillMessages> | undefined;
  /** The image's name while it loads. */
  loading(name: string): string;
  /** The options the plot draws now. */
  state(): Change;
  /** Draws the change. Throws RangeError for one it cannot draw, and changes nothing. */
  apply(change: Change): void;
  /** Puts the keyboard cursor on the first point `is` takes, or on none. */
  point(is: (mark: Mark) => boolean): void;
  /** The mark an element of the svg draws. */
  mark(target: Element): Mark | null;
  readonly options: {
    readonly drilled?: readonly DrillStep[] | undefined;
    readonly onDrillChange?: ((path: readonly DrillStep[]) => void) | undefined;
    readonly onZoomChange?: ((zoom: readonly []) => void) | undefined;
    readonly onHiddenChange?: ((hidden: readonly (string | PlotItem)[]) => void) | undefined;
    readonly onHighlightChange?: ((item: null) => void) | undefined;
    readonly onTooltipItemChange?: ((item: null) => void) | undefined;
  };
}

export interface DrillControl {
  /** The plot's name with the path. */
  name(): string;
  /** Draws the level in `drilled` for the first time; false on the first level. */
  start(): boolean;
  /** The app's `update`. `again` loads the level in `drilled` even when it shows. */
  update(change: Change, again?: boolean): void;
  /** Opens the level under `mark`; false for a mark without one. */
  press(mark: Mark): boolean;
  /** Takes Backspace under the first level. */
  key(e: KeyboardEvent): boolean;
  /** What the keyboard says at `mark`, from the point's own text. */
  say(mark: Mark | null, text: string): string;
  destroy(): void;
}

/** What the container reads of a drill down. */
export interface DrillPlug {
  mount(h: DrillHost): DrillControl;
}

/** The options a level has of its own. */
const LEVEL = ['series', 'dataset', 'x', 'y', 'rotation', 'radius', 'references'] as const;
const STYLE = `
.fs-plot>.fs-plot-path{flex:none;grid-row:1;grid-column:1/-1;padding:0 0 calc(4px * var(--fs-density,1));font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-chart-text,var(--fs-muted-fg,#44546f))}
.fs-plot>.fs-plot-path[hidden]{display:none}
.fs-plot-path ol{display:flex;flex-wrap:wrap;align-items:center;margin:0;padding:0;list-style:none}
.fs-plot-path li{display:flex;align-items:center}
.fs-plot-path .fs-icon{--s:calc(12px * var(--fs-text-scale,1))}
.fs-plot-path [aria-current]{padding:0 4px;font-weight:600}
.fs-plot-path button,.fs-plot-failed button{min-height:max(24px,calc(24px * var(--fs-density,1)));padding:0 4px;border:0;border-radius:var(--fs-radius-item,4px);background:none;font:inherit;letter-spacing:inherit;color:inherit;text-decoration:underline;text-underline-offset:2px;cursor:pointer;outline:none}
.fs-plot-failed button{padding:0 12px;border:1px solid var(--fs-chart-axis,var(--fs-border-strong,#94a3b8));text-decoration:none}
.fs-plot-path button:hover,.fs-plot-failed button:hover{background:color-mix(in oklab,currentColor 8%,transparent)}
.fs-plot-path button:focus-visible,.fs-plot-failed button:focus-visible{box-shadow:var(--fs-focus-ring,0 0 0 3px #6b94d773)}
@media (forced-colors:active){.fs-plot-path button:focus-visible,.fs-plot-failed button:focus-visible{outline:2px solid Highlight}}
.fs-plot-failed{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:0 16px;background:var(--fs-chart-surface,var(--fs-bg,#fff));font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-chart-text,var(--fs-muted-fg,#44546f));text-align:center;overflow-wrap:anywhere}
`;

const pick = <O extends object>(from: O, keys: readonly string[]): Partial<O> => Object.fromEntries(Object.entries(from).filter(([k]) => keys.includes(k))) as Partial<O>;
const drop = <O extends object>(from: O, keys: readonly string[]): Partial<O> => Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k))) as Partial<O>;
const same = (a: readonly DrillStep[], b: readonly DrillStep[]): boolean => a.length === b.length && a.every((s, i) => s.id === b[i]!.id);

function control(h: DrillHost, o: PlotDrillOptions<never>): DrillControl {
  const { container, root, svg, live } = h;
  const doc = root.ownerDocument;
  adoptStyle(container, STYLE);
  const msgs: DrillMessages = { ...DEFAULT_DRILL_MESSAGES, ...h.messages, ...o.messages };
  /** The app's options of the first level. Every key is there, so going back clears what the level set. */
  let top: Change = { ...Object.fromEntries(LEVEL.map((k) => [k, undefined])), ...pick(h.state(), [...LEVEL, 'loading']) };
  let path: readonly DrillStep[] = [];
  let flight: AbortController | undefined;
  /** Whether the level shown came at once, from rows at hand. */
  let atHand = false;

  const nav = doc.createElement('nav');
  nav.className = 'fs-plot-path';
  nav.setAttribute('aria-label', msgs.path);
  const list = doc.createElement('ol');
  nav.append(list);
  const failed = doc.createElement('div');
  failed.className = 'fs-plot-failed';
  const button = (text: string, press: () => void): HTMLButtonElement => {
    const b = Object.assign(doc.createElement('button'), { type: 'button', textContent: text, dir: 'auto' });
    b.addEventListener('click', press);
    return b;
  };
  const label = (): string => path.at(-1)?.label ?? h.name;
  /** Shows the path, and no failure. Focus that was on either goes to the plot. */
  const crumbs = (): void => {
    const on = activeIn(root);
    const lost = nav.contains(on) || failed.contains(on);
    failed.remove();
    nav.hidden = path.length === 0;
    list.replaceChildren(
      ...(nav.hidden ? [] : [h.name, ...path.map((s) => s.label)]).map((text, i) => {
        const li = doc.createElement('li');
        if (i === path.length) {
          const here = Object.assign(doc.createElement('span'), { textContent: text, dir: 'auto' });
          here.setAttribute('aria-current', 'true');
          li.append(here);
        } else li.append(button(text, () => go(path.slice(0, i))), icon(container, 'chevron-right', h.icons));
        return li;
      }),
    );
    if (lost) svg.focus({ preventScroll: true });
  };

  const fail = (error: unknown, heard: boolean): void => {
    reportFault(error, doc.defaultView);
    // Nothing of another level stays under the message, in the table, or in an export.
    h.apply({ ...pick(top, LEVEL), series: [], dataset: [], references: undefined, loading: false });
    const text = msgs.failed(label(), error);
    failed.replaceChildren(Object.assign(doc.createElement('span'), { textContent: text, dir: 'auto' }), button(msgs.retry, () => move(path, {})));
    h.box.append(failed);
    if (heard) sayIn(live, text);
  };
  /** Draws `level` over the first one, with `more`. `from` is the path it was asked for on, null when nobody moved. */
  const show = (level: DrillLevel, more: Change, from: readonly DrillStep[] | null): void => {
    h.apply({ loading: undefined, ...top, ...pick(level, LEVEL), ...more } as Change);
    if (!from) return;
    // Going back, the keyboard is where it went in.
    const step = from.length > path.length && same(from.slice(0, path.length), path) ? from[path.length]! : null;
    h.point((mark) => step !== null && o.into(mark, path)?.id === step.id);
    sayIn(live, msgs.opened(label(), path.length + 1));
  };
  /** Opens `next` and draws it with `more`, at once or when it has loaded. */
  const move = (next: readonly DrillStep[], more: Change, from: readonly DrillStep[] | null = path): void => {
    flight?.abort();
    flight = undefined;
    const moved = path !== next || failed.isConnected;
    path = next;
    if (moved) crumbs();
    const mine = new AbortController();
    try {
      const level = path.length === 0 ? {} : o.load(path, { rows: (top.dataset ?? []) as readonly never[], signal: mine.signal });
      atHand = !('then' in level);
      if (atHand) return show(level as DrillLevel, more, from);
      flight = mine;
      const settle = (run: () => void): void => {
        if (flight !== mine) return;
        flight = undefined;
        try {
          run();
        } catch (error) {
          fail(error, from !== null);
        }
      };
      h.apply({ ...more, loading: true });
      if (from) sayIn(live, h.loading(api.name()));
      (level as Promise<DrillLevel>).then((l) => settle(() => show(l, {}, from)), (error: unknown) => settle(() => fail(error, from !== null)));
    } catch (error) {
      fail(error, from !== null);
    }
  };
  /** A zoom, a hidden slice, a highlight, and a tooltip are of the level they were made on. A hidden series stays hidden by its id. */
  const fresh = (): Change => {
    const s = h.state();
    return { zoomed: [], hidden: (s.hidden ?? []).filter((x) => typeof x === 'string'), highlighted: null, tooltipItem: null };
  };
  /** The reader goes to `next`. */
  const go = (next: readonly DrillStep[]): void => {
    const before = h.state();
    const change = fresh();
    move(next, change);
    const { onDrillChange, onZoomChange, onHiddenChange, onHighlightChange, onTooltipItemChange } = h.options;
    if (before.zoomed?.length) onZoomChange?.([]);
    if ((before.hidden?.length ?? 0) > change.hidden!.length) onHiddenChange?.(change.hidden!);
    if (before.highlighted) onHighlightChange?.(null);
    if (before.tooltipItem) onTooltipItemChange?.(null);
    onDrillChange?.(next);
  };

  root.prepend(nav);
  crumbs();
  svg.addEventListener('pointerover', (e) => {
    const target = e.target as SVGElement;
    const mark = h.mark(target);
    if (mark && o.into(mark, path)) target.style.cursor = 'pointer';
  });
  const api: DrillControl = {
    name: () => (path.length === 0 ? h.name : msgs.name(h.name, path.map((s) => s.label))),
    start() {
      const { drilled } = h.options;
      if (!drilled?.length) return false;
      move(drilled, {}, null);
      return true;
    },
    update(change, again) {
      const moves = 'drilled' in change && (again || !same(change.drilled ?? [], path));
      const next = moves ? (change.drilled ?? []) : path;
      top = { ...top, ...pick(change, [...LEVEL, 'loading']) };
      const rest = drop(change, ['drilled', ...(moves || path.length > 0 ? LEVEL : []), ...(flight ? ['loading'] : [])]) as Change;
      // New rows of the app are new rows of a level made from them. One that was loaded stays, and the app asks for it again.
      if (moves) move(next, { ...(!same(next, path) && fresh()), ...rest });
      else if (path.length > 0 && atHand && 'dataset' in change) move(path, rest, null);
      else h.apply(rest);
    },
    press(mark) {
      const step = o.into(mark as never, path);
      if (step) go([...path, step]);
      return step !== null;
    },
    key(e) {
      if (e.key !== 'Backspace' || e.ctrlKey || e.altKey || e.metaKey) return false;
      // On the first level too: some browsers leave the page for the one before it.
      e.preventDefault();
      if (path.length > 0) go(path.slice(0, -1));
      return true;
    },
    say: (mark, text) => (mark && o.into(mark as never, path) ? msgs.opens(text) : text),
    destroy: () => flight?.abort(),
  };
  return api;
}

/**
 * Lets the reader open the level under a mark by a press or Enter, and go back by the path above the plot or Backspace.
 * The app says what a mark opens (`into`) and what each level draws (`load`), at once or as a Promise. The path is
 * `drilled`, `onDrillChange`, and `setDrill`.
 */
export function plotDrill<R>(options: PlotDrillOptions<R>): PlotDrill<R> {
  const plug: DrillPlug = { mount: (h) => control(h, options as unknown as PlotDrillOptions<never>) };
  return plug as unknown as PlotDrill<R>;
}
