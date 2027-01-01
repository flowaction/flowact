// The view needs the DOM types in every program that compiles it, including DOM-free consumers of the package index
// such as fixtures/reference, which read only the contract.
/// <reference lib="dom" />
/**
 * Framework-free graph view. Nodes are HTML elements, each filled by one view from the `node` factory; edges are `path`
 * elements of one SVG layer under them. Only nodes whose box meets the scrollport plus `ROW_OVERSCAN_PX` on each axis,
 * and edges whose points' box meets the scrollport, are in the DOM. A node leaving that area has its view destroyed and
 * its element removed, so every view created is destroyed exactly once. Zoom scales one stage element holding both
 * layers; the canvas around it has the zoomed size, so scrolling is panning and the overscan stays in screen px.
 */
import type { Id, RowSource, Store } from '@flowact/data';
import type { MenuInfo, OpenInfo, ReadOnly, SelectionChange } from '@flowact/dom';
import { activeIn, announce as sayIn, holdPan, keyArea, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, reportFault, rootOf, watchMenu } from '@flowact/dom/internal';
import { parentLanes } from '@flowact/timeline';
import { ROW_OVERSCAN_PX } from '@flowact/virtual';
import { edgeRecords, portsOf, readField, readGraph, sizeOf, withPoint, withSize, type EdgeId, type EdgePorts, type EdgeWrite, type GraphEdge, type GraphFields, type GraphRefusal, type Point, type Size } from '../contract.ts';
import { cannotConnect, type GraphEditMessages } from '../edit-messages.ts';
import { DEFAULT_MESSAGES, type EdgeEnd, type GraphMessages } from '../messages.ts';
import type { GraphAnimation } from './animation.ts';
import type { GraphClipboard } from './clipboard.ts';
import type { GraphHistory } from './history.ts';
import type { GraphInsert } from './insert.ts';
import type { GraphInsertMessages } from '../insert-messages.ts';
import { laterLayout } from './later.ts';
import { DEFAULT_LAYOUT_MESSAGES, type GraphLayoutMessages } from '../layout-messages.ts';
import type { GraphMinimap } from './minimap.ts';
import type { GraphPart, GraphPartContext } from './part.ts';
import type { GraphPorts } from './ports.ts';
import type { GraphConnectQuery, GraphReconnect, MovedEdge, MovedEnd } from './reconnect.ts';
import type { GraphRemoval, NodeRemoval } from './removal.ts';
import type { GraphResizeHandles, ResizeEdge } from './resize.ts';
import { edgesIn, nodesIn, sceneOf, segment, type Rect, type Scene } from './scene.ts';
import { nodeSizes, type NodeSize } from './sizes.ts';
import type { GraphAlign, GraphSnap } from './snap.ts';
import type { GraphSnapMessages } from '../snap-messages.ts';
import type { GraphToolbar } from './toolbar.ts';
import type { GraphToolbarMessages } from '../toolbar-messages.ts';
import { beforePort, center, END_GAP, portOf, portPoint, type GraphLayout, type LayoutGraph, type NodeBox } from '../layout.ts';
import { STATE } from '../state.ts';
import { adoptStyle, onThemeChange, readDensity } from '../adopt-style.ts';
import { BASE_CSS, SURFACE_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { icon, ICON_STYLE, type IconMap } from '@flowact/time-editor/icons';

/** Writes one node into its element: `update` on first draw and on each change of its record, `destroy` once. */
export interface NodeView<R> {
  update(record: R, index: number): void;
  /**
   * For a view that writes after `update` returns, as a framework that renders in its next flush: writes what the last
   * `update` gave now. `graphScene` calls it before it measures a node with an `'auto'` side.
   */
  flush?(): void;
  destroy(): void;
}

/** Creates the view of one node element. The element is already in the DOM. */
export type NodeFactory<R> = (el: HTMLElement) => NodeView<R>;

/**
 * What part of the graph the scrollport shows, as plain data an app can save. `x` and `y` are the layout point at its
 * top inline start corner, in the coordinates of position values, so they hold at any zoom and in either direction.
 */
export interface GraphView {
  /** 1 is CSS px. */
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

/** The groups a user collapsed, as plain data an app can save: the shape the Gantt and the Scheduler use too. */
export interface CollapsedRows {
  /** The collapsed nodes, those hidden under another collapsed one included. */
  readonly ids: readonly Id[];
}

/** A resize about to be saved, as `canResize` is asked about it. */
export interface NodeResize<R> {
  readonly id: Id;
  /** The record as it is stored, before the resize. */
  readonly record: R;
  readonly size: Size;
}

export interface GraphOptions<R> {
  /** Every record is a node, less those `filter` leaves out. */
  readonly store: Store<R>;
  readonly fields: GraphFields<R>;
  readonly node: NodeFactory<R>;
  /**
   * Size of a node without a size value, zoom 1 CSS px. Default 160 x 48, the height times the theme's `--fs-density`
   * rounded to an even px, so a line from a side's middle lands on a whole px. A side that is `'auto'` is as large as
   * what the node holds: a node is measured when it is drawn and whenever its content changes, and one not drawn yet
   * counts with an estimate.
   */
  readonly nodeSize?: NodeSize;
  /** The most an `'auto'` side of `nodeSize` takes. Default: 320 wide, and no limit to the height. */
  readonly maxNodeSize?: Partial<Size>;
  /** The graph's accessible name. */
  readonly label?: string;
  /**
   * Fits the whole graph in the scrollport on the first draw that has nodes and on each resize of it, as `fit()` does. Default false.
   * A user zoom or pan ends it: from then on a resize leaves the view where the user put it.
   */
  readonly fit?: boolean;
  /**
   * Which records may not be edited: `true` for the whole graph, or a rule asked about each record. A locked node
   * draws no connect handle and takes no move, resize, parent change, connect, edge edit or node editor, by pointer or
   * by key, reading `messages.readOnly` instead. It is still selected, opened and exported.
   */
  readonly readOnly?: ReadOnly<R>;
  /** BCP 47 locale of the numbers in announcements. Default: the runtime's. */
  readonly locale?: string;
  /** Texts replacing some of the defaults. */
  readonly messages?: Partial<GraphMessages & GraphEditMessages & GraphSnapMessages & GraphToolbarMessages & GraphInsertMessages & GraphLayoutMessages>;
  /**
   * Replaces the group toggle and table toggle `chevron-right` (turned down when open) and the palette entries' `plus`
   * with SVG path data or markup. Read when the graph is created; other icons follow the preset's icon set.
   */
  readonly icons?: IconMap;
  /**
   * The edge kinds a user picks from, opaque to the view. A new edge takes the first, or no kind without a list; `K`
   * moves a new or a focused edge to the next kind in the list.
   */
  readonly kinds?: readonly string[];
  /**
   * Marks from data beyond a node's own record, such as PERT's critical path. Given marks, a change of any record also
   * updates every drawn node, since what a node shows may come from the same data.
   */
  readonly marks?: GraphMarks;
  /**
   * The editor of an edge's other values, such as PERT's lag. With writable edges, F2 on a focused
   * edge, or a press on it, opens it in a modal dialog with Save, Delete and Cancel.
   */
  readonly edgeEditor?: EdgeEditorFactory;
  /**
   * A node's text where its element cannot give it: edge names, node descriptions and the table alternative read it for
   * every node, drawn or not. Without it, a drawn node is named by its element's label or text, any other by its id.
   */
  readonly nodeText?: (id: Id) => NodeText | undefined;
  /**
   * Ids of nodes the view does not draw, outside `store.ids()`: the table alternative has a row for each after the drawn
   * nodes, and its edges to drawn nodes are in their edge lists with its `values`. PERT's undated nodes on a time axis.
   */
  readonly undrawn?: () => readonly Id[];
  /**
   * The editor of a node's own values, such as its text. F2 on a focused node opens it in
   * a modal dialog with Save and Cancel.
   */
  readonly nodeEditor?: NodeEditorFactory<R>;
  /** What a user adds nodes from. N opens the list in a modal dialog; a pick adds the entry's record. */
  readonly palette?: readonly PaletteEntry<R>[];
  /**
   * Which expanded group nodes draw as containers (`LayeredOptions.container`): `'group'` a box
   * around its descendants, `'lane'` for a root node a band across the layers as long as the whole layout; undefined
   * keeps a plain box. A node with a position value is drawn there and is never inside a container, nor one itself.
   */
  readonly container?: (id: Id) => 'group' | 'lane' | undefined;
  /**
   * Lays out the drawn nodes in place of `layered`, such as `(g) => orthogonal(g, tree(g))`:
   * called on each change with the drawn nodes, their parent hierarchy and the drawn edges, and the last result as
   * `previous` (null the first time). Returns a box for every node; an edge without a path is a straight line. A node
   * with a position value is still drawn there.
   *
   * It may return a Promise, such as of a layout engine in a worker. Until that answers, the graph is used at the old
   * places, a new node stands by those it joins, and the canvas is `aria-busy`. A later result wins over an older one. A
   * failure is shown with a retry button and given to `window.reportError`.
   */
  readonly layout?: (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout | Promise<GraphLayout>;
  /**
   * The text drawn on an edge, such as a flowchart branch's `yes`, at the middle of its longest segment over a halo of
   * the node background; undefined or empty draws none. Read on each draw. Without it no edge has text.
   */
  readonly edgeLabel?: (edge: GraphEdge) => string | undefined;
  /**
   * Controlled selection: the graph draws these nodes as selected and reports gestures through `onSelectionChange`
   * without applying them; call `setSelection` to apply. Ids it has no record for are not drawn and not reported as a
   * change.
   */
  readonly selection?: readonly Id[];
  /**
   * Lets the user draw a box over nodes to select them: a Shift drag that starts off the nodes, or a finger held there
   * before it moves. With Ctrl/Cmd, and always by finger, the box adds to the selection. A press off the nodes and
   * Escape then clear the selection, and Ctrl/Cmd+A selects every node shown. Default false.
   */
  readonly boxSelection?: boolean;
  /**
   * The groups (`fields.parent`) collapsed at creation, as `getCollapsed` gave them. Every other one is open. Changed
   * with `setCollapsed`.
   */
  readonly collapsed?: CollapsedRows;
  /** Fires after the user collapses or expands a group, with every collapsed one; never from a method of the graph. */
  readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
  /**
   * Records it answers false for are not shown: no node, no table row, and no edge with such an end. They stay in the
   * store and in the selection. A shown child of a hidden parent is drawn as a root. `setFilter` replaces it later.
   */
  readonly filter?: (record: R) => boolean;
  /**
   * A small picture of the whole graph in its corner, to see and move the part in view: pass `graphMinimap`. Without it
   * there is none, and its code stays out of the bundle.
   */
  readonly minimap?: GraphMinimap;
  /**
   * Named points on the nodes' borders where edges start and end: `graphPorts((record) => ports)`, made once like
   * `fields`. Without it there are none, and their code stays out of the bundle.
   */
  readonly ports?: GraphPorts<R>;
  /**
   * Handles to resize a node by its edges and corners: pass `graphResizeHandles`. They show on a node whose size the
   * view may write (`fields.size`), as `R` resizes it by keys. Without it there are none, and their code stays out of the
   * bundle.
   */
  readonly resizeHandles?: GraphResizeHandles;
  /** The least size a resize leaves, by pointer and by keys, and the least an `'auto'` side takes. Default 20 x 20. */
  readonly minNodeSize?: Size;
  /** Whether a node may take the size a resize gives it. False saves nothing, and the refusal is read out. Default: any size. */
  readonly canResize?: (resize: NodeResize<R>) => boolean;
  /**
   * Undo and redo by key: pass `graphHistory`. Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y then run the store's own
   * history while focus is in the graph. Without it the keys are the app's, and its code stays out of the bundle.
   */
  readonly history?: GraphHistory<R>;
  /** Delete and Backspace delete nodes with their edges: pass `graphRemoval`. Without it the app deletes nodes itself. */
  readonly removal?: GraphRemoval<R>;
  /** Whether these nodes may be deleted, by `removal`. False deletes none of them, and the refusal is read out. Default: any. */
  readonly canRemove?: (removal: NodeRemoval<R>) => boolean;
  /**
   * Copy, cut, paste and duplicate nodes by key: pass `graphClipboard({ copy })`, whose function makes the new record.
   * Made once, like `fields`. Without it there is none, and its code stays out of the bundle.
   */
  readonly clipboard?: GraphClipboard<R>;
  /**
   * The user moves an end of an edge to another node or port: pass `graphReconnect`. The focused edge then has a handle at
   * each end, and `S` and `T` do the same by key. Without it there is none, and its code stays out of the bundle.
   */
  readonly reconnect?: GraphReconnect<R>;
  /**
   * Nodes line up: pass `graphSnap()`. A moved node snaps to the edges and centers of the others, with a line that shows
   * it, or to a grid, and `A` aligns or distributes the selected nodes. Made once, like `fields`. Without it there is
   * none, and its code stays out of the bundle.
   */
  readonly snap?: GraphSnap<R>;
  /**
   * A toolbar on the selected node: pass `graphToolbar()`. Its Connect and Move wait for a press on the target, and so
   * do a handle, a port and an end of an edge that are pressed and not dragged. Made once, like `fields`. Without it
   * there is none, and its code stays out of the bundle.
   */
  readonly nodeToolbar?: GraphToolbar<R>;
  /**
   * The user puts a node of `palette` into an edge: pass `graphInsert`. A button shows on the edge under the pointer and on
   * the focused one, and `N` on a focused edge does the same. Without it there is none, and its code stays out of the
   * bundle.
   */
  readonly insert?: GraphInsert<R>;
  /**
   * Nodes and edges slide to their places after a layout: pass `graphAnimation()`. Without it they are there at once, and
   * its code stays out of the bundle.
   */
  readonly animation?: GraphAnimation;
  /**
   * Whether an edge may join these two nodes: asked while a connect or a moved end is drawn, and again before it is
   * saved. False marks the node `data-refused` and writes nothing, and nodes no edge can go to are drawn faint
   * (`data-blocked`). Default: any. It guards what the user does here; the store's `beforeCommit` guards every write.
   */
  readonly canConnect?: (edge: GraphConnectQuery<R>) => boolean;
  /** The view to start at, in place of the one `fit` gives. Applied once there are nodes and the graph has a size. */
  readonly view?: GraphView;
  /**
   * The shown part changed: a zoom, a scroll, a fit, or a relayout; not for `setView`, nor while the graph is created.
   * A scroll calls it once a frame.
   */
  readonly onViewChange?: (view: GraphView) => void;
  /** Fires after every user change to the selection, by pointer or by key; never from `setSelection`. */
  readonly onSelectionChange?: (change: SelectionChange) => void;
  /**
   * The user asked to open a node: a double click or Ctrl/Cmd+Enter on it (`part` `node`), once per gesture.
   * `preventDefault()` in the handler stops what the graph itself does with that gesture (the node editor on a double
   * click); without the handler nothing changes. Read when the graph is created.
   */
  readonly onOpen?: (open: OpenInfo<R>) => void;
  /**
   * The user asked for a menu on a node (`part` `node`): a right click, a long press lifted in place, or Shift+F10 or the menu key on
   * the focused node. The app draws its own at `x`, `y` (client pixels). `preventDefault()` on `event` stops the built-in menu.
   * Whether it is set is read when the view is created.
   */
  readonly onMenu?: (menu: MenuInfo<R>) => void;
}

export interface NodeEditor {
  /**
   * Writes the draft, one store transaction, on Save; an unchanged draft writes nothing, and the view then announces
   * nothing. A throw is a refusal of the store and keeps the dialog open.
   */
  save(): void;
  /** Called once when the dialog closes. */
  destroy?(): void;
}

/** Fills `el`, in the open dialog, with the editor of `record`. The dialog focuses its first control. */
export type NodeEditorFactory<R> = (el: HTMLElement, record: R) => NodeEditor;

/**
 * One kind of node a user can add. `create` makes a record with an id the store does not hold; given a position field,
 * the view sets the position, under the focused node or at the scrollport's start, in the same transaction.
 */
export interface PaletteEntry<R> {
  readonly label: string;
  create(): R;
}

/** A node's text: `name` in edge names and edge lists, `values` in the table's values column. */
export interface NodeText {
  readonly name: string;
  readonly values?: string;
}

export interface EdgeEditor {
  /**
   * Writes the draft, one store transaction, on Save. Returns null when saved, or the refusal; a throw is a refusal of
   * the store. A refusal keeps the dialog open with its text. An unchanged draft writes nothing and returns null; the
   * view then announces nothing.
   */
  save(): EdgeWrite;
  /** Called once when the dialog closes. */
  destroy?(): void;
}

/** Fills `el`, in the open dialog, with the editor of `edge`. The dialog focuses its first control. */
export type EdgeEditorFactory = (el: HTMLElement, edge: GraphEdge) => EdgeEditor;

/**
 * Mark names, each set as an empty `data-<name>` attribute. Read on each draw. A name that is not lowercase ASCII letters,
 * digits and hyphens starting with a letter, or that the view sets itself (`id`, `kind`, a connect gesture's
 * `target`, `refused`, a move's `moving`, and a container's `container`), is skipped.
 */
export interface GraphMarks {
  /** On the node's element. */
  node?(id: Id): readonly string[];
  /** On the edge's path, and passed to `messages.edge` for its name. */
  edge?(id: EdgeId): readonly string[];
}

export interface Graph<R> {
  /**
   * Zooms so the whole graph is in the scrollport, at most to zoom 1, and scrolls to its start. Given `ids`, it does so
   * for those nodes and centers them; ids that are not shown are left out, and with none left nothing changes.
   */
  fit(ids?: readonly Id[]): void;
  /** What the graph shows now, or the view that waits for nodes or a size to be applied. */
  getView(): GraphView;
  /**
   * Shows `view`, within the zoom range and as far as the graph scrolls. Does not fire `onViewChange`, and the view it
   * last reported changes nothing. A number that is not finite is a RangeError.
   */
  setView(view: GraphView): void;
  /** Replaces `filter`; undefined shows every record. The same function again does nothing. */
  setFilter(filter: ((record: R) => boolean) | undefined): void;
  /**
   * Brings the node into view at the zoom there is: centered, or left where it is when all of it shows. False when the
   * node is not shown (unknown, filtered out, or in a collapsed group).
   */
  scrollToNode(id: Id): boolean;
  /** `scrollToNode`, and gives the node keyboard focus. */
  focusNode(id: Id): boolean;
  /** The selected nodes, in the order they were picked: what the last `onSelectionChange` reported, or what was applied. */
  getSelection(): readonly Id[];
  /**
   * Draws these nodes as selected, dropping ids the graph has no record for and repeats. The last one left becomes
   * the anchor a Shift gesture extends from. Does not fire `onSelectionChange`, and the same ids again change nothing.
   */
  setSelection(ids: readonly Id[]): void;
  /**
   * Lines the nodes `ids` up at a side or the center of the box around them, in one undo step, and announces it. Nodes
   * that cannot be moved are left out. Needs the `snap` option.
   */
  align(ids: readonly Id[], to: GraphAlign): void;
  /** Gives three nodes or more equal gaps on an axis, the first and the last staying where they are. Otherwise as `align`. */
  distribute(ids: readonly Id[], axis: 'x' | 'y'): void;
  /** Collapses or expands group `id`, as Space does. A node with none inside it looks the same either way. */
  setCollapsed(id: Id, collapsed: boolean): void;
  /** Shows exactly these groups collapsed, from `getCollapsed` or saved data. Ids the graph does not hold are kept. */
  setCollapsed(rows: CollapsedRows): void;
  isCollapsed(id: Id): boolean;
  /** Every collapsed group, as plain data for `collapsed` or `setCollapsed`. */
  getCollapsed(): CollapsedRows;
  /** Collapses every group, those inside others too. */
  collapseAll(): void;
  expandAll(): void;
  /** Removes the graph's DOM and destroys every node view. */
  destroy(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
/** A control the app drew in a node template: it keeps its own keys and double click, the graph acts on the node. */
const CONTROL = 'input,textarea,select,button,a[href]';
const MARK = /^[a-z][a-z0-9-]*$/;
const OWN = new Set(['id', 'kind', 'target', 'refused', 'moving', 'container', 'unscheduled', 'selected']);
/** The mark names the view sets (`GraphMarks`). */
const valid = (names: readonly string[] = []): readonly string[] => names.filter((n) => MARK.test(n) && !OWN.has(n));
// Nodes are cards and the editor dialogs are `@flowact/ui-css` primitives: `.fs-dialog`, `.fs-btn`,
// and the field tokens on the editor's own controls, which a host editor fills, so they cannot carry `.fs-field`.
// A node the app fills with text alone is a block box, so text too long for the fixed node size is cut at the end of
// one line with an ellipsis instead of mid-line by the box; a template with elements of its own lays itself out.
const STYLE = `
.fs-graph{position:relative;overflow:auto;height:calc(100% - 24px);font:calc(13px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-graph-text,var(--fs-fg,#262626));background:var(--fs-bg,transparent)}
.fs-graph:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));outline-offset:-2px}
.fs-graph-canvas{position:relative;overflow:hidden}
.fs-graph-stage{position:absolute;left:0;top:0;transform-origin:0 0}
.fs-graph-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fs-graph-edges{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.fs-graph-edges :where(g>path){fill:none;stroke:var(--fs-graph-edge,var(--fs-time-dependency,#626f86));stroke-width:1.5;marker-end:var(--fs-graph-arrow);pointer-events:visibleStroke;cursor:pointer}
.fs-graph-edges :where(g>path)[data-critical]{stroke:var(--fs-graph-critical,var(--fs-time-critical,#c9372c));stroke-width:2;marker-end:var(--fs-graph-arrow-critical)}
.fs-graph-edges path[data-joined],.fs-graph-edges path[data-id^="line:"]{marker-end:none}
.fs-graph-edges line{stroke:var(--fs-graph-focus,var(--fs-ring,#0c66e4));stroke-width:2;stroke-dasharray:6 4}
.fs-graph-arrow{fill:var(--fs-graph-edge,var(--fs-time-dependency,#626f86))}
.fs-graph-arrow[data-critical]{fill:var(--fs-graph-critical,var(--fs-time-critical,#c9372c))}
.fs-graph-edges text{font-size:calc(12px * var(--fs-text-scale,1));fill:var(--fs-graph-text,var(--fs-fg,#262626));stroke:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));stroke-width:4px;stroke-linejoin:round;paint-order:stroke;text-anchor:middle;dominant-baseline:central;transform-box:fill-box;transform-origin:center;pointer-events:none}
.fs-graph-node{--_stack:0 0 #0000;position:absolute;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;justify-content:center;padding:calc(4px * var(--fs-density,1)) calc(12px * var(--fs-density,1));background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));border:1px solid var(--fs-graph-rule,var(--fs-border,#d9d9d9));border-radius:min(var(--fs-radius-card,12px),12px);box-shadow:var(--_stack),var(--fs-elev-card,0 0 #0000)}
.fs-graph-node:not([data-container],:has(*)){display:block;align-content:center;white-space:nowrap;text-overflow:ellipsis}
.fs-graph-node:where(.fs-graph-auto){justify-content:safe center;padding-block:calc(8px * var(--fs-density,1))}
.fs-graph-node.fs-graph-auto:not(:has(*)){align-content:safe center;white-space:normal;overflow-wrap:anywhere}
.fs-graph-node[data-container]{justify-content:flex-start;box-shadow:none;padding-inline-start:calc(24px * var(--fs-density,1) + 10px)}
.fs-graph-node[aria-expanded]:not([data-container]){padding-inline-end:calc(24px * var(--fs-density,1) + 12px)}
.fs-graph-node[data-critical]::before{content:"";position:absolute;inset-block:8px;inset-inline-start:3px;width:3px;border-radius:2px;background:var(--fs-graph-critical,var(--fs-time-critical,#c9372c))}
.fs-graph-node[data-selected]{box-shadow:var(--_stack),var(--fs-elev-card,0 0 #0000),0 0 0 2px var(--fs-graph-selected,var(--fs-selection-line,#2563eb))}
.fs-graph-node:focus-visible,.fs-graph-edge:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));outline-offset:var(--fs-focus-offset,1px)}
.fs-graph-pert-head{display:flex;align-items:center;gap:8px;min-width:0}
.fs-graph-pert-name{flex:1;min-width:0;font-weight:600;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fs-graph-pert-values{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fs-graph-pert-dates{display:flex;align-items:center;gap:4px;min-width:0;margin-top:4px;color:var(--fs-muted-fg,#636363);font-size:calc(12px * var(--fs-text-scale,1));line-height:16px;white-space:nowrap;font-variant-numeric:tabular-nums}
.fs-graph-pert-dates>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-graph-pert-dates>.fs-icon{width:12px;height:12px}
.fs-graph-edge{position:absolute;box-sizing:border-box}
.fs-graph-box{position:absolute;z-index:2;box-sizing:border-box;border:1px solid var(--fs-graph-selected,var(--fs-selection-line,#2563eb));background:color-mix(in srgb,var(--fs-graph-selected,var(--fs-selection-line,#2563eb)) 12%,transparent);pointer-events:none}
.fs-graph-handle{position:absolute;width:12px;height:12px;box-sizing:border-box;border-radius:50%;background:var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff)));border:2px solid var(--fs-graph-focus,var(--fs-ring,#0c66e4));cursor:crosshair;touch-action:none}
.fs-graph-node[data-target]{outline:2px dashed var(--fs-graph-focus,var(--fs-ring,#0c66e4))}
.fs-graph-node[data-moving]{z-index:1;box-shadow:var(--fs-elev-popover,0 2px 8px rgb(0 0 0/.25))}
.fs-graph-node[data-refused]{outline:2px solid var(--fs-graph-refused,var(--fs-danger,#c9372c))}
.fs-graph-node[data-blocked]{opacity:.4}
.fs-graph-toggle{position:absolute;z-index:1;display:grid;place-items:center;width:calc(24px * var(--fs-density,1));height:calc(24px * var(--fs-density,1));margin-top:calc(-12px * var(--fs-density,1));margin-inline-start:calc(-24px * var(--fs-density,1) - 8px);box-sizing:border-box;border-radius:var(--fs-radius-item,4px);background:transparent;color:var(--fs-graph-text,var(--fs-fg,#262626));cursor:pointer}
.fs-graph-toggle:hover{background:var(--fs-graph-container,var(--fs-muted,#f2f2f2))}
.fs-graph-toggle[data-corner]{--fs-graph-inset:calc(max(4px,calc(min(var(--fs-radius-card,12px),12px) * .3 + 2px)) - 2px * var(--fs-density,1));margin-top:var(--fs-graph-inset);margin-inline-start:var(--fs-graph-inset)}
.fs-graph-node[data-container]{background:var(--fs-graph-container,var(--fs-muted,#f2f2f2))}
.fs-graph-node[data-container=lane]{border-radius:0}
.fs-graph-node[aria-expanded=false]{--_stack:3px 3px 0 -1px var(--fs-graph-node,var(--fs-card-bg,var(--fs-bg,#fff))),3px 3px 0 0 var(--fs-graph-rule,var(--fs-border,#d9d9d9))}
.fs-graph-note{position:relative;z-index:3;height:0}
.fs-graph-note>div{position:absolute;inset-block-start:8px;inset-inline-start:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;box-sizing:border-box;max-width:calc(100% - 16px);padding:4px 12px;border:1px solid var(--fs-border,#d9d9d9);border-radius:var(--fs-radius-control,6px);background:var(--fs-pop-bg,var(--fs-bg,#fff));color:var(--fs-fg,#262626);font:calc(13px * var(--fs-text-scale,1))/20px var(--fs-font,system-ui,sans-serif)}
@media print{.fs-graph-note{display:none}}
.fs-graph-table{font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-graph-text,var(--fs-fg,#262626));background:var(--fs-bg,transparent)}
.fs-graph-table summary{display:flex;align-items:center;gap:4px;width:max-content;cursor:pointer;padding:4px 0;line-height:16px;list-style:none}
.fs-graph-table summary::-webkit-details-marker{display:none}
.fs-graph-table[open]>summary>.fs-icon{rotate:90deg}
.fs-graph-table[open]>summary>.fs-icon:dir(rtl){rotate:-90deg}
.fs-graph-table table{border-collapse:collapse}
.fs-graph-table caption{text-align:start;font-weight:600}
.fs-graph-table th,.fs-graph-table td{padding:2px 8px;text-align:start;vertical-align:top;border-bottom:1px solid var(--fs-graph-rule,var(--fs-border,#d9d9d9))}
.fs-graph-editor{max-width:calc(100vw - 32px);padding:0;border:0;background:none;color:var(--fs-fg);font:calc(14px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);overflow:visible}
.fs-graph-editor::backdrop{background:rgb(0 0 0/.24)}
.fs-graph-editor [role=alert]{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg));font-size:13px}
.fs-graph-editor [role=alert]:empty{display:none}
.fs-graph-editor label{display:grid;gap:6px;color:var(--fs-fg);font-size:var(--fs-label-size);font-weight:var(--fs-label-weight)}
.fs-graph-editor form>div:nth-child(2){display:grid;gap:12px}
.fs-graph-editor :is(input:not([type=checkbox]):not([type=radio]),select,textarea){box-sizing:border-box;width:100%;min-width:0;height:var(--fs-control-md);margin:0;padding:0 var(--fs-field-pad);border:var(--fs-field-border-width) solid var(--fs-field-border);border-radius:var(--fs-radius-field);background:var(--fs-field-bg);color:var(--fs-fg);box-shadow:var(--fs-field-shadow);font:inherit;font-size:var(--fs-control-font-size);font-weight:400;font-variant-numeric:tabular-nums;outline:none;transition:border-color var(--fs-duration) var(--fs-ease),box-shadow var(--fs-duration) var(--fs-ease)}
.fs-graph-editor textarea{height:auto;padding-block:8px}
.fs-graph-editor :is(input,select,textarea):focus-visible{border-color:var(--fs-field-focus-border);box-shadow:var(--fs-field-focus),var(--fs-field-shadow)}
.fs-graph-editor :is(input,select,textarea):user-invalid{border-color:var(--fs-danger);box-shadow:var(--fs-field-invalid)}
.fs-graph-editor :is(.fs-btn,.fs-dialog){box-sizing:border-box}
.fs-graph-editor .fs-dialog-foot{flex-wrap:wrap}
@media (forced-colors:active){.fs-graph-editor :is(input,select,textarea):focus-visible{outline:2px solid Highlight}.fs-graph-node[data-selected]{border:2px solid Highlight}}
`;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
/** The least zoom a fit of a large graph goes to. */
const FIT_ZOOM = 0.001;
/** What one `+` or `-` press multiplies or divides the zoom by. */
const ZOOM_STEP = 1.25;
/** What one arrow key moves a node by in a move, or resizes it by in a resize, zoom 1 CSS px. */
const MOVE_STEP = 10;
/** How far, in screen px, a press on a node goes before it drags the node, so a click does not move it. */
const DRAG_PX = 4;
/** How far the connect handle's center keeps from an arrow head's on its side: its 6 px radius, the head's 4, 4 to spare. */
const HANDLE_CLEAR = 14;
/** How near, in screen px, to the scrollport's edge a held drag scrolls the view, as kanban's board does. */
const EDGE = 48;
/** The smallest size a resize leaves, zoom 1 CSS px, without `minNodeSize`. */
const MIN_SIZE: Size = { width: 20, height: 20 };
/** The widest an `'auto'` node gets without `maxNodeSize`. */
const MAX_WIDTH = 320;
/** How many nodes at a time are put in the page to measure those that are not drawn. */
const BATCH = 200;
/** The sides `R` moves, by the arrow keys. */
const END: ResizeEdge = { x: 1, y: 1 };
/** The gap between the focused node and a node added under it, zoom 1 CSS px. */
const ADD_GAP = 24;
let serial = 0;

/** Whether box `b` meets `area`, as `nodesIn` asks. */
const meets = (b: NodeBox, area: Rect): boolean => b.x < area.x + area.width && b.x + b.width >= area.x && b.y < area.y + area.height && b.y + b.height >= area.y;

/**
 * Whether `a` and `b` hold the same values: arrays and plain objects key by key, a missing key as undefined, anything
 * else by `Object.is`. A record a data provider puts back from a server echo holds the same values in new objects, which
 * is no change to what an open editor shows.
 */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const proto = Object.getPrototypeOf(a);
  if (proto !== Object.getPrototypeOf(b) || (proto !== Object.prototype && proto !== Array.prototype && proto !== null)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

/**
 * The edit gesture besides idle (null): connecting from node `from` to `to` with the pending kind `kinds[kind]`. `L`
 * starts one that arrow keys steer and Enter saves; a drag from the node handle starts one that the pointer steers and
 * the drop saves. Escape cancels either; `K` moves the kind in either.
 */
interface Connect {
  readonly from: Id;
  to: Id | undefined;
  kind: number;
  /** The id of the pointer a drag steers it with; undefined for a keyboard gesture. */
  readonly pointer: number | undefined;
  /** `P` started it: the target becomes `from`'s parent instead of an edge's other end. */
  readonly parent?: boolean;
  /** The ports the edge would join, on nodes that have some. */
  fromPort?: string | undefined;
  toPort?: string | undefined;
  /** The user chose `fromPort`; else it is the one nearest the target. */
  readonly chosen?: boolean;
  /** An end of an edge is moved: `from` is its other end, and `to` the node the end goes to. */
  readonly moved?: MovedEnd;
  /** `canConnect` refused the edge as it is now. */
  refused?: boolean;
  /** A drag's last pointer point, client px, once it moved: the preview ends at the layout point under it. */
  client?: Point | undefined;
  /** The next press ends it, and until then the pointer shows what it would do. `pointer` is undefined then. */
  readonly tap?: boolean;
}

/**
 * A focused edge: the node it was reached from, which of that node's lists, `out` or `in`, and its other end, so a store
 * change that gives its id to another edge (a list entry before it removed) is seen.
 */
interface EdgeFocus {
  readonly edge: EdgeId;
  readonly from: Id;
  readonly dir: 'out' | 'in';
  readonly to: Id;
}

/**
 * A node move or resize: node `id` is drawn in the box `at`, layout coordinates, until the gesture
 * ends; `from` is where it was. Enter starts a move, and R a resize, that arrow keys steer and Enter saves; a press on
 * the node starts a move that the pointer, once `DRAG_PX` from `press`, steers and the release saves. Escape cancels.
 */
interface Move {
  readonly id: Id;
  /** The sides a resize moves, which writes the size field; undefined for a move, which writes the position field. */
  readonly resize: ResizeEdge | undefined;
  readonly from: NodeBox;
  at: NodeBox;
  /** The id of the pointer a drag steers it with; undefined for a keyboard move. */
  readonly pointer: number | undefined;
  /** A drag's press point, client px. */
  readonly press: Point;
  /**
   * Where a drag holds its node, layout px from the box's corner: set as it starts dragging, from the layout point then
   * under the press, so a scroll while the press is pending moves nothing. The box is then the layout point under the
   * pointer less this, whatever scroll or zoom put that point there.
   */
  grip: Point;
  /** A drag's last pointer point, client px. */
  client: Point;
  dragging: boolean;
  /** As `Connect.tap`. */
  readonly tap?: boolean;
  /** A drag with Alt held, which snaps to nothing. */
  free?: boolean;
  /** The other selected nodes that move along, each with the box it had; empty for a resize. */
  others: ReadonlyMap<Id, NodeBox>;
}

/** A selection box being drawn, from the layout point `from` to the one under the pointer. */
interface Box {
  readonly from: Point;
  client: Point;
  /** Adds to the selection instead of replacing it. */
  readonly add: boolean;
}

interface Drawn<R> {
  readonly el: HTMLElement;
  readonly view: NodeView<R>;
  record: R;
  index: number;
  /** Its own size counts, for an `'auto'` side. */
  loose: boolean;
}

export function createGraph<R>(container: HTMLElement, options: GraphOptions<R>): Graph<R> {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [BASE_CSS, SURFACE_CSS, STYLE, ICON_STYLE]) adoptStyle(container, css);
  const { store, fields, node: factory, marks } = options;
  // Without `nodeSize`, the node height is 48 times the theme density rounded to an even px, so a
  // side's middle, where a line meets the box, is a whole px and the line is drawn sharp.
  const sized = (): Size => ({ width: 160, height: 2 * Math.round(24 * readDensity(container)) });
  const asked: Partial<NodeSize> = options.nodeSize ?? {};
  const auto = { width: asked.width === 'auto', height: asked.height === 'auto' };
  /** The size of a node without a size value; of an `'auto'` side, what it counts with until it is measured. */
  const base = (): Size => ({ ...sized(), ...(typeof asked.width === 'number' && { width: asked.width }), ...(typeof asked.height === 'number' && { height: asked.height }) });
  let nodeSize = base();
  const sizes = auto.width || auto.height ? nodeSizes(nodeSize) : null;
  const msgs = { ...DEFAULT_MESSAGES, ...DEFAULT_LAYOUT_MESSAGES, ...options.messages };
  const kinds = options.kinds ?? [];
  const edges = fields.edges;
  const uid = `fs-graph${++serial}`;
  // The host's direction at creation. In `rtl` the drawing is mirrored: layout x is the distance from the
  // right edge, so stored and laid out coordinates stay LTR.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  const side = rtl ? 'right' : 'left';

  const root = doc.createElement('div');
  root.className = 'fs-graph';
  root.setAttribute('role', 'group');
  if (options.label !== undefined) root.setAttribute('aria-label', options.label);
  // The scrollport is the graph's one Tab stop; a key from it focuses a node. Nodes and the edge element take focus by
  // script only, so Tab does not walk 10,000 nodes.
  root.tabIndex = 0;
  const live = doc.createElement('div');
  live.className = 'fs-graph-live';
  live.setAttribute('role', 'status');
  const help = doc.createElement('div');
  help.id = `${uid}-help`;
  help.hidden = true;
  root.setAttribute('aria-describedby', help.id);
  /** The focused node's description, its edge lists. */
  const about = doc.createElement('div');
  about.id = `${uid}-links`;
  about.hidden = true;
  /** The word a selected node is described by, so a screen reader reads the state the ring shows. */
  const word = doc.createElement('div');
  word.id = `${uid}-selected`;
  word.hidden = true;
  word.textContent = msgs.selected;
  const canvas = doc.createElement('div');
  canvas.className = 'fs-graph-canvas';
  const stage = doc.createElement('div');
  stage.className = 'fs-graph-stage';
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'fs-graph-edges');
  svg.setAttribute('aria-hidden', 'true');
  if (rtl) svg.style.transform = 'scaleX(-1)';
  const defs = doc.createElementNS(SVG, 'defs');
  // A filled head in the edge's color, 8 px whatever the stroke width: one marker per color, as a marker cannot read
  // the color of the path it ends.
  for (const name of ['arrow', 'arrow-critical']) {
    svg.style.setProperty(`--fs-graph-${name}`, `url(#${uid}-${name})`);
    const marker = doc.createElementNS(SVG, 'marker');
    for (const [k, v] of Object.entries({ id: `${uid}-${name}`, class: 'fs-graph-arrow', viewBox: '0 0 10 10', refX: '10', refY: '5', markerUnits: 'userSpaceOnUse', markerWidth: '8', markerHeight: '8', orient: 'auto-start-reverse' })) marker.setAttribute(k, v);
    if (name !== 'arrow') marker.setAttribute('data-critical', '');
    const tip = doc.createElementNS(SVG, 'path');
    tip.setAttribute('d', 'M0 0L10 5L0 10z');
    marker.append(tip);
    defs.append(marker);
  }
  const layer = doc.createElementNS(SVG, 'g');
  /** Edge texts (`edgeLabel`), over every path. */
  const words = doc.createElementNS(SVG, 'g');
  svg.append(defs, layer, words);
  stage.append(svg);
  canvas.append(stage);
  root.append(live, help, about, word, canvas);
  /** The table alternative, outside the root, whose scrollport it would join. Its rows are made only while it is open. */
  const details = doc.createElement('details');
  details.className = 'fs-graph-table';
  const toggle = doc.createElement('summary');
  toggle.append(icon(container, 'chevron-right', options.icons), msgs.table);
  const table = doc.createElement('table');
  details.append(toggle, table);
  // Around the root and not on it: NVDA looks for a toolbar around what has focus, and the root is the Tab stop.
  const area = doc.createElement('div');
  area.style.display = 'contents';
  keyArea(area, msgs.graph);
  area.append(root);
  container.append(area, details);

  let scene: Scene;
  let zoom = 1;
  const percent = new Intl.NumberFormat(options.locale, { style: 'percent', maximumFractionDigits: 0 });
  const drawn = new Map<Id, Drawn<R>>();
  const paths = new Map<EdgeId, SVGPathElement>();
  const labels = new Map<EdgeId, SVGTextElement>();
  /** What has keyboard focus. */
  let focus: { readonly node: Id } | EdgeFocus | null = null;
  let connect: Connect | null = null;
  /** The node that had focus last, where a navigation key from the root goes back to while it is in view. */
  let last: Id | undefined;
  /**
   * The open editor dialog: its title, whether what it edits is still as it was when it opened, where focus goes back to
   * when it closes, and its editor's `destroy`.
   */
  let editing: { readonly dialog: HTMLDialogElement; readonly title: string; readonly alive: () => boolean; readonly back: () => void; readonly destroy?: () => void } | null = null;
  let move: Move | null = null;
  /** The next layout is of a move or a resize that just ended. */
  let placing = false;
  let box: Box | null = null;
  const boxEl = doc.createElement('div');
  boxEl.className = 'fs-graph-box';
  let filter = options.filter;
  /** Whether `filter` shows node `id`. An id the store does not hold (`undrawn`) has no record to ask about. */
  const passes = (id: Id): boolean => {
    const r = store.get(id);
    return !filter || r === undefined || filter(r);
  };
  const shownRecords: RowSource<R> = { ids: () => (filter ? store.ids().filter(passes) : store.ids()), get: (id) => store.get(id) };
  const undrawn = (): readonly Id[] => (options.undrawn?.() ?? []).filter(passes);
  /** The app owns the selection: a gesture is reported, not applied, until it calls `setSelection`. */
  const controlled = options.selection !== undefined;
  /** `ids` as this graph holds them: without repeats and ids it has no record for. */
  const heldIds = (ids: readonly Id[]): Id[] => [...new Set(ids)].filter((id) => store.get(id) !== undefined);
  /** The selected nodes in pick order, and the same ids for the lookups each draw makes. */
  let selected: readonly Id[] = heldIds(options.selection ?? []);
  let chosen: ReadonlySet<Id> = new Set(selected);
  /** Where a Shift range starts: the last node picked on its own, or the last id `setSelection` was given. */
  let anchor: Id | null = selected.at(-1) ?? null;
  /** The node a finger pressed, picked on the tap's click: see `press`. */
  let tapped: Id | undefined;
  const sameSelection = (ids: readonly Id[]): boolean => ids.length === selected.length && ids.every((id, i) => id === selected[i]);
  /** The collapsed group nodes: view state, not data. */
  let collapsed: ReadonlySet<Id> = new Set(options.collapsed?.ids);
  /** Parent writes refused like Timeline view hierarchy lanes: not to the node itself or a node inside it. */
  const lanes = fields.parent && parentLanes<R, Id>(fields.parent, store, fields.id);
  /** Whether this record is locked now: `readOnly` is read at each use, an app answering differently between draws. */
  const locked = (id: Id): boolean => {
    const rule = options.readOnly;
    if (typeof rule !== 'function') return rule === true;
    const r = store.get(id);
    return r !== undefined && rule(r);
  };
  /** Whether an edit may run: with no `id`, only whether the whole graph is editable. */
  const editable = (id?: Id): boolean => options.readOnly !== true && (id === undefined || !locked(id));
  /** Whether a drag from node `id` can make an edge, or choose its parent. */
  const linkable = (id: Id): boolean => Boolean(edges?.writable || lanes) && editable(id);
  const position = fields.position;
  const coord = new Intl.NumberFormat(options.locale, { maximumFractionDigits: 0 });
  const count = new Intl.NumberFormat(options.locale);
  /** The dashed line of the edge a connect gesture would make. */
  const preview = doc.createElementNS(SVG, 'line');
  /** The one drag handle a connect starts from, on the node under the pointer (`handleOf`). */
  const handle = doc.createElement('div');
  handle.className = 'fs-graph-handle';
  handle.setAttribute('aria-hidden', 'true');
  let handleOf: Id | undefined;
  const doors = options.ports?.view(root);
  const grips = options.resizeHandles?.(root);
  const later = options.layout && laterLayout(options.layout, {
    root,
    canvas,
    container: options.container,
    msgs,
    say: (text) => sayIn(live, text),
    arrived(first) {
      // The first places are no move from those the nodes waited at.
      placing = first;
      resized(false, first);
    },
    again: () => build(),
  });
  const motion = options.animation?.({
    root,
    scene: () => scene,
    view: () => view(),
    zoom: () => zoom,
    nodes: drawn,
    edges: paths,
    near: () => nodesIn(scene, around(view())),
    boxOf: (id) => boxOf(id),
    pointsOf: (id) => pointsOf(id),
    draw() {
      draw();
      placeEdge();
    },
  });
  /** The node whose resize handles show. */
  let gripOf: Id | undefined;
  const minSize = options.minNodeSize ?? MIN_SIZE;
  /** Each drawn group node's collapse button, the pointer path of Space; hidden from assistive technology, which has Space. */
  const toggles = new Map<Id, HTMLElement>();
  /** The one HTML stand-in for the focused edge, over its path. */
  const edgeEl = doc.createElement('div');
  edgeEl.className = 'fs-graph-edge';
  edgeEl.setAttribute('role', 'button');
  edgeEl.tabIndex = -1;
  /** A node's name: its `nodeText`, else a drawn node's element label or text, else its id. */
  const nameOf = (id: Id): string => {
    const given = options.nodeText?.(id)?.name;
    if (given !== undefined) return given;
    const el = drawn.get(id)?.el;
    return el ? (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim() : String(id);
  };
  /** A drawn group's name from its content, for the label the view itself gives it and its button. */
  const labelOf = (id: Id): string =>
    options.nodeText?.(id)?.name ?? ((drawn.get(id)?.el.textContent ?? '').replace(/\s+/g, ' ').trim() || String(id));
  /** The label of port `port` of node `id`; undefined when the node does not draw it. */
  const portLabel = (id: Id, port: string | undefined): string | undefined => {
    const p = portOf(scene.ports.get(id), port);
    return p && (p.label ?? p.id);
  };
  /** Node `id`'s name as an edge's end, with the port the edge has there. */
  const endName = (id: Id, port: string | undefined): string => {
    const label = portLabel(id, port);
    return label === undefined ? nameOf(id) : msgs.port(nameOf(id), label);
  };
  /** The `edge` text from the end nodes' names (`endName`), with the marks of the existing edge `id` (none for a new one). */
  const named = (source: Id, target: Id, kind: string | undefined, id?: EdgeId, ports?: EdgePorts): string =>
    msgs.edge(endName(source, ports?.sourcePort), endName(target, ports?.targetPort), kind, id === undefined ? [] : valid(marks?.edge?.(id)));
  /**
   * The `edge` text of drawn edge `id` as stored, with `kind` in place of its kind when given: a collapse draws an edge
   * with a hidden end at the group, but an edit acts on the stored edge, so its announcement names the stored ends.
   */
  const storedName = (id: EdgeId, kind?: string): string => {
    const e = edges?.read().find((x) => x.id === id) ?? scene.edges.get(id)!;
    return named(e.source, e.target, kind ?? e.kind, id, e);
  };
  /** What deleting drawn edge `id`, whose stored edge is named `name`, announces: with the merged edges it still draws. */
  const deletedText = (id: EdgeId, name: string) => (): string => {
    const more = (scene.merged.get(id) ?? 1) - 1;
    const e = scene.edges.get(id)!;
    return more ? msgs.deletedMerged(name, count.format(more), named(e.source, e.target, e.kind, undefined, e)) : msgs.deleted(name);
  };
  /** Names the focused edge from its end nodes' elements. */
  const nameEdge = (): void => {
    const e = focus && 'edge' in focus ? scene.edges.get(focus.edge) : undefined;
    if (e) edgeEl.setAttribute('aria-label', named(e.source, e.target, e.kind, e.id, e));
  };
  const marked = new WeakMap<Element, readonly string[]>();
  /** Sets `names` as the `data-` marks of `el`, removing the marks it had. */
  const setMarks = (el: Element, names: readonly string[]): void => {
    for (const n of marked.get(el) ?? []) el.removeAttribute(`data-${n}`);
    const own = valid(names);
    for (const n of own) el.setAttribute(`data-${n}`, '');
    marked.set(el, own);
  };
  /** Set by a rebuild with marks: the next draw updates every drawn node. */
  let stale = false;
  /**
   * Each node's incoming and outgoing edges in source order, drawn and undrawn nodes alike, made on first use after a
   * rebuild: the description of a focused node, the table, and `]`, `[` read it.
   */
  let adjacency: Map<Id, { readonly in: GraphEdge[]; readonly out: GraphEdge[] }> | null = null;
  const linksOf = (id: Id): { readonly in: readonly GraphEdge[]; readonly out: readonly GraphEdge[] } => {
    if (!adjacency) {
      const map = new Map<Id, { in: GraphEdge[]; out: GraphEdge[] }>();
      const at = (n: Id): { in: GraphEdge[]; out: GraphEdge[] } => {
        let l = map.get(n);
        if (!l) map.set(n, (l = { in: [], out: [] }));
        return l;
      };
      const hidden = new Set(undrawn());
      const isNode = (n: Id): boolean => scene.order.has(n) || hidden.has(n);
      for (const e of [...scene.edges.values(), ...scene.outside.filter((e) => isNode(e.source) && isNode(e.target))]) {
        at(e.source).out.push(e);
        at(e.target).in.push(e);
      }
      adjacency = map;
    }
    return adjacency.get(id) ?? { in: [], out: [] };
  };
  /** Edge `e` as the edge lists of its end `from` name it. */
  const endOf = (e: GraphEdge, from: Id): EdgeEnd => {
    const other = e.source === from ? e.target : e.source;
    const values = scene.order.has(other) ? undefined : options.nodeText?.(other)?.values;
    const port = portLabel(from, e.source === from ? e.sourcePort : e.targetPort);
    return { name: endName(other, e.source === from ? e.targetPort : e.sourcePort), ...(port !== undefined && { port }), kind: e.kind, marks: valid(marks?.edge?.(e.id)), ...(values !== undefined && { values }) };
  };
  /** The node whose edge lists `about` holds: the focused one, while it has any. */
  let described: Id | undefined;
  /** Sets node `id`'s description: the word for a selected node, and its edge lists while it is the described one. */
  const tell = (id: Id): void => {
    const el = drawn.get(id)?.el;
    if (!el) return;
    const parts = [...(chosen.has(id) ? [word.id] : []), ...(id === described ? [about.id] : [])];
    if (parts.length) el.setAttribute('aria-describedby', parts.join(' '));
    else el.removeAttribute('aria-describedby');
  };
  /** Points the focused node `id`'s description at its edge lists. */
  const describe = (id: Id): void => {
    const was = described;
    const l = linksOf(id);
    about.textContent = msgs.links(
      l.in.map((e) => msgs.end(endOf(e, id))),
      l.out.map((e) => msgs.end(endOf(e, id))),
    );
    described = about.textContent ? id : undefined;
    if (was !== undefined && was !== id) tell(was);
    tell(id);
  };
  const list = new Intl.ListFormat(options.locale, { type: 'unit', style: 'short' });
  const cell = (tag: 'th' | 'td', content: string, scope?: 'col' | 'row'): HTMLTableCellElement => {
    const e = doc.createElement(tag);
    e.textContent = content;
    if (scope) e.scope = scope;
    return e;
  };
  /** One row per node in reading order, then the undrawn ones: its name, values, incoming and outgoing edges. */
  // Limit: an open table holds a row per node, 100,000 on the L scale page; page it if that cost matters.
  const fillTable = (): void => {
    if (!details.open) return void table.replaceChildren();
    const ids = [...scene.order.keys()].sort(byReading);
    ids.push(...undrawn());
    const texts = ids.map((id) => options.nodeText?.(id));
    const withValues = texts.some((t) => t?.values !== undefined);
    const caption = doc.createElement('caption');
    caption.textContent = options.label ?? '';
    const row = (cells: HTMLTableCellElement[]): HTMLTableRowElement => {
      const tr = doc.createElement('tr');
      tr.append(...cells);
      return tr;
    };
    const thead = doc.createElement('thead');
    thead.append(row([msgs.node, ...(withValues ? [msgs.values] : []), msgs.incoming, msgs.outgoing].map((h) => cell('th', h, 'col'))));
    const tbody = doc.createElement('tbody');
    // `append`, not `insertRow()`: each `insertRow` counts the section's rows again, quadratic over 100,000 rows.
    ids.forEach((id, i) => {
      const l = linksOf(id);
      const ends = (es: readonly GraphEdge[]): string => list.format(es.map((e) => msgs.end(endOf(e, id))));
      tbody.append(row([cell('th', nameOf(id), 'row'), ...(withValues ? [cell('td', texts[i]?.values ?? '')] : []), cell('td', ends(l.in)), cell('td', ends(l.out))]));
    });
    table.replaceChildren(...(options.label === undefined ? [] : [caption]), thead, tbody);
  };

  /** Node `id`'s box: where a move draws it, else the layout's. */
  const boxOf = (id: Id): NodeBox => {
    if (move?.id === id) return move.at;
    const b = move?.others.get(id);
    if (b) return { ...b, x: b.x + move!.at.x - move!.from.x, y: b.y + move!.at.y - move!.from.y };
    const at = scene.layout.nodes.get(id)!;
    return motion ? motion.box(id, at) : at;
  };
  /** The path of edge `id`, as `boxOf` gives a node's box. */
  const pointsOf = (id: EdgeId): readonly Point[] => {
    const { points } = scene.layout.edges.get(id)!;
    return motion ? motion.points(id, points) : points;
  };
  const place = (el: HTMLElement, id: Id, free = false): void => {
    const b = boxOf(id);
    el.style[side] = `${b.x + scene.origin.x}px`;
    el.style.top = `${b.y + scene.origin.y}px`;
    el.style.width = free && auto.width ? 'max-content' : `${b.width}px`;
    el.style.height = free && auto.height ? '' : `${b.height}px`;
  };
  /** Whether node `id` has the size of what it holds: no size of its own, no container's, and none a resize gives it. */
  const loose = (id: Id): boolean => sizes !== null && !scene.containers.has(id) && !(move?.resize && move.id === id) && !(fields.size && sizeOf(store.get(id)!, fields.size));
  /** Lets the `'auto'` sides of `el` follow its content, within the limits, or takes that back. */
  const loosen = (el: HTMLElement, on: boolean): void => {
    el.classList.toggle('fs-graph-auto', on && auto.height);
    const most = { width: options.maxNodeSize?.width ?? MAX_WIDTH, height: options.maxNodeSize?.height };
    for (const k of ['width', 'height'] as const) {
      el.style.setProperty(`min-${k}`, on && auto[k] ? `${minSize[k]}px` : '');
      el.style.setProperty(`max-${k}`, on && auto[k] && most[k] !== undefined ? `${most[k]}px` : '');
    }
  };
  /** What node `id` counts with in the layout. An open container has its header's size, not that of the box it is closed. */
  const counted = (id: Id): Size => (options.container?.(id) && scene?.groups.has(id) && !collapsed.has(id) ? nodeSize : sizes!.of(id));
  const nodeOf = new WeakMap<Element, Id>();
  /** Node elements that came while sizes were being taken: observed in the next frame, as this one's is over for them. */
  let late: Element[] | null = null;
  let lateFrame = 0;
  const watchSize = (el: Element): void => void (late ? late.push(el) : sizing!.observe(el, { box: 'border-box' }));
  /** The size of `el` in the layout, whole px up; undefined for one not shown. */
  const taken = (width: number, height: number): Size | undefined => (width && height ? { width: auto.width ? Math.ceil(width) : nodeSize.width, height: auto.height ? Math.ceil(height) : nodeSize.height } : undefined);
  /**
   * The sizes of the drawn nodes, the first ones and every later change: content, text a framework writes after
   * `update`, a font. It runs after the page's layout and before the frame is painted, so the nodes and their edges move
   * to their right places before they are seen.
   */
  const sizing = sizes && new ResizeObserver((entries) => {
    const next = new Map<Id, Size>();
    for (const e of entries) {
      const id = nodeOf.get(e.target), b = e.borderBoxSize[0];
      const s = b && taken(b.inlineSize, b.blockSize);
      if (s && id !== undefined && drawn.get(id)?.el === e.target && loose(id)) next.set(id, s);
    }
    if (!sizes.set(next)) return;
    late = [];
    resized();
    const els = late;
    late = null;
    if (els.length) lateFrame = doc.defaultView!.requestAnimationFrame(() => els.forEach((el) => el.isConnected && watchSize(el)));
  });
  /** Lays the graph out with the new sizes, in place for the user: what the view was told to show, else the focused or the first node in it. */
  const resized = (sized = true, first = sized): void => {
    const now = shown();
    const fits = first && options.fit && fitted === now;
    const again = goal?.at === now ? goal.show : undefined;
    build(fits || again ? undefined : hold(), sized);
    if (fits) {
      fitView(undefined, true);
      fitted = shown();
    } else if (again) head(again);
    tellView();
  };
  /** What puts the canvas back under the node the user looks at after a layout; none for a view at the start. */
  const hold = (): (() => void) => {
    const v = view(), seen = nodesIn(scene, v);
    const at = focus && ('node' in focus ? focus.node : focus.from);
    const id = at !== null && seen.includes(at) ? at : root.scrollLeft || root.scrollTop ? firstOf(seen) : undefined;
    const b = id === undefined ? undefined : scene.layout.nodes.get(id)!, o = scene.origin;
    return () => {
      const n = b && scene.layout.nodes.get(id!);
      if (!n) return;
      root.scrollLeft += (n.x + scene.origin.x - b.x - o.x) * zoom * (rtl ? -1 : 1);
      root.scrollTop += (n.y + scene.origin.y - b.y - o.y) * zoom;
    };
  };
  /** Measures every node, those out of view for a moment in the page, for a picture of the whole graph. */
  const measureAll = (): void => {
    if (!sizes) return;
    const next = new Map<Id, Size>();
    const read = (id: Id, el: Element): void => {
      const { width, height } = doc.defaultView!.getComputedStyle(el), s = taken(parseFloat(width), parseFloat(height));
      if (s) next.set(id, s);
    };
    const ids = [...scene.order.keys()].filter(loose);
    for (const id of ids) if (drawn.has(id)) read(id, drawn.get(id)!.el);
    const rest = ids.filter((id) => !drawn.has(id));
    for (let i = 0; i < rest.length; i += BATCH) {
      const made = rest.slice(i, i + BATCH).map((id) => {
        const el = doc.createElement('div');
        el.className = 'fs-graph-node';
        el.style.visibility = 'hidden';
        loosen(el, true);
        place(el, id, true);
        dress(el, id);
        stage.append(el);
        const view = factory(el);
        view.update(store.get(id)!, scene.order.get(id)!);
        return { id, el, view };
      });
      for (const m of made) m.view.flush?.();
      for (const m of made) read(m.id, m.el);
      for (const m of made) {
        m.view.destroy();
        m.el.remove();
      }
    }
    if (sizes.set(next)) resized();
  };

  /** The scroll from the inline start: CSSOM `scrollLeft` is 0 there and negative leftward in `rtl`. */
  const scrollX = (): number => (rtl ? -root.scrollLeft : root.scrollLeft);
  /** The scrollport's area in layout coordinates. */
  const view = (): Rect => ({ x: scrollX() / zoom - scene.origin.x, y: root.scrollTop / zoom - scene.origin.y, width: root.clientWidth / zoom, height: root.clientHeight / zoom });
  /** The layout point under the client point `c`. */
  const under = (c: Point): Point => {
    const o = canvas.getBoundingClientRect();
    return { x: (rtl ? o.right - c.x : c.x - o.left) / zoom - scene.origin.x, y: (c.y - o.top) / zoom - scene.origin.y };
  };
  /** Puts the resize handles over their node, and takes them off one that is no longer drawn or may not be resized. */
  const placeGrips = (): void => {
    if (gripOf === undefined) return;
    if (!drawn.has(gripOf) || scene.containers.has(gripOf) || !resizable(gripOf)) return dropGrips();
    place(grips!.el, gripOf);
    grips!.el.toggleAttribute('data-fixed', !movable(gripOf));
    if (!grips!.el.parentNode) stage.append(grips!.el);
  };
  const dropGrips = (): void => {
    gripOf = undefined;
    grips!.el.remove();
  };
  /** What a node's element shows of its kind, its marks and its group. */
  const dress = (el: HTMLElement, id: Id): void => {
    const k = fields.kind === undefined ? undefined : readField<R, string>(store.get(id)!, fields.kind);
    if (k !== undefined) el.dataset['kind'] = k;
    else if (fields.kind !== undefined) delete el.dataset['kind'];
    if (marks?.node) setMarks(el, marks.node(id));
    if (scene.groups.has(id)) el.setAttribute('aria-expanded', String(!collapsed.has(id)));
    else el.removeAttribute('aria-expanded');
  };
  const placed = (): void => parts.forEach((p) => p.place?.());
  /** `area` with the margin nodes are drawn in. */
  const around = (area: Rect): Rect => {
    const pad = ROW_OVERSCAN_PX / zoom;
    return { x: area.x - pad, y: area.y - pad, width: area.width + 2 * pad, height: area.height + 2 * pad };
  };
  /** Mounts the nodes and edges of the scrollport's area, unmounts the rest. */
  const draw = (): void => {
    if (connect || box || steering()) motion?.end();
    const area = view();
    room = map?.show(area) ?? 0;
    const over = around(area);
    const ids = nodesIn(scene, over);
    // The focused node, or both ends of the focused edge, stay mounted wherever they are.
    const held = focus === null ? [] : 'node' in focus ? [focus.node] : [scene.edges.get(focus.edge)?.source, scene.edges.get(focus.edge)?.target];
    if (connect) held.push(connect.from, connect.to);
    if (move) {
      held.push(move.id);
      for (const id of move.others.keys()) if (meets(boxOf(id), over)) held.push(id);
    }
    if (motion) held.push(...motion.nodes);
    for (const id of held) if (id !== undefined && scene.order.has(id) && !ids.includes(id)) ids.push(id);
    const keep = new Set(ids);
    for (const [id, d] of drawn) {
      if (keep.has(id)) continue;
      sizing?.unobserve(d.el);
      d.view.destroy();
      d.el.remove();
      drawn.delete(id);
    }
    for (const id of ids) {
      const free = loose(id);
      const record = store.get(id)!;
      const index = scene.order.get(id)!;
      let d = drawn.get(id);
      if (!d) {
        const el = doc.createElement('div');
        el.className = 'fs-graph-node';
        el.dataset['id'] = String(id);
        el.setAttribute('role', 'button');
        el.tabIndex = -1;
        place(el, id, free);
        stage.append(el);
        d = { el, view: factory(el), record, index: -1, loose: false };
        drawn.set(id, d);
        nodeOf.set(el, id);
      } else place(d.el, id, free);
      if (free !== d.loose) {
        d.loose = free;
        loosen(d.el, free);
        if (free) watchSize(d.el);
        else sizing!.unobserve(d.el);
      }
      dress(d.el, id);
      d.el.toggleAttribute('data-selected', chosen.has(id));
      d.el.toggleAttribute('data-moving', steering() !== null && (move!.id === id || move!.others.has(id)));
      tell(id);
      const box = scene.containers.get(id);
      if (box) d.el.dataset['container'] = box.lane ? 'lane' : 'group';
      else delete d.el.dataset['container'];
      // A container is a region holding its members, named by its label; its button is the control.
      if (box) d.el.setAttribute('role', 'group');
      else if (d.el.getAttribute('role') === 'group') {
        d.el.setAttribute('role', 'button');
        d.el.removeAttribute('aria-label');
      }
      // Under the edge layer, inner containers over outer ones, so each container's empty area takes its own presses.
      d.el.style.zIndex = box ? String(box.z) : '';
      if (stale || d.index === -1 || d.record !== record || d.index !== index) {
        d.record = record;
        d.index = index;
        d.view.update(record, index);
      }
      if (box) d.el.setAttribute('aria-label', labelOf(id));
    }
    stale = false;
    // Node elements follow reading order right after the edge layer, so a screen reader's reading order is the visual
    // one, not store or mount order. Only misplaced elements move, and never the one holding focus: moving it blurs it,
    // and the others then fall in place around it.
    let at: Element = svg;
    for (const id of ids.sort(byReading)) {
      const el = drawn.get(id)!.el;
      if (at.nextElementSibling !== el && !el.contains(activeIn(root))) at.after(el);
      at = el;
    }
    for (const [id, t] of toggles) {
      if (keep.has(id) && scene.groups.has(id)) continue;
      t.remove();
      toggles.delete(id);
    }
    for (const id of ids) {
      if (!scene.groups.has(id)) continue;
      let t = toggles.get(id);
      if (!t) {
        t = doc.createElement('div');
        t.className = 'fs-graph-toggle';
        t.setAttribute('role', 'button');
        t.tabIndex = -1;
        t.append(icon(container, 'chevron-right', options.icons));
        stage.append(t);
        toggles.set(id, t);
      }
      const b = boxOf(id);
      // In the slot the node's end padding keeps free of its label: at mid height inside the trailing side, clear of
      // the handle on the border, or for a container in its header's leading corner, inset past the rounded corner, so
      // it is in view wherever the box's start is, however wide the box.
      const corner = scene.containers.has(id);
      t.style[side] = `${b.x + scene.origin.x + (corner ? 0 : b.width)}px`;
      t.style.top = `${b.y + scene.origin.y + (corner ? 0 : b.height / 2)}px`;
      t.toggleAttribute('data-corner', corner);
      t.toggleAttribute('data-collapsed', collapsed.has(id));
      t.setAttribute('aria-label', labelOf(id));
      t.setAttribute('aria-expanded', String(!collapsed.has(id)));
      t.firstElementChild!.toggleAttribute('data-open', !collapsed.has(id));
    }
    if (doors) {
      doors.prune({ has: (id) => keep.has(id) && scene.ports.has(id) });
      for (const id of ids) {
        const list = scene.ports.get(id);
        const el = list && doors.draw(id, list, !linkable(id), (at) => place(at, id));
        if (el && !el.parentNode) stage.append(el);
      }
      markPorts();
    }
    if (connect) fade();
    placeGrips();
    const edges = new Set(edgesIn(scene, area));
    for (const id of motion?.edges ?? []) edges.add(id);
    // A node drawn away from its box has its edges drawn wherever it goes, as a positioned node's edges are (sceneOf).
    const moving = new Map<EdgeId, readonly Point[]>();
    if (move && move.at !== move.from) {
      const { id: lead, others } = move;
      const goes = (id: Id): boolean => id === lead || others.has(id);
      for (const e of scene.edges.values()) {
        if (!goes(e.source) && !goes(e.target)) continue;
        const [pa, pb] = [portOf(scene.ports.get(e.source), e.sourcePort), portOf(scene.ports.get(e.target), e.targetPort)];
        const points = pa || pb ? options.ports!.path(boxOf(e.source), pa, boxOf(e.target), pb) : segment(boxOf(e.source), boxOf(e.target), e.source === e.target).points;
        moving.set(e.id, points);
        // Of many nodes moved at once, only the edges in view, as of nodes at rest.
        const [xs, ys] = [points.map((q) => q.x), points.map((q) => q.y)];
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        if (!others.size || meets({ x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, area)) edges.add(e.id);
      }
    }
    for (const [id, p] of paths) {
      if (edges.has(id)) continue;
      p.remove();
      paths.delete(id);
    }
    for (const [id, t] of labels) {
      if (edges.has(id)) continue;
      t.remove();
      labels.delete(id);
    }
    /** The end points with an arrow head drawn, by point and look: one head for ends merged into one point. */
    const heads = new Set<string>();
    for (const id of edges) {
      let p = paths.get(id);
      if (!p) {
        p = doc.createElementNS(SVG, 'path');
        p.setAttribute('data-id', id);
        layer.append(p);
        paths.set(id, p);
      }
      const { x, y } = scene.origin;
      const e = scene.edges.get(id)!;
      let points = moving.get(id) ?? pointsOf(id);
      if (portOf(scene.ports.get(e.target), e.targetPort)) points = beforePort(points);
      p.setAttribute('d', points.map((q, i) => `${i ? 'L' : 'M'}${q.x + x} ${q.y + y}`).join(''));
      const k = e.kind;
      const head = `${points.at(-1)!.x} ${points.at(-1)!.y} ${look(e)}`;
      p.toggleAttribute('data-joined', heads.has(head));
      heads.add(head);
      if (k === undefined) p.removeAttribute('data-kind');
      else p.setAttribute('data-kind', k);
      if (marks?.edge) setMarks(p, marks.edge(id));
      const text = options.edgeLabel?.(e);
      let t = labels.get(id);
      if (!text) {
        t?.remove();
        labels.delete(id);
        continue;
      }
      if (!t) {
        t = doc.createElementNS(SVG, 'text');
        // The edge layer is mirrored in RTL; the text is mirrored back in place.
        if (rtl) t.style.transform = 'scaleX(-1)';
        words.append(t);
        labels.set(id, t);
      }
      t.textContent = text;
      // On the longest stretch of a segment, the last one less the arrow head, the text's half and a margin there.
      const half = t.getComputedTextLength() / 2;
      let best = { length: -Infinity, at: points[0]! };
      for (let k = 1; k < points.length; k++) {
        const [a, b] = [points[k - 1]!, points[k]!], length = Math.hypot(b.x - a.x, b.y - a.y);
        const cut = k === points.length - 1 ? Math.min(length, END_GAP + (a.y === b.y ? half : 8)) : 0, f = length ? (length - cut) / 2 / length : 0.5;
        if (length - cut > best.length) best = { length: length - cut, at: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f } };
      }
      t.setAttribute('x', String(best.at.x + x));
      t.setAttribute('y', String(best.at.y + y));
    }
    placed();
  };

  /** Sizes the canvas to the zoomed layout, which sets the scroll range. */
  const sizeCanvas = (): void => {
    const { width, height } = scene.layout;
    canvas.style.width = `${width * zoom}px`;
    canvas.style.height = `${height * zoom}px`;
    stage.style.transform = `scale(${zoom})`;
    // What keeps its size on screen undoes the zoom with it.
    stage.style.setProperty('--_z', String(1 / zoom));
  };

  /** An edge's marks, which draw it apart from the others (`LayoutEdge.look`); undefined for none. */
  const look = (e: GraphEdge): string | undefined => {
    const names = marks?.edge ? valid(marks.edge(e.id)) : undefined;
    return names?.length ? names.join(' ') : undefined;
  };
  /** Reads the store and lays it out. `keep` puts the canvas back in place. With `sized` only sizes changed, so no node is written again. */
  const build = (keep?: () => void, sized = false): void => {
    const on = motion?.on;
    // Not on the first draw, nor for what the user just put in its place, nor for a size that was read a moment later.
    const go = scene && !placing && !connect && !move && !box && (!sized || on) ? motion?.from(sized) : undefined;
    if (!go) motion?.end();
    placing = false;
    const at = focus && ('node' in focus ? focus.node : focus.from);
    const seen = go && at !== null && scene.order.has(at) && meets(boxOf(at), view());
    sizes?.prune((id) => store.has(id));
    scene = sceneOf(shownRecords, fields, sizes ? counted : nodeSize, scene?.laid, collapsed, options.container, later?.run, look, options.ports);
    adjacency = null;
    handle.remove();
    if (connect && !(scene.order.has(connect.from) && (connect.to === undefined || scene.order.has(connect.to)) && connect.moved?.alive() !== false)) {
      sayIn(live, cancelled());
      endConnect();
    }
    // A focused node the change removed leaves focus on the root, the graph's Tab stop, not on the page body; one a
    // collapsed group now hides leaves it on that group. Read before any draw: removing the focused element blurs it,
    // and the blur clears `focus`.
    const lost = focus !== null && 'node' in focus && !scene.order.has(focus.node) ? focus.node : undefined;
    if (move && !scene.order.has(move.id)) {
      endMove();
      sayIn(live, msgs.moveCancelled);
    }
    // A selected node the change removed leaves the selection, which the app hears about as it would a gesture.
    const kept = heldIds(selected);
    const pruned = !sameSelection(kept);
    if (pruned) {
      selected = kept;
      chosen = new Set(kept);
      if (anchor !== null && store.get(anchor) === undefined) anchor = null;
    }
    const { width, height } = scene.layout;
    stage.style.width = svg.style.width = `${width}px`;
    stage.style.height = svg.style.height = `${height}px`;
    sizeCanvas();
    map?.draw(scene.layout, scene.origin, scene.containers);
    keep?.();
    stale = marks !== undefined && !sized;
    if (go) go();
    else draw();
    if (seen && scene.order.has(at!)) sight(at!);
    if (pruned) options.onSelectionChange?.({ ids: kept });
    // An editor whose draft another write made stale closes without a write, so Save cannot write over that change.
    if (editing && !editing.alive()) {
      sayIn(live, msgs.refused(undefined, editing.title));
      closeEditor();
    }
    if (lost !== undefined) backTo(lost)();
    // A focused edge the change removed, or whose id now names another edge, hands focus to the node it was reached from.
    if (focus && 'edge' in focus) {
      if (sameEdge(focus)) placeEdge();
      else if (scene.order.has(focus.from)) focusNode(focus.from);
      else root.focus();
    }
    if (connect) drawPreview();
    if (focus && 'node' in focus && scene.order.has(focus.node)) describe(focus.node);
    if (details.open) fillTable();
    settleView();
    if (!sized) tellView();
  };

  /** Whether the edge focus `f` still names an edge with the same ends; a list id can move to another edge. */
  function sameEdge(f: EdgeFocus): boolean {
    const e = scene.edges.get(f.edge);
    const ends = e && (f.dir === 'out' ? [e.source, e.target] : [e.target, e.source]);
    return ends?.[0] === f.from && ends[1] === f.to;
  }

  /** Zooms to `next`, keeping the canvas point at scrollport offset (`sx`, `sy`) where it is on screen, and announces it. */
  const zoomTo = (next: number, sx: number, sy: number): void => {
    const o = root.getBoundingClientRect();
    const c = { x: o.left + root.clientLeft + sx, y: o.top + root.clientTop + sy };
    // Read from where the canvas is drawn, past the root's padding and the canvas margin a host may set.
    const was = under(c);
    zoom = next;
    sizeCanvas();
    const now = under(c);
    root.scrollLeft += (was.x - now.x) * zoom * (rtl ? -1 : 1);
    root.scrollTop += (was.y - now.y) * zoom;
    // The scroll stops at the canvas edges, so the point under a dragging pointer is read again, not assumed kept.
    scrolled();
    tellView();
    sayIn(live, msgs.zoom(percent.format(zoom)));
  };
  /** The view last told to the app, or applied for it; null while the graph is created, which tells nothing. */
  let told: GraphView | null = null;
  /** A view given before there were nodes or a size to scroll. */
  let wanted: GraphView | null = null;
  const viewNow = (): GraphView => {
    const { x, y } = view();
    // `rtl` reads the start as -0.
    return { zoom, x: x + 0, y: y + 0 };
  };
  const tellView = (): void => {
    if (!told || wanted) return;
    const now = viewNow();
    if (same(now, told)) return;
    told = now;
    options.onViewChange?.(now);
  };
  /** Zooms to `z` with the layout point (`x`, `y`) at the scrollport's start corner, as far as the canvas scrolls. */
  const moveView = (z: number, x: number, y: number): void => {
    zoom = z;
    sizeCanvas();
    // To a hundredth of a px, or a view read back would land a sliver short of where it was read.
    const px = (n: number): number => Math.round(n * zoom * 100) / 100;
    root.scrollLeft = px(x + scene.origin.x) * (rtl ? -1 : 1);
    root.scrollTop = px(y + scene.origin.y);
    scrolled();
  };
  const settleView = (): void => {
    if (!wanted || !scene.layout.nodes.size || !root.clientWidth || !root.clientHeight) return;
    const v = wanted;
    wanted = null;
    head(() => moveView(Math.min(MAX_ZOOM, Math.max(FIT_ZOOM, v.zoom)), v.x, v.y));
    if (told) told = viewNow();
  };
  const applyView = (v: GraphView): void => {
    if (![v.zoom, v.x, v.y].every(Number.isFinite)) throw new RangeError('view: zoom, x and y are finite numbers');
    const next = { zoom: v.zoom, x: v.x, y: v.y };
    // An app that keeps the view hands back what it was told. By then a pan can be further on, which stays.
    if (!wanted && same(next, told)) return;
    wanted = next;
    // The view is the app's from here, so the `fit` option leaves it alone.
    fitted = '';
    settleView();
  };
  /** What the app last had the graph show, and the view that left: shown again when nodes get another size before the user looks elsewhere. */
  let goal: { readonly show: () => void; readonly at: string } | null = null;
  const head = (show: () => void): void => {
    show();
    goal = { show, at: shown() };
  };
  /** What the minimap takes at the bottom of the scrollport, px. */
  let room = 0;
  const map = options.minimap?.(root, (x, y) => {
    const v = view();
    moveView(zoom, x - v.width / 2, y - v.height / 2);
    tellView();
  });
  /** Brings node `id` into view, centered unless all of it shows. */
  const reveal = (id: Id): boolean => {
    if (!scene.layout.nodes.has(id)) return false;
    head(() => bring(id));
    return true;
  };
  const bring = (id: Id): void => {
    const b = scene.layout.nodes.get(id);
    if (!b) return;
    const v = { ...view(), height: (root.clientHeight - room) / zoom };
    if (b.x < v.x || b.y < v.y || b.x + b.width > v.x + v.width || b.y + b.height > v.y + v.height) {
      moveView(zoom, b.x + (b.width - v.width) / 2, b.y + (b.height - v.height) / 2);
      tellView();
    }
  };
  const clamp = (z: number): number => Math.min(MAX_ZOOM, Math.max(Math.min(MIN_ZOOM, zoom), z));
  /** The point of `el`'s center as a scrollport offset. */
  const offset = (el: Element): [number, number] => {
    const r = el.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    return [r.left + r.width / 2 - o.left - root.clientLeft, r.top + r.height / 2 - o.top - root.clientTop];
  };

  /** While nodes move: scrolls as little as it takes for the place node `id` goes to to be in view, and with it all of its way there. */
  const sight = (id: Id): void => {
    if (!motion?.on) return;
    const v = view(), b = scene.layout.nodes.get(id)!, pad = 8 / zoom;
    const by = (at: number, size: number, from: number, all: number): number => (at - pad < from || size + 2 * pad > all ? at - pad - from : Math.max(0, at + size + pad - from - all));
    root.scrollLeft += by(b.x, b.width, v.x, v.width) * zoom * (rtl ? -1 : 1);
    root.scrollTop += by(b.y, b.height, v.y, v.height - room / zoom) * zoom;
    const now = view();
    if (now.x === v.x && now.y === v.y) return;
    motion.scrolled(now.x - v.x, now.y - v.y);
    draw();
  };
  /** Mounts `id` if it is not, then focuses it; focusing scrolls it into view and the scroll redraws. */
  const focusNode = (id: Id): void => {
    focus = { node: id };
    draw();
    drawn.get(id)!.el.focus({ preventScroll: motion?.on === true });
    sight(id);
  };
  /** Places the focused edge's element over its path and names it. */
  const placeEdge = (): void => {
    const e = focus && 'edge' in focus ? scene.edges.get(focus.edge) : undefined;
    if (!e) return;
    const points = pointsOf(e.id);
    const xs = points.map((q) => q.x + scene.origin.x);
    const ys = points.map((q) => q.y + scene.origin.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    Object.assign(edgeEl.style, { [side]: `${x}px`, top: `${y}px`, width: `${Math.max(...xs) - x}px`, height: `${Math.max(...ys) - y}px` });
    // An end this focus move mounted is filled by a wrapper's template in a microtask flush queued by `draw`, so the name
    // is read again after it, before the browser builds its accessibility tree.
    // Limit: an end node renamed while the edge keeps focus shows on the next focus; observe the ends if that matters.
    for (const p of parts) p.edge?.(edgeEl, [0, xs.length - 1].map((i) => ({ x: xs[i]! - x, y: ys[i]! - y })));
    nameEdge();
    queueMicrotask(nameEdge);
    if (e.kind === undefined) delete edgeEl.dataset['kind'];
    else edgeEl.dataset['kind'] = e.kind;
  };
  const focusEdge = (edge: EdgeId, from: Id, dir: 'out' | 'in'): void => {
    const e = scene.edges.get(edge)!;
    focus = { edge, from, dir, to: dir === 'out' ? e.target : e.source };
    draw();
    placeEdge();
    // Moving a focused element blurs it, so the element is appended once and moved by style while it has focus; a focus
    // call on the focused element does not scroll, so the move scrolls it into view itself.
    if (edgeEl.parentNode !== stage) stage.append(edgeEl);
    edgeEl.focus();
    edgeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const centerOf = (id: Id): [number, number] => {
    const b = scene.layout.nodes.get(id)!;
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  /** Reading order as top to bottom, then left to right, which is layer order for `layered`. */
  const before = (a: Id, b: Id): boolean => {
    const p = scene.layout.nodes.get(a)!;
    const q = scene.layout.nodes.get(b)!;
    return p.y < q.y || (p.y === q.y && p.x < q.x);
  };
  const byReading = (a: Id, b: Id): number => (before(a, b) ? -1 : before(b, a) ? 1 : 0);
  /** The first node of `ids` in reading order; `last` picks the last. */
  const firstOf = (ids: Iterable<Id>, last = false): Id | undefined => {
    let best: Id | undefined;
    for (const id of ids) if (best === undefined || before(id, best) !== last) best = id;
    return best;
  };
  /** The node element that is or holds `el`, or that the resize handle or the port `el` is of. */
  const nodeAt = (el: Element): Element | null => {
    const id = gripOf !== undefined && grips!.edge(el) ? gripOf : doors?.at(el)?.id;
    return id === undefined ? el.closest('.fs-graph-node') : drawn.get(id)!.el;
  };
  /** The node whose element is or holds `el`. */
  const idOf = (el: Element): Id | undefined => {
    const node = nodeAt(el);
    for (const [id, d] of drawn) if (d.el === node) return id;
    return undefined;
  };
  /** Draws `ids` as the selection, with `at` as the anchor a Shift gesture extends from. */
  const show = (ids: readonly Id[], at: Id | null): void => {
    selected = ids;
    chosen = new Set(ids);
    anchor = at;
    draw();
  };
  /** The nodes from `from` to `to` in reading order, both ends in; only `to` without an anchor the graph still has. */
  const between = (from: Id | null, to: Id): Id[] => {
    const order = [...scene.order.keys()].sort(byReading);
    const [a, b] = [from === null ? -1 : order.indexOf(from), order.indexOf(to)];
    return a < 0 || b < 0 ? [to] : order.slice(Math.min(a, b), Math.max(a, b) + 1);
  };
  /** Selects `next` for a gesture, with `at` as the anchor, as `pick` says. */
  const take = (next: readonly Id[], at: Id | null): readonly Id[] => {
    if (sameSelection(next)) return selected;
    if (!controlled) show(next, at);
    options.onSelectionChange?.({ ids: next });
    return next;
  };
  /** Announces a selection made of `ids` at once. */
  const sayPicked = (ids: readonly Id[]): void => sayIn(live, msgs.selection(ids.length > 0, ids.length));
  /**
   * What a gesture picked: `replace` only `id`, `toggle` adds it or drops it, `range` the run from the anchor to `id`
   * in reading order. A controlled graph reports it and draws nothing new; the same nodes again do neither. Returns
   * the selection the app now has.
   */
  const pick = (id: Id, mode: 'replace' | 'toggle' | 'range'): readonly Id[] => {
    return take(mode === 'toggle' ? (chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id]) : mode === 'range' ? between(anchor, id) : [id], mode === 'range' ? anchor : id);
  };
  /** Reports an open of node `id`; true when the handler took the gesture with `preventDefault()`. */
  const opened = (id: Id, e: Event): boolean => {
    const record = store.get(id);
    if (!options.onOpen || record === undefined) return false;
    options.onOpen({ id, record, part: 'node', event: e });
    return e.defaultPrevented;
  };
  /** The nearest node whose center is within 45 degrees of the direction (`dx`, `dy`) from `from`'s center. */
  // Limit: a scan of every node per key, O(n); index the centers if L-scale key repeat shows in a profile.
  const nearest = (from: Id, dx: number, dy: number): Id | undefined => {
    const [cx, cy] = centerOf(from);
    let best: Id | undefined;
    let bestD = Infinity;
    for (const id of scene.layout.nodes.keys()) {
      const [x, y] = centerOf(id);
      const along = (x - cx) * dx + (y - cy) * dy;
      const across = Math.abs((x - cx) * dy - (y - cy) * dx);
      const d = Math.hypot(x - cx, y - cy);
      if (along <= 0 || across > along || d > bestD || (d === bestD && best !== undefined && !before(id, best))) continue;
      best = id;
      bestD = d;
    }
    return best;
  };
  /** The edges leaving (`out`) or entering (`in`) `id`, in source order. */
  const edgesOf = (id: Id, dir: 'out' | 'in'): EdgeId[] => linksOf(id)[dir].filter((e) => scene.edges.get(e.id) === e).map((e) => e.id);
  /** Each arrow key's step in layout coordinates. It goes the way the key points on screen, so in `rtl` ArrowLeft is +x. */
  const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowRight: [rtl ? -1 : 1, 0], ArrowLeft: [rtl ? 1 : -1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

  /**
   * Runs one edge accessor write. What it returns as a refusal, and what the store throws (a `beforeCommit` hook, or a
   * list `connect` whose owner is gone), wrote nothing and is announced. `ok` is read after the
   * write, so marks such as critical are those of the saved edge. A write that went through without a store change,
   * such as an editor's Save of an unchanged draft, announces nothing.
   */
  const edit = (write: (accessor: NonNullable<typeof edges>) => EdgeWrite, name: string, ok: () => string): boolean => {
    let no: GraphRefusal | undefined;
    const was = writes;
    try {
      const r = write(edges!);
      if (r === null) {
        sayIn(live, writes === was ? '' : ok());
        return true;
      }
      no = r;
    } catch (err) {
      no = undefined;
      reportFault(err, doc.defaultView);
    }
    sayIn(live, msgs.refused(no, name));
    return false;
  };
  /** The kind after `kind` in `kinds`, wrapping; the first for a kind not in the list. */
  const nextKind = (kind: string | undefined): string | undefined => kinds[(kinds.indexOf(kind!) + 1) % kinds.length];
  /** Says why a gesture on the locked node `id` wrote nothing. Returns true, so the key it answers stops there. */
  const sayLocked = (id: Id): boolean => {
    sayIn(live, msgs.readOnly(nameOf(id)));
    return true;
  };
  /** Whether the drawn edge `id` can be edited: a stored edge, not a hierarchy line, with neither end locked. */
  const editableEdge = (id: EdgeId): boolean => {
    const e = scene.edges.get(id);
    return e !== undefined && !scene.lines.has(id) && editable(e.source) && editable(e.target);
  };

  /**
   * Opens a modal dialog (APG dialog pattern) titled `title`, with an empty body for an editor, a `role="alert"` for
   * refusals, and `buttons`. Escape closes it without a write. `submit` runs on the submit button; a write that `run`
   * reports refused stays in the dialog with its text, since a modal dialog makes the live region inert.
   */
  const openDialog = (title: string, buttons: (button: (text: string, type: 'submit' | 'button', fn?: () => void) => HTMLButtonElement, run: (write: () => boolean) => void) => HTMLElement[], submit?: (run: (write: () => boolean) => void) => void) => {
    const dialog = doc.createElement('dialog');
    dialog.className = 'fs-graph-editor';
    const form = doc.createElement('form');
    form.className = 'fs-dialog';
    const heading = doc.createElement('div');
    heading.className = 'fs-card-title';
    heading.id = `${uid}-editor`;
    heading.textContent = title;
    dialog.setAttribute('aria-labelledby', heading.id);
    const body = doc.createElement('div');
    const alert = doc.createElement('div');
    alert.setAttribute('role', 'alert');
    const button = (text: string, type: 'submit' | 'button', fn?: () => void): HTMLButtonElement => {
      const b = doc.createElement('button');
      b.type = type;
      b.className = 'fs-btn';
      // Save is the one primary action; the others are outline.
      if (type === 'button') b.dataset['variant'] = 'outline';
      b.textContent = text;
      if (fn) b.addEventListener('click', fn);
      return b;
    };
    const run = (write: () => boolean): void => {
      if (write()) return;
      alert.textContent = live.textContent;
    };
    const foot = doc.createElement('div');
    foot.className = 'fs-dialog-foot';
    foot.append(...buttons(button, run));
    form.append(heading, body, alert, foot);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit?.(run);
    });
    dialog.addEventListener('close', () => closeEditor());
    dialog.append(form);
    root.append(dialog);
    return { dialog, body };
  };
  /** Shows the dialog `openDialog` made, as the editor of what `alive` checks, focus going to `back` when it closes. */
  const showDialog = (dialog: HTMLDialogElement, title: string, alive: () => boolean, back: () => void, destroy?: () => void): void => {
    editing = destroy ? { dialog, title, alive, back, destroy } : { dialog, title, alive, back };
    dialog.showModal();
  };

  /**
   * Opens the focused edge's editor. Save runs the editor's write and Delete the accessor's, each announced as an edge
   * key edit is.
   */
  const openEditor = (): void => {
    if (!options.edgeEditor || !focus || !('edge' in focus) || !editableEdge(focus.edge)) return;
    const at = focus;
    const e = scene.edges.get(at.edge)!;
    const title = storedName(e.id);
    /** The `edge` text of the edge as saved, read from the accessor since the scene redraws after the write. */
    const saved = (): string => {
      const now = edges!.read().find((x) => x.id === e.id) ?? e;
      return named(now.source, now.target, now.kind, e.id, now);
    };
    let editor: EdgeEditor;
    const { dialog, body } = openDialog(
      title,
      (button, run) => {
        const remove = button(msgs.remove, 'button', () =>
          run(() => {
            const ok = edit((a) => a.disconnect(e.id), title, deletedText(e.id, title));
            if (ok) closeEditor(() => focusNode(at.from));
            return ok;
          }),
        );
        remove.classList.add('fs-graph-delete');
        remove.dataset['variant'] = 'destructive';
        return [button(msgs.save, 'submit'), remove, button(msgs.cancel, 'button', () => closeEditor())];
      },
      (run) =>
        run(() => {
          const ok = edit(() => editor.save(), title, () => msgs.saved(saved()));
          if (ok) closeEditor();
          return ok;
        }),
    );
    editor = options.edgeEditor(body, e);
    const back = (): void => {
      if (sameEdge(at)) focusEdge(at.edge, at.from, at.dir);
      else if (scene.order.has(at.from)) focusNode(at.from);
    };
    // The stored edge, its end records and its own record: a list edge's other values, such as PERT's lag, are in an end
    // record, and a list id given to another entry changes its owner record too; a `storeEdges` edge's are in its record.
    const held = (x: GraphEdge | undefined) => x && [x, store.get(x.source), store.get(x.target), edgeRecords.get(x)];
    const was = held(edges!.read().find((x) => x.id === e.id));
    const alive = (): boolean => same(held(edges!.read().find((x) => x.id === e.id)), was);
    showDialog(dialog, title, alive, back, editor.destroy?.bind(editor));
  };
  /**
   * Focus back on node `id`; on the collapsed group hiding it, the drawn node that stands for it; or on the root when the
   * store removed it.
   */
  const backTo = (id: Id) => (): void => {
    const at = scene.order.has(id) ? id : scene.hidden.get(id);
    if (at === undefined) root.focus();
    else focusNode(at);
  };
  /** Opens node `id`'s editor (F2): Save runs its write, announced with `edited` or refused as a move is. */
  const openNodeEditor = (id: Id): void => {
    const name = nameOf(id);
    let editor: NodeEditor;
    const { dialog, body } = openDialog(
      name,
      (button) => [button(msgs.save, 'submit'), button(msgs.cancel, 'button', () => closeEditor())],
      (run) =>
        run(() => {
          const ok = edit(() => (editor.save(), null), name, () => msgs.edited(name));
          if (ok) closeEditor();
          return ok;
        }),
    );
    const record = store.get(id)!;
    editor = options.nodeEditor!(body, record);
    showDialog(dialog, name, () => same(store.get(id), record), backTo(id), editor.destroy?.bind(editor));
  };
  /**
   * Opens the palette (N, or a double click off the nodes): one button per entry. A pick adds the entry's record as one
   * transaction and focuses it. Given a position field, the record is placed at `point`, else under the focused node
   * `from`, else at the scrollport's start.
   */
  const openPalette = (from: Id | undefined, point?: Point): void => {
    const at = from === undefined ? undefined : scene.layout.nodes.get(from);
    const area = view();
    const near = point ?? (at ? { x: at.x, y: at.y + at.height + ADD_GAP } : { x: area.x + ADD_GAP, y: area.y + ADD_GAP });
    const p = { x: Math.round(near.x), y: Math.round(near.y) };
    const pick = (entry: PaletteEntry<R>, run: (write: () => boolean) => void) => (): void =>
      run(() => {
        const made = entry.create();
        const record = position ? withPoint(made, position, p) : made;
        const ok = edit(() => (store.transact((d) => d.add(record), { origin: 'user' }), null), entry.label, () => msgs.added(entry.label));
        if (!ok) return false;
        // Built now, not in the queued microtask, so the new node can take focus as the dialog closes.
        flush();
        const id = fields.id(record);
        const group = scene.hidden.get(id);
        if (group !== undefined) sayIn(live, msgs.added(msgs.inGroup(entry.label, nameOf(group))));
        closeEditor(backTo(id));
        return true;
      });
    const { dialog } = openDialog(msgs.add, (button, run) => [...options.palette!.map((entry) => {
      const b = button(entry.label, 'button', pick(entry, run));
      b.prepend(icon(container, 'plus', options.icons));
      return b;
    }), button(msgs.cancel, 'button', () => closeEditor())]);
    showDialog(dialog, msgs.add, () => true, from === undefined ? () => root.focus() : backTo(from));
  };
  /**
   * Closes the editor; focus goes to `back`, else to where the editor said. The live region's text, set before while the
   * dialog made it inert, is set again so it is announced.
   */
  function closeEditor(back?: () => void): void {
    const s = editing;
    if (!s) return;
    editing = null;
    s.dialog.close();
    s.dialog.remove();
    s.destroy?.();
    (back ?? s.back)();
    const text = live.textContent;
    sayIn(live, '');
    sayIn(live, text ?? '');
  }

  /** The connect preview from the source's center to the target's, or to the layout point under a drag's pointer. */
  const drawPreview = (): void => {
    const { from, to, client, fromPort, toPort } = connect!;
    const end = (id: Id, port: string | undefined): readonly [number, number] => {
      const p = portOf(scene.ports.get(id), port);
      if (!p) return centerOf(id);
      const { x, y } = portPoint(scene.layout.nodes.get(id)!, p);
      return [x, y];
    };
    const [x1, y1] = end(from, fromPort);
    const at = to === undefined && client ? under(client) : undefined;
    const [x2, y2] = to !== undefined ? end(to, toPort) : at ? [at.x, at.y] : [x1, y1];
    const { x, y } = scene.origin;
    for (const [k, v] of Object.entries({ x1: x1 + x, y1: y1 + y, x2: x2 + x, y2: y2 + y })) preview.setAttribute(k, String(v));
    if (preview.parentNode !== svg) svg.append(preview);
  };
  /** Marks the ports the running connect would join. */
  const markPorts = (): void => doors?.mark(connect ? [[connect.from, connect.fromPort], [connect.to, connect.toPort]] : []);
  const mark = (attr: 'target' | 'refused', id: Id | undefined): void => {
    for (const d of drawn.values()) delete d.el.dataset[attr];
    if (id !== undefined) drawn.get(id)?.el.setAttribute(`data-${attr}`, '');
  };
  const release = (pointer: number | undefined): void => {
    if (pointer !== undefined && root.hasPointerCapture(pointer)) root.releasePointerCapture(pointer);
  };
  /** The one place a gesture ends, whatever ends it: a drag's pointer capture goes with it. */
  const endConnect = (): void => {
    release(connect?.pointer);
    connect = null;
    markPorts();
    preview.remove();
    edgeEl.removeAttribute('data-moving');
    mark('target', undefined);
    mark('refused', undefined);
    fade();
    placed();
  };
  const startConnect = (from: Id, pointer: number | undefined, parent = false, port?: string, tap = false): void => {
    connect = { from, to: undefined, kind: 0, pointer, parent, tap, ...(!parent && port !== undefined && { fromPort: port, chosen: true }) };
    beginConnect();
  };
  /** The edge the running connect would make: a new one, or the moved one with its new end. */
  const madeEdge = ({ from, to, kind, moved, fromPort, toPort }: Connect): MovedEdge => {
    if (moved) return moved.at(to!, toPort);
    const k = kinds[kind];
    return { source: from, target: to!, ...(k !== undefined && { kind: k }), ...portsOf({ sourcePort: fromPort, targetPort: toPort } as EdgePorts) };
  };
  const nameMade = (g: Connect): string => {
    const e = madeEdge(g);
    return named(e.source, e.target, e.kind, undefined, e);
  };
  /** Whether `canConnect` takes the edge of `g`; a parent change is none. */
  const allowed = (g: Connect): boolean => {
    if (!options.canConnect || g.parent) return true;
    const { source, target, ...e } = madeEdge(g);
    return options.canConnect({ source: store.get(source)!, target: store.get(target)!, ...e, ...(g.moved && { edge: g.moved.id }) }) !== false;
  };
  /** Whether the end being moved is where it was. */
  const unmoved = ({ moved, to, toPort }: Connect): boolean => to !== undefined && moved?.same(to, toPort) === true;
  /** Where an edge can join node `id`: at each of its ports, or only at `only`, else at its center. */
  const spots = (id: Id, only?: string): { readonly id: string | undefined; readonly at: Point }[] => {
    const b = scene.layout.nodes.get(id)!, list = scene.ports.get(id) ?? [];
    return list.length ? list.filter((p) => only === undefined || p.id === only).map((p) => ({ id: p.id, at: portPoint(b, p) })) : [{ id: undefined, at: center(b) }];
  };
  /** Draws the nodes faint that `canConnect` refuses at each of their ports, while a connect runs. */
  const fade = (): void => {
    if (!options.canConnect) return;
    const g = connect;
    for (const [id, d] of drawn) d.el.toggleAttribute('data-blocked', g !== null && !joins(g, id));
  };
  /** Whether `g` can end at node `to`, at one of its ports. */
  const joins = (g: Connect, to: Id): boolean => to === g.from || spots(g.from, g.chosen ? g.fromPort : undefined).some((a) => spots(to).some((b) => allowed({ ...g, to, fromPort: g.chosen ? g.fromPort : a.id, toPort: b.id })));
  const beginConnect = (): void => {
    const { pointer, moved } = connect!;
    edgeEl.toggleAttribute('data-moving', moved !== undefined);
    fade();
    markPorts();
    drawPreview();
    placed();
    if (pointer === undefined) announceConnect();
  };
  const cancelled = (): string => (connect?.parent ? msgs.groupCancelled : msgs.connectCancelled);
  const steerConnect = (to: Id | undefined, port?: string): void => {
    const g = connect!;
    g.to = to === g.from ? undefined : to;
    if (doors && !g.parent) {
      // Of two nodes with ports the nearest pair that may be joined; a drag takes the target's port nearest the pointer,
      // and the user's own choice stays.
      const from = g.chosen ? g.fromPort : undefined;
      let least = Infinity;
      if (!g.chosen) g.fromPort = undefined;
      g.toPort = undefined;
      const aimed = g.client && under(g.client);
      if (g.to !== undefined) for (const a of spots(g.from, from)) for (const b of spots(g.to, port)) {
        const fromPort = g.chosen ? from : a.id;
        const q = aimed ?? a.at, d = Math.hypot(b.at.x - q.x, b.at.y - q.y) * (aimed ? 1e4 : 1) + Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y) + (allowed({ ...g, fromPort, toPort: b.id }) ? 0 : 1e12);
        if (d < least) { least = d; g.fromPort = fromPort; g.toPort = b.id; }
      }
      markPorts();
    }
    judge();
  };
  /** Marks the target of the running connect as taken or refused. */
  const judge = (): void => {
    const g = connect!;
    g.refused = g.to !== undefined && !unmoved(g) && !allowed(g);
    mark('target', g.refused ? undefined : g.to);
    mark('refused', g.refused ? g.to : undefined);
  };
  /** `O` while connecting: the next port of the target, or of the source before there is one. Returns whether it has any. */
  const nextPort = (): boolean => {
    const g = connect!, list = scene.ports.get(g.to ?? g.from);
    if (!list || (g.moved && g.to === undefined)) return false;
    const now = g.to === undefined ? g.fromPort : g.toPort, next = list[(list.findIndex((p) => p.id === now) + 1) % list.length]!.id;
    connect = g.to === undefined ? { ...g, fromPort: next, chosen: true } : { ...g, toPort: next };
    judge();
    markPorts();
    drawPreview();
    announceConnect();
    return true;
  };
  /** Ends the gesture: saves a connect to a target, else cancels. Keyboard focus goes back to the source either way. */
  const finishConnect = (): void => {
    const g = connect!;
    const { from, to, pointer, parent, moved } = g;
    const none = cancelled();
    endConnect();
    if (moved) moved.done();
    else if (pointer === undefined) focusNode(from);
    if (to === undefined || unmoved(g)) {
      sayIn(live, none);
      return;
    }
    // A parent change writes the moved node's own record, which the gesture checked as it started.
    if (parent) return regroup(from, to);
    // An edge in a record list (`listEdges`) is written on the node it points at, so a locked target takes none.
    if (!editable(to)) {
      sayLocked(to);
      return mark('refused', to);
    }
    const e = madeEdge(g);
    const name = nameMade(g);
    const { source: _, target: __, kind, ...ports } = e;
    if (!allowed(g)) sayIn(live, noConnect(name));
    else if (edit((a) => (moved ? moved.write(e) : a.connect(from, to, kind, Object.keys(ports).length ? ports : undefined)), name, () => msgs.saved(name))) {
      if (!moved) return;
      flush();
      return moved.done(e);
    }
    mark('refused', to);
  };
  const noConnect = options.messages?.cannotConnect ?? cannotConnect;
  const announceConnect = (): void => {
    const g = connect!;
    const { from, to, parent, moved, fromPort } = g;
    if (parent) sayIn(live, to === undefined ? msgs.grouping(nameOf(from)) : msgs.inGroup(nameOf(from), nameOf(to)));
    else if (moved && (to === undefined || unmoved(g))) sayIn(live, moved.text);
    else if (to === undefined) sayIn(live, msgs.connectFrom(endName(from, fromPort)));
    else sayIn(live, g.refused ? noConnect(nameMade(g)) : nameMade(g));
  };
  /**
   * Writes `to` as node `id`'s parent, or no parent for undefined, as one transaction of the parent field alone.
   * `to` being `id` or inside it is refused as a cycle and writes nothing.
   */
  const regroup = (id: Id, to: Id | undefined): void => {
    const record = store.get(id)!;
    const was = readField<R, Id>(record, fields.parent!);
    const text = msgs.inGroup(nameOf(id), to === undefined ? undefined : nameOf(to));
    const next = lanes!.move!(record, was ?? null, to ?? null);
    if (next === undefined) {
      // The refusal means the walk up from `to` reaches `id`.
      const path: Id[] = [to!];
      while (path[path.length - 1] !== id) path.push(readField<R, Id>(store.get(path[path.length - 1]!)!, fields.parent!)!);
      sayIn(live, msgs.refused({ kind: 'cycle', path }, text));
      return mark('refused', to);
    }
    if (was === to) return void sayIn(live, text);
    // A field `write` that hands the record back unchanged wrote nothing, as a store that throws.
    const readOnly = next === record;
    try {
      if (!readOnly) {
        store.transact((d) => d.update(id, () => next), { origin: 'user' });
        return void sayIn(live, msgs.saved(text));
      }
    } catch (err) {
      reportFault(err, doc.defaultView);
    }
    sayIn(live, readOnly ? msgs.parentReadOnly(text) : msgs.refused(undefined, text));
    mark('refused', to);
  };
  /** Keys while a connect gesture runs. Returns whether the key was one; Tab is not, so it leaves and cancels. */
  const connectKey = (e: KeyboardEvent): boolean => {
    const g = connect!;
    const arrow = ARROWS[e.key];
    if (e.key === 'Escape') {
      g.to = undefined;
      finishConnect();
    } else if (e.key === 'Enter' && g.pointer === undefined) finishConnect();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && g.parent) {
      endConnect();
      focusNode(g.from);
      regroup(g.from, undefined);
    } else if (e.key.toLowerCase() === 'k' && kinds.length && !g.parent && !g.moved) {
      g.kind = (g.kind + 1) % kinds.length;
      judge();
      fade();
      announceConnect();
    } else if (e.key.toLowerCase() === 'o' && !g.parent && nextPort()) {
      return true;
    } else if (arrow && g.pointer === undefined) {
      const next = nearest(g.to ?? g.from, arrow[0], arrow[1]);
      if (next !== undefined) focusNode(next);
    } else return false;
    return true;
  };
  /** A press on a node adds it to the selection or drops it. */
  let adding = false;
  /** The running gesture waits for a press: `tap` ends it. */
  const tapping = (): boolean => (connect ?? move)?.tap === true;
  /** Where the press that ends a move or a resize holds the node: in its middle, or at the side that goes. */
  const gripFor = (b: NodeBox, edge: ResizeEdge | undefined): Point => (edge ? { x: edge.x > 0 ? b.width : 0, y: edge.y > 0 ? b.height : 0 } : { x: b.width / 2, y: b.height / 2 });
  const cancel = (): void => {
    if (connect) {
      connect.to = undefined;
      finishConnect();
    } else if (move) {
      const { id } = move;
      move.at = move.from;
      finishMove();
      focusNode(id);
    }
  };
  /** The one place a move ends, as `endConnect` is for a connect; the node goes back to its layout box until a write. */
  const endMove = (): void => {
    release(move!.pointer);
    move = null;
    snap?.clear();
    draw();
  };
  /** The other nodes a move of `id` takes along: the rest of the selection it is in, less those not shown or locked. */
  const along = (id: Id): Map<Id, NodeBox> =>
    new Map((chosen.has(id) ? selected : []).filter((x) => x !== id && scene.order.has(x) && movable(x)).map((x) => [x, scene.layout.nodes.get(x)!]));
  /** What a move of node `id` calls what it moves. */
  const movedName = (id: Id, others: number): string => (others ? msgs.nodes(count.format(others + 1)) : nameOf(id));
  const startMove = (id: Id, pointer: number | undefined, client: Point = { x: 0, y: 0 }, resize?: ResizeEdge): void => {
    const b = scene.layout.nodes.get(id)!;
    move = { id, resize, from: b, at: b, pointer, press: client, grip: { x: 0, y: 0 }, client, dragging: false, others: resize || pointer !== undefined ? new Map() : along(id) };
    mark('refused', undefined);
    if (pointer !== undefined) return;
    draw();
    announceMove();
  };
  /** Box `b` with the sides `edge` moves `dx` and `dy` further, no smaller than the least size; its other sides stay. */
  const grow = (b: NodeBox, edge: ResizeEdge, dx: number, dy: number): NodeBox => {
    const width = edge.x ? Math.max(minSize.width, b.width + edge.x * dx) : b.width;
    const height = edge.y ? Math.max(minSize.height, b.height + edge.y * dy) : b.height;
    return { x: edge.x < 0 ? b.x + b.width - width : b.x, y: edge.y < 0 ? b.y + b.height - height : b.y, width, height };
  };
  /** `text`, and what the moved node is in line with. */
  const withLines = (text: string, lines = snap?.lined()): string => (lines ? `${text}. ${lines}` : text);
  const announceMove = (): void => {
    const { id, at, resize, others } = move!;
    const f = (n: number): string => coord.format(Math.round(n));
    sayIn(live, resize ? msgs.resizing(nameOf(id), f(at.width), f(at.height)) : withLines(msgs.moving(movedName(id, others.size), f(at.x), f(at.y))));
  };
  /**
   * Ends the move: writes the position field alone, or for a resize the size field, with the position when a start or
   * top side moved, rounded to whole px, when it changed, as one transaction. A keyboard gesture that changed nothing says it saved nothing; a press that did not
   * drag says nothing.
   */
  const finishMove = (): void => {
    const { id, from, at, pointer, dragging, resize, others } = move!;
    const lines = snap?.lined();
    endMove();
    const [a, b] = resize ? (['width', 'height'] as const) : (['x', 'y'] as const);
    const v = { [a]: Math.round(at[a]), [b]: Math.round(at[b]) } as unknown as Point & Size;
    if (v[a] === Math.round(from[a]) && v[b] === Math.round(from[b])) {
      if (pointer === undefined || dragging) sayIn(live, resize ? msgs.resizeCancelled : msgs.moveCancelled);
      return;
    }
    // One another write removed during the gesture is not moved.
    const rest = [...others].filter(([x]) => store.has(x));
    const name = movedName(id, rest.length);
    const corner = { x: Math.round(at.x), y: Math.round(at.y) };
    const shifts = resize && (corner.x !== Math.round(from.x) || corner.y !== Math.round(from.y));
    try {
      placing = true;
      if (resize && options.canResize?.({ id, record: store.get(id)!, size: v }) === false) throw null;
      store.transact(
        (d) => {
          d.update(id, (r) => (resize ? withSize(shifts ? withPoint(r, position!, corner) : r, fields.size!, v) : withPoint(r, position!, v)));
          for (const [x, b] of rest) d.update(x, (r) => withPoint(r, position!, { x: Math.round(b.x + at.x - from.x), y: Math.round(b.y + at.y - from.y) }));
        },
        { origin: 'user' },
      );
      sayIn(live, withLines((resize ? msgs.resized : msgs.moved)(name, coord.format(v[a]), coord.format(v[b])), lines));
    } catch {
      placing = false;
      sayIn(live, msgs.refused(undefined, name));
      mark('refused', id);
    }
  };
  /**
   * The move keys and the pointer steer: a keyboard move, or a drag past `DRAG_PX`. A press that has not dragged yet is
   * not one, so keys and hover act as without it. Its release reaches `dragUp` (see `leave`); one the page never
   * received cancels it, and a drag too, at the pointer's next press (`repress`) or buttons-up move, so no later press
   * takes it over.
   */
  const steering = (): Move | null => (move && (move.pointer === undefined || move.dragging) ? move : null);
  /**
   * Whether node `id` moves: there is a position field and its write changes the record. A field whose write keeps the
   * record, such as PERT's time axis, where x is a date, is read-only.
   */
  const movable = (id: Id): boolean => {
    // A container's box is where the layout put what it holds; a position value would make it a plain box.
    if (position === undefined || scene.containers.has(id) || !editable(id)) return false;
    const r = store.get(id)!;
    const b = scene.layout.nodes.get(id)!;
    return withPoint(r, position, { x: b.x + 1, y: b.y }) !== r;
  };
  /** Whether node `id` resizes: there is a size field and its write changes the record, as `movable` asks of a move. */
  const resizable = (id: Id): boolean => {
    if (fields.size === undefined || !editable(id)) return false;
    const r = store.get(id)!;
    const b = scene.layout.nodes.get(id)!;
    return withSize(r, fields.size, { width: b.width + 1, height: b.height }) !== r;
  };
  /** Enter on a movable node starts a keyboard move, R on a resizable one a resize. Returns whether one started. */
  const moveFrom = (e: KeyboardEvent, at: Element): boolean => {
    const resize = e.key.toLowerCase() === 'r' ? END : undefined;
    const id = (e.key === 'Enter' || resize) && at !== edgeEl ? idOf(at) : undefined;
    if (id === undefined) return false;
    // On a locked node the key says why, where the graph has that gesture at all: a field the key would write.
    if (!editable(id) && (resize ? fields.size : position) !== undefined) return sayLocked(id);
    if (!(resize ? resizable(id) : movable(id))) return false;
    startMove(id, undefined, undefined, resize);
    return true;
  };
  /** Keys while a move runs. Returns whether the key was one; Tab is not, so it leaves and cancels. */
  const moveKey = (e: KeyboardEvent): boolean => {
    const g = move!;
    const arrow = ARROWS[e.key];
    if (e.key === 'Escape') {
      g.at = g.from;
      finishMove();
    } else if (e.key === 'Enter' && g.pointer === undefined) finishMove();
    else if (arrow && g.pointer === undefined) {
      // Alt moves by a px, past what the node would snap to.
      const step = e.altKey ? 1 : MOVE_STEP;
      const [dx, dy] = [arrow[0] * step, arrow[1] * step];
      if (e.altKey) snap?.clear();
      g.at = g.resize ? grow(g.at, g.resize, dx, dy) : snap && !e.altKey ? snap.step(g.id, g.others, g.at, arrow[0], arrow[1], step) : { ...g.at, x: g.at.x + dx, y: g.at.y + dy };
      draw();
      drawn.get(g.id)!.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      announceMove();
    } else return false;
    return true;
  };

  /** The edit keys: `L` on a node, Delete and `K` on an edge. Returns whether the key was one. */
  const editKey = (e: KeyboardEvent, at: Element): boolean => {
    const node = idOf(at);
    if (e.key.toLowerCase() === 'p' && lanes && node !== undefined) {
      if (!editable(node)) return sayLocked(node);
      startConnect(node, undefined, true);
      return true;
    }
    if (!edges?.writable) return false;
    const k = e.key.toLowerCase();
    if (at === edgeEl && focus && 'edge' in focus) {
      const { edge, from } = focus;
      const ends = scene.edges.get(edge)!;
      // A hierarchy line is the layout's own, with no stored edge to change; a locked end refuses the write.
      if (!editableEdge(edge) && (e.key === 'Delete' || e.key === 'Backspace' || k === 'k' || e.key === 'F2')) {
        return !scene.lines.has(edge) && sayLocked(editable(ends.source) ? ends.target : ends.source);
      }
      const name = storedName(edge);
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (edit((a) => a.disconnect(edge), name, deletedText(edge, name))) focusNode(from);
      } else if (k === 'k' && kinds.length) {
        // The drawn kind is the first stored edge's, the one K changes.
        const kind = nextKind(ends.kind)!;
        const next = (): string => storedName(edge, kind);
        edit((a) => a.setKind(edge, kind), next(), () => msgs.saved(next()));
      } else if (e.key === 'F2' && options.edgeEditor) openEditor();
      else return false;
      return true;
    }
    const id = idOf(at);
    if (k !== 'l' || id === undefined) return false;
    if (!editable(id)) return sayLocked(id);
    startConnect(id, undefined);
    return true;
  };
  /**
   * Space adds the node it is on to the selection or drops it, Shift+Space takes the run from the anchor in reading
   * order, as the task grid's rows do. Space alone on a group node collapses it instead (`navigate`), so Ctrl/Cmd+Space
   * is how a group node is picked. Returns whether the key was one, and announces what the node is now.
   */
  const selectKey = (e: KeyboardEvent, at: Element): boolean => {
    if (e.key !== ' ' || e.altKey || at === edgeEl) return false;
    const id = idOf(at);
    if (id === undefined || (!(e.ctrlKey || e.metaKey) && !e.shiftKey && scene.groups.has(id))) return false;
    const ids = pick(id, e.shiftKey ? 'range' : 'toggle');
    sayIn(live, msgs.selection(ids.includes(id), ids.length));
    return true;
  };
  /** Ctrl/Cmd+Enter asks the app to open the node it is on; the graph itself does nothing with that key. */
  const openKey = (e: KeyboardEvent, at: Element): boolean => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || at === edgeEl) return false;
    const id = idOf(at);
    if (id !== undefined) opened(id, e);
    return true;
  };
  /** The node edit keys: F2 opens the node editor, N the palette, from a node or the root. Returns whether the key was one. */
  const nodeKey = (e: KeyboardEvent, at: Element): boolean => {
    const id = idOf(at);
    if (e.key === 'F2' && id !== undefined && options.nodeEditor) {
      if (!editable(id)) return sayLocked(id);
      openNodeEditor(id);
    } else if (e.key.toLowerCase() === 'n' && options.palette?.length && at !== edgeEl && editable()) openPalette(id);
    else return false;
    return true;
  };

  function setCollapsed(rows: Id | CollapsedRows, value?: boolean): void {
    const whole = typeof rows === 'object';
    const next = new Set(whole ? rows.ids : collapsed);
    if (!whole) value ? next.add(rows) : next.delete(rows);
    // By value: a wrapper hands back what `onCollapsedChange` reported.
    if (next.size === collapsed.size && [...next].every((id) => collapsed.has(id))) return;
    collapsed = next;
    build();
  }
  const collapsedRows = (): CollapsedRows => ({ ids: [...collapsed] });
  /** Collapses or expands group `id` (Space, or a press on its button), keeping focus on it, and announces it. */
  const toggleGroup = (id: Id): void => {
    setCollapsed(id, !collapsed.has(id));
    focusNode(id);
    if (!motion?.on) drawn.get(id)!.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const name = nameOf(id);
    sayIn(live, collapsed.has(id) ? msgs.collapsed(name, count.format(scene.groups.get(id)!)) : msgs.expanded(name));
    options.onCollapsedChange?.(collapsedRows());
  };
  /** The navigation keys. Returns whether the key was one. */
  const navigate = (e: KeyboardEvent, at: Element): boolean => {
    if (at === edgeEl && focus && 'edge' in focus) {
      const { edge, from, dir } = focus;
      const ends = scene.edges.get(edge);
      if (!ends) return false;
      if (e.key === 'Enter') focusNode(dir === 'out' ? ends.target : ends.source);
      else if (e.key === 'Escape') focusNode(from);
      else if (e.key === ']' || e.key === '[') {
        const d = e.key === ']' ? 'out' : 'in';
        const list = edgesOf(from, d);
        if (list.length) focusEdge(list[(list.indexOf(edge) + 1) % list.length]!, from, d);
      } else return false;
      return true;
    }
    // A collapse button that assistive technology or a script focused works as a button.
    for (const [g, t] of toggles) {
      if (t !== at || (e.key !== 'Enter' && e.key !== ' ')) continue;
      toggleGroup(g);
      return true;
    }
    const id = idOf(at);
    if (id === undefined) {
      // From the scrollport, a navigation key enters at the node focused last while it is in view, so Shift+Tab back
      // from the table goes on where it left; else at the first node in reading order of those in view.
      if (!(e.key in ARROWS) && e.key !== 'Home' && e.key !== 'End') return false;
      const shown = nodesIn(scene, view());
      const target = (last !== undefined && shown.includes(last) ? last : firstOf(shown)) ?? firstOf(scene.layout.nodes.keys());
      if (target !== undefined) focusNode(target);
      return true;
    }
    if (e.key === ' ') {
      if (!scene.groups.has(id)) return false;
      toggleGroup(id);
      return true;
    }
    const arrow = ARROWS[e.key];
    let next: Id | undefined;
    if (arrow) next = nearest(id, arrow[0], arrow[1]);
    else if (e.key === 'Home' || e.key === 'End') next = firstOf(scene.layout.nodes.keys(), e.key === 'End');
    else if (e.key === ']' || e.key === '[') {
      const d = e.key === ']' ? 'out' : 'in';
      const list = edgesOf(id, d);
      if (list.length) focusEdge(list[0]!, id, d);
      return true;
    } else return false;
    if (next !== undefined) focusNode(next);
    return true;
  };

  /** Escape clears the selection, given `boxSelection`; with none it is left to what the graph is in, such as a dialog. */
  const clearKey = (e: KeyboardEvent): boolean => {
    if (e.key !== 'Escape' || !options.boxSelection || !selected.length) return false;
    sayPicked(take([], null));
    return true;
  };

  const key = (e: KeyboardEvent): void => {
    // The deepest target, so a control inside a node template, or inside its shadow root, is left alone: a field's
    // typing and arrows, a button's Enter and Space. The graph's own toggle is a div, which no key reaches.
    const inner = e.composedPath()[0] as HTMLElement;
    const target = e.target as HTMLElement;
    if (editing?.dialog.contains(target)) return;
    if (box) {
      if (e.key === 'Escape') endBox();
      return e.preventDefault();
    }
    if (inner.isContentEditable || inner.closest(CONTROL)) return;
    // An app that took the key in a node, or on the way down, keeps it from the editing parts.
    if (!connect && !move && !e.defaultPrevented && parts.some((p) => p.key(e, target))) return e.preventDefault();
    // Ctrl/Cmd+Enter opens and Ctrl/Cmd+Space picks a group node: the modifier guard below leaves both out, and
    // neither acts while a connect or a move runs, as the other keys of a node do not.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !connect && !move) {
      if (openKey(e, target)) return;
      if (selectKey(e, target)) return void e.preventDefault();
      if (options.boxSelection && e.key.toLowerCase() === 'a' && !e.shiftKey) {
        e.preventDefault();
        return sayPicked(take([...scene.order.keys()].sort(byReading), anchor));
      }
    }
    if (e.ctrlKey || e.metaKey || (e.altKey && !(snap && move?.pointer === undefined && move && !move.resize && e.key in ARROWS))) return;
    const factor = e.key === '+' || e.key === '=' ? ZOOM_STEP : e.key === '-' ? 1 / ZOOM_STEP : 0;
    if (!factor) {
      // A pending press (`move` not steering) takes navigation keys only: a gesture or dialog a key started would run
      // alongside the drag the press can still become.
      if (connect ? connectKey(e) : steering() ? moveKey(e) : move ? navigate(e, target) : moveFrom(e, target) || nodeKey(e, target) || editKey(e, target) || selectKey(e, target) || navigate(e, target) || clearKey(e)) e.preventDefault();
      return;
    }
    e.preventDefault();
    // Zooming around the focused node's center keeps it where it is, so it stays in view and mounted.
    const node = target.closest('.fs-graph-node');
    const [sx, sy] = node && root.contains(node) ? offset(node) : [root.clientWidth / 2, root.clientHeight / 2];
    zoomTo(clamp(zoom * factor), sx, sy);
  };
  /** Tracks a node focused by pointer or script, and lets go of the focus hold when focus leaves the graph. */
  const focusin = (e: FocusEvent): void => {
    if (editing?.dialog.contains(e.target as Node)) return;
    const id = idOf(e.target as Element);
    if (id !== undefined) {
      focus = { node: id };
      last = id;
      goal = null;
      describe(id);
    }
    // In keyboard connect mode the focused node is the pending target, whether an arrow key or a press moved focus.
    if (id !== undefined && connect && connect.pointer === undefined) {
      connect.client = undefined;
      steerConnect(id);
      drawPreview();
      announceConnect();
    }
    if (e.target !== edgeEl) edgeEl.remove();
    placed();
  };
  const focusout = (e: FocusEvent): void => {
    const to = e.relatedTarget;
    // One that waits for a press goes on while focus is in the graph, as a press off the nodes takes it to the root.
    const stays = tapping() && !(to instanceof Node && !root.contains(to));
    // Keyboard connect mode moves focus from node to node; focus going anywhere else, the root included, ends it.
    if (!stays && connect && connect.pointer === undefined && !(to instanceof Element && to.closest('.fs-graph-node'))) {
      sayIn(live, cancelled());
      endConnect();
    }
    // A keyboard move keeps focus on its node; focus going anywhere else ends it.
    if (!stays && move && move.pointer === undefined && drawn.get(move.id)?.el !== to) {
      move.at = move.from;
      finishMove();
    }
    if (to instanceof Node && root.contains(to)) return;
    focus = null;
    edgeEl.remove();
  };
  /** Shows the connect handle on the node under the pointer, on its trailing side, and its text where the box cuts it. */
  const over = (e: PointerEvent): void => {
    const el = (e.target as Element).closest('.fs-graph-handle') ?? nodeAt(e.target as Element);
    if (el === handle || connect || steering() || grips?.edge(e.target as Element)) return;
    // The fixed node size cuts a long text at the end of a line: the whole of it, which the node is named by, is also
    // the tooltip. Read on hover, where it costs one layout and is what the tooltip needs, not on every draw.
    const node = el as HTMLElement | null;
    // Only where the view's own CSS cut the text: a template with elements of its own carries its app's tooltip.
    if (node && node.firstElementChild === null) {
      const id = node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight ? idOf(node) : undefined;
      if (id === undefined) node.removeAttribute('title');
      else node.title = nameOf(id);
    }
    if (grips) {
      gripOf = el ? idOf(el) : undefined;
      if (gripOf === undefined) dropGrips();
      else placeGrips();
    }
    handleOf = el ? idOf(el) : undefined;
    // A node with ports starts an edge at one of them.
    if (handleOf !== undefined && (!linkable(handleOf) || scene.ports.has(handleOf))) handleOf = undefined;
    if (handleOf === undefined) return void handle.remove();
    const b = scene.layout.nodes.get(handleOf)!;
    // At mid height on the trailing side, or as near it as that side leaves clear of the arrow heads ending there.
    // The drawn edges hold every head on a node in view; the whole graph's adjacency would cost a long task to build.
    const edge = b.x + b.width, ys: number[] = [];
    for (const id of paths.keys()) {
      const q = scene.edges.get(id)?.target === handleOf ? scene.layout.edges.get(id)?.points.at(-1) : undefined;
      if (q?.x === edge) ys.push(q.y);
    }
    const clear = (y: number) => ys.every((h) => Math.abs(h - y) >= HANDLE_CLEAR);
    const mid = b.y + b.height / 2;
    const at = [mid, ...ys.flatMap((h) => [h - HANDLE_CLEAR, h + HANDLE_CLEAR])].filter((y) => y >= b.y + 6 && y <= b.y + b.height - 6 && clear(y)).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))[0] ?? mid;
    handle.style[side] = `${edge + scene.origin.x - 6}px`;
    handle.style.top = `${at + scene.origin.y - 6}px`;
    stage.append(handle);
  };
  /**
   * A drag from the handle connects: the preview follows the pointer, the drop on another node saves. The root, not the
   * handle a rebuild removes, holds the capture, and the gesture's pointer id gates its moves, so whatever ends the
   * gesture (`endConnect`) ends the drag too.
   */
  const dragMove = (m: PointerEvent): void => {
    if (tapping()) {
      // The pointer shows what a press would do; a pan, and a finger, do not.
      if (m.buttons || m.pointerType === 'touch' || !(m.target === root || canvas.contains(m.target as Node))) return;
      const client = { x: m.clientX, y: m.clientY };
      if (!move) {
        connect!.client = client;
        return aim();
      }
      move.client = client;
      move.free = m.altKey;
      return follow();
    }
    if (released(m)) lost(m.pointerId);
    // Firefox's buttonless move as a held drag leaves the viewport has no point to follow or to scroll toward.
    if (!(m.buttons & 1)) return;
    const g = move;
    if (g && g.pointer === m.pointerId) {
      g.client = { x: m.clientX, y: m.clientY };
      g.free = m.altKey;
      if (!g.dragging) {
        // The pointer's own travel on screen: a scroll under a pending press, by wheel or by a key focusing a node, is no
        // drag, which would save a move the release did not mean.
        if (Math.hypot(g.client.x - g.press.x, g.client.y - g.press.y) < DRAG_PX) return;
        // Captured only once it drags: a capture at the press would send the press's mousedown, and focus, to the root.
        g.dragging = true;
        // A finger that moved the node moved it; the click that may follow is not a tap on it.
        tapped = undefined;
        const p = under(g.press);
        g.grip = { x: p.x - g.from.x, y: p.y - g.from.y };
        root.setPointerCapture(m.pointerId);
        handle.remove();
        if (!g.resize) g.others = along(g.id);
      }
      edgeFrame ||= doc.defaultView!.requestAnimationFrame(edgeScroll);
      return follow();
    }
    if (connect?.pointer !== m.pointerId) return;
    connect.client = { x: m.clientX, y: m.clientY };
    edgeFrame ||= doc.defaultView!.requestAnimationFrame(edgeScroll);
    aim();
  };
  let edgeFrame = 0;
  /**
   * Each frame a pointer move or connect drag is held within `EDGE` of the scrollport's edge, or past it, the view
   * scrolls toward that edge, faster nearer it, with kanban's speed rule. The scroll event then redraws the drag.
   * Relative steps only, so `rtl`'s `scrollLeft` sign needs no care. The loop asks for the next frame only while it
   * scrolled; a pointer move arms it again, so a drag held still away from the edges costs no frames.
   */
  const edgeScroll = (): void => {
    const at = move?.dragging ? move.client : (connect ?? box)?.client;
    if (!at) return void (edgeFrame = 0);
    const b = root.getBoundingClientRect();
    const speed = (d: number): number => (d < EDGE ? Math.ceil((EDGE - Math.max(0, d)) / 3) : 0);
    const dx = speed(b.right - at.x) - speed(at.x - b.left);
    const dy = speed(b.bottom - at.y) - speed(at.y - b.top);
    if (dx || dy) root.scrollBy(dx, dy);
    edgeFrame = dx || dy ? doc.defaultView!.requestAnimationFrame(edgeScroll) : 0;
  };
  /** Steers a connect drag to the node under its pointer and draws the preview there. */
  const aim = (): void => {
    const { x, y } = connect!.client!;
    const hit = rootOf(root).elementFromPoint(x, y), node = hit && nodeAt(hit);
    steerConnect(node && root.contains(node) ? idOf(node) : undefined, hit ? doors?.at(hit)?.port : undefined);
    drawPreview();
  };
  /** Draws a dragging node under its pointer. */
  const follow = (): void => {
    const g = move!;
    const p = under(g.client);
    const [x, y] = [p.x - g.grip.x, p.y - g.grip.y];
    if (g.free) snap?.clear();
    const at = { ...g.from, x, y };
    g.at = g.resize ? grow(g.from, g.resize, x - g.from.x, y - g.from.y) : snap && !g.free ? snap.drag(g.id, g.others, at) : at;
    draw();
  };
  /** A scroll or a zoom moves the canvas under a drag's pointer: a dragging node and a connect preview stay under it. */
  const scrolled = (): void => {
    if (move?.dragging) follow();
    else draw();
    if (connect?.client) aim();
    if (box) drawBox();
  };
  const boxRect = ({ from, client }: Box): Rect => {
    const to = under(client);
    return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) };
  };
  const drawBox = (): void => {
    const b = boxRect(box!);
    Object.assign(boxEl.style, { [side]: `${(b.x + scene.origin.x) * zoom}px`, top: `${(b.y + scene.origin.y) * zoom}px`, width: `${b.width * zoom}px`, height: `${b.height * zoom}px` });
    if (!boxEl.parentNode) canvas.append(boxEl);
  };
  const endBox = (): void => {
    box = null;
    boxEl.remove();
  };
  /** Selects the nodes the box `b` meets; a container, which lies under what it holds, only when all of it is inside. */
  const pickBox = (b: Box): void => {
    const r = boxRect(b);
    const inside = (n: NodeBox): boolean => n.x >= r.x && n.y >= r.y && n.x + n.width <= r.x + r.width && n.y + n.height <= r.y + r.height;
    const ids = nodesIn(scene, r).filter((id) => !scene.containers.has(id) || inside(scene.layout.nodes.get(id)!)).sort(byReading);
    sayPicked(take(b.add ? [...new Set([...selected, ...ids])] : ids, ids.at(-1) ?? anchor));
  };
  /** A scroll of the page or of a box around the root moves the canvas under a drag's pointer as the root's own does. */
  const pageScrolled = (e: Event): void => {
    if ((move?.dragging || connect?.client || box) && e.target !== root && (e.target as Node).contains(root)) scrolled();
  };
  /**
   * Whether a move comes with the primary button up, so the page never received its release, such as one in another
   * window. Only a move inside the viewport tells: Firefox sends one with no button outside it as a held drag leaves.
   */
  const released = (m: PointerEvent): boolean => {
    const v = doc.defaultView!;
    return (m.buttons & 1) === 0 && m.clientX >= 0 && m.clientY >= 0 && m.clientX < v.innerWidth && m.clientY < v.innerHeight;
  };
  /**
   * Ends a pointer gesture whose release the page never received, as a cancel does: where the release happened is not
   * known. A pending press ends silently.
   */
  const lost = (pointer: number): void => {
    if (move?.pointer === pointer) {
      move.at = move.from;
      finishMove();
    }
    if (connect?.pointer === pointer) {
      connect.to = undefined;
      finishConnect();
    }
  };
  /**
   * A second press of a gesture's pointer means the page never received its release (an OS dialog or a debugger took
   * the input): the gesture ends, before `press` or the press's target outside the root sees it.
   */
  const repress = (e: PointerEvent): void => {
    lost(e.pointerId);
    unpan?.(e);
  };
  /**
   * A pending press holds no capture, so the root sees its pointer only while it is over the root. Leaving with the
   * button held, the root takes the capture, as a drag would, and the release lands in `dragUp` wherever it happens;
   * leaving with it up, the press is over. Either way no press outlives the root's sight of its pointer.
   */
  const leave = (e: PointerEvent): void => {
    if (move?.pointer !== e.pointerId || move.dragging) return;
    if (e.buttons & 1) root.setPointerCapture(e.pointerId);
    else endMove();
  };
  const dragUp = (u: PointerEvent): void => {
    // With the toolbar, a handle that was pressed and not dragged waits for the press that says where.
    if (options.nodeToolbar && u.type === 'pointerup' && Math.hypot(u.clientX - down.x, u.clientY - down.y) < DRAG_PX) {
      const g = connect?.pointer === u.pointerId ? connect : null;
      const m = move?.pointer === u.pointerId && move.resize && !move.dragging ? move : null;
      if (g || m) {
        release(u.pointerId);
        fresh = true;
      }
      if (g) {
        connect = { ...g, to: undefined, client: undefined, pointer: undefined, tap: true };
        focusNode(g.from);
        return announceConnect();
      }
      if (m) {
        move = { ...m, pointer: undefined, tap: true, grip: gripFor(m.from, m.resize) };
        focusNode(m.id);
        return announceMove();
      }
    }
    if (move?.pointer === u.pointerId) {
      if (u.type === 'pointercancel') move.at = move.from;
      return finishMove();
    }
    if (connect?.pointer !== u.pointerId) return;
    if (u.type === 'pointercancel') connect.to = undefined;
    else return drop(rootOf(root).elementFromPoint(u.clientX, u.clientY));
    finishConnect();
  };
  /** Ends a connect that the pointer let go on `at`. */
  const drop = (at: Element | null): void => {
    const { parent, to, from, pointer } = connect!;
    // A parent drag dropped on the canvas off the nodes removes the parent, as Delete does in the keyboard gesture.
    if (!parent || to !== undefined || !at || !canvas.contains(at) || nodeAt(at) || at.closest('.fs-graph-handle,.fs-graph-toggle')) return finishConnect();
    endConnect();
    if (pointer === undefined) focusNode(from);
    regroup(from, undefined);
  };
  /** Where the last press was, client px. */
  let down: Point = { x: 0, y: 0 };
  /** The click that is coming belongs to the press that started the gesture. */
  let fresh = false;
  /** The press that ends a gesture which waits for one. A drag pans on the way to a target out of view. */
  const tap = (e: MouseEvent): void => {
    const target = e.target as Element;
    const own = fresh;
    fresh = false;
    if (own || !tapping() || !(target === root || canvas.contains(target))) return;
    // Not the click of a control in the node as well.
    e.preventDefault();
    e.stopPropagation();
    const client = { x: e.clientX, y: e.clientY };
    // Assistive technology and scripts click without a place: enough to choose a node, not where one goes.
    if (e.detail ? Math.hypot(client.x - down.x, client.y - down.y) >= DRAG_PX : move) return;
    // A press off the nodes gave the root the pointer, and the click with it.
    const at = target === root ? rootOf(root).elementFromPoint(client.x, client.y) : target;
    if (!at || !(at === root || canvas.contains(at)) || at.closest('.fs-graph-toggle')) return;
    if (move) {
      const { id } = move;
      move.client = client;
      move.free = e.altKey;
      follow();
      finishMove();
      return focusNode(id);
    }
    const node = nodeAt(at);
    connect!.client = e.detail ? client : undefined;
    steerConnect(node ? idOf(node) : undefined, doors?.at(at)?.port);
    drop(at);
  };
  /** A pointer move or connect selects no node text, whose native autoscroll would add to `edgeScroll`'s. */
  const noSelect = (e: Event): void => {
    if (move?.pointer !== undefined || connect?.pointer !== undefined || box) e.preventDefault();
  };
  /** ctrl+wheel, and a trackpad pinch, which the browser reports as one, zoom around the pointer. */
  const wheel = (e: WheelEvent): void => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const o = root.getBoundingClientRect();
    // Firefox reports lines (deltaMode 1) and pages (2): a line is 16 px, as in chart, and a page the scrollport's height.
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientHeight : 1);
    zoomTo(clamp(zoom * 2 ** (-dy / 100)), e.clientX - o.left - root.clientLeft, e.clientY - o.top - root.clientTop);
  };
  /**
   * Whether each of the last two presses was on a collapse button. A double click there does nothing past the toggles:
   * the relayout after the first press can move the button from under the second.
   */
  let onToggle = [false, false];
  /** Ends the running pan off the nodes, given its pointer; `repress` ends one whose release the page never received. */
  let unpan: ((e: PointerEvent) => void) | undefined;
  /** Runs out when a finger has been held off the nodes long enough to draw a box. */
  let holding: ReturnType<typeof setTimeout> | undefined;
  /** A primary-button drag off the nodes pans, or with Shift and `boxSelection` draws a box; one from the handle connects; one on a node moves it, given a position field. */
  const press = (e: PointerEvent): void => {
    down = { x: e.clientX, y: e.clientY };
    fresh = false;
    onToggle = [onToggle[1]!, (e.target as Element).matches('.fs-graph-toggle')];
    if (move && !steering()) move = null;
    tapped = undefined;
    // A second finger is a pinch or a scroll, not a hold.
    clearTimeout(holding);
    if (box) return;
    if (e.button !== 0 || !canvas.contains(e.target as Node)) return;
    if (!connect && !move && parts.some((p) => p.press?.(e))) return;
    // A press on the focused edge opens its editor, which is how a pointer or touch user deletes it or changes its kind.
    const waits = tapping();
    if (!waits && e.target === edgeEl && options.edgeEditor && edges?.writable) {
      e.preventDefault();
      return openEditor();
    }
    for (const [id, t] of toggles) {
      if (t !== e.target) continue;
      e.preventDefault();
      return toggleGroup(id);
    }
    if (!waits && e.target === handle) {
      if (!connect) {
        // Shift, or a graph whose edges are read-only, makes the drag choose a parent, as P does.
        startConnect(handleOf!, e.pointerId, lanes !== undefined && (e.shiftKey || !edges?.writable));
        root.setPointerCapture(e.pointerId);
      }
      return;
    }
    const door = doors?.at(e.target as Element);
    if (door && !connect && !waits) {
      // As the handle does, which a node with ports does not draw.
      startConnect(door.id, e.pointerId, lanes !== undefined && (e.shiftKey || !edges?.writable), door.port);
      root.setPointerCapture(e.pointerId);
      return;
    }
    // A press on an edge's path focuses that edge, as reached from its source; the press would focus the root after it.
    if (!waits) for (const [id, p] of paths) {
      if (p !== e.target) continue;
      e.preventDefault();
      return focusEdge(id, scene.edges.get(id)!.source, 'out');
    }
    const node = nodeAt(e.target as Element);
    const id = node ? idOf(node) : undefined;
    const edge = grips?.edge(e.target as Element);
    if (edge && !waits) drawn.get(id!)!.el.focus({ preventScroll: true });
    // A container covers what it holds, a lane the whole layout, so a press on its empty area pans as off the nodes.
    if (node && !(id !== undefined && scene.containers.has(id))) {
      const inner = e.composedPath()[0] as HTMLElement;
      // A press on a control the app drew in the template is the control's own: it picks the node, as a press
      // anywhere on it does, but no drag from it moves the node, so the control's own drag works.
      const control = inner.isContentEditable || inner.closest(CONTROL) !== null;
      if (id !== undefined && !connect && !move) {
        if (edge) {
          // A press that drags nowhere picks the node, as on the rest of it.
          tapped = id;
          return startMove(id, e.pointerId, { x: e.clientX, y: e.clientY }, edge);
        }
        // Shift takes the run from the anchor and Ctrl/Cmd adds or drops it, as the task grid does; the press can
        // still become a drag. A finger settles the pick on the tap's click, as the Gantt's bars do, so a swipe that
        // starts on a node pans and leaves the selection where it was: a swipe sends no click, a tap does.
        // So does a press on one of several selected nodes, which can become a drag of them all.
        const toggle = e.ctrlKey || e.metaKey || adding;
        const plain = !e.shiftKey && !toggle;
        if (e.pointerType === 'touch' || (plain && chosen.has(id) && selected.length > 1 && movable(id))) tapped = id;
        else pick(id, e.shiftKey ? 'range' : toggle ? 'toggle' : 'replace');
        if (!control && movable(id)) startMove(id, e.pointerId, { x: e.clientX, y: e.clientY });
      }
      return;
    }
    let { clientX: x, clientY: y } = e;
    /** How far the pointer went from the press, screen px. */
    let travel = 0;
    /** This press drew a box, so what is left of it after Escape is no pan. */
    let boxed = false;
    const startBox = (add: boolean): void => {
      boxed = true;
      box = { from: under({ x: e.clientX, y: e.clientY }), client: { x, y }, add };
    };
    const touch = e.pointerType === 'touch';
    const boxes = options.boxSelection && !waits;
    if (boxes && touch) {
      holding = setTimeout(() => {
        if (travel > LONG_PRESS_TOLERANCE_PX || unpan !== up) return;
        startBox(true);
        drawBox();
      }, LONG_PRESS_MS);
      holdPan(root, e.pointerId, () => boxed, e.target);
    } else if (boxes && e.shiftKey) startBox(e.ctrlKey || e.metaKey);
    const pan = (m: PointerEvent): void => {
      if (m.pointerId !== e.pointerId) return;
      if (released(m)) return up(m);
      travel = Math.max(travel, Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY));
      if (box) {
        box.client = { x: m.clientX, y: m.clientY };
        edgeFrame ||= doc.defaultView!.requestAnimationFrame(edgeScroll);
        if (travel >= DRAG_PX) drawBox();
      }
      if (boxed) return;
      root.scrollBy(x - m.clientX, y - m.clientY);
      x = m.clientX;
      y = m.clientY;
    };
    const up = (u: PointerEvent): void => {
      if (u.pointerId !== e.pointerId) return;
      unpan = undefined;
      clearTimeout(holding);
      release(e.pointerId);
      const drew = box;
      endBox();
      if (u.type === 'pointerup' && boxes) {
        if (drew && travel >= DRAG_PX) pickBox(drew);
        else if (!boxed && travel < DRAG_PX && selected.length) sayPicked(take([], null));
      }
      root.removeEventListener('pointermove', pan);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', up);
    };
    unpan = up;
    root.setPointerCapture(e.pointerId);
    root.addEventListener('pointermove', pan);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
  };

  /** A double click on a node opens its editor; one off the nodes and edges opens the palette, adding at the pointer. */
  const dblclick = (e: MouseEvent): void => {
    // A press off the nodes pans with the root holding the pointer capture, which retargets the click to the root.
    const target = rootOf(root).elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element);
    const inner = e.composedPath()[0] as HTMLElement;
    // A double click on a control in a node template is the control's own, as its keys are.
    if (editing || connect || steering() || onToggle.includes(true) || !canvas.contains(target) || inner.isContentEditable || inner.closest(CONTROL)) return;
    const node = nodeAt(target);
    if (node) {
      const id = idOf(node);
      if (id === undefined) return;
      // The app's handler goes first, so `preventDefault()` in it keeps the node editor closed.
      if (!opened(id, e) && options.nodeEditor && editable(id)) openNodeEditor(id);
      return;
    }
    if (target === edgeEl || target === handle || target.closest('.fs-graph-edges') || !options.palette?.length || !editable()) return;
    openPalette(undefined, under({ x: e.clientX, y: e.clientY }));
  };

  const fitView = (ids?: readonly Id[], quiet = false): void => {
    const boxes = ids?.flatMap((id) => scene.layout.nodes.get(id) ?? []);
    if (boxes && !boxes.length) return;
    // The gap an added node keeps from another is also what chosen nodes keep from the scrollport's edges.
    const pad = boxes ? 2 * ADD_GAP : 0;
    const from = (k: 'x' | 'y'): number => (boxes ? boxes.reduce((n, b) => Math.min(n, b[k]), Infinity) : -scene.origin[k]);
    const [left, top] = [from('x'), from('y')];
    const width = boxes ? boxes.reduce((n, b) => Math.max(n, b.x + b.width), -Infinity) - left : scene.layout.width;
    const height = boxes ? boxes.reduce((n, b) => Math.max(n, b.y + b.height), -Infinity) - top : scene.layout.height;
    // A hidden or detached root has no size to fit into, nor computed styles to read.
    if (!root.clientWidth || !root.clientHeight) return;
    // The room is the scrollport less the root's padding and the canvas margins a host may set, which the scroll range
    // also holds, and one px, so rounding the canvas size cannot add a scroll bar.
    const [r, c] = [doc.defaultView!.getComputedStyle(root), doc.defaultView!.getComputedStyle(canvas)];
    const sum = (...v: string[]): number => v.reduce((n, x) => n + parseFloat(x), 0);
    const w = root.clientWidth - 1 - sum(r.paddingLeft, r.paddingRight, c.marginLeft, c.marginRight);
    const h = root.clientHeight - 1 - sum(r.paddingTop, r.paddingBottom, c.marginTop, c.marginBottom);
    if (w <= pad || h <= pad) return;
    wanted = null;
    const z = Math.max(FIT_ZOOM, Math.min(1, (w - pad) / width, (h - pad) / height));
    if (boxes) moveView(z, left + (width - root.clientWidth / z) / 2, top + (height - (root.clientHeight - room) / z) / 2);
    else moveView(z, left, top);
    tellView();
    if (!quiet) sayIn(live, msgs.zoom(percent.format(zoom)));
  };
  /** What the view shows now: the zoom and the scroll, which is what a fit sets and what a user changes. */
  const shown = (): string => `${zoom} ${root.scrollLeft} ${root.scrollTop}`;
  /** What the last fit of the `fit` option left, so a zoom or a pan since then is the user's own. */
  let fitted: string | null = null;
  /**
   * `fit: true` fits the graph on the first draw and on each resize of the scrollport, until the user zooms or pans:
   * the view is then not the one the last fit left, and from there a resize keeps what the user is looking at.
   */
  const autoFit = (): void => {
    // An empty graph has nothing to fit: records that load later get the first fit.
    if (!options.fit || !scene.layout.nodes.size || (fitted !== null && fitted !== shown())) return;
    fitView();
    fitted = shown();
  };
  /** The node store and an edge store can both change in one task; the graph rebuilds once after them. */
  let queued = false;
  /** Store and edge store changes so far, counted as they commit: whether an edit wrote anything. */
  let writes = 0;
  const changed = (): void => {
    writes++;
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      if (!queued) return;
      queued = false;
      build();
      if (fitted === null) autoFit();
    });
  };
  /** Rebuilds now what a write queued, so focus can go to what it made or left. */
  const flush = (): void => {
    queued = false;
    build();
  };
  let past: ReturnType<GraphHistory<R>> | undefined;
  let removal: ReturnType<GraphRemoval<R>> | undefined;
  let snap: ReturnType<GraphSnap<R>> | undefined;
  let clip: ReturnType<GraphClipboard<R>> | undefined;
  const core: GraphPartContext<R> = {
    root,
    options,
    messages: msgs,
    scene: () => scene,
    idOf,
    nameOf,
    namesOf: (ids) => (ids.length === 1 ? nameOf(ids[0]!) : msgs.nodes(count.format(ids.length))),
    selected: () => selected,
    select: (ids) => take(ids, ids.at(-1) ?? null),
    editable,
    sayLocked,
    say: (text) => sayIn(live, text),
    write: (run, name, ok) => edit(() => (run(), null), name, () => ok),
    busy: () => Boolean(connect || move || box || editing),
    settle(id) {
      flush();
      backTo(id!)();
    },
    focused: () => focus,
    edgeName: storedName,
    moveEnd(g, pointer) {
      if (g.to !== undefined) focusNode(g.to);
      else root.setPointerCapture(pointer!);
      connect = { ...g, kind: 0, pointer, chosen: true };
      beginConnect();
    },
    focusEdge,
    focusNode: (id) => backTo(id)(),
    movable,
    view,
    zoom: () => zoom,
    at: under,
    nodeSize: () => nodeSize,
    label(id) {
      const t = labels.get(id);
      return t && { x: Number(t.getAttribute('x')) - scene.origin.x, y: Number(t.getAttribute('y')) - scene.origin.y, half: t.getComputedTextLength() / 2 };
    },
    stage,
    side,
    choose(title, choices, back, more) {
      const picks: HTMLElement[] = more ? [more] : [];
      const { dialog, body } = openDialog(title, (button) => {
        picks.push(...choices.map(([text, run]) => button(text, 'button', () => {
          closeEditor();
          run();
        })));
        return [button(msgs.cancel, 'button', () => closeEditor())];
      });
      body.append(...picks);
      // A long list scrolls in a low window, with room for the focus ring.
      Object.assign(body.style, { maxHeight: 'max(88px,calc(100vh - 220px))', overflow: 'auto', padding: '4px', margin: '-4px' });
      showDialog(dialog, title, () => true, typeof back === 'function' ? back : back === undefined ? () => root.focus() : backTo(back));
    },
    step: (write) => (past ? past.step(write) : write()),
    get remove() {
      return removal?.remove;
    },
    get removal() {
      return removal;
    },
    get clipboard() {
      return clip;
    },
    get snap() {
      return snap;
    },
    canStart(kind, id) {
      if (kind === 'move') return movable(id);
      if (kind === 'parent') return lanes !== undefined && editable(id);
      const g: Connect = { from: id, to: undefined, kind: 0, pointer: undefined };
      return Boolean(edges?.writable) && editable(id) && (!options.canConnect || [...scene.order.keys()].some((to) => to !== id && joins(g, to)));
    },
    start(kind, id) {
      focusNode(id);
      if (kind !== 'move') return startConnect(id, undefined, kind === 'parent', undefined, true);
      const from = scene.layout.nodes.get(id)!;
      move = { id, resize: undefined, from, at: from, pointer: undefined, tap: true, press: down, grip: gripFor(from, undefined), client: down, dragging: false, others: along(id) };
      draw();
      announceMove();
    },
    gesture: () => (connect ? { id: connect.from, kind: connect.moved ? 'end' : connect.parent ? 'parent' : 'connect', tap: connect.tap === true } : move ? { id: move.id, kind: move.resize ? 'resize' : 'move', tap: move.tap === true } : null),
    cancel,
    adding: (on = adding) => (adding = on),
  };
  const parts: readonly GraphPart[] = [(past = options.history?.(core)), (removal = options.removal?.(core)), (clip = options.clipboard?.(core)), options.reconnect?.(core), (snap = options.snap?.(core)), options.insert?.(core), options.nodeToolbar?.(core)].filter((p) => p !== undefined);
  help.textContent = [msgs.help, ...(options.ports ? [msgs.portHelp] : []), ...parts.map((p) => p.help)].filter(Boolean).join(' ');
  const stops = [store.subscribe(changed), ...(fields.edges ? [fields.edges.subscribe(changed)] : [])];
  // A density change lays out again: the default node height follows it, and so may the gaps a `layout` passes.
  let density = readDensity(container);
  stops.push(
    onThemeChange(container, () => {
      const next = readDensity(container);
      if (next === density) return;
      density = next;
      nodeSize = base();
      build();
    }),
  );
  const listeners: [string, EventListener, AddEventListenerOptions?][] = [
    ['scroll', () => (scrolled(), tellView()), { passive: true }],
    ['keydown', key as EventListener],
    ['wheel', wheel as EventListener, { passive: false }],
    ['pointerdown', press as EventListener],
    ['click', (() => {
      const id = tapped;
      tapped = undefined;
      if (id !== undefined && store.get(id) !== undefined) pick(id, adding ? 'toggle' : 'replace');
    }) as EventListener],
    ['click', tap as EventListener, { capture: true }],
    ['dblclick', dblclick as EventListener],
    // A finger held to draw a box is not asking for the browser's menu.
    ['contextmenu', (e) => void (box && e.preventDefault())],
    ['focusin', focusin as EventListener],
    ['focusout', focusout as EventListener],
    ['pointerover', over as EventListener],
    ['pointermove', dragMove as EventListener],
    ['pointerleave', leave as EventListener],
    ['selectstart', noSelect],
    // In the capture phase, so a node template that stops a release's propagation cannot hide it.
    ['pointerup', dragUp as EventListener, { capture: true }],
    ['pointercancel', dragUp as EventListener, { capture: true }],
  ];
  for (const [type, fn, opts] of listeners) root.addEventListener(type, fn, opts);
  const offMenu = options.onMenu && watchMenu<R>(root, (target) => {
    const node = nodeAt(target);
    const id = node ? idOf(node) : undefined;
    const record = id === undefined ? undefined : store.get(id);
    return id === undefined || record === undefined ? null : { id, record, part: 'node' };
  }, options.onMenu);
  doc.addEventListener('pointerdown', repress, true);
  doc.addEventListener('scroll', pageScrolled, { capture: true, passive: true });
  const resize = new ResizeObserver(() => {
    room = map?.show(view()) ?? 0;
    settleView();
    autoFit();
    draw();
  });
  details.addEventListener('toggle', fillTable);
  build();
  if (options.view) applyView(options.view);
  autoFit();
  told = viewNow();
  resize.observe(root);

  const needSnap = (name: string): ReturnType<GraphSnap<R>> => {
    if (!snap) throw new Error(`${name} needs the graph option snap: graphSnap()`);
    return snap;
  };
  const graph: Graph<R> = {
    fit(ids) {
      let again = false;
      head(() => {
        fitView(ids, again);
        again = true;
      });
    },
    getView: () => wanted ?? viewNow(),
    setView: applyView,
    setFilter(next) {
      if (next === filter) return;
      filter = next;
      build();
    },
    scrollToNode: reveal,
    focusNode(id) {
      if (!reveal(id)) return false;
      focusNode(id);
      return true;
    },
    getSelection: () => [...selected],
    setSelection(ids) {
      const next = heldIds(ids);
      if (sameSelection(next)) return;
      show(next, next.at(-1) ?? null);
    },
    align: (ids, to) => needSnap('align').align(ids, to),
    distribute: (ids, axis) => needSnap('distribute').distribute(ids, axis),
    setCollapsed,
    isCollapsed: (id) => collapsed.has(id),
    getCollapsed: collapsedRows,
    collapseAll: () => setCollapsed({ ids: [...new Set(readGraph(shownRecords, fields).parent.values())] }),
    expandAll: () => setCollapsed({ ids: [] }),
    destroy() {
      editing?.destroy?.();
      editing = null;
      queued = false;
      clearTimeout(holding);
      doc.defaultView!.cancelAnimationFrame(edgeFrame);
      doc.defaultView!.cancelAnimationFrame(lateFrame);
      sizing?.disconnect();
      motion?.destroy();
      later?.destroy();
      for (const stop of stops) stop();
      for (const p of parts) p.destroy?.();
      resize.disconnect();
      for (const [type, fn, opts] of listeners) root.removeEventListener(type, fn, opts);
      offMenu?.();
      doc.removeEventListener('pointerdown', repress, true);
      doc.removeEventListener('scroll', pageScrolled, { capture: true });
      for (const d of drawn.values()) d.view.destroy();
      drawn.clear();
      details.removeEventListener('toggle', fillTable);
      map?.destroy();
      area.remove();
      details.remove();
    },
  };
  STATE.set(graph as Graph<unknown>, () => (measureAll(), [scene, collapsed, rtl, msgs, { ...options, undrawn } as GraphOptions<unknown>, nameOf, linksOf, endOf, before, root]));
  return graph;
}
