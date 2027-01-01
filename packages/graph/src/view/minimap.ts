/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import type { Point } from '../contract.ts';
import type { GraphLayout, NodeBox } from '../layout.ts';
import { adoptStyle } from '../adopt-style.ts';

/** What `createGraph` keeps of a minimap it made. */
export interface MinimapView {
  /** Draws the boxes of `layout`, those of `containers` under the others. `origin` turns a layout point into a canvas point. */
  draw(layout: GraphLayout, origin: Point, containers: { has(id: Id): boolean }): void;
  /** Marks the part of the layout the graph shows. Returns the height the minimap takes at its bottom, px. */
  show(area: NodeBox): number;
  destroy(): void;
}

/** Makes the minimap of the graph whose scroll area is `root`; `go` centers the view on a layout point. */
export type GraphMinimap = (root: HTMLElement, go: (x: number, y: number) => void) => MinimapView;

const SVG = 'http://www.w3.org/2000/svg';
/** From the graph's corner, px. */
const INSET = 12;
// The strip under the canvas lets the last row scroll clear of the map, and the scroll margin keeps what takes focus
// above it.
const STYLE = `
.fs-graph-minimap-at{position:relative;height:0;z-index:2}
.fs-graph-minimap{position:absolute;box-sizing:border-box;width:160px;height:100px;padding:4px;overflow:hidden;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));border:1px solid var(--fs-graph-rule,var(--fs-border,#d9d9d9));border-radius:min(var(--fs-radius-card,8px),8px);box-shadow:var(--fs-elev-card,0 0 #0000);cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none}
.fs-graph-minimap[hidden]{display:none}
.fs-graph-minimap svg{display:block;width:100%;height:100%;overflow:visible}
.fs-graph-minimap path{fill:var(--fs-graph-edge,var(--fs-time-dependency,#626f86))}
.fs-graph-minimap path:first-child{fill:var(--fs-graph-container,var(--fs-muted,#f2f2f2));stroke:var(--fs-graph-rule,var(--fs-border,#d9d9d9));vector-effect:non-scaling-stroke}
.fs-graph-minimap rect{fill:color-mix(in srgb,var(--fs-graph-focus,var(--fs-ring,#0c66e4)) 12%,transparent);stroke:var(--fs-graph-focus,var(--fs-ring,#0c66e4));stroke-width:1.5;vector-effect:non-scaling-stroke}
.fs-graph[data-minimap]>.fs-graph-canvas{margin-block-end:var(--fs-graph-minimap-room)}
.fs-graph[data-minimap] :is(.fs-graph-node,.fs-graph-edge){scroll-margin-block-end:var(--fs-graph-minimap-room)}
@media (forced-colors:active){.fs-graph-minimap path{fill:CanvasText}.fs-graph-minimap path:first-child{fill:none;stroke:CanvasText}.fs-graph-minimap rect{fill:none;stroke:Highlight;stroke-width:2}}
@media print{.fs-graph-minimap{display:none}}
`;

/**
 * A small picture of the whole graph at its bottom inline end corner, with the part in view marked: a press on it goes
 * there, and a drag moves the view along. Pass it as `GraphOptions.minimap`. It is hidden from assistive technology and
 * is no Tab stop, since the arrow keys, Home and End already bring any node into view. A graph under twice its width or
 * two and a half times its height does not show it.
 */
export const graphMinimap: GraphMinimap = (root, go) => {
  const doc = root.ownerDocument;
  adoptStyle(root, STYLE);
  const at = doc.createElement('div');
  at.className = 'fs-graph-minimap-at';
  const el = doc.createElement('div');
  el.className = 'fs-graph-minimap';
  el.setAttribute('aria-hidden', 'true');
  const make = (name: string): Element => doc.createElementNS(SVG, name);
  const [svg, all, under, over, mark] = [make('svg'), make('g'), make('path'), make('path'), make('rect')];
  all.append(under, over, mark);
  svg.append(all);
  el.append(svg);
  at.append(el);
  root.after(at);
  const rtl = doc.defaultView?.getComputedStyle(root).direction === 'rtl';
  let [width, height] = [1, 1];
  let origin: Point = { x: 0, y: 0 };
  let area: NodeBox = { x: 0, y: 0, width: 0, height: 0 };
  /** Where a drag holds the marked part, layout px from its middle; null without a drag. */
  let grip: Point | null = null;
  /** The layout point under the pointer, as the svg fits and centers the whole layout. */
  const point = (e: PointerEvent): Point => {
    const r = svg.getBoundingClientRect(), k = Math.min(r.width / width, r.height / height);
    const x = (rtl ? r.right - e.clientX : e.clientX - r.left) - (r.width - width * k) / 2;
    return { x: x / k - origin.x, y: (e.clientY - r.top - (r.height - height * k) / 2) / k - origin.y };
  };
  const follow = (e: PointerEvent): void => {
    const p = point(e);
    go(p.x - grip!.x, p.y - grip!.y);
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const p = point(e), held = p.x >= area.x && p.x <= area.x + area.width && p.y >= area.y && p.y <= area.y + area.height;
    grip = held ? { x: p.x - area.x - area.width / 2, y: p.y - area.y - area.height / 2 } : { x: 0, y: 0 };
    el.setPointerCapture(e.pointerId);
    follow(e);
  });
  el.addEventListener('pointermove', (e) => void (grip && follow(e)));
  el.addEventListener('lostpointercapture', () => void (grip = null));
  // A press here leaves keyboard focus on the node that has it.
  el.addEventListener('mousedown', (e) => e.preventDefault());
  const num = (n: number): number => Math.round(n * 100) / 100;
  return {
    draw(layout, from, containers) {
      origin = from;
      [width, height] = [Math.max(1, layout.width), Math.max(1, layout.height)];
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      if (rtl) all.setAttribute('transform', `translate(${width}) scale(-1 1)`);
      const d = ['', ''];
      for (const [id, b] of layout.nodes) d[containers.has(id) ? 0 : 1] += `M${num(b.x + from.x)} ${num(b.y + from.y)}h${b.width}v${b.height}h${-b.width}z`;
      under.setAttribute('d', d[0]!);
      over.setAttribute('d', d[1]!);
    },
    show(next) {
      area = next;
      const [w, h] = [root.clientWidth, root.clientHeight];
      el.hidden = false;
      const size = [el.offsetWidth, el.offsetHeight] as const;
      el.hidden = w < 2 * size[0] || h < 2.5 * size[1];
      root.toggleAttribute('data-minimap', !el.hidden);
      root.style.setProperty('--fs-graph-minimap-room', `${size[1] + 2 * INSET}px`);
      if (el.hidden) return 0;
      // Clear of the scroll bars a mouse user may have.
      el.style.insetBlockEnd = `${INSET + root.offsetHeight - h}px`;
      el.style.insetInlineEnd = `${INSET + root.offsetWidth - w}px`;
      for (const [k, v] of Object.entries({ x: area.x + origin.x, y: area.y + origin.y, width: area.width, height: area.height })) mark.setAttribute(k, String(num(v)));
      return size[1] + 2 * INSET;
    },
    destroy() {
      at.remove();
      root.removeAttribute('data-minimap');
    },
  };
};
