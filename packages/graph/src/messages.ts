import type { GraphRefusal } from './contract.ts';
import type { DurationUnits } from '@flowact/time-editor';
import type { PertText } from './pert.ts';

/**
 * Replaceable texts of the graph view. The defaults are English; a translation is a table
 * passed as `messages`. Numbers come formatted in the view's `locale`.
 */
export interface GraphMessages {
  /** What the graph is called after its name, in place of a role. */
  readonly graph: string;
  /** The keyboard help, the graph's description. */
  readonly help: string;
  /** What a zoom change announces: the zoom as a percent, such as `125%`. */
  zoom(percent: string): string;
  /**
   * A focused edge's name. `source` and `target` are its end nodes' names, the text of their elements; `kind` is the
   * edge's `kind` as stored, which a table can turn into words, or undefined. `marks` are its mark names
   * (`GraphOptions.marks`), such as PERT's `critical`; the default appends them as they are, like `kind`. Connect mode
   * announces the edge it would make with this text too.
   */
  edge(source: string, target: string, kind: string | undefined, marks?: readonly string[]): string;
  /** What the help says after `help` in a graph whose nodes have ports (`GraphOptions.ports`). */
  readonly portHelp: string;
  /** An end of an edge at a port: the name of its node and the port's label. Used in the `source` and `target` of `edge`, and in `end`. */
  port(node: string, port: string): string;
  /** What `L` announces: connect mode starts at the node named `source`. */
  connectFrom(source: string): string;
  /**
   * What a connect gesture that saves nothing announces: Escape, a drag dropped off the nodes, keyboard focus leaving the
   * nodes, or a store change removing an end.
   */
  readonly connectCancelled: string;
  /** A connect, a kind change or a parent change was saved: the `edge` text of the edge as saved, or the `inGroup` text. */
  saved(edge: string): string;
  /** An edge was deleted. `edge` is its `edge` text. */
  deleted(edge: string): string;
  /**
   * The stored edge `edge` of a drawn edge that stands for more than one was deleted; `more` stored edges are still drawn
   * as the edge `drawn` (parallel edges a collapsed group merged).
   */
  deletedMerged(edge: string, more: string, drawn: string): string;
  /**
   * An edit wrote nothing. `refusal` is the edge accessor's reason, or undefined when the store refused the write (a
   * `beforeCommit` hook threw). `edge` is the `edge` text of the edge the edit would have made or changed, or for a node
   * move the node's name.
   */
  refused(refusal: GraphRefusal | undefined, edge: string): string;
  /** The edge editor dialog's buttons (`GraphOptions.edgeEditor`). */
  readonly save: string;
  readonly remove: string;
  readonly cancel: string;
  /** What a node move announces as it starts and at each arrow key: the node's name and its position, `x` and `y`. */
  moving(node: string, x: string, y: string): string;
  /** A node move was saved at `x`, `y`. */
  moved(node: string, x: string, y: string): string;
  /** Several nodes a move takes together, in the `node` slot of `moving`, `moved` and `refused`. `count` is formatted. */
  nodes(count: string): string;
  /** What a node move that saves nothing announces: Escape, keyboard focus leaving the node, or a store change removing it. */
  readonly moveCancelled: string;
  /** Space collapsed the group node named `group`, hiding `hidden` nodes inside it. */
  collapsed(group: string, hidden: string): string;
  /** Space expanded the group node named `group`. */
  expanded(group: string): string;
  /** What `P` announces: choosing a new parent for the node named `node`. */
  grouping(node: string): string;
  /**
   * The node named `node` inside the node named `group`, or in none for undefined: the pending parent while choosing,
   * and the text `saved` and `refused` get for a parent change.
   */
  inGroup(node: string, group: string | undefined): string;
  /** What a parent change that saves nothing announces: Escape, or keyboard focus leaving the nodes. */
  readonly groupCancelled: string;
  /**
   * A parent change wrote nothing because the parent field's `write` handed the record back unchanged, as in a PERT
   * network, where the parent field is read. `group` is the `inGroup` text of the change.
   */
  parentReadOnly(group: string): string;
  /** What a resize announces as it starts and at each arrow key: the node's name and its size, `width` and `height`. */
  resizing(node: string, width: string, height: string): string;
  /** A resize was saved at `width`, `height`. */
  resized(node: string, width: string, height: string): string;
  /** What a resize that saves nothing announces, as `moveCancelled` is for a move. */
  readonly resizeCancelled: string;
  /** A node editor save was written (`GraphOptions.nodeEditor`). `node` is the node's name before the edit. */
  edited(node: string): string;
  /** The title of the dialog listing `GraphOptions.palette`. */
  readonly add: string;
  /** A node was added from the palette entry named `label`; one a collapsed group hides gets the `inGroup` text instead. */
  added(label: string): string;
  /** The label of the disclosure that shows the table alternative under the graph. */
  readonly table: string;
  /** The table's node column head. */
  readonly node: string;
  /** The table's values column head, there when `GraphOptions.nodeText` gives some node values. */
  readonly values: string;
  /** The table's incoming edges column head. */
  readonly incoming: string;
  /** The table's outgoing edges column head. */
  readonly outgoing: string;
  /** One edge in a node's edge lists, the table's and its description's, named by its other end. */
  end(end: EdgeEnd): string;
  /** A focused node's description: its incoming and outgoing edges, each an `end` text. Empty when it has none. */
  links(incoming: readonly string[], outgoing: readonly string[]): string;
  /** Read when a gesture on a node `readOnly` locks is refused: the node's name. */
  readOnly(node: string): string;
  /** The description of a selected node, which a screen reader reads after its name. */
  readonly selected: string;
  /**
   * What a pick by key announces: whether the node it was on is now selected, and how many nodes are. A pick of many
   * nodes at once (a drawn box, Ctrl/Cmd+A) or of none (Escape) gives whether any is.
   */
  selection(selected: boolean, count: number): string;
}

