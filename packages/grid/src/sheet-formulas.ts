/**
 * Calculated columns as formulas of a sheet: `Expression` to what Excel reads, over the cells of the same row.
 *
 * A formula is written only where the sheet gives the value the grid shows. Three layers decide that:
 * - by column: a function without an equal in Excel, a column the sheet lacks, and kinds that do not mix leave the whole
 *   column as values (`NO`).
 * - by row: every cell the formula reads holds the grid's own value, and of the kind the formula was made for.
 * - by row: `checks`, for what depends on the numbers: Excel rounds no step to 15 digits, and the grid does.
 *
 * Empty is the other difference. Excel counts a blank cell as 0, and a formula cannot give a blank, so an empty result is
 * an empty text, which no arithmetic takes. Each `Term` therefore says by which tests its value is empty.
 */
import type { Expression, ExpressionFunction, Id, Scalar } from '@flowact/data';
import { columnLetter, type Cell, type StyledCell } from '@flowact/export';
import { timeOf, type Column } from './columns.ts';
import { columnsIn, compile } from './formula.ts';

declare const formulasBrand: unique symbol;
/** The `formulas` option of `gridSheet`: `sheetFormulas()` makes one. */
export type SheetFormulas = { readonly [formulasBrand]: true };

/** A record's row in the sheet. */
export interface SheetLine<R> {
  /** Its row number in the file, from 1. */
  readonly at: number;
  readonly id: Id;
  readonly record: R;
  readonly cells: Cell[];
}
/** What the option is inside: writes the formulas into the lines. */
export type WriteFormulas = <R>(lines: readonly SheetLine<R>[], columns: readonly Column<R>[]) => void;

type Kind = 'number' | 'text' | 'boolean' | 'date' | 'datetime';
interface Term<R> {
  /** Undefined for a value that is always empty, `mixed` for one that is a number in one row and a text in another. */
  readonly kind: Kind | 'mixed' | undefined;
  readonly text: string;
  /** Stands beside an operator without brackets. */
  readonly atom?: boolean;
  /** When the value is empty. Each of `cells` can be asked at any time, and each of `later` once those before are false. */
  readonly cells: readonly string[];
  readonly later?: readonly string[];
  /** `text` itself gives an empty text when the value is empty. */
  readonly safe?: boolean;
  readonly ref?: boolean;
  /** The number as Excel computes it. */
  readonly raw?: (r: R) => number | null;
}

/** Thrown for a column that stays as values. */
const NO = Symbol();
const no = (): never => {
  throw NO;
};
/** Stands for the row number. No text of a formula holds it: a constant with a control character is refused. */
const ROW = '\0';
/** Excel's limits: characters of a formula and of a text in it, functions inside functions, columns, characters of a cell. */
const [MAX_FORMULA, MAX_CONSTANT, MAX_DEPTH, MAX_COLUMNS, MAX_TEXT] = [8192, 255, 64, 16_384, 32_767];
const ISO = /^(\d{4})-(\d\d)-(\d\d)(T\d\d:\d\d:\d\d)?$/;
/** Before it Excel counts a day that never was. */
const FIRST_DAY = '1900-03-01';
/** Capital letters whose small form Excel may not know, or that have more than one. */
const ODD_LETTERS = /[^\0-\u024f\u0370-\u052f\P{Lu}]|[\u0130\u03a3]/u;

const any = (tests: readonly string[]): string => (tests.length > 1 ? `OR(${tests.join(',')})` : tests[0]!);
const beside = (t: { readonly text: string; readonly atom?: boolean }): string => (t.atom ? t.text : `(${t.text})`);
/** `text`, or `other` where a value it is made of is empty. */
const guard = (t: Pick<Term<never>, 'cells' | 'later'>, other: string, text: string): string => {
  let out = text;
  for (const test of [...(t.later ?? [])].reverse()) out = `IF(${test},${other},${out})`;
  return t.cells.length ? `IF(${any(t.cells)},${other},${out})` : out;
};
const mayBeEmpty = <R>(t: Term<R>): boolean => t.cells.length > 0 || t.later !== undefined;
/** The value with an empty text for empty. A blank cell alone would give 0. */
const whole = <R>(t: Term<R>): string => (t.safe ? t.text : guard(t, '""', t.text));
const wholeBeside = <R>(t: Term<R>): string => (t.safe || !mayBeEmpty(t) ? beside(t) : whole(t));
/** When one of the terms is empty. */
const either = <R>(terms: readonly Term<R>[]): Pick<Term<R>, 'cells' | 'later'> => {
  const later = [...new Set(terms.flatMap((t) => t.later ?? []))];
  return { cells: [...new Set(terms.flatMap((t) => t.cells))], ...(later.length && { later }) };
};
const isDate = <R>(t: Term<R>): boolean => t.kind === undefined || t.kind === 'date' || t.kind === 'datetime';
const isA = <R>(t: Term<R>, kind: Kind): boolean => t.kind === undefined || t.kind === kind;
/** The kind of a value that is one or the other. A date among others would show as its number. */
const unite = <R>(a: Term<R>, b: Term<R>): Term<R>['kind'] => (a.kind === undefined || a.kind === b.kind ? b.kind : b.kind === undefined ? a.kind : [a, b].some((t) => t.kind === 'date' || t.kind === 'datetime') ? no() : 'mixed');

