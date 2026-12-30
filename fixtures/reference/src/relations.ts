import type { Relation } from '@flowact/data';

/**
 * `o` with its list `key` holding `relations` as service entries: an entry that reads as an equal relation stays as it
 * was, in place of the first such relation, and `make` builds the rest. `o` itself when every entry stays in place.
 */
export function withEntries<O extends object, E>(o: O, key: string, read: (e: E) => Relation, relations: readonly Relation[], make: (r: Relation) => E): O {
  const was = ((o as Record<string, unknown>)[key] as readonly E[] | undefined) ?? [];
  const left = [...was];
  const next = relations.map((rel) => {
    const i = left.findIndex((e) => {
      const x = read(e);
      return String(x.source) === String(rel.source) && x.kind === rel.kind;
    });
    return i < 0 ? make(rel) : left.splice(i, 1)[0]!;
  });
  return next.length === was.length && next.every((e, i) => e === was[i]) ? o : { ...o, [key]: next };
}

/** The relations of `kinds` in `relations`, a kind left out read as `fallback`; a kind outside `kinds` is a RangeError. */
export function ofKinds(relations: readonly Relation[], kinds: readonly string[], fallback: string, who: string): Relation[] {
  return relations.map(({ source, kind = fallback }) => {
    if (!kinds.includes(kind)) throw new RangeError(`${who}: no link of kind ${kind}`);
    return { source, kind };
  });
}
