/**
 * Calculated columns and calculated pivot values. Design:
 *
 * An expression is a tree of plain data (`Expression` of @flowact/data) that names columns by id, so a renamed header or
 * a translated grid keeps every formula. Its text, with headers in brackets, is made for the dialog and never stored.
 * `ColumnState.calculated` holds the columns: id, header, tree, and how the column totals. `GridPivot.calculated` holds
 * the values of a pivot, whose tree reads columns only inside aggregates. Both are read as untrusted data: a bounded
 * number of them, each of bounded depth and size, and one that is malformed is dropped.
 *
 * A calculated column becomes an ordinary `ColumnDef` with a `value`, put after the app's own columns before anything
 * else reads them. So each part below gets the same value the same way, and none knows that it was calculated:
 * - sort, group, pivot level: `value`. Filter, set list, search: `value` and the screen text, by the kind of the result.
 * - totals: sum, avg, min, max or count of the values; or `totals`, the formula once over the sums of its columns,
 *   which is an `aggregate` function and so a pivot's `'own'` value too.
 * - copy, CSV, XLSX: `value`. Saved view: part of the state. First view: the same call without a DOM.
 * - Gantt: its table is this grid, so the option and the state are enough.
 * - range mode: the rows received show their values. To sort, filter and group, the server gets the trees in
 *   `ServerQuery.calculated`, each after those it is made of, only when `QuerySupport.calculated` has every function in
 *   them and the server knows their columns. Else the column is refused, as any other the server does not take.
 *
 * Kinds: number, text, date (ISO text) and boolean, told from the tree, so a column gets its filter without a question.
 * Empty: arithmetic with an empty value is empty, and so is a division by zero, in a cell, a total and a pivot alike.
 * Errors are values: `#REF!` for a column that is gone or a circle, `#VALUE!` for a wrong kind of value. They sort,
 * group and export as that text, no total counts them, and the screen shows a sentence in their place.
 *
 * Nothing here is in a grid that does not pass `gridCalculated`: the grid only calls the function it is given.
 */
import type { AggregateFn, CalculatedField, Expression, FilterNode, QuerySupport, Scalar, ServerQuery } from '@flowact/data';
import type { DurationUnits } from '@flowact/time-editor';
import { adoptStyle } from './adopt-style.ts';
import { localText, resolveColumn, type Column, type ColumnDef, type ColumnState, type LocalText } from './columns.ts';
import { columnsIn, compile, Fault, kindOf, Names, nodesOf, NO_COLUMN, parseExpression, readFormula, tidy, writeFormula, WRONG_KIND, type FormulaError, type FormulaKind, type Reader } from './formula.ts';
import { DEFAULT_CALCULATED_MESSAGES, DEFAULT_MESSAGES, type CalculatedMessages, type GridMessages } from './messages.ts';
import { formulaItems, valueList } from './parts/formula.ts';

/** A column a user made out of other columns, as `ColumnState.calculated` keeps it. */
export interface CalculatedColumn {
  /** Its column id, which no column of the app has. */
  readonly id: string;
  readonly header: string;
  readonly expression: Expression;
  /** Its total in group rows and the summary row: an aggregate of its values, or `totals`, the expression over the sums of its columns, as for a ratio. Default none. */
  readonly total?: AggregateFn | 'totals';
}

/** A value of a pivot made out of aggregates, as in `sum([Revenue]) / sum([Hours])`. */
export interface CalculatedValue {
  readonly header: string;
  readonly expression: Expression;
}

export interface GridCalculatedOptions {
  /** True shows calculated columns and lets no user add, change or remove one. Default false. */
  readonly locked?: boolean;
}

declare const calculatedBrand: unique symbol;
/** The `calculatedColumns` option's type, a function whose shape is internal: `gridCalculated` makes one. */
export type GridCalculated = ((internal: never) => unknown) & { readonly [calculatedBrand]: true };

