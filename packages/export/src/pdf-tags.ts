/**
 * Tagged PDF structure for scene group roles: marked content (ISO 32000-1:2008 14.6), the structure tree and its parent
 * tree (14.7), standard structure types, artifacts and `/MarkInfo` (14.8), `/Alt` (14.9.3).
 */
import { origins } from './page.ts';
import type { SceneGroup, SceneItem, SceneRole } from './scene.ts';

/** A structure element of one page. Kids are MCIDs on that page and child elements, in reading order. */
interface Elem {
  readonly type: string;
  readonly alt?: string;
  readonly kids: (number | Elem)[];
}

/** Where a drawn item belongs: an element, an artifact, or nothing yet (outside every group). */
export type Target = Elem | 'artifact' | null;

const TYPES: Readonly<Record<Exclude<SceneRole, 'artifact'>, string>> = {
  table: 'Table',
  row: 'TR',
  header: 'TH',
  cell: 'TD',
  figure: 'Figure',
  paragraph: 'P',
};

/** A text string (7.9.2.2): printable ASCII as a literal, anything else as UTF-16BE hex with a byte order mark. */
export function text(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return `(${s.replace(/[\\()]/g, '\\$&')})`;
  let out = '<FEFF';
  for (let i = 0; i < s.length; i++) out += s.charCodeAt(i).toString(16).padStart(4, '0');
  return `${out}>`;
}

/** One page's structure elements and marked-content ids. */
export class PageTags {
  readonly roots: Elem[] = [];
  /** MCID to the element that owns it. */
  readonly owners: Elem[] = [];
  /** Scene group to its element, so fragments `paginate` cut from one group join into one element. */
  private readonly joined = new Map<SceneGroup, Elem>();

  /** The target of `group`'s items. Inside a figure or paragraph, groups other than artifacts belong to it. */
  group(group: SceneGroup, outer: Target): Target {
    if (outer === 'artifact' || group.role === 'artifact') return 'artifact';
    if (outer?.type === 'Figure' || outer?.type === 'P') return outer;
    const key = origins.get(group) ?? group;
    let elem = this.joined.get(key);
    if (!elem) {
      elem = { type: TYPES[group.role], ...(group.role === 'figure' && group.name !== undefined ? { alt: group.name } : {}), kids: [] };
      this.joined.set(key, elem);
      (outer ? outer.kids : this.roots).push(elem);
    }
    return elem;
  }

  /**
   * Marked-content operators around one drawn item. An image with `alt` is a figure of its own inside its target, so a
   * table cell keeps it. Outside every group, a text line is a paragraph of its own and anything else an artifact.
   */
  mark(item: SceneItem, target: Target): [string, string] {
    if (target === 'artifact') return ['/Artifact BMC', 'EMC'];
    let elem = target;
    if (item.kind === 'image' && item.alt !== undefined) elem = { type: 'Figure', alt: item.alt, kids: [] };
    else if (elem === null) {
      if (item.kind !== 'text') return ['/Artifact BMC', 'EMC'];
      elem = { type: 'P', kids: [] };
    }
    if (elem !== target) (target ? target.kids : this.roots).push(elem);
    const mcid = this.owners.push(elem) - 1;
    elem.kids.push(mcid);
    return [`/${elem.type} << /MCID ${mcid} >> BDC`, 'EMC'];
  }
}

const marks = (elem: Elem): boolean => elem.kids.some((k) => typeof k === 'number' || marks(k));

/**
 * Writes the structure tree for pages whose `/StructParents` is their index and returns the `/StructTreeRoot` object
 * number. One `Document` element holds each page's elements in page order; elements without marked content are left out.
 */
export function writeTags(pages: readonly { readonly tags: PageTags; readonly ref: number }[], reserve: () => number, set: (n: number, body: string) => void): number {
  const root = reserve();
  const document = reserve();
  const refs = new Map<Elem, number>();
  const write = (elem: Elem, parent: number, page: number): number => {
    const n = reserve();
    refs.set(elem, n);
    const kids = elem.kids.flatMap((k): (number | string)[] => (typeof k === 'number' ? [k] : marks(k) ? [`${write(k, n, page)} 0 R`] : []));
    // `/Type` is optional and `/Pg` only names the page of MCID kids; a grid writes one element per cell, so each byte counts.
    const pg = elem.kids.some((k) => typeof k === 'number') ? ` /Pg ${page} 0 R` : '';
    const alt = elem.alt === undefined ? '' : ` /Alt ${text(elem.alt)}`;
    set(n, `<< /S /${elem.type} /P ${parent} 0 R${pg}${alt} /K ${kids.length === 1 ? kids[0] : `[${kids.join(' ')}]`} >>`);
    return n;
  };
  const top = pages.flatMap(({ tags, ref }) => tags.roots.filter(marks).map((elem) => write(elem, document, ref)));
  set(document, `<< /S /Document /P ${root} 0 R /K [${top.map((n) => `${n} 0 R`).join(' ')}] >>`);
  const nums = pages.map(({ tags }, i) => `${i} [${tags.owners.map((elem) => `${refs.get(elem)} 0 R`).join(' ')}]`);
  set(root, `<< /Type /StructTreeRoot /K ${document} 0 R /ParentTree << /Nums [${nums.join(' ')}] >> /ParentTreeNextKey ${pages.length} >>`);
  return root;
}
