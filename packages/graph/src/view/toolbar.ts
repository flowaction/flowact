/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import { adoptStyle } from '../adopt-style.ts';
import { DEFAULT_NODE_TOOLBAR_MESSAGES } from '../toolbar-messages.ts';
import type { GraphPart, GraphPartContext } from './part.ts';

/** One button of a node's toolbar. */
export interface GraphToolbarAction {
  /** The graph's own are `connect`, `move`, `parent`, `select`, `align`, `duplicate` and `remove`. */
  readonly id: string;
  /** The button's text. */
  readonly label: string;
  /** For a button that is on or off: which it is. */
  readonly pressed?: boolean;
  /** Runs on a press, Enter or Space, with the selected nodes. */
  run(ids: readonly Id[]): void;
}

export interface GraphToolbarOptions<R> {
  /**
   * The buttons to show, of `own`, those the graph can do with the selected nodes, whose records are `records`, and of
   * the app. None hides the toolbar. Called when the selection or the graph changes. Default: `own`.
   */
  actions?(own: readonly GraphToolbarAction[], records: readonly R[]): readonly GraphToolbarAction[];
}

/** A toolbar on the selected node (`GraphOptions.nodeToolbar`). */
export type GraphToolbar<R> = (graph: GraphPartContext<R>) => GraphPart;

const STYLE = `
.fs-graph-toolbar{position:absolute;z-index:4;display:flex;flex-wrap:wrap;align-items:center;gap:2px;box-sizing:border-box;width:max-content;padding:2px;border:var(--fs-toolbar-border-width) solid var(--fs-border);border-radius:calc(var(--fs-radius-control) + 2px);background:var(--fs-pop-bg);box-shadow:var(--fs-elev-pop,var(--fs-toolbar-shadow));color:var(--fs-fg)}
.fs-graph-toolbar .fs-btn{--_h:max(24px,calc(var(--fs-control-sm) - 4px));box-sizing:border-box}
.fs-graph-toolbar span{padding-inline:8px}
@media print{.fs-graph-toolbar{display:none}}
`;
/** How far the toolbar stays from its node and from the edges of the scrollport, CSS px. */
const GAP = 8;
const INSET = 4;

/**
 * A toolbar on the selected node with what can be done with it: connect, move, change its parent, align, duplicate and
 * delete, or adding others to the selection, as far as the graph has those parts and the node allows it. Connect and Move wait for a press on the target,
 * so nothing has to be dragged. Pass `graphToolbar()` as `GraphOptions.nodeToolbar`.
 */
