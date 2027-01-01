import type { Id, Scalar, Store } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { readField, writeField, type LinkType, type Predecessor } from '@flowact/scheduling';
import { formatLag, lagOf, parseLag, type LagText } from '@flowact/time-editor';
import { findPath } from '@flowact/timeline/internal';
import type { GanttRefusal } from './edit.ts';
import { DEFAULT_MESSAGES, type GanttMessages } from './messages.ts';
import { type GanttFields, type UnloadedReader } from './tasks.ts';
import { wbsCodes } from './wbs.ts';

/** How predecessor text names a task: `of` gives a task's text, `id` the task a text names. */
export interface PredecessorRefs {
  of(id: Id): string | undefined;
  id(ref: string): Id | undefined;
}

/** Why an item of predecessor text does not read: it names no task, its type is not one, or its lag is not a length. */
export type PredecessorProblem = 'task' | 'type' | 'lag';

/** An item of predecessor text that does not read, counted from 1, as typed. */
export interface PredecessorError {
  readonly item: number;
  readonly text: string;
  readonly problem: PredecessorProblem;
}

/** The work day a lag's `d` and `w` count with, as `ColumnDef.workDay`. */
export interface WorkDay {
  readonly hoursPerDay: number;
  readonly daysPerWeek: number;
}

export interface PredecessorColumnOptions {
  /** Default `messages.predecessorColumn`. */
  readonly header?: string;
  /** How the text names tasks: record ids by default, `'wbs'` for the codes of `wbsCodes`, or your own pair such as service keys. */
  readonly refs?: 'wbs' | PredecessorRefs;
  /** The work day of a lag's `d` and `w`. Default 8 hours, 5 days. */
  readonly workDay?: WorkDay;
  /** The Gantt's `messages`: the header, the text for an item that does not read, and the letters of lags (`units`). */
  readonly messages?: Partial<GanttMessages>;
  /**
   * The Gantt's `unloaded`. A predecessor whose task the store does not hold is then shown, by the `name` it
   * answers when that text reads back as that id and nothing else, else by its id under the same rule, else not at
   * all. So a name two of them share, a name a loaded task already answers to, and a name holding `,` or `;` are
   * each refused rather than made to write another task's link. One that is not shown is still kept on a write, as
   * without this option; one that is shown is in the text, so taking it out of the text removes it.
   */
  readonly unloaded?: UnloadedReader;
}

/** A predecessor edit the column refuses; the Gantt shows it with `messages.refused`. */
export class EditRefused extends Error {
  readonly refusal: GanttRefusal;
  constructor(refusal: GanttRefusal) {
    super(DEFAULT_MESSAGES.refused(refusal, String));
    this.refusal = refusal;
  }
}

const TYPES: ReadonlySet<string> = new Set<LinkType>(['FS', 'SS', 'FF', 'SF']);
const REST = /^\s*(?:([a-z]{2})(?![a-z]))?\s*(?:([+-])(.*))?$/i;

/**
 * Predecessor text as a list, or the first item that does not read. Items split on `,` or `;`.
 * An item is a task name, an optional type (FS when left out) and an optional signed lag, a length as `parseLag`
 * reads it: work units, elapsed units such as `24eh`, or a percentage of the predecessor. The name is the longest
 * start of the item that names a task and leaves a type and lag that read. Links to the task itself, duplicates and
 * cycles read; writing refuses them.
 */
