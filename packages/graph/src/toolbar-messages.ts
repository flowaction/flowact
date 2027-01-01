/** What the next press gives: the node to connect to, a parent, the new end of an edge, or where a node or its side goes. */
export type GraphPressKind = 'connect' | 'parent' | 'end' | 'move' | 'resize';

/** The texts of `GraphOptions.nodeToolbar`, part of `GraphOptions.messages`. Delete and Cancel are `remove` and `cancel` of `GraphMessages`. */
export interface GraphToolbarMessages {
  /** What the help says after `help` in a graph with `nodeToolbar`. */
  readonly nodeToolbarHelp: string;
  /** The name of the toolbar of `node`. */
  nodeToolbar(node: string): string;
  readonly connectNode: string;
  readonly moveNode: string;
  readonly parentNode: string;
  readonly duplicateNode: string;
  /** While it is on, a press on another node adds it to the selection. */
  readonly selectMore: string;
  /** Shown while the graph waits for the press. */
  pressTarget(kind: GraphPressKind): string;
}

const PRESS: Readonly<Record<GraphPressKind, string>> = {
  connect: 'Press the node to connect to',
  parent: 'Press the new parent, or an empty place for none',
  end: 'Press the node this end goes to',
  move: 'Press where the node goes',
  resize: 'Press where this side goes',
};

export const DEFAULT_NODE_TOOLBAR_MESSAGES: GraphToolbarMessages = {
  nodeToolbarHelp: 'Tab on a selected node goes to its actions. After Connect or Move, a press on the target finishes, as Enter does, and Escape cancels.',
  nodeToolbar: (node) => `Actions for ${node}`,
  connectNode: 'Connect',
  moveNode: 'Move',
  parentNode: 'Change parent',
  duplicateNode: 'Duplicate',
  selectMore: 'Select more',
  pressTarget: (kind) => PRESS[kind],
};