export const MAX_CALCULATED = 50;
const MAX_NAME = 200;
const TOTAL = new Set<unknown>(['sum', 'avg', 'min', 'max', 'count', 'totals']);

const STYLE = '.fs-grid-cell.fs-grid-fault{--fs-grid-cell-fg:var(--fs-grid-error,var(--fs-danger,#b91c1c));font-style:italic}';

/** What the calculation reads of its grid. */
export interface CalcContext {
  readonly zone: string;
  readonly msgs: Required<GridMessages> & Partial<CalculatedMessages>;
  readonly loc?: LocalText | undefined;
  readonly units?: DurationUnits | undefined;
  /** Absent without a DOM. */
  readonly container?: HTMLElement;
}
/** The calculated columns of one state over the app's columns. Internal. */
export interface Calculation<R> {
  /** Those the state holds, without the malformed ones. */
  readonly columns: readonly CalculatedColumn[];
  /** The app's columns, then these. */
  readonly defs: readonly ColumnDef<R>[];
  /** The server's support with the calculated columns it can compute among its keys. */
  support(given: QuerySupport | undefined): QuerySupport | undefined;
  /** The calculated columns that `query`, or the columns `more`, name, each after those it is made of. Null when the server does not take one of them. */
  sent(query: Pick<ServerQuery, 'sort' | 'filters' | 'group'> & { readonly where?: FilterNode | undefined }, support: QuerySupport | undefined, more?: readonly string[]): readonly CalculatedField[] | null;
  /** Whether the server computes an expression. */
  takes(e: Expression, support: QuerySupport | undefined): boolean;
  /** The calculated values of a pivot, out of untrusted data. RangeError when one names a column that is not there. */
  values(raw: unknown): readonly (CalculatedValue & { readonly reads: readonly string[]; readonly compute: (records: readonly R[]) => number | null })[];
  readonly items: typeof formulaItems;
  readonly valueList: typeof valueList;
  readonly names: Names;
  readonly msgs: CalculatedMessages;
  readonly locked: boolean;
  /** Whether a column is, or is made of, the calculated column `id`. */
  leadsTo(from: string, id: string): boolean;
  kind(e: Expression): FormulaKind | undefined;
  /** The column `id` among other calculated columns over the same ones of the app. */
  tried(columns: readonly CalculatedColumn[], id: string): Column<R>;
}
export type Calculate = <R>(given: readonly ColumnDef<R>[], raw: unknown, context: CalcContext) => Calculation<R>;

/** The calculated columns of a state out of untrusted data. One of a malformed tree, or of an id in use, is dropped. */
function parseCalculated(raw: unknown, taken: ReadonlySet<string>): readonly CalculatedColumn[] {
  const out: CalculatedColumn[] = [];
  const seen = new Set(taken);
  for (const item of Array.isArray(raw) ? raw.slice(0, MAX_CALCULATED) : []) {
    const { id, header, expression: tree, total } = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !id || id.length > MAX_NAME || id.startsWith('fs-') || seen.has(id) || typeof header !== 'string') continue;
    const expression = parseExpression(tree, false);
    if (!expression) continue;
    seen.add(id);
    out.push({ id, header: header.slice(0, MAX_NAME), expression, ...(TOTAL.has(total) && { total: total as AggregateFn }) });
  }
  return out;
}

/** The calculated values of a pivot out of untrusted data. */
export const parseValues = (raw: unknown): readonly CalculatedValue[] =>
  (Array.isArray(raw) ? raw.slice(0, MAX_CALCULATED) : []).flatMap((item: unknown): CalculatedValue[] => {
    const { header, expression: tree } = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const expression = parseExpression(tree, true);
    return expression && typeof header === 'string' ? [{ header: header.slice(0, MAX_NAME), expression }] : [];
  });

const written = (v: ReturnType<Reader<never>>): Scalar => (v instanceof Fault ? v.code : v);

