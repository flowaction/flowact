/** Replaceable texts of a sankey series. Numbers come written by the series' `format` and node names by `nodeLabel`. */
export interface SankeyMessages {
  /** The series' part of the image's name: its label, its node and link counts, and the total flowing out of its start nodes. */
  describe(series: string, nodes: number, links: number, total: string): string;
  /** A link's name, in the keyboard announcement: its source and target nodes. */
  link(source: string, target: string): string;
  /** A node's values in the keyboard announcement: its totals in and out. */
  flows(incoming: string, outgoing: string): string;
  /** A node label with its value, for `labels: 'both'`. */
  label(name: string, value: string): string;
  /** The captions of the node table and the link table. */
  nodeTable(series: string): string;
  linkTable(series: string): string;
  /** Column heads of the node table: the node, its total in, its total out. */
  readonly node: string;
  readonly incoming: string;
  readonly outgoing: string;
  /** Column heads of the link table before the value, which the series label heads. */
  readonly source: string;
  readonly target: string;
}

export const DEFAULT_SANKEY_MESSAGES: SankeyMessages = {
  describe: (series, nodes, links, total) => `${series}: ${nodes} ${nodes === 1 ? 'node' : 'nodes'}, ${links} ${links === 1 ? 'link' : 'links'}, total flow ${total}`,
  link: (source, target) => `${source} to ${target}`,
  flows: (incoming, outgoing) => `in ${incoming}, out ${outgoing}`,
  label: (name, value) => `${name} ${value}`,
  nodeTable: (series) => `${series}: nodes`,
  linkTable: (series) => `${series}: links`,
  node: 'Node',
  incoming: 'In',
  outgoing: 'Out',
  source: 'Source',
  target: 'Target',
};