const digits15 = (n: number): number => Number(n.toPrecision(15));
/** Equal as far as Excel shows and compares numbers, 15 digits. */
const same = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : Math.abs(a) < 1e307 && digits15(a) === digits15(b));
const numberOf = (v: unknown): number | null => (typeof v === 'number' ? v : null);

const MATH: Partial<Record<ExpressionFunction, readonly [sign: string, (a: number, b: number) => number | null]>> = {
  add: ['+', (a, b) => a + b],
  subtract: ['-', (a, b) => a - b],
  multiply: ['*', (a, b) => a * b],
  divide: ['/', (a, b) => (b === 0 ? null : a / b)],
  negate: ['-', (a) => -a],
  abs: ['', Math.abs],
};
const ORDER: Partial<Record<ExpressionFunction, string>> = { lessThan: '<', greaterThan: '>', atMost: '<=', atLeast: '>=' };

/** The kind of the value a cell holds, when it is the grid's own: `empty`, or undefined for any other content. */
function kindIn(v: Scalar | undefined, cell: Cell): Kind | 'empty' | undefined {
  const c = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
  if (v === null || v === undefined || v === '') return c === null || c === '' ? 'empty' : undefined;
  if (typeof v !== 'string') return c === v ? (typeof v as 'number' | 'boolean') : undefined;
  if (c === v) return v.length > MAX_TEXT ? undefined : 'text';
  const time = typeof c === 'string' || v < FIRST_DAY ? null : ISO.exec(v);
  return time ? (time[4] ? 'datetime' : 'date') : undefined;
}