/** An aggregate over records as the grid's own: number values, or for a count every value that is not empty. */
function total<R>(fn: AggregateFn | 'countUnique', read: Reader<R>, none: number | null): Reader<readonly R[]> {
  return (records) => {
    const seen = new Set<Scalar>();
    let n = 0;
    let acc: number | null = null;
    for (const r of records) {
      const v = read(r);
      if (v instanceof Fault || v === null || v === '') continue;
      if (fn === 'count') n++;
      else if (fn === 'countUnique') seen.add(v);
      else if (typeof v === 'number' && Number.isFinite(v)) {
        n++;
        acc = acc === null ? v : fn === 'min' ? Math.min(acc, v) : fn === 'max' ? Math.max(acc, v) : acc + v;
      }
    }
    if (fn === 'count') return n;
    if (fn === 'countUnique') return seen.size;
    if (fn === 'avg') return acc === null ? null : tidy(acc / n);
    return acc === null ? (fn === 'sum' ? none : null) : tidy(acc);
  };
}

function whereKeys(node: FilterNode | undefined): readonly string[] {
  return !node ? [] : node.kind === 'condition' ? [node.key] : node.nodes.flatMap(whereKeys);
}

const calculate = <R>(given: readonly ColumnDef<R>[], raw: unknown, context: CalcContext, locked: boolean): Calculation<R> => {
  const { zone, msgs: texts, loc, units, container } = context;
  const msgs: CalculatedMessages = { ...DEFAULT_CALCULATED_MESSAGES, ...Object.fromEntries(Object.keys(DEFAULT_CALCULATED_MESSAGES).flatMap((k) => (texts[k as keyof CalculatedMessages] === undefined ? [] : [[k, texts[k as keyof CalculatedMessages]]]))) };
  const own = new Map(given.map((d) => [d.id, d]));
  const columns = parseCalculated(raw, new Set(own.keys()));
  const made = new Map(columns.map((c) => [c.id, c]));
  const names = new Names([...given, ...columns]);
  if (container && columns.length) adoptStyle(container, STYLE);

  const reads = new Map(columns.map((c) => [c.id, columnsIn(c.expression)]));
  const leadsTo = (from: string, id: string, seen = new Set<string>()): boolean => {
    if (from === id) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (reads.get(from) ?? []).some((next) => leadsTo(next, id, seen));
  };
  /** Why a calculated column has no value in any row: a column it needs is not there, or leads back to it. */
  const problems = new Map<string, string | null>();
  const problemOf = (id: string): string | null => {
    let why = problems.get(id);
    if (why !== undefined) return why;
    const ids = reads.get(id)!;
    const gone = ids.find((x) => !own.has(x) && !made.has(x));
    if (gone !== undefined) why = msgs.formulaFault('column', gone);
    else if (ids.some((x) => leadsTo(x, id))) why = msgs.formulaFault('circle');
    else why = ids.filter((x) => made.has(x)).map(problemOf).find((x) => x !== null) ?? null;
    problems.set(id, why);
    return why;
  };

  const resolved = new Map<string, Column<R>>();
  const resolvedOf = (def: ColumnDef<R>): Column<R> => {
    let c = resolved.get(def.id);
    if (!c) resolved.set(def.id, (c = resolveColumn(def, zone, texts, loc, units)));
    return c;
  };
  /** Counts the readings from outside. */
  let reading = 0;
  const readers = new Map<string, Reader<R>>();
  const readerOf = (id: string): Reader<R> => {
    let read = readers.get(id);
    if (read) return read;
    const def = own.get(id);
    const column = made.get(id);
    if (def) {
      const { value } = resolvedOf(def);
      read = (r) => value(r) ?? null;
    } else if (!column || problemOf(id) !== null) read = () => NO_COLUMN;
    else {
      const now = compile<R>(column.expression, (e) => (e.kind === 'column' ? readerOf(e.id) : () => WRONG_KIND));
      // Computed once a record in one reading, or a chain of columns that each read the last one twice would double at
      // every link. Not longer: a column of the app may read more than its record, such as the dates of a summary task.
      let [at, of, v]: [number, R | undefined, ReturnType<typeof now>] = [-1, undefined, null];
      read = (r) => {
        if (at !== reading || of !== r) [v, at, of] = [now(r), reading, r];
        return v;
      };
    }
    readers.set(id, read);
    return read;
  };
  /** A calculated column's formula over the sums of its columns; a column in it that totals this way too is computed so as well. */
  const overTotals = (column: CalculatedColumn, records: readonly R[], done = new Map<string, ReturnType<Reader<R>>>()): ReturnType<Reader<R>> => {
    reading++;
    if (problemOf(column.id) !== null) return NO_COLUMN;
    return compile<readonly R[]>(column.expression, (e) => (all) => {
      if (e.kind !== 'column') return WRONG_KIND;
      let v = done.get(e.id);
      if (v === undefined) {
        const inner = made.get(e.id);
        v = inner?.total === 'totals' ? overTotals(inner, all, done) : total('sum', readerOf(e.id), null)(all);
        done.set(e.id, v);
      }
      return v;
    })(records);
  };
  const numberOf = (v: ReturnType<Reader<R>>): number | null => (typeof v === 'number' ? tidy(v) : null);

  const kinds = new Map<string, FormulaKind | undefined>();
  const columnKind = (id: string): FormulaKind | undefined => {
    const def = own.get(id);
    if (def) return def.time || def.type === 'date' ? 'date' : def.duration || def.type === 'number' ? 'number' : 'text';
    if (!kinds.has(id)) {
      kinds.set(id, undefined);
      const c = made.get(id);
      if (c) kinds.set(id, kindOf(c.expression, columnKind));
    }
    return kinds.get(id);
  };

  const defs = columns.map((c): ColumnDef<R> => {
    const kind = columnKind(c.id);
    const read = readerOf(c.id);
    const problem = problemOf(c.id);
    const fault = (v: Scalar): string | undefined => (v === NO_COLUMN.code ? (problem ?? undefined) : v === WRONG_KIND.code ? msgs.formulaFault('value') : undefined);
    const def: ColumnDef<R> & Pick<Column<R>, 'fault' | 'about' | 'expression'> = {
      id: c.id,
      header: c.header,
      type: kind === 'number' || kind === 'date' ? kind : kind === 'boolean' ? 'set' : 'text',
      ...(kind === 'number' && { align: 'end' }),
      ...(kind === 'boolean' && { options: [true, false] }),
      // Where no column groups, as in a Gantt, neither does this one.
      groupable: given.some((d) => d.groupable !== false),
      value: (r) => {
        reading++;
        return written(read(r));
      },
      fault,
      expression: c.expression,
      about: msgs.calculatedColumn(writeFormula(c.expression, names)),
      cellClass: (v) => (fault(v) === undefined ? undefined : 'fs-grid-fault'),
      ...(c.total && { aggregate: c.total === 'totals' ? (records) => numberOf(overTotals(c, records)) : c.total }),
    };
    return def;
  });

  const takes = (e: Expression, s: QuerySupport | undefined): boolean => {
    const functions = s?.calculated?.functions ?? [];
    for (const n of nodesOf(e)) {
      if (n.kind === 'call' && !functions.includes(n.fn)) return false;
      if (n.kind === 'column' && !served(n.id, s)) return false;
    }
    return s?.calculated !== undefined;
  };
  const served = (id: string, s: QuerySupport | undefined): boolean => {
    const c = made.get(id);
    if (c) return problemOf(id) === null && takes(c.expression, s);
    return own.has(id) && s !== undefined && (s.sort.includes(id) || Object.hasOwn(s.filter, id));
  };

  return {
    columns,
    defs: columns.length ? [...given, ...defs] : given,
    names,
    msgs,
    locked,
    items: formulaItems,
    valueList,
    leadsTo,
    takes,
    kind: (e) => kindOf(e, columnKind),
    tried: (next, id) => resolveColumn(calculate(given, next, context, locked).defs.find((d) => d.id === id)!, zone, texts, loc, units),
    support(s) {
      const mine = s?.calculated;
      const ids = mine ? columns.filter((c) => served(c.id, s)).map((c) => c.id) : [];
      if (!s || !mine || !ids.length) return s;
      const each = <T>(v: T): Record<string, T> => Object.fromEntries(ids.map((id) => [id, v]));
      return {
        ...s,
        sort: [...s.sort, ...ids],
        filter: { ...s.filter, ...each(mine.filter) },
        ...(s.group && mine.group && { group: { ...s.group, keys: { ...s.group.keys, ...each(mine.group) } } }),
      };
    },
    sent(q, s, more = []) {
      const out = new Map<string, CalculatedField>();
      const add = (id: string): boolean => {
        const c = made.get(id);
        if (!c || out.has(id)) return true;
        if (!served(id, s) || !reads.get(id)!.every(add)) return false;
        out.set(id, { id, expression: c.expression });
        return true;
      };
      const ids = [...q.sort.map((x) => x.col), ...Object.keys(q.filters), ...whereKeys(q.where), ...(q.group ?? []).map((g) => g.col), ...more];
      return ids.every(add) ? [...out.values()] : null;
    },
    values: (input) =>
      parseValues(input).map(({ header, expression }) => {
        const ids = columnsIn(expression);
        for (const id of ids) if (!own.has(id) && !made.has(id)) throw new RangeError(`pivot names no column "${id}"`);
        // A sum of no records is 0, as the sums of a pivot are.
        const read = compile<readonly R[]>(expression, (e) => (e.kind === 'total' ? total(e.fn, compile(e.of, (c) => (c.kind === 'column' ? readerOf(c.id) : () => WRONG_KIND)), 0) : () => WRONG_KIND));
        return { header, expression, reads: ids, compute: (records) => numberOf((reading++, read(records))) };
      }),
  };
};

