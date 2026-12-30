import type { Id } from '@flowact/data';
import type { GraphEdge } from './contract.ts';
import type { EdgeEnd, GraphMessages } from './messages.ts';
import type { Graph, GraphOptions } from './view/graph.ts';
import type { Scene } from './view/scene.ts';

/**
 * What `graphScene` reads of a graph view and its public API does not give, the values of the moment of the call:
 * the view's scene, the collapsed groups, its direction, messages and
 * options, its node names, edge lists and reading order as the table alternative has them, and the root its CSS
 * variables are read on. By position, since names would cost `createGraph` the bytes of each key.
 */
export type GraphState<R> = readonly [
  scene: Scene,
  collapsed: ReadonlySet<Id>,
  rtl: boolean,
  messages: GraphMessages,
  options: GraphOptions<R>,
  nameOf: (id: Id) => string,
  linksOf: (id: Id) => { readonly in: readonly GraphEdge[]; readonly out: readonly GraphEdge[] },
  endOf: (e: GraphEdge, from: Id) => EdgeEnd,
  before: (a: Id, b: Id) => boolean,
  root: HTMLElement,
];

/** Registered by `createGraph`. `src/index.ts` does not export it. A graph does not carry its record type. */
export const STATE = new WeakMap<Graph<unknown>, () => GraphState<unknown>>();
