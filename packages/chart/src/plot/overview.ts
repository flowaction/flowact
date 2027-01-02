/**
 * The overview strip: a zoom slider with the whole plot drawn small in its track. `plotOverview` is a factory value, so
 * a plot with a plain zoom slider carries none of this. The window, its keys, and its drags are the slider's (zoom.ts).
 */
import { adoptStyle } from '../adopt-style.ts';
import { icon } from '../icons.ts';
import { trackScale, type Range as Span, type Slider } from '../parts/slider.ts';
import { mirrorBox, type Box, type Mark } from './draw.ts';
import { drawPlot, type Prepared } from './layout.ts';
import { DEFAULT_OVERVIEW_MESSAGES, type OverviewMessages } from './overview-messages.ts';
import { svgMarks } from './svg.ts';
import { panned, zoomed, type ZoomAxis, type ZoomHost } from './zoom.ts';

declare const OVERVIEW: unique symbol;
/** An overview `plotOverview` makes. Pass it in the `slider` of an x axis's `zoom`; it has no members to read. */
export interface PlotOverview {
  readonly [OVERVIEW]: true;
}

/** The strip in an output: its marks at the plot's own x, from `y` down. */
export interface OverviewStrip {
  readonly y: number;
  readonly height: number;
  readonly marks: readonly Mark[];
}

export interface OverviewControl {
  /** Before a draw measures: puts the buttons where the axes of `p` leave room. */
  room(p: Prepared): void;
  /** Draws `p`, unzoomed, in the track of axis `a`, whose plot is `width` px wide with `area` in it. */
  draw(p: Prepared, a: ZoomAxis, width: number, area: Box): void;
  /** None while the axis is not drawn. */
  strip(): readonly OverviewStrip[];
}

/** What the zoom control reads of an overview. */
export interface OverviewPlug {
  /**
   * Makes the strip of one x axis out of `slider`. `axis` gives the axis as last drawn, and `show` shows a view, null for
   * all of the axis, reports it, and announces it.
   */
  mount(h: ZoomHost, slider: Slider, axis: () => ZoomAxis | undefined, show: (view: Span | null) => void): OverviewControl;
}

/** px of the picture's height, and of the room `drawPlot` leaves over and under an area without an axis. */
const HEIGHT = 40;
const PAD = 8;
/** px of a button's side, and of the two side by side. */
const BUTTON = 24;
const AXIS = 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))';
const WINDOW = 'var(--fs-chart-brush,var(--fs-primary,#257de0))';

const STYLE = `
.fs-chart-zoom.fs-plot-overview{height:calc(${HEIGHT}px * var(--fs-density,1));background:none}
.fs-plot-overview-below{margin-bottom:${BUTTON + 4}px}
.fs-plot-overview-picture{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.fs-plot-overview .fs-chart-zoom-window{min-width:8px;background:color-mix(in oklab,${WINDOW} 14%,transparent);box-shadow:none}
.fs-plot-overview .fs-chart-zoom-grip{inset-inline-start:-6px;width:12px}
.fs-plot-overview .fs-chart-zoom-grip:last-child{inset-inline:auto -6px}
.fs-plot-overview .fs-chart-zoom-grip::after{inset:10px 4px;outline:1px solid var(--fs-chart-surface,var(--fs-bg,#fff))}
@media (pointer:coarse){.fs-plot-overview .fs-chart-zoom-grip{inset-inline-start:-12px;width:24px}.fs-plot-overview .fs-chart-zoom-grip:last-child{inset-inline:auto -12px}.fs-plot-overview .fs-chart-zoom-grip::after{inset:10px}}
.fs-plot-overview-buttons{position:absolute;inset-inline-end:100%;inset-block:0;display:flex;align-items:center}
.fs-plot-overview-below .fs-plot-overview-buttons{inset-inline:auto 0;inset-block:calc(100% + 4px) auto}
.fs-plot-overview-buttons button{display:grid;place-items:center;width:${BUTTON}px;height:${BUTTON}px;padding:0;border:0;border-radius:var(--fs-radius-item,4px);background:none;color:var(--fs-chart-text,var(--fs-muted-fg,#44546f));cursor:pointer;outline:none}
.fs-plot-overview-buttons button:hover{background:color-mix(in oklab,currentColor 8%,transparent)}
.fs-plot-overview-buttons button[aria-disabled=true]{opacity:.4;cursor:default}
.fs-plot-overview-buttons button:focus-visible{box-shadow:var(--fs-focus-ring,0 0 0 3px #6b94d773)}
@media (forced-colors:active){.fs-plot-overview-buttons button:focus-visible{outline:2px solid Highlight}}
`;

