/** The texts of the editing parts (`GraphOptions.history`, `removal`, `clipboard`), part of `GraphOptions.messages`. */
export interface GraphEditMessages {
  /** What the help says after `help` in a graph with `history`. */
  readonly historyHelp: string;
  /** The same with `removal`. */
  readonly removalHelp: string;
  /** The same with `clipboard`. */
  readonly clipboardHelp: string;
  /** An undo or a redo by key changed something. */
  history(kind: 'undo' | 'redo'): string;
  /** Nodes were deleted. `node` is the name of the one node, or the `nodes` text of several; `edges` went with them. */
  removed(node: string, edges: number): string;
  copied(node: string): string;
  /** Copies were added, by a paste or a duplicate, with the `edges` between them. */
  pasted(node: string, edges: number): string;
  /** A paste the clipboard held no node of this graph's store for. */
  readonly pasteNothing: string;
}

const withEdges = (text: string, edges: number): string => (edges ? `${text}, ${edges} ${edges === 1 ? 'edge' : 'edges'}` : text);

export const DEFAULT_EDIT_MESSAGES: GraphEditMessages = {
  historyHelp: 'Control or Command Z undoes, and with Shift redoes.',
  removalHelp: 'Delete on a node deletes it with its edges, and every selected node when it is one of them.',
  clipboardHelp: 'Control or Command with C copies a node or the selected nodes, with V pastes them, and with D duplicates them. With X it cuts them where nodes can be deleted.',
  history: (kind) => (kind === 'undo' ? 'Undone' : 'Redone'),
  removed: (node, edges) => withEdges(`Deleted ${node}`, edges),
  copied: (node) => `Copied ${node}`,
  pasted: (node, edges) => withEdges(`Pasted ${node}`, edges),
  pasteNothing: 'Nothing to paste',
};