/** An edge as a node's edge lists name it: by its other end. */
export interface EdgeEnd {
  /** The other end's name. */
  readonly name: string;
  /** The label of the port the edge has on the node the list is of, when it has one. */
  readonly port?: string;
  /** The edge's `kind` as stored. */
  readonly kind: string | undefined;
  /** The edge's mark names (`GraphOptions.marks`). */
  readonly marks: readonly string[];
  /** The other end's values when the view does not draw it (`GraphOptions.undrawn`), such as PERT's `not scheduled`. */
  readonly values?: string;
}

const REASONS: Record<GraphRefusal['kind'], string> = {
  self: 'an edge cannot join a node to itself',
  duplicate: 'that edge already exists',
  cycle: 'it would close a cycle',
  'read-only': 'the edges are read-only',
};

export const DEFAULT_MESSAGES: GraphMessages = {
  graph: 'graph',
  help: 'Arrow keys move to the nearest node in that direction, Home and End to the first and last node. ] and [ go to the outgoing and incoming edges; on an edge, Enter goes to its other end and Escape back. Plus and minus zoom. L on a node starts a connection: arrow keys choose the target, K the kind, Enter connects, Escape cancels. On an edge, K changes its kind, Delete removes it, and F2 opens its editor where there is one. Enter on a movable node starts a move: arrow keys move it, Enter saves, Escape cancels. R on a resizable node starts a resize the same way. F2 on a node opens its editor where there is one, and N adds a node where nodes can be added. Space adds a node to the selection or drops it, Shift Space the run from the last one; on a group node Space collapses or expands it and Control Space selects it. Where a box can select nodes, Control A selects every node and Escape clears the selection. A move of a selected node moves every selected node. Control Enter on a node asks the app to open it. P on a node chooses its parent: arrow keys choose, Enter saves, Delete removes the parent, Escape cancels.',
  zoom: (percent) => `Zoom ${percent}`,
  edge: (source, target, kind, marks = []) => `${source} to ${target}${kind === undefined ? '' : `, ${kind}`}${marks.map((m) => `, ${m}`).join('')}`,
  portHelp: 'While a connection is being made, O chooses the port of the node it has reached, or of the one it starts from.',
  port: (node, port) => `${node}, ${port}`,
  connectFrom: (source) => `Connecting from ${source}`,
  connectCancelled: 'Connection cancelled',
  saved: (edge) => `Saved ${edge}`,
  deleted: (edge) => `Deleted ${edge}`,
  deletedMerged: (edge, more, drawn) => `Deleted ${edge}, ${more} more still drawn as ${drawn}`,
  refused: (refusal, edge) => `Not saved, ${refusal ? REASONS[refusal.kind] : 'the change was refused'}: ${edge}`,
  table: 'Data table',
  node: 'Node',
  values: 'Values',
  incoming: 'Incoming edges',
  outgoing: 'Outgoing edges',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks, e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) =>
    [incoming.length ? `Edges from ${incoming.join(', ')}.` : '', outgoing.length ? `Edges to ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
  readOnly: (node) => `${node} is read only`,
  selected: 'selected',
  selection: (selected, count) => `${selected ? 'Selected' : 'Not selected'}, ${count} in selection.`,
  save: 'Save',
  remove: 'Delete',
  cancel: 'Cancel',
  moving: (node, x, y) => `Moving ${node}, ${x}, ${y}`,
  moved: (node, x, y) => `Moved ${node} to ${x}, ${y}`,
  nodes: (count) => `${count} nodes`,
  moveCancelled: 'Move cancelled',
  collapsed: (group, hidden) => `Collapsed ${group}, ${hidden} nodes inside`,
  expanded: (group) => `Expanded ${group}`,
  grouping: (node) => `Choosing a parent for ${node}`,
  inGroup: (node, group) => (group === undefined ? `${node} with no parent` : `${node} inside ${group}`),
  groupCancelled: 'Parent change cancelled',
  parentReadOnly: (group) => `Not saved, grouping is read-only here: ${group}`,
  resizing: (node, width, height) => `Resizing ${node}, ${width} by ${height}`,
  resized: (node, width, height) => `Resized ${node} to ${width} by ${height}`,
  resizeCancelled: 'Resize cancelled',
  edited: (node) => `Saved ${node}`,
  add: 'Add node',
  added: (label) => `Added ${label}`,
};

/** Replaceable texts of `pert`. Dates in `PertText` come from `dateText` in the PERT `locale`. */
export interface PertMessages {
  /**
   * Work minutes as text, a day being `minutesPerDay` work minutes and the letters `units` (`PertOptions.workDay`,
   * `units`). Default `2d 4h 30m`. The edge editor shows a lag in this text and reads it back.
   */
  duration(work: number, minutesPerDay?: number, units?: DurationUnits): string;
  /** The line under the node name; the node's accessible name is the name and this line. */
  values(t: PertText): string;
  /** The edge editor's labels: the link type, and the lag in work units. */
  readonly type: string;
  readonly lag: string;
  /** Lag text that is not a work length. */
  readonly notLag: string;
  /** The letters of lengths and what an elapsed lag's starts with, where `PertOptions.units` and `elapsed` are not given. */
  readonly units?: DurationUnits;
  readonly elapsed?: string;
}

const UNITS: DurationUnits = { w: 'w', d: 'd', h: 'h', m: 'm' };
function workText(work: number, day = 480, units = UNITS): string {
  let rest = Math.abs(Math.round(work));
  const d = Math.floor(rest / day);
  rest -= d * day;
  const h = Math.floor(rest / 60);
  const m = rest - h * 60;
  const parts = [d && `${d}${units.d}`, h && `${h}${units.h}`, m && `${m}${units.m}`].filter(Boolean);
  return (work < 0 ? '-' : '') + (parts.length ? parts.join(' ') : `0${units.m}`);
}

export const PERT_MESSAGES: Required<PertMessages> = {
  duration: workText,
  type: 'Type',
  lag: 'Lag',
  notLag: 'Enter a work length such as 1d 4h, or -2h for a lead',
  units: UNITS,
  elapsed: 'e',
  values: (t) => {
    const kind = t.kind === 'summary' ? 'summary, ' : t.kind === 'milestone' ? 'milestone, ' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}not scheduled`;
    if (t.end === undefined) return `${kind}start ${t.start}, no end`;
    if (t.start === undefined) return `${kind}end ${t.end}, no start`;
    const dates = t.kind === 'milestone' ? t.start : `start ${t.start}, end ${t.end}, duration ${t.duration}`;
    return t.scheduled ? `${kind}${dates}, total slack ${t.totalSlack}, free slack ${t.freeSlack}${t.critical ? ', critical' : ''}` : `${kind}${dates}, not scheduled`;
  },
};
