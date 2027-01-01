/// <reference lib="dom" />
import type { Id } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import { pointOf, withPoint } from '../contract.ts';
import { copyEdges, edgeHome, editMessages, targets, withInside, withParent, writeBoth, type GraphPart, type GraphPartContext } from './part.ts';

export interface GraphClipboardOptions<R> {
  /**
   * The record of a copy of `record`, with an id of its own that the store does not hold. The graph then moves it a
   * little, and gives it the parent and the edges of the copy. Null refuses it, and nothing is pasted.
   */
  readonly copy: (record: R) => R | null;
}

/** Copying nodes by key (`GraphOptions.clipboard`). */
export type GraphClipboard<R> = (graph: GraphPartContext<R>) => GraphPart & { duplicate(ids: readonly Id[]): void };

/** Copied nodes, with the edges between them. */
interface Copied {
  readonly store: WeakRef<object>;
  /** What the system clipboard holds of it: a name a line. */
  readonly text: string;
  /** What announcements call it. */
  readonly name: string;
  readonly records: ReadonlyMap<Id, unknown>;
  /** The nodes the user copied, without those that came inside a group: the copies of these are selected. */
  readonly picked: readonly Id[];
  readonly edges: ReturnType<typeof copyEdges> | undefined;
  /** How often it was pasted. */
  times: number;
}

/** What the last copy took, for every graph on the page: no text can carry the records. */
let held: Copied | undefined;
/** How far a copy is from the first one, each way, zoom 1 CSS px. */
const SHIFT = 24;

/**
 * Ctrl/Cmd+C copies the focused node, or every selected one when it is one of them, with the edges between them;
 * Ctrl/Cmd+V adds copies, and Ctrl/Cmd+D does both at once. Ctrl/Cmd+X cuts, in a graph with `removal`. Pass it as
 * `GraphOptions.clipboard`: `graphClipboard({ copy: (record) => ({ ...record, id: newId() }) })`. A paste is one undo
 * step. It works within one store, in every graph of it on the page.
 */
export const graphClipboard = <R>({ copy }: GraphClipboardOptions<R>): GraphClipboard<R> => (graph) => {
  const { options } = graph;
  const { store, fields } = options;
  const msgs = editMessages(graph);
  const doc = graph.root.ownerDocument;
  const take = (picked: readonly Id[]): Copied => {
    const ids = withInside(graph, picked);
    const home = edgeHome(graph);
    return {
      store: new WeakRef(store),
      text: [...ids].map(graph.nameOf).join('\n'),
      name: graph.namesOf([...ids]),
      records: new Map([...ids].map((id) => [id, store.get(id)])),
      picked,
      edges: home && copyEdges(home, fields.edges!.read(), ids),
      times: 0,
    };
  };
  const paste = (from: Copied): void => {
    const { name, records, edges } = from;
    const to = new Map<Id, Id>();
    const made: R[] = [];
    const by = SHIFT * ++from.times;
    for (const [id, was] of records) {
      let record = copy(was as R);
      if (record === null) return graph.say(graph.messages.refused(undefined, name));
      const p = fields.position && pointOf(record, fields.position);
      if (p) record = withPoint(record, fields.position!, { x: p.x + by, y: p.y + by });
      to.set(id, fields.id(record));
      made.push(record);
    }
    const write = (): void => writeBoth(graph, (d) => made.forEach((r) => d.add(withParent(graph, r, (up) => to.get(up) ?? up))), edges && ((d) => edges.add(d, to)));
    if (!graph.write(write, name, msgs.pasted(name, edges?.count ?? 0))) return;
    const ids = from.picked.map((id) => to.get(id)!);
    graph.settle(ids[0]);
    graph.select(ids);
  };
  const duplicate = (ids: readonly Id[]): void => paste(take(ids));
  const onClipboard = (e: ClipboardEvent): void => {
    const at = activeIn(graph.root) as HTMLElement | null;
    // A control the app drew in a node keeps its own copy and paste.
    if (e.defaultPrevented || !at || !graph.root.contains(at) || graph.busy() || at.isContentEditable || at.closest('input,textarea,select')) return;
    if (e.type === 'paste') {
      if (options.readOnly === true) return;
      e.preventDefault();
      const text = e.clipboardData?.getData('text/plain') ?? '';
      // Windows hands line ends back as CR LF.
      const own = held && held.store.deref() === store && (!text || text.replace(/\r\n/gu, '\n') === held.text);
      return own ? paste(held!) : graph.say(msgs.pasteNothing);
    }
    const ids = targets(graph, at);
    if (!ids.length || (e.type === 'cut' && !graph.remove)) return;
    held = take(ids);
    e.preventDefault();
    e.clipboardData?.setData('text/plain', held.text);
    if (e.type === 'cut') graph.remove!(ids);
    else graph.say(msgs.copied(held.name));
  };
  // The browser sends these to the document when what has focus takes no text.
  for (const type of ['copy', 'cut', 'paste'] as const) doc.addEventListener(type, onClipboard);
  return {
    help: msgs.clipboardHelp,
    duplicate,
    key(e, at) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'd' || options.readOnly === true) return false;
      const ids = targets(graph, at);
      if (ids.length) duplicate(ids);
      return ids.length > 0;
    },
    destroy() {
      for (const type of ['copy', 'cut', 'paste'] as const) doc.removeEventListener(type, onClipboard);
    },
  };
};
