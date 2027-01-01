import type { Id } from '@flowact/data';

/** A resource in the order its row is drawn: each parent before its children, and siblings in the order given. */
export interface ResourceNode {
  readonly id: Id;
  /** 0 for a resource with no parent. */
  readonly level: number;
  readonly children: boolean;
  /** The parents above it, nearest first. */
  readonly above: readonly Id[];
}

/**
 * `ids` as a tree by `parentOf`. A parent that is not in `ids` counts as none, and so does one that would close a loop:
 * the first of the loop in `ids` order becomes a top row, so every resource is there once.
 */
export function resourceTree(ids: readonly Id[], parentOf: (id: Id) => Id | null | undefined): ResourceNode[] {
  const known = new Set(ids);
  const below = new Map<Id | null, Id[]>();
  for (const id of ids) {
    const p = parentOf(id) ?? null;
    const at = p !== null && known.has(p) && p !== id ? p : null;
    const list = below.get(at);
    if (list) list.push(id);
    else below.set(at, [id]);
  }
  const out: ResourceNode[] = [];
  const done = new Set<Id>();
  // A stack, not recursion: the depth is the app's data.
  const walk = (roots: readonly Id[]): void => {
    const stack = [...roots].reverse().map((id) => ({ id, above: [] as readonly Id[] }));
    for (let next = stack.pop(); next; next = stack.pop()) {
      const { id, above } = next;
      if (done.has(id)) continue;
      done.add(id);
      const kids = (below.get(id) ?? []).filter((k) => !done.has(k));
      out.push({ id, level: above.length, children: kids.length > 0, above });
      const under = [id, ...above];
      for (let i = kids.length - 1; i >= 0; i--) stack.push({ id: kids[i]!, above: under });
    }
  };
  walk(below.get(null) ?? []);
  for (const id of ids) if (!done.has(id)) walk([id]);
  return out;
}
