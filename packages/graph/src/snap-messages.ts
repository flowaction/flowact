/** A side as the screen shows it: in a right-to-left graph the start of a node is its right. */
export type GraphSideName = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** The texts of `GraphOptions.snap`, part of `GraphOptions.messages`. */
export interface GraphSnapMessages {
  /** What the help says after `help` in a graph with `snap`. */
  readonly snapHelp: string;
  /** That side of the node being moved is in line with `node`. */
  lined(side: GraphSideName, node: string): string;
  /** The title of the dialog that aligns and distributes. */
  readonly align: string;
  /** A button of the dialog. */
  alignTo(side: GraphSideName): string;
  distribute(axis: 'x' | 'y'): string;
  /** Nodes were aligned. `nodes` is the `nodes` text of how many. */
  aligned(nodes: string, side: GraphSideName): string;
  distributed(nodes: string, axis: 'x' | 'y'): string;
  /** Fewer nodes that can move are selected than aligning needs. */
  readonly alignFew: string;
}

const LINES: Readonly<Record<GraphSideName, string>> = { left: 'Left edge', center: 'Center', right: 'Right edge', top: 'Top edge', middle: 'Middle', bottom: 'Bottom edge' };
const SIDES: Readonly<Record<GraphSideName, string>> = { left: 'left edges', center: 'centers', right: 'right edges', top: 'top edges', middle: 'middles', bottom: 'bottom edges' };
const WAYS = { x: 'horizontally', y: 'vertically' } as const;

export const DEFAULT_SNAP_MESSAGES: GraphSnapMessages = {
  snapHelp: 'While a node moves, Alt with an arrow key moves it by one pixel. A aligns or distributes the selected nodes.',
  lined: (side, node) => `${LINES[side]} in line with ${node}`,
  align: 'Align nodes',
  alignTo: (side) => `Align ${SIDES[side]}`,
  distribute: (axis) => `Distribute ${WAYS[axis]}`,
  aligned: (nodes, side) => `Aligned the ${SIDES[side]} of ${nodes}`,
  distributed: (nodes, axis) => `Distributed ${nodes} ${WAYS[axis]}`,
  alignFew: 'Select two or more nodes that can be moved',
};