/** The formula of one calculated column, with `ROW` for the row, and what has to hold in a row for it. Throws `NO`. */
function translate<R>(expression: Expression, cell: (id: string) => { readonly letter: string; readonly kind: Kind; readonly value: (r: R) => Scalar; readonly raw: (r: R) => number | null }): { readonly term: Term<R>; readonly checks: readonly ((r: R) => boolean)[] } {
  const checks: ((r: R) => boolean)[] = [];
  const readOf = (e: Expression) => compile<R>(e, (leaf) => (leaf.kind === 'column' ? cell(leaf.id).value : no()));
  const EMPTY: Term<R> = { kind: undefined, text: '""', atom: true, cells: ['TRUE'], safe: true, raw: () => null };
  const truth = (text: string, atom = true): Term<R> => ({ kind: 'boolean', text, atom, cells: [] });
  /** A value with its own empty text, such as that of an IF. */
  const safe = (kind: Term<R>['kind'], text: string, empty: boolean, raw: Term<R>['raw'], atom = true): Term<R> => ({ kind, text, atom, safe: true, cells: empty ? [`${beside({ text, atom })}=""`] : [], ...(raw && { raw }) });
  /** As a condition: an empty one is false. */
  const test = (e: Expression): string => {
    const t = emit(e);
    if (!isA(t, 'boolean')) no();
    return t.ref ? `${t.text}=TRUE` : guard(t, 'FALSE', t.text);
  };
  /** A date written as a text, where a date is meant. */
  const dated = (e: Expression, t: Term<R>): Term<R> => {
    const day = e.kind === 'value' && typeof e.value === 'string' && e.value >= FIRST_DAY && timeOf(e.value) ? ISO.exec(e.value) : null;
    return day && !day[4] ? { kind: 'date', text: `DATE(${day.slice(1, 4).map(Number).join(',')})`, atom: true, cells: [] } : t;
  };
  /** Two values to compare, and the check that 15 digits tell them apart as the grid does. */
  const sides = ([a, b]: readonly Expression[]): [Term<R>, Term<R>] => {
    let [s, t] = [emit(a!), emit(b!)];
    if (t.kind === 'date') s = dated(a!, s);
    if (s.kind === 'date') t = dated(b!, t);
    if (s.kind === 'mixed' || t.kind === 'mixed' || (s.kind && t.kind && s.kind !== t.kind)) no();
    const [x, y] = [readOf(a!), readOf(b!)];
    if (s.kind === 'number' && t.kind === 'number')
      checks.push((r) => {
        const [m, n] = [x(r), y(r)];
        return typeof m !== 'number' || typeof n !== 'number' || Math.sign(digits15(s.raw!(r)!) - digits15(t.raw!(r)!)) === Math.sign(m - n);
      });
    if (s.kind === 'text' && t.kind === 'text') checks.push((r) => !ODD_LETTERS.test(`${String(x(r))}${String(y(r))}`));
    return [s, t];
  };

  const emit = (e: Expression, inner = false): Term<R> => {
    const t = term(e, inner);
    // Checked at every step: a value asked about before it is used stands twice, so each step may double.
    if (t.text.length + [...t.cells, ...(t.later ?? [])].join().length > MAX_FORMULA) no();
    return t;
  };
  const term = (e: Expression, inner: boolean): Term<R> => {
    if (e.kind === 'total') return no();
    if (e.kind === 'column') {
      const { letter, kind, raw } = cell(e.id);
      return { kind, text: letter + ROW, atom: true, ref: true, cells: [`${letter}${ROW}=""`], raw };
    }
    if (e.kind === 'value') {
      const v = e.value;
      if (v === null || v === '') return EMPTY;
      if (typeof v === 'boolean') return truth(v ? 'TRUE' : 'FALSE');
      if (typeof v === 'number') return digits15(v) === v && Math.abs(v) < 1e307 ? { kind: 'number', text: String(v || 0).toUpperCase(), atom: v >= 0, cells: [], raw: () => v } : no();
      // eslint-disable-next-line no-control-regex
      return v.length > MAX_CONSTANT || /[\0-\x1f\x7f]/.test(v) ? no() : { kind: 'text', text: `"${v.replaceAll('"', '""')}"`, atom: true, cells: [] };
    }
    const { fn, args } = e;
    const math = MATH[fn];
    if (math) {
      const terms = args.map((a) => emit(a, true));
      if (!terms.every((t) => isA(t, 'number'))) no();
      const [sign, compute] = math;
      const [a, b] = terms as [Term<R>, Term<R> | undefined];
      const raw = (r: R): number | null => {
        const [x, y] = [a.raw!(r), b ? b.raw!(r) : 0];
        return x === null || y === null ? null : compute(x, y);
      };
      if (!inner) {
        const read = readOf(e);
        checks.push((r) => same(raw(r), numberOf(read(r))));
      }
      const empty = either(terms);
      const zero = fn === 'divide' && args[1]!.kind !== 'value' ? [`${beside(b!)}=0`] : [];
      if (fn === 'divide' && args[1]!.kind === 'value' && args[1]!.value === 0) return EMPTY;
      const later = [...(empty.later ?? []), ...zero];
      return { kind: 'number', text: fn === 'abs' ? `ABS(${a.text})` : b ? `${beside(a)}${sign}${beside(b)}` : `${sign}${beside(a)}`, atom: fn === 'abs', cells: empty.cells, ...(later.length && { later }), raw };
    }
    const order = ORDER[fn];
    if (order) {
      const [a, b] = sides(args);
      // A text stands in another order in each language of Excel.
      if (a.kind === 'text' || b.kind === 'text') no();
      const empty = either([a, b]);
      return truth(guard(empty, 'FALSE', `${beside(a)}${order}${beside(b)}`), empty.cells.length > 0 || empty.later !== undefined);
    }
    switch (fn) {
      case 'equals':
      case 'notEquals': {
        const [a, b] = sides(args);
        const not = fn === 'notEquals';
        // Case goes as in the grid. `=` would follow the language of Excel for accents and widths.
        if (a.kind === 'text' || b.kind === 'text') {
          const text = `EXACT(LOWER(${a.text}),LOWER(${b.text}))`;
          return truth(not ? `NOT(${text})` : text);
        }
        return truth(`${wholeBeside(a)}${not ? '<>' : '='}${wholeBeside(b)}`, false);
      }
      case 'join': {
        const terms = args.map((a) => {
          const t = emit(a);
          if (t.kind === 'number') {
            // A fraction takes the decimal sign of whoever opens the file.
            const read = readOf(a);
            checks.push((r) => {
              const n = read(r);
              return typeof n !== 'number' || (Number.isInteger(n) && Math.abs(n) < 1e15);
            });
          } else if (!isA(t, 'text')) no();
          return t;
        });
        return safe('text', terms.map((t) => (t.kind === 'number' ? wholeBeside(t) : beside(t))).join('&'), terms.every(mayBeEmpty), undefined, false);
      }
      case 'if': {
        const when = test(args[0]!);
        const [yes, other] = [emit(args[1]!), args[2] ? emit(args[2]) : EMPTY];
        const so = readOf(args[0]!);
        return safe(unite(yes, other), `IF(${when},${whole(yes)},${whole(other)})`, mayBeEmpty(yes) || mayBeEmpty(other), (r) => (so(r) === true ? yes : other).raw?.(r) ?? null);
      }
      case 'and':
      case 'or':
        return truth(`${fn.toUpperCase()}(${args.map(test).join(',')})`);
      case 'not':
        return truth(`NOT(${test(args[0]!)})`);
      case 'round': {
        const t = emit(args[0]!);
        const digits = args[1] ?? { kind: 'value', value: 0 };
        if (!isA(t, 'number') || digits.kind !== 'value' || !Number.isInteger(digits.value) || Math.abs(digits.value as number) > 15) return no();
        const by = 10 ** (digits.value as number);
        // Half way, and with digits past the 15th: which way Excel goes is not certain.
        checks.push((r) => {
          const n = t.raw!(r);
          return n === null || digits15(n) === n || Math.abs((Math.abs(n * by) % 1) - 0.5) > 1e-9;
        });
        const read = readOf(e);
        return { ...t, kind: 'number', text: `ROUND(${t.text},${String(digits.value)})`, atom: true, safe: false, ref: false, raw: (r) => numberOf(read(r)) };
      }
      case 'min':
      case 'max': {
        const name = fn.toUpperCase();
        const terms = args.map((a) => emit(a)).filter((t) => t.kind !== undefined);
        if (!terms.length || terms.some((t) => t.kind !== terms[0]!.kind || !(isA(t, 'number') || isDate(t)))) no();
        const { kind } = terms[0]!;
        const raw = (r: R): number | null => {
          const values = terms.flatMap((t) => t.raw?.(r) ?? []);
          return values.length ? Math[fn](...values) : null;
        };
        // Both pass over an empty cell, yet not over an empty text that a formula inside them gives.
        if (terms.every((t) => t.ref || !mayBeEmpty(t))) return { kind, text: `${name}(${terms.map((t) => t.text).join(',')})`, atom: true, cells: terms.every((t) => t.ref) ? [terms.length > 1 ? `AND(${terms.map((t) => t.cells[0]).join(',')})` : terms[0]!.cells[0]!] : [], raw };
        return terms.reduce((a, b) => {
          const both = `${name}(${a.text},${b.text})`;
          const second = mayBeEmpty(b) ? guard(b, whole(a), both) : both;
          const t = safe(kind, mayBeEmpty(a) ? guard(a, whole(b), second) : second, mayBeEmpty(a) && mayBeEmpty(b), raw);
          if (t.text.length > MAX_FORMULA) no();
          return t;
        });
      }
      case 'ifEmpty': {
        const [t, other] = [emit(args[0]!), emit(args[1]!)];
        return mayBeEmpty(t) ? safe(unite(t, other), guard(t, whole(other), t.text), mayBeEmpty(other), (r) => t.raw?.(r) ?? other.raw?.(r) ?? null) : t;
      }
      case 'isEmpty': {
        const t = emit(args[0]!);
        return t.later ? truth(`${whole(t)}=""`, false) : t.cells.length ? truth(any(t.cells), t.cells.length > 1) : truth('FALSE');
      }
      case 'days': {
        const [a, b] = args.map((x) => dated(x, emit(x))) as [Term<R>, Term<R>];
        if (!isDate(a) || !isDate(b)) no();
        const day = (t: Term<R>): string => (t.kind === 'datetime' ? `INT(${t.text})` : beside(t));
        const read = readOf(e);
        return { kind: 'number', text: `${day(b)}-${day(a)}`, ...either([a, b]), raw: (r) => numberOf(read(r)) };
      }
      case 'addDays': {
        const [d, n] = [dated(args[0]!, emit(args[0]!)), emit(args[1]!)];
        if (!isDate(d) || !isA(n, 'number')) no();
        const [read, count, from] = [readOf(e), readOf(args[1]!), readOf(args[0]!)];
        checks.push((r) => {
          const [v, c, f] = [read(r), count(r), from(r)];
          const empty = c === null || c === '' || f === null || f === '';
          // Out of the years a cell can hold, or a step whose last digits make another day of it.
          return empty ? v === null : typeof v === 'string' && v >= FIRST_DAY && Math.trunc(n.raw!(r)!) === Math.trunc(c as number);
        });
        const step = args[1]!.kind === 'value' && Number.isInteger(args[1]!.value) ? beside(n) : `TRUNC(${n.text})`;
        return { kind: d.kind, text: `${beside(d)}+${step}`, ...either([d, n]) };
      }
      default:
        return no();
    }
  };
  return { term: emit(expression), checks };
}

