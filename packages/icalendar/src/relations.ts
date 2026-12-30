import { escapeText } from './fields.ts';
import { param, parseLine, unescapeText, type IcsRecord } from './read.ts';

/** A `RELATED-TO` line as a relation: `source` is the related component's UID, `kind` the `RELTYPE`. */
export interface IcsRelation {
  readonly source: string | number;
  readonly kind?: string;
}

/** RFC 5545 3.2.15: RELTYPE is PARENT when absent. The value is TEXT (3.8.4.5). */
function relationOf(line: string): IcsRelation | undefined {
  const p = parseLine(line);
  return p?.name === 'RELATED-TO' ? { source: unescapeText(p.value), kind: (param(p, 'RELTYPE') ?? 'PARENT').toUpperCase() } : undefined;
}

/**
 * The record's `RELATED-TO` lines (RFC 5545 3.8.4.5) as relations, in line order. A write keeps each line whose
 * relation stays, as written, where it was; drops the lines of relations left out; and adds the new relations as lines
 * at the end. A relation without `kind` is written `RELTYPE=SIBLING`, since a bare `RELATED-TO` means PARENT. A `kind`
 * that is not a parameter token (3.1) is a RangeError.
 */
export const icsRelations = {
  read(c: IcsRecord): IcsRelation[] {
    return c.properties.flatMap((l) => relationOf(l) ?? []);
  },
  write(c: IcsRecord, relations: readonly IcsRelation[]): IcsRecord {
    const left = relations.map((r) => {
      const kind = (r.kind ?? 'SIBLING').toUpperCase();
      if (!/^[A-Z0-9-]+$/.test(kind)) throw new RangeError(`RELTYPE is a token: ${kind}`);
      return { source: String(r.source), kind };
    });
    const lines = c.properties.filter((l) => {
      const r = relationOf(l);
      const i = r ? left.findIndex((x) => x.source === r.source && x.kind === r.kind) : -1;
      if (i >= 0) left.splice(i, 1);
      return !r || i >= 0;
    });
    lines.push(...left.map((r) => `RELATED-TO;RELTYPE=${r.kind}:${escapeText(r.source)}`));
    return lines.length === c.properties.length && lines.every((l, i) => l === c.properties[i]) ? c : { ...c, properties: lines };
  },
};
