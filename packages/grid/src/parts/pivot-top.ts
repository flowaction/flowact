/** Levels of a pivot that show their largest or smallest members (`GridPivotKeep`). Nothing here is in a pivot that does not pass `gridPivotTop`. */
import { deriveTopPivot, type FilterNode, type PivotKeep, type PivotMember, type PivotResult } from '@flowact/data';
import { DEFAULT_PIVOT_TOP_MESSAGES, type GridMessages, type PivotTopMessages } from '../messages.ts';
import { idOf, type Axis, type GridPivotKeep, type GridPivotPart } from '../pivot.ts';

type Paths = PivotResult['rows'];
type Nodes = readonly FilterNode[] | null;
type Words = Required<GridMessages> & Partial<PivotTopMessages>;

const othersOf = (a: Axis<never> | undefined): NonNullable<PivotKeep['others']> | undefined => a?.keep && (a.keep.others ?? 'group');
const not = (n: FilterNode): FilterNode => (n.kind === 'condition' ? { kind: 'condition', key: n.key, filter: n.filter, ...(!n.not && { not: true }) } : n);
const any = (nodes: readonly FilterNode[]): FilterNode => (nodes.length === 1 ? nodes[0]! : { kind: 'or', nodes });
const all = (nodes: readonly FilterNode[]): FilterNode => (nodes.length === 1 ? nodes[0]! : { kind: 'and', nodes });

/** The lines right under the line `at`. */
const under = (paths: Paths, at: number): readonly number[] => {
  const out: number[] = [];
  const n = paths[at]!.length;
  for (let i = at + 1; i < paths.length && paths[i]!.length > n; i++) if (paths[i]!.length === n + 1) out.push(i);
  return out;
};

const ENGINE = {
  derive: deriveTopPivot,
  /** The level with the members it keeps: `names` are the headers of the values, by index. */
  axis<R>(axis: Axis<R>, given: GridPivotKeep, names: readonly string[], msgs: Words, fit?: (label: string) => number): Axis<R> {
    const words = { ...DEFAULT_PIVOT_TOP_MESSAGES, ...msgs };
    const { count, by = 0, pick = 'largest', others } = given;
    if (names.length ? names[by] === undefined : by !== 0) throw new RangeError(`pivot keep.by has no value ${by}`);
    const keep: PivotKeep = { count, pick, ...(names.length && { by: String(by) }), ...(others !== undefined && { others }) };
    // The cells of a filter's range that hold no record never show, so the range has nothing to add.
    const { auto: _, ...rest } = axis;
    const header = words.pivotKept(axis.header, count, pick, names[by] ?? msgs.aggregate('count'));
    return {
      ...rest,
      keep: given,
      header,
      // Wide enough to read what is left out.
      width: Math.max(axis.width, Math.min(250, fit?.(header) ?? 0)),
      level: () => ({ ...axis.level(undefined), keep }),
      label: (m) => (m.kind === 'others' ? words.pivotOthers : axis.label(m)),
    };
  },
  /** The name of a total over these levels, or undefined where none of them leaves a member out. */
  total(axes: readonly Axis<never>[], msgs: Words): string | undefined {
    const left = new Set(axes.map(othersOf));
    const [hide, drop] = [left.has('hide'), left.has('drop')];
    return hide || drop ? (msgs.pivotTotal ?? DEFAULT_PIVOT_TOP_MESSAGES.pivotTotal)(!drop ? 'all' : hide ? 'some' : 'none') : undefined;
  },
  /** The conditions of a line's records, a null where no filter tells them apart: those of its members, and of what shows under a level that drops the rest. */
  nodes(axes: readonly Axis<never>[], paths: Paths, at: number): readonly Nodes[] {
    /** The member of line `i`, whose parent is `parent`. */
    const memberOf = (i: number, parent: number): Nodes => {
      const m = paths[i]!.at(-1) as PivotMember;
      const axis = axes[paths[i]!.length - 1]!;
      if (m.kind !== 'others') return axis.where(m);
      const kept = under(paths, parent).flatMap((k) => (k === i ? [] : [axis.where(paths[k]!.at(-1)!)]));
      return kept.includes(null) ? null : kept.map((nodes) => any(nodes!.map(not)));
    };
    const inside = (i: number): Nodes => {
      const n = paths[i]!.length;
      if (!axes.slice(n).some((a) => othersOf(a) === 'drop')) return [];
      // The members hidden here are not in the result, and those dropped under them would count.
      const lines = othersOf(axes[n]) === 'hide' ? [] : under(paths, i);
      const each = lines.map((k) => {
        const [own, more] = [memberOf(k, i), inside(k)];
        return own && more && all([...own, ...more]);
      });
      return !each.length || each.includes(null) ? null : [any(each as FilterNode[])];
    };
    const path = paths[at]!;
    const lineOf = new Map(paths.map((p, i) => [idOf(p), i]));
    const lines = path.map((_, d) => lineOf.get(idOf(path.slice(0, d + 1)))!);
    return [...lines.map((i, d) => memberOf(i, d ? lines[d - 1]! : 0)), inside(at)];
  },
  /** Whether a server's line has more members under it than its level keeps. */
  tooMany(axes: readonly Axis<never>[], paths: Paths): boolean {
    const counts: number[] = [];
    return paths.some((path) => {
      const n = path.length;
      counts.length = Math.min(counts.length, n + 1);
      counts[n] = 0;
      const keep = axes[n - 1]?.keep;
      return n > 0 && path.at(-1)!.kind !== 'others' && ++counts[n - 1]! > (keep?.count ?? Infinity);
    });
  },
};
export type PivotTopEngine = typeof ENGINE;

/** A part for `gridPivotWith`: `keep` on a level of `GridPivot` shows its largest or smallest members. */
export const gridPivotTop = { top: ENGINE } as unknown as GridPivotPart;