/** Brackets open at once, those in a text too, which only makes it refuse sooner. */
function depthOf(text: string): number {
  let [deep, most] = [0, 0];
  for (const ch of text) if (ch === '(') most = Math.max(most, ++deep);
    else if (ch === ')') deep--;
  return most;
}

const write: WriteFormulas = (lines, columns) => {
  if (columns.length > MAX_COLUMNS) return;
  const kinds = new Map<number, Kind>();
  /** The kind of a column's values: of the first one the sheet holds as it is, else by its type. */
  const kindAt = (d: number): Kind => {
    let kind = kinds.get(d);
    if (!kind) {
      const col = columns[d]!;
      for (const line of lines) {
        const k = kindIn(col.value(line.record), line.cells[d]!);
        if (k && k !== 'empty') {
          kind = k;
          break;
        }
      }
      kinds.set(d, (kind ??= col.type === 'number' || col.type === 'date' ? col.type : 'text'));
    }
    return kind;
  };
  const places = new Map<string, number>();
  columns.forEach((c, d) => void (places.has(c.id) || places.set(c.id, d)));
  type R = (typeof lines)[number]['record'];
  /** By column, the records whose cell is a formula, and what it gives: a formula that reads the cell gets that, with every digit. Undefined while the column is being made. */
  const done = new Map<number, { readonly rows: Set<R>; raw?: ((r: R) => number | null) | undefined } | undefined>();
  const fill = (col: (typeof columns)[number], d: number): void => {
    if (!col.expression || done.has(d)) return;
    done.set(d, undefined);
    const own: NonNullable<ReturnType<typeof done.get>> = { rows: new Set() };
    let made: ReturnType<typeof translate<R>>;
    const place = (id: string): number => places.get(id) ?? no();
    let formula: string;
    try {
      made = translate(col.expression, (id) => {
        const at = place(id);
        const column = columns[at]!;
        fill(column, at);
        const source = column.expression ? (done.get(at) ?? no()) : undefined;
        return { letter: columnLetter(at), kind: kindAt(at), value: (r) => column.value(r) ?? null, raw: (r) => (source?.rows.has(r) ? (source.raw?.(r) ?? null) : numberOf(column.value(r))) };
      });
      formula = whole(made.term);
      if (depthOf(formula) > MAX_DEPTH) no();
    } catch (e) {
      if (e === NO) return void done.set(d, own);
      throw e;
    }
    own.raw = made.term.raw;
    const reads = columnsIn(col.expression).map(place);
    const { kind } = made.term;
    for (const { at, record, cells } of lines) {
      const fits = (to: number, wanted: Term<never>['kind']): boolean => {
        const v = columns[to]!.value(record);
        const k = kindIn(v, cells[to]!);
        return k === 'empty' || (k !== undefined && columns[to]!.fault?.(v) === undefined && (wanted === 'mixed' ? k !== 'date' && k !== 'datetime' : k === wanted));
      };
      const text = formula.replaceAll(ROW, String(at));
      if (text.length > MAX_FORMULA || !fits(d, kind) || !reads.every((to) => fits(to, kindAt(to))) || !made.checks.every((check) => check(record))) continue;
      const cell = cells[d]!;
      const styled: StyledCell = cell !== null && typeof cell === 'object' && 'value' in cell ? cell : { value: cell };
      cells[d] = { ...styled, value: styled.value ?? '', formula: text };
      own.rows.add(record);
    }
    done.set(d, own);
  };
  columns.forEach(fill);
};

/**
 * The `formulas` option of `gridSheet` and `ganttSheet`: the calculated columns (`gridCalculated`) as formulas over the
 * cells of their row, with the value as the result. A cell whose formula could give another value than the grid stays a
 * value. Only a bundle that imports it holds the code.
 */
export const sheetFormulas = (): SheetFormulas => write as unknown as SheetFormulas;