export function parsePredecessors(text: string, refs: PredecessorRefs, how: LagText): Predecessor[] | PredecessorError {
  const out: Predecessor[] = [];
  const items = text.split(/[,;]/);
  for (let n = 0; n < items.length; n++) {
    const s = items[n]!.trim();
    if (!s) continue;
    let found: Predecessor | undefined;
    let named = 0;
    for (let k = s.length; k > 0 && !found; k--) {
      const source = refs.id(s.slice(0, k).trim());
      if (source === undefined) continue;
      named ||= k;
      const m = REST.exec(s.slice(k));
      const type = (m?.[1]?.toUpperCase() ?? 'FS') as LinkType;
      if (!m || !TYPES.has(type)) continue;
      if (m[2] === undefined) {
        found = { source, type, lag: 0 };
        continue;
      }
      const read = parseLag(m[2]! + m[3]!, how);
      // A zero lag drops its unit, so `+0eh` writes the same entry as no lag at all.
      if (read) found = { source, type, lag: read.lag, ...(read.lag !== 0 && read.lagUnit !== 'work' && { lagUnit: read.lagUnit }) };
    }
    if (found) {
      out.push(found);
      continue;
    }
    const rest = s.slice(named).trim();
    const problem = !named || !/^[a-z+-]/i.test(rest) ? 'task' : /^[+-]/.test(rest) || TYPES.has(rest.slice(0, 2).toUpperCase()) ? 'lag' : 'type';
    return { item: n + 1, text: s, problem };
  }
  return out;
}

/** `list` as text: each name, its type unless FS with no lag, its lag unless 0, joined by `, `. */
export function formatPredecessors(list: readonly Predecessor[], refs: PredecessorRefs, how: LagText = { hoursPerDay: 8, daysPerWeek: 5 }): string {
  return list
    .map((p) => {
      const type = p.type ?? 'FS';
      const lag = lagOf(p);
      return `${refs.of(p.source) ?? String(p.source)}${type === 'FS' && !lag.lag ? '' : type}${formatLag(lag, how)}`;
    })
    .join(', ');
}

const same = (a: Predecessor, b: Predecessor): boolean => a.source === b.source && (a.type ?? 'FS') === (b.type ?? 'FS') && lagOf(a).lagUnit === lagOf(b).lagUnit && lagOf(a).lag === lagOf(b).lag;

/**
 * A grid column that shows a task's predecessors as text such as `t2, t5SS+1d` and edits them in the text editor.
 * A commit writes the `predecessors` field alone, through its key or its accessor: an item equal to one there keeps
 * that object, a new one is `{ source, type }` with `lag` unless it is 0, and text that reads as the list there writes
 * nothing. A link to the task itself, two links of one type from one task, or a cycle throws `EditRefused`, which the
 * Gantt shows with `messages.refused` while the editor stays open. Predecessors whose task is not in the store are kept; with
 * `unloaded` they are shown by a text that reads back to the same id, else hidden. With a `predecessors` function
 * the column only shows.
 */