export const graphToolbar = <R>({ actions }: GraphToolbarOptions<R> = {}): GraphToolbar<R> => (graph) => {
  const { root, side, options: { store } } = graph;
  const msgs = { ...DEFAULT_NODE_TOOLBAR_MESSAGES, ...graph.options.messages };
  const doc = root.ownerDocument;
  adoptStyle(root, STYLE);
  const bar = doc.createElement('div');
  bar.className = 'fs-graph-toolbar';
  bar.setAttribute('role', 'toolbar');
  /** The node the toolbar is on, and what its buttons were made for. */
  let on: Id | undefined;
  let made: readonly unknown[] = [];
  let size = { width: 0, height: 0 };

  const own = (id: Id, ids: readonly Id[]): GraphToolbarAction[] => {
    const { clipboard, removal, snap } = graph;
    const one = ids.length === 1;
    const list: (GraphToolbarAction | false | undefined)[] = [
      one && graph.canStart('connect', id) && { id: 'connect', label: msgs.connectNode, run: () => graph.start('connect', id) },
      graph.canStart('move', id) && { id: 'move', label: msgs.moveNode, run: () => graph.start('move', id) },
      one && graph.canStart('parent', id) && { id: 'parent', label: msgs.parentNode, run: () => graph.start('parent', id) },
      graph.options.boxSelection && { id: 'select', label: msgs.selectMore, pressed: graph.adding(), run: () => (graph.adding(!graph.adding()), place()) },
      snap && snap.able(ids).length > 1 && { id: 'align', label: snap.title, run: () => snap.ask(ids, id) },
      clipboard && graph.editable() && { id: 'duplicate', label: msgs.duplicateNode, run: () => clipboard.duplicate(ids) },
      removal?.can(ids) && { id: 'remove', label: graph.messages.remove, run: () => removal.remove([id, ...ids.filter((x) => x !== id)]) },
    ];
    return list.filter((a) => a !== false && a !== undefined);
  };
  const button = (id: string, label: string, run: () => void, pressed?: boolean): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'fs-btn';
    Object.assign(b.dataset, { variant: 'ghost', size: 'sm', action: id });
    b.textContent = label;
    b.tabIndex = -1;
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', run);
    // The last button used is where Tab comes back to.
    b.addEventListener('focus', () => buttons().forEach((o) => (o.tabIndex = o === b ? 0 : -1)));
    return b;
  };
  const buttons = (): HTMLButtonElement[] => [...bar.querySelectorAll('button')];

  const place = (): void => {
    const scene = graph.scene(), gesture = graph.gesture();
    const picked = graph.selected(), at = graph.focused();
    if (!picked.length) graph.adding(false);
    const focused = at && 'node' in at && picked.includes(at.node) ? at.node : undefined;
    const id = gesture ? (gesture.tap ? gesture.id : undefined) : (focused ?? picked.findLast((x) => scene.order.has(x)));
    const b = id === undefined ? undefined : scene.layout.nodes.get(id);
    if (id === undefined || !b) return bar.remove();
    const now = gesture ? [id, gesture.kind] : [id, scene, picked, graph.adding()];
    const active = activeIn(root) as HTMLElement | null;
    const held = bar.contains(active) ? active!.dataset['action'] : undefined;
    if (now.length !== made.length || now.some((x, i) => x !== made[i])) {
      made = now;
      on = id;
      const text = doc.createElement('span');
      if (gesture) {
        text.textContent = msgs.pressTarget(gesture.kind);
        bar.replaceChildren(text, button('cancel', graph.messages.cancel, graph.cancel));
      } else {
        const ids = picked.filter((x) => scene.order.has(x));
        const all = own(id, ids);
        bar.replaceChildren(...(actions?.(all, ids.map((x) => store.get(x)!)) ?? all).map((a) => button(a.id, a.label, () => a.run(ids), a.pressed)));
      }
      bar.setAttribute('aria-label', msgs.nodeToolbar(graph.nameOf(id)));
      size = { width: 0, height: 0 };
    }
    const list = buttons();
    if (!list.length) return bar.remove();
    const { origin } = scene, zoom = graph.zoom(), view = graph.view();
    // All in px of the scrolled content, from the start side.
    const x = (b.x + origin.x) * zoom, y = (b.y + origin.y) * zoom, left = (view.x + origin.x) * zoom, top = (view.y + origin.y) * zoom;
    const width = view.width * zoom, height = view.height * zoom;
    // With its node out of sight it goes too, but not from under the user's focus, nor with the way to cancel.
    if (held === undefined && !gesture && (x > left + width || x + b.width * zoom < left || y > top + height || y + b.height * zoom < top)) return bar.remove();
    bar.style.maxWidth = `${width - 2 * INSET}px`;
    if (bar.parentNode !== root) root.append(bar);
    if (!size.width) {
      size = { width: bar.offsetWidth, height: bar.offsetHeight };
      if (!list.some((o) => o.tabIndex === 0)) list[0]!.tabIndex = 0;
      if (held !== undefined) (list.find((o) => o.dataset['action'] === held) ?? list[0]!).focus({ preventScroll: true });
    }
    const within = (v: number, from: number, room: number): number => Math.max(from + INSET, Math.min(v, from + room - INSET));
    const above = y - size.height - GAP;
    bar.style[side] = `${within(x, left, width - size.width)}px`;
    bar.style.top = `${within(above >= top + INSET ? above : y + b.height * zoom + GAP, top, height - size.height)}px`;
  };
  bar.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const list = buttons(), i = list.indexOf(e.target as HTMLButtonElement), n = list.length;
    const way = e.key === (side === 'left' ? 'ArrowRight' : 'ArrowLeft') ? 1 : e.key === (side === 'left' ? 'ArrowLeft' : 'ArrowRight') ? n - 1 : 0;
    if (e.key === 'Escape') graph.gesture() ? graph.cancel() : graph.focusNode(on!);
    else if (way) list[(i + way) % n]!.focus();
    else if (e.key === 'Home' || e.key === 'End') list.at(e.key === 'Home' ? 0 : -1)!.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return { help: msgs.nodeToolbarHelp, key: () => false, place };
};
