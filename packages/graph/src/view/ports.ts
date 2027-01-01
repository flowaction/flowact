/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import type { EdgeId } from '../contract.ts';
import type { EdgePath, LayoutEdge, NodeBox, NodePort } from '../layout.ts';
import { portPath, routePorts } from '../ports.ts';
import { adoptStyle } from '../adopt-style.ts';

/** What `createGraph` keeps of the port marks it draws. */
export interface PortView {
  /** Draws the ports of node `id`, whose box `place` sets on the element given to it; `fixed` ones start no edge. */
  draw(id: Id, ports: readonly NodePort[], fixed: boolean, place: (el: HTMLElement) => void): HTMLElement;
  /** Takes off the ports of every node not in `keep`. */
  prune(keep: { has(id: Id): boolean }): void;
  /** The port whose mark `el` is. */
  at(el: Element): { readonly id: Id; readonly port: string } | undefined;
  /** Marks the ports an edge being made would join, and no others. */
  mark(ends: readonly (readonly [Id | undefined, string | undefined])[]): void;
}

/** The ports of a graph's nodes (`graphPorts`). */
export interface GraphPorts<R> {
  /** The ports of a record's node; none for an empty list. */
  readonly of: (record: R) => readonly NodePort[];
  readonly route: (boxes: ReadonlyMap<Id, NodeBox>, portsOf: (id: Id) => readonly NodePort[] | undefined, edges: readonly LayoutEdge[], paths: Map<EdgeId, EdgePath>, solid: readonly NodeBox[], tidy: boolean) => void;
  readonly path: typeof portPath;
  readonly view: (root: HTMLElement) => PortView;
}

const STYLE = `
.fs-graph-ports{position:absolute;z-index:2;pointer-events:none}
.fs-graph-port{position:absolute;box-sizing:border-box;width:10px;height:10px;margin:-5px 0 0;margin-inline-start:-5px;border:2px solid var(--fs-graph-edge,var(--fs-time-dependency,#626f86));border-radius:50%;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));pointer-events:auto;cursor:crosshair;touch-action:none}
.fs-graph-port::after{content:"";position:absolute;inset:-9px}
.fs-graph-port:hover,.fs-graph-port[data-target]{border-color:var(--fs-graph-focus,var(--fs-ring,#0c66e4))}
.fs-graph-port[data-target]{background:var(--fs-graph-focus,var(--fs-ring,#0c66e4))}
.fs-graph-ports[data-fixed]>.fs-graph-port{pointer-events:none}
@media (forced-colors:active){.fs-graph-port{border-color:CanvasText}.fs-graph-port:hover,.fs-graph-port[data-target]{border-color:Highlight}}
`;

/**
 * Gives nodes ports: named points on their border where edges start and end. Pass it as `GraphOptions.ports`, made once
 * like `fields`: `graphPorts((record) => [{ id: 'out', side: 'right' }])`. An edge names its ports in `sourcePort` and
 * `targetPort` (`listEdges`, `storeEdges`); one that names none, or a port its node does not have, is drawn as in a
 * graph without ports.
 */
export function graphPorts<R>(of: (record: R) => readonly NodePort[]): GraphPorts<R> {
  return {
    of,
    route: routePorts,
    path: portPath,
    view(root) {
      adoptStyle(root, STYLE);
      const doc = root.ownerDocument;
      const drawn = new Map<Id, { readonly el: HTMLElement; ports: readonly NodePort[] | undefined }>();
      const marks = new Map<Element, { readonly id: Id; readonly port: string }>();
      const drop = (el: HTMLElement): void => {
        for (const c of el.children) marks.delete(c);
        el.replaceChildren();
      };
      return {
        draw(id, ports, fixed, place) {
          let d = drawn.get(id);
          if (!d) {
            const el = doc.createElement('div');
            el.className = 'fs-graph-ports';
            el.setAttribute('aria-hidden', 'true');
            drawn.set(id, (d = { el, ports: undefined }));
          }
          if (d.ports !== ports) {
            drop(d.el);
            d.ports = ports;
            for (const p of ports) {
              const el = doc.createElement('div'), t = `${Math.min(1, Math.max(0, p.at ?? 0.5)) * 100}%`;
              el.className = 'fs-graph-port';
              el.dataset['port'] = p.id;
              el.title = p.label ?? p.id;
              const side = p.side === 'left' || p.side === 'right';
              el.style.top = side ? t : p.side === 'top' ? '0' : '100%';
              el.style.insetInlineStart = side ? (p.side === 'left' ? '0' : '100%') : t;
              marks.set(el, { id, port: p.id });
              d.el.append(el);
            }
          }
          d.el.toggleAttribute('data-fixed', fixed);
          place(d.el);
          return d.el;
        },
        prune(keep) {
          for (const [id, d] of drawn) {
            if (keep.has(id)) continue;
            drop(d.el);
            d.el.remove();
            drawn.delete(id);
          }
        },
        at: (el) => marks.get(el),
        mark(ends) {
          for (const [el, m] of marks) el.toggleAttribute('data-target', ends.some(([id, port]) => id === m.id && port === m.port));
        },
      };
    },
  };
}
