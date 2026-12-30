/**
 * Reads that answer the document when a view is drawn inside a shadow root. `document.activeElement` and
 * `document.elementFromPoint` both answer the shadow host there, so a view that compares either against one of its
 * own elements decides that focus left and that the pointer hit nothing. Every such read goes through the tree the
 * node is drawn in instead.
 */

/** The tree `node` is drawn in: its shadow root, or its document. A node outside any document answers itself. */
export const rootOf = (node: Node): Document | ShadowRoot => node.getRootNode() as Document | ShadowRoot;

/**
 * The focused element of the tree `node` is drawn in, `null` when focus is outside that tree and when `node` is in no
 * tree at all. Falling back to the document there would answer the host, which is the fault. Focus inside an element
 * that has a shadow root of its own, such as an app's web component in a card, answers that element: it is the one in
 * this tree, so `contains` holds for it.
 */
export const activeIn = (node: Node): Element | null => rootOf(node).activeElement ?? null;