function mount({ doc, root, rtl, options }: ZoomHost, slider: Slider, axis: () => ZoomAxis | undefined, show: (view: Span | null) => void, messages: Partial<OverviewMessages> | undefined): OverviewControl {
  const { track, thumb } = slider;
  const msgs = { ...DEFAULT_OVERVIEW_MESSAGES, ...options.partMessages?.overview, ...messages };
  adoptStyle(root, STYLE);
  track.classList.add('fs-plot-overview');
  const picture = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  picture.setAttribute('class', 'fs-plot-overview-picture');
  picture.setAttribute('aria-hidden', 'true');
  // The track is as wide as the plot area, but as high as the density makes it.
  picture.setAttribute('preserveAspectRatio', 'none');
  const buttons = doc.createElement('div');
  buttons.className = 'fs-plot-overview-buttons';
  buttons.setAttribute('role', 'group');
  buttons.setAttribute('aria-label', thumb.getAttribute('aria-label')!);
  const by = (factor: number): void => {
    const a = axis();
    if (a) show(factor === 0 ? null : zoomed(a, factor));
  };
  const button = (text: string, drawing: 'zoom-in' | 'zoom-out', factor: number): HTMLButtonElement => {
    const b = Object.assign(doc.createElement('button'), { type: 'button', title: text });
    b.setAttribute('aria-label', text);
    b.append(icon(root, drawing, options.icons));
    b.addEventListener('click', () => b.ariaDisabled !== 'true' && by(factor));
    return b;
  };
  const out = button(msgs.zoomOut, 'zoom-out', 2);
  const into = button(msgs.zoomIn, 'zoom-in', 0.5);
  buttons.append(out, into);
  track.prepend(picture);
  track.append(buttons);

  // A drag of the window that ends over the track clicks the track too, so a press counts only where it began.
  let down = false;
  track.addEventListener('pointerdown', (e) => (down = e.target === track));
  track.addEventListener('click', (e) => {
    const a = axis();
    if (!down || e.target !== track || !a?.view) return;
    const { to } = a.space;
    const at = trackScale(slider, { from: to(a.extent.from), to: to(a.extent.to) }, rtl)[1](e.clientX);
    show(panned(a, at - (to(a.view.from) + to(a.view.to)) / 2));
  });
  thumb.addEventListener('keydown', (e) => {
    const factor = e.key === '+' || e.key === '=' ? 0.5 : e.key === '-' ? 2 : e.key === '0' ? 0 : undefined;
    if (factor === undefined || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    by(factor);
  });

  let was: readonly unknown[] = [];
  let marks: readonly Mark[] = [];
  let over: readonly Mark[] = [];
  return {
    room: (p) => void track.classList.toggle('fs-plot-overview-below', p.axes.reduce((s, a) => (a.dir === 'y' && a.position === 'start' ? s + a.size : s), 0) < 2 * BUTTON),
    draw(p, a, width, area) {
      const share = (v: number): number => (a.space.to(v) - a.space.to(a.extent.from)) / (a.space.to(a.extent.to) - a.space.to(a.extent.from));
      const view = a.view ?? a.extent;
      const box = (from: number, to: number): Box => {
        const b = { x: area.x + area.width * from, y: PAD, width: area.width * (to - from), height: HEIGHT };
        return rtl ? mirrorBox(b, width) : b;
      };
      over = [{ kind: 'rect', ...box(share(view.from), share(view.to)), radius: 4, fill: WINDOW, opacity: 0.14 }, { kind: 'rect', ...box(share(view.from), share(view.to)), radius: 4, stroke: AXIS }];
      out.ariaDisabled = String(!a.view);
      const next = zoomed(a, 0.5);
      into.ariaDisabled = String(next !== null && next.from === view.from && next.to === view.to);
      // A zoom moves the window alone.
      const now = [p, width, area.x, area.width];
      if (now.every((v, i) => v === was[i])) return;
      was = now;
      // At the plot's own width and y axes, so a place along the strip is the same place along the plot. The values fill the height: a few round ticks would leave half of it empty.
      const small: Prepared = {
        ...p,
        axes: p.axes.map((m) => (m.dir === 'x' ? { ...m, position: 'none', size: 0 } : { ...m, option: { ...m.option, label: undefined, domainLimit: 'strict' } }) as typeof m),
        entries: p.entries.filter((e) => e.x === a.id),
      };
      const drawn = drawPlot(small, { width, height: HEIGHT + 2 * PAD, rtl, measure: () => 0 });
      marks = drawn.marks.slice(...drawn.layer).filter((m) => m.kind !== 'text');
      const left = box(0, 1).x;
      picture.setAttribute('viewBox', `${left} ${PAD} ${area.width} ${HEIGHT}`);
      picture.replaceChildren(...svgMarks(doc, marks));
    },
    strip: () => (track.hidden ? [] : [{ y: PAD, height: HEIGHT, marks: [...marks, ...over] }]),
  };
}

/**
 * Draws the whole plot small in the zoom slider of an x axis: `zoom: { slider: plotOverview() }`. Its window is the part
 * shown, which a drag, the slider's keys, a press on the strip, and two buttons move and resize.
 */
export function plotOverview(options: { readonly messages?: Partial<OverviewMessages> } = {}): PlotOverview {
  const plug: OverviewPlug = { mount: (...host) => mount(...host, options.messages) };
  return plug as unknown as PlotOverview;
}
