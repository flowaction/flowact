/** The host element of a view: on a server with `firstView` it holds the rows as a table, in a browser the view alone. */
import { h, type VNode } from 'vue';

/**
 * `nodes` are the Teleports of the content the wrapper renders into the view. With none the host has no children at
 * all, not an empty list, so a hydration leaves the server's table to the view, which takes it out.
 */
export const hostNode = (first: unknown, html: () => string, nodes: VNode[]): VNode =>
  h('div', { ref: 'host', style: 'height:100%', ...(first && typeof document === 'undefined' ? { innerHTML: html() } : {}) }, nodes.length ? nodes : undefined);
