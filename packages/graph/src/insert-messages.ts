/** The texts of `GraphOptions.insert`, part of `GraphOptions.messages`. */
export interface GraphInsertMessages {
  /** What the help says after `help` in a graph with `insert`. */
  readonly insertHelp: string;
  /** The name of the button on `edge`, and the title of the list it opens. */
  insertNode(edge: string): string;
  /** The label of the kind the edge that goes on gets, in a graph with several `kinds`. */
  readonly insertKind: string;
  /** A node was put into the edge from `source` to `target`. */
  inserted(node: string, source: string, target: string): string;
}

export const DEFAULT_INSERT_MESSAGES: GraphInsertMessages = {
  insertHelp: 'N on an edge puts a node into it.',
  insertNode: (edge) => `Add a node into ${edge}`,
  insertKind: 'Kind of the edge to the next node',
  inserted: (node, source, target) => `Added ${node} between ${source} and ${target}`,
};