/**
 * The `calculatedColumns` option: columns a user makes out of the others, from the column menu. They are part of
 * `ColumnState`, so a saved view has them. Only a bundle that imports it holds the code.
 */
export const gridCalculated = ({ locked = false }: GridCalculatedOptions = {}): GridCalculated =>
  (<R>(given: readonly ColumnDef<R>[], raw: unknown, context: CalcContext) => calculate(given, raw, context, locked)) as unknown as GridCalculated;

/**
 * The columns with the calculated ones of a column state after them, for what reads columns beside the grid: the pivot
 * and filter panels, and `selectedSeries`. `zone` is the grid's; default the runtime's.
 */
export function calculatedColumns<R>(columns: readonly ColumnDef<R>[], state: Pick<ColumnState, 'calculated'> | undefined, options: { readonly zone?: string; readonly locale?: string } = {}): readonly ColumnDef<R>[] {
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return calculate(columns, state?.calculated, { zone, msgs: DEFAULT_MESSAGES, loc: options.locale === undefined ? undefined : localText({ locale: options.locale }) }, true).defs;
}

/**
 * A formula text over `columns` as an `Expression`, or the error and its place. `for: 'pivot'` reads a pivot value,
 * whose columns stand in aggregates. The circle a column would make with itself shows only in the grid.
 */
export const parseFormula = (text: string, columns: readonly Pick<ColumnDef<never>, 'id' | 'header'>[], options: { readonly for?: 'column' | 'pivot' } = {}): { readonly expression: Expression } | { readonly error: FormulaError } =>
  readFormula(text, new Names(columns), options.for === 'pivot');

/** An `Expression` as the text a user reads, its columns by their headers. */
export const formulaText = (expression: Expression, columns: readonly Pick<ColumnDef<never>, 'id' | 'header'>[]): string => writeFormula(expression, new Names(columns));