export function predecessorColumn<R>(store: Store<R>, fields: Pick<GanttFields<R>, 'predecessors' | 'parent'>, options: PredecessorColumnOptions = {}): ColumnDef<R> {
  const field = fields.predecessors;
  if (field === undefined) throw new RangeError('predecessorColumn needs fields.predecessors');
  /** The key or accessor a commit writes through; undefined for a read function, which only shows. */
  const writable = typeof field === 'function' ? undefined : (field as Exclude<typeof field, (r: R) => unknown>);
  const read = (r: R): readonly Predecessor[] => (typeof field === 'function' ? field(r) : readField<R, readonly Predecessor[]>(r, writable!)) ?? [];
  const day = options.workDay ?? { hoursPerDay: 8, daysPerWeek: 5 };
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  const how: LagText = { ...day, units: msg.units, elapsed: msg.elapsed };
  const wbs = options.refs === 'wbs';

  let version = -1;
  let idOf = new Map<R, Id>();
  let codes = new Map<Id, string>();
  let byText = new Map<string, Id>();
  const fresh = (): void => {
    if (store.version === version) return;
    version = store.version;
    idOf = new Map(store.ids().map((id) => [store.get(id)!, id]));
    codes = wbs ? wbsCodes(store, fields) : new Map(store.ids().map((id) => [id, String(id)]));
    byText = new Map([...codes].map(([id, t]) => [t, id]));
  };
  /** Ids the store does not hold that some record waits for, by the text the column shows them as. */
  const away = new Map<string, Id>();
  /**
   * What to show for a predecessor whose task the store does not hold: the name the app gives when that text reads
   * back through `parsePredecessors` as this id and nothing else, else the id written the same way, else nothing,
   * which hides it as a column without the option. So a name shared by two of them, a name a loaded task already
   * answers to, and a name holding an item separator never make an edit of the cell write another task's link.
   */
  const unloadedText = (id: Id): string | undefined => {
    if (store.has(id) || !options.unloaded) return undefined;
    for (const text of [options.unloaded(id)?.name, String(id)]) {
      if (text === undefined || text.trim() === '') continue;
      const held = away.get(text);
      if (held !== undefined && held !== id) continue;
      away.set(text, id);
      const read = parsePredecessors(text, refs, how);
      const only = Array.isArray(read) && read.length === 1 ? read[0]! : undefined;
      if (only && only.source === id && (only.type ?? 'FS') === 'FS' && !only.lag) return text;
      if (held === undefined) away.delete(text);
    }
    return undefined;
  };
  const given: PredecessorRefs =
    typeof options.refs === 'object'
      ? options.refs
      : { of: (id) => (wbs ? (fresh(), codes.get(id)) : store.has(id) ? String(id) : undefined), id: (ref) => (fresh(), byText.get(ref)) };
  // An unloaded predecessor reads and writes by the same text, so the cell round-trips and the id is never dropped.
  const refs: PredecessorRefs = { of: (id) => given.of(id) ?? unloadedText(id), id: (ref) => given.id(ref) ?? away.get(ref) };
  const value = (r: R): string => formatPredecessors(read(r).filter((p) => store.has(p.source) || refs.of(p.source) !== undefined), refs, how);
  const parsed = (text: string): Predecessor[] => {
    const list = parsePredecessors(text, refs, how);
    if (!Array.isArray(list)) throw new Error(msg.notPredecessor(list.item, list.text, list.problem));
    return list;
  };

  const set = (r: R, v: Scalar): R => {
    const text = typeof v === 'string' ? v : '';
    if (text === value(r)) return r;
    const list = parsed(text);
    if (list.some((p, i) => list.findIndex((q) => q.source === p.source && q.type === p.type) !== i)) throw new EditRefused({ kind: 'duplicate' });
    fresh();
    const target = idOf.get(r);
    // Limit: a record already changed in this transaction is not in idOf, so its self and cycle checks fall to autoSchedule.
    if (target !== undefined) {
      if (list.some((p) => p.source === target)) throw new EditRefused({ kind: 'self' });
      const successors = new Map<Id, Id[]>();
      for (const [rec, id] of idOf) {
        if (rec === r) continue;
        for (const p of read(rec)) {
          const to = successors.get(p.source);
          if (to) to.push(id);
          else successors.set(p.source, [id]);
        }
      }
      for (const p of list) {
        const path = findPath((id) => successors.get(id) ?? [], target, p.source);
        if (path) throw new EditRefused({ kind: 'cycle', cycles: [{ tasks: path, links: [] }] });
      }
    }
    const old = read(r);
    const unused = [...old];
    const next = list.map((p) => {
      const k = unused.findIndex((o) => same(o, p));
      if (k < 0) return p.lag ? p : { source: p.source, type: p.type! };
      return unused.splice(k, 1)[0]!;
    });
    // Only the ones the column does not show: one it shows is in the text, so taking it out of the text removes it.
    next.push(...unused.filter((p) => !store.has(p.source) && refs.of(p.source) === undefined));
    if (next.length === old.length && next.every((p, i) => p === old[i])) return r;
    return writeField<R, readonly Predecessor[]>(r, writable!, next);
  };

  return {
    id: 'predecessors',
    header: options.header ?? msg.predecessorColumn,
    width: 120,
    value,
    parse: (text, r) => {
      if (text.trim() === value(r)) return value(r);
      try {
        return formatPredecessors(parsed(text), refs, how);
      } catch (err) {
        return err as Error;
      }
    },
    ...(writable !== undefined && { set }),
  };
}
