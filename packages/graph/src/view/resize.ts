/// <reference lib="dom" />
import { adoptStyle } from '../adopt-style.ts';

/** The sides a resize moves: -1 the start or top one, 1 the end or bottom one, 0 neither on that axis. */
export interface ResizeEdge {
  readonly x: -1 | 0 | 1;
  readonly y: -1 | 0 | 1;
}

/** What `createGraph` keeps of the resize handles it made. */
export interface ResizeView {
  /** The frame that holds the handles; the graph places it over a node. */
  readonly el: HTMLElement;
  /** The sides the handle `target` moves; undefined for any other element. */
  edge(target: Element): ResizeEdge | undefined;
}

/** Makes the resize handles of the graph whose scroll area is `root`. */
export type GraphResizeHandles = (root: HTMLElement) => ResizeView;

// A handle keeps its size on screen at any zoom (`--_z` is one over the zoom). A node without a position to write keeps
// its start and top sides, so those have no handle.
const STYLE = `
.fs-graph-resize{--_s:calc(8px*var(--_z,1));position:absolute;z-index:1;pointer-events:none}
.fs-graph-resize>div{position:absolute;pointer-events:auto;touch-action:none}
.fs-graph-resize>[data-x="0"]{inset-inline:0}
.fs-graph-resize>[data-x="-1"]{inset-inline-start:calc(var(--_s)/-2);width:var(--_s)}
.fs-graph-resize>[data-x="1"]{inset-inline-end:calc(var(--_s)/-2);width:var(--_s)}
.fs-graph-resize>[data-y="0"]{inset-block:0}
.fs-graph-resize>[data-y="-1"]{top:calc(var(--_s)/-2);height:var(--_s)}
.fs-graph-resize>[data-y="1"]{bottom:calc(var(--_s)/-2);height:var(--_s)}
.fs-graph-resize[data-fixed]>:is([data-x="-1"],[data-y="-1"]){display:none}
.fs-graph-resize>:not([data-x="0"],[data-y="0"])::after{content:"";position:absolute;box-sizing:border-box;inset:calc(50% - 4px*var(--_z,1));border:calc(1.5px*var(--_z,1)) solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));border-radius:2px;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)))}
.fs-graph-resize~.fs-graph-handle{z-index:1}
@media (pointer:coarse){.fs-graph-resize{--_s:calc(24px*var(--_z,1))}}
@media print{.fs-graph-resize{display:none}}
`;

/**
 * Handles on the edges and corners of the node under the pointer, or the one tapped last, to drag it larger or smaller.
 * Pass it as `GraphOptions.resizeHandles`. They are hidden from assistive technology and are no Tab stops: `R` and the
 * arrow keys resize the focused node.
 */
export const graphResizeHandles: GraphResizeHandles = (root) => {
  const doc = root.ownerDocument;
  adoptStyle(root, STYLE);
  const rtl = doc.defaultView?.getComputedStyle(root).direction === 'rtl';
  const el = doc.createElement('div');
  el.className = 'fs-graph-resize';
  el.setAttribute('aria-hidden', 'true');
  const edges = new Map<Element, ResizeEdge>();
  // The corners come last, over the ends of the edges.
  for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const h = doc.createElement('div');
    h.dataset['x'] = String(x);
    h.dataset['y'] = String(y);
    h.style.cursor = !x ? 'ns-resize' : !y ? 'ew-resize' : x === y !== rtl ? 'nwse-resize' : 'nesw-resize';
    edges.set(h, { x, y });
    el.append(h);
  }
  // The graph puts focus on the node; the press would put it on the scroll area.
  el.addEventListener('mousedown', (e) => e.preventDefault());
  return { el, edge: (target) => edges.get(target) };
};
