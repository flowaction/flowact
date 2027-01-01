/** The language of calculated columns and pivot values: text to an `Expression` and back, its checks, and its values. DOM-free. */
import type { AggregateFn, Expression, ExpressionFunction, Scalar } from '@flowact/data';
import { timeOf, timeText } from './columns.ts';

/** The result kinds of an expression. */
export type FormulaKind = 'number' | 'text' | 'date' | 'boolean';

/** Why a formula text is refused, and the part of it, [from, to), that is to blame. */
export interface FormulaError {
  /**
   * `empty`: no text. `syntax`: the text stops making sense at `from`. `column`, `function`: a name nobody has.
   * `arguments`: too few or too many for the function. `circle`: the column would be made of itself. `total`: an
   * aggregate in a column, which reads one record. `single`: a column outside an aggregate in a pivot value. `size`: too long or too deep.
   */
  readonly kind: 'empty' | 'syntax' | 'column' | 'function' | 'arguments' | 'circle' | 'total' | 'single' | 'size';
  readonly from: number;
  readonly to: number;
  /** That part of the text. */
  readonly text: string;
}

/** An error as a value: what a cell holds when its formula has no answer. Written as a spreadsheet writes it. */
export class Fault {
  readonly code: string;
  constructor(code: string) {
    this.code = code;
  }
}
/** A column that is not there, or a circle of columns. */
export const NO_COLUMN = new Fault('#REF!');
/** A value of the wrong kind, such as a text in a sum. */
export const WRONG_KIND = new Fault('#VALUE!');

export type Result = Scalar | Fault;
/** An expression made ready: its value for a record, or for the records of a total. */
export type Reader<X> = (x: X) => Result;

const MAX_TEXT = 4000;
const MAX_DEPTH = 64;
const MAX_NODES = 1000;
const DAY = 86_400_000;

const isEmpty = (v: Result): v is null | '' => v === null || v === '';
/** Without the digits binary fractions add, as in 0.1 + 0.2. What is no number a cell can hold, such as x / 0, is empty. */
export const tidy = (n: number): number | null => (Number.isInteger(n) ? n : Number.isFinite(n) ? Number(n.toPrecision(15)) : null);

type Make = <X>(args: readonly Reader<X>[]) => Reader<X>;
/** A function of values, empty when one of them is. */
const strict =
  <T>(kind: (v: Result) => v is T & Result, f: (...v: T[]) => Result): Make =>
  (args) =>
  (x) => {
    const values: T[] = [];
    let empty = false;
    for (const read of args) {
      const v = read(x);
      if (v instanceof Fault) return v;
      if (isEmpty(v)) empty = true;
      else if (kind(v)) values.push(v);
      else return WRONG_KIND;
    }
    return empty ? null : f(...values);
  };
const isNumber = (v: Result): v is number => typeof v === 'number';
const math = (f: (a: number, b: number) => number): Make => strict(isNumber, (a, b) => tidy(f(a!, b!)));
/** Any values, empty ones too, unless one is an error. */
const plain =
  (f: (...v: Scalar[]) => Result): Make =>
  (args) =>
  (x) => {
    const values: Scalar[] = [];
    for (const read of args) {
      const v = read(x);
      if (v instanceof Fault) return v;
      values.push(v);
    }
    return f(...values);
  };
const same = (a: Scalar, b: Scalar): boolean => (isEmpty(a) || isEmpty(b) ? isEmpty(a) && isEmpty(b) : typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b);
/** An order, false where a side is empty. Dates compare as the ISO text they are. */
const order = (f: (a: Scalar & {}, b: Scalar & {}) => boolean): Make => plain((a, b) => (isEmpty(a!) || isEmpty(b!) ? false : typeof a === typeof b ? f(a!, b!) : WRONG_KIND));
const extreme = (less: boolean): Make =>
  plain((...v) => {
    let best: Scalar = null;
    for (const x of v) {
      if (isEmpty(x)) continue;
      if (best !== null && typeof best !== typeof x) return WRONG_KIND;
      if (best === null || (less ? x! < best : x! > best)) best = x;
    }
    return best;
  });
/** Stops at the first argument that is `stop`. An empty one counts as false. */
const logic = (stop: boolean): Make => (args) => (x) => {
  for (const read of args) {
    const v = read(x);
    if (v instanceof Fault) return v;
    if (!isEmpty(v) && typeof v !== 'boolean') return WRONG_KIND;
    if ((v === true) === stop) return stop;
  }
  return !stop;
};
const textOf = (v: Scalar): string => (v === null ? '' : String(v));
const wallOf = (v: string): number | undefined => timeOf(v)?.wall;
const isText = (v: Result): v is string => typeof v === 'string';

interface Spec {
  /** The fewest and the most arguments. */
  readonly args: readonly [number, number];
  /** The kind of the result, or from which argument on they say it. */
  readonly kind: FormulaKind | number;
  readonly make: Make;
  /** An operator: its sign and how tightly it binds. */
  readonly sign?: readonly [string, number];
}
const MANY = 50;
const SPECS: Readonly<Record<ExpressionFunction, Spec>> = {
  equals: { args: [2, 2], kind: 'boolean', make: plain((a, b) => same(a!, b!)), sign: ['=', 1] },
  notEquals: { args: [2, 2], kind: 'boolean', make: plain((a, b) => !same(a!, b!)), sign: ['<>', 1] },
  lessThan: { args: [2, 2], kind: 'boolean', make: order((a, b) => a < b), sign: ['<', 1] },
  greaterThan: { args: [2, 2], kind: 'boolean', make: order((a, b) => a > b), sign: ['>', 1] },
  atMost: { args: [2, 2], kind: 'boolean', make: order((a, b) => a <= b), sign: ['<=', 1] },
  atLeast: { args: [2, 2], kind: 'boolean', make: order((a, b) => a >= b), sign: ['>=', 1] },
  join: { args: [2, 2], kind: 'text', make: plain((a, b) => textOf(a!) + textOf(b!)), sign: ['&', 2] },
  add: { args: [2, 2], kind: 'number', make: math((a, b) => a + b), sign: ['+', 3] },
  subtract: { args: [2, 2], kind: 'number', make: math((a, b) => a - b), sign: ['-', 3] },
  multiply: { args: [2, 2], kind: 'number', make: math((a, b) => a * b), sign: ['*', 4] },
  divide: { args: [2, 2], kind: 'number', make: math((a, b) => a / b), sign: ['/', 4] },
  negate: { args: [1, 1], kind: 'number', make: math((a) => -a), sign: ['-', 5] },
  if: {
    args: [2, 3],
    kind: 1,
    make: ([test, yes, no]) => (x) => {
      const v = test!(x);
      if (v instanceof Fault) return v;
      if (!isEmpty(v) && typeof v !== 'boolean') return WRONG_KIND;
      return v ? yes!(x) : no ? no(x) : null;
    },
  },
  and: { args: [1, MANY], kind: 'boolean', make: logic(false) },
  or: { args: [1, MANY], kind: 'boolean', make: logic(true) },
  not: { args: [1, 1], kind: 'boolean', make: plain((v) => (isEmpty(v!) ? true : typeof v === 'boolean' ? !v : WRONG_KIND)) },
  round: {
    args: [1, 2],
    kind: 'number',
    make: strict(isNumber, (n, digits = 0) => {
      if (!Number.isInteger(digits) || Math.abs(digits) > 15) return WRONG_KIND;
      const by = 10 ** Math.abs(digits);
      const scaled = Math.abs(digits < 0 ? n! / by : n! * by);
      const whole = Math.round(Number(scaled.toPrecision(15))) * Math.sign(n!);
      return tidy(digits < 0 ? whole * by : whole / by);
    }),
  },
  abs: { args: [1, 1], kind: 'number', make: math((a) => Math.abs(a)) },
  min: { args: [2, MANY], kind: 0, make: extreme(true) },
  max: { args: [2, MANY], kind: 0, make: extreme(false) },
  ifEmpty: {
    args: [2, 2],
    kind: 0,
    make: ([value, other]) => (x) => {
      const v = value!(x);
      return isEmpty(v) ? other!(x) : v;
    },
  },
  isEmpty: { args: [1, 1], kind: 'boolean', make: plain((v) => isEmpty(v!)) },
  days: {
    args: [2, 2],
    kind: 'number',
    make: strict(isText, (from, to) => {
      const [a, b] = [wallOf(from!), wallOf(to!)];
      return a === undefined || b === undefined ? WRONG_KIND : Math.floor(b / DAY) - Math.floor(a / DAY);
    }),
  },
  addDays: {
    args: [2, 2],
    kind: 'date',
    make: plain((date, n) => {
      if (isEmpty(date!) || isEmpty(n!)) return null;
      const t = typeof date === 'string' ? timeOf(date) : undefined;
      if (!t || typeof n !== 'number') return WRONG_KIND;
      const wall = t.wall + Math.trunc(n) * DAY;
      // The years a date cell can hold.
      return wall >= Date.UTC(1000, 0) && wall < Date.UTC(10_000, 0) ? timeText({ ...t, wall: wall as typeof t.wall }) : null;
    }),
  },
};
const TOTALS: readonly (AggregateFn | 'countUnique')[] = ['sum', 'avg', 'count', 'countUnique', 'min', 'max'];
/** The functions written by name, for the suggestions. */
export const FUNCTION_NAMES: readonly string[] = Object.entries(SPECS).flatMap(([name, s]) => (s.sign ? [] : [name]));
export const TOTAL_NAMES: readonly string[] = TOTALS;

/** A column as a formula names it. */
export interface NamedColumn {
  readonly id: string;
  readonly header: string;
}

/** The name each column has in a formula: its header, or its id without one. A second column of a name gets a number after it. */
export class Names {
  readonly #byId = new Map<string, string>();
  readonly #byName = new Map<string, string>();
  readonly #folded = new Map<string, string | null>();
  constructor(columns: readonly NamedColumn[]) {
    const given = columns.map((c) => c.header || c.id);
    const all = new Set(given);
    columns.forEach((c, i) => {
      let name = given[i]!;
      for (let n = 2; this.#byName.has(name); n++) if (!all.has(`${given[i]} (${n})`)) name = `${given[i]} (${n})`;
      this.#byId.set(c.id, name);
      this.#byName.set(name, c.id);
      const low = name.toLowerCase();
      this.#folded.set(low, this.#folded.has(low) ? null : c.id);
    });
  }
  /** As it stands in a formula. One of no column here is its id, marked when a column has that name. */
  write(id: string): string {
    let name = this.#byId.get(id);
    if (name === undefined) for (name = id; this.#byName.has(name) || this.#folded.has(name.toLowerCase()); ) name += '?';
    return `[${name.replaceAll(']', ']]')}]`;
  }
  find(name: string): string | undefined {
    return this.#byName.get(name) ?? this.#folded.get(name.trim().toLowerCase()) ?? undefined;
  }
  /** Every column with its name, in the order given. */
  list(): readonly (readonly [id: string, name: string])[] {
    return [...this.#byId];
  }
}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\.\d+)|\[((?:[^\]]|\]\])*)\]|"((?:[^"]|"")*)"|([\p{L}_][\p{L}\p{N}_]*)|(<>|<=|>=|[-+*/&=<>(),;]))/uy;
type Token = { readonly from: number; readonly to: number } & ({ readonly is: 'number' | 'column' | 'text' | 'name' | 'sign'; readonly text: string } | { readonly is: 'end'; readonly text: '' });

class Refusal extends Error {
  readonly error: FormulaError;
  constructor(error: FormulaError) {
    super(error.kind);
    this.error = error;
  }
}

const BINARY = new Map(Object.entries(SPECS).flatMap(([fn, s]) => (s.sign && s.args[0] === 2 ? [[s.sign[0], [fn as ExpressionFunction, s.sign[1]] as const]] : [])));
const CONSTANTS: Readonly<Record<string, Scalar>> = { true: true, false: false, empty: null };
const byLower = <T extends string>(names: readonly T[]): ReadonlyMap<string, T> => new Map(names.map((n) => [n.toLowerCase(), n]));
const CALLS = byLower(FUNCTION_NAMES as readonly ExpressionFunction[]);
const TOTAL_CALLS = byLower(TOTALS);

/**
 * The text as an expression, or why not. `totals` reads a pivot value: every column stands in an aggregate there, and
 * `min` and `max` of one argument are aggregates. `circular` tells a column that leads back to the one being written.
 */
export function readFormula(text: string, names: Names, totals: boolean, circular: (id: string) => boolean = () => false): { readonly expression: Expression } | { readonly error: FormulaError } {
  const refuse = (kind: FormulaError['kind'], from: number, to: number): never => {
    throw new Refusal({ kind, from, to, text: text.slice(from, to) });
  };
  let at = 0;
  let nodes = 0;
  const next = (): Token => {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(text);
    if (!m) {
      const from = at + /^\s*/.exec(text.slice(at))![0].length;
      if (from >= text.length) return { is: 'end', text: '', from: text.length, to: text.length };
      return refuse('syntax', from, '["'.includes(text[from]!) ? text.length : from + 1);
    }
    const from = at + m[0].length - m[0].trimStart().length;
    at = TOKEN.lastIndex;
    const k = [1, 2, 3, 4, 5].find((i) => m[i] !== undefined)!;
    return { is: (['number', 'column', 'text', 'name', 'sign'] as const)[k - 1]!, text: m[k]!, from, to: at };
  };
  let token: Token;
  const step = (): Token => {
    const was = token;
    token = next();
    return was;
  };
  const sign = (s: string): boolean => token.is === 'sign' && token.text === s;
  const bad = (): never => refuse('syntax', token.from, token.to);
  const node = (e: Expression): Expression => (++nodes > MAX_NODES ? refuse('size', 0, text.length) : e);

  /** `total`: inside an aggregate. */
  const primary = (depth: number, total: boolean): Expression => {
    if (depth > MAX_DEPTH) refuse('size', token.from, text.length);
    const t = token;
    if (sign('-')) {
      step();
      const of = primary(depth + 1, total);
      return of.kind === 'value' && typeof of.value === 'number' ? { kind: 'value', value: -of.value } : node({ kind: 'call', fn: 'negate', args: [of] });
    }
    if (sign('(')) {
      step();
      const inner = binary(1, depth + 1, total);
      if (!sign(')')) bad();
      step();
      return inner;
    }
    if (t.is === 'end' || t.is === 'sign') return bad();
    step();
    if (t.is === 'number') return node({ kind: 'value', value: Number(t.text) });
    if (t.is === 'text') return node({ kind: 'value', value: t.text.replaceAll('""', '"') });
    if (t.is === 'column') {
      const id = names.find(t.text.replaceAll(']]', ']')) ?? refuse('column', t.from, t.to);
      if (circular(id)) refuse('circle', t.from, t.to);
      if (totals && !total) refuse('single', t.from, t.to);
      return node({ kind: 'column', id });
    }
    const low = t.text.toLowerCase();
    if (!sign('(')) return Object.hasOwn(CONSTANTS, low) ? node({ kind: 'value', value: CONSTANTS[low]! }) : refuse('function', t.from, t.to);
    const call = CALLS.get(low);
    const sum = TOTAL_CALLS.get(low);
    if (!call && !sum) refuse('function', t.from, t.to);
    step();
    // Which of the two `min` and `max` are shows once their arguments are counted, so the first is read as both.
    const args: Expression[] = [];
    const start = { at, token, nodes };
    const list = (inside: boolean): void => {
      if (sign(')')) return;
      for (;;) {
        args.push(binary(1, depth + 1, inside));
        if (!sign(',') && !sign(';')) break;
        step();
      }
    };
    if (sum && totals && !total) {
      let failed: unknown;
      try {
        list(true);
      } catch (e) {
        failed = e;
      }
      if (!failed && args.length === 1 && sign(')')) {
        step();
        return node({ kind: 'total', fn: sum, of: args[0]! });
      }
      if (!call) {
        if (failed) throw failed;
        if (!sign(')')) bad();
        refuse('arguments', t.from, token.to);
      }
      ({ at, token, nodes } = start);
      args.length = 0;
      try {
        list(total);
      } catch (e) {
        // Of the two readings, the one that got further says what is wrong.
        throw failed instanceof Refusal && e instanceof Refusal && failed.error.from > e.error.from ? failed : e;
      }
    } else if (!call) refuse('total', t.from, t.to);
    else list(total);
    if (!sign(')')) bad();
    const end = step();
    const [least, most] = SPECS[call!].args;
    if (args.length < least || args.length > most) refuse('arguments', t.from, end.to);
    return node({ kind: 'call', fn: call!, args });
  };
  const binary = (power: number, depth: number, total: boolean): Expression => {
    let left = primary(depth, total);
    for (let chain = depth; token.is === 'sign'; ) {
      const op = BINARY.get(token.text);
      if (!op || op[1] < power) break;
      if (++chain > MAX_DEPTH) refuse('size', token.from, text.length);
      step();
      left = node({ kind: 'call', fn: op[0], args: [left, binary(op[1] + 1, depth + 1, total)] });
    }
    return left;
  };
  try {
    if (!text.trim()) refuse('empty', 0, text.length);
    if (text.length > MAX_TEXT) refuse('size', MAX_TEXT, text.length);
    token = next();
    const expression = binary(1, 0, false);
    if ((token as Token).is !== 'end') bad();
    // Brackets inside chains nest deeper than either limit above, and what a saved state would drop is not accepted here.
    if (!parseExpression(expression, totals)) refuse('size', 0, text.length);
    return { expression };
  } catch (e) {
    if (e instanceof Refusal) return { error: e.error };
    throw e;
  }
}

/** The expression as the text a user reads and edits. */
export function writeFormula(e: Expression, names: Names, power = 0): string {
  if (e.kind === 'column') return names.write(e.id);
  if (e.kind === 'total') return `${e.fn}(${writeFormula(e.of, names)})`;
  if (e.kind === 'value') return e.value === null ? 'empty' : typeof e.value === 'string' ? `"${e.value.replaceAll('"', '""')}"` : String(e.value);
  const { sign } = SPECS[e.fn];
  if (!sign) return `${e.fn}(${e.args.map((a) => writeFormula(a, names)).join(', ')})`;
  const [mark, own] = sign;
  const [a, b] = e.args;
  const text = b ? `${writeFormula(a!, names, own)} ${mark} ${writeFormula(b, names, own + 1)}` : `${mark}${writeFormula(a!, names, own)}`;
  return own < power ? `(${text})` : text;
}

/** An expression out of untrusted data, rebuilt with only what it is made of. Null for anything malformed, too deep or too large. */
export function parseExpression(input: unknown, totals: boolean): Expression | null {
  let nodes = 0;
  const walk = (raw: unknown, depth: number, total: boolean): Expression | null => {
    if (typeof raw !== 'object' || raw === null || depth > MAX_DEPTH * 2 || ++nodes > MAX_NODES) return null;
    const o = raw as Record<string, unknown>;
    if (o.kind === 'value') {
      const v = o.value;
      const held = v === null || typeof v === 'boolean' || (typeof v === 'string' && v.length <= MAX_TEXT) || (typeof v === 'number' && Number.isFinite(v));
      return held ? { kind: 'value', value: v as Scalar } : null;
    }
    if (o.kind === 'column') return typeof o.id === 'string' && (total || !totals) ? { kind: 'column', id: o.id } : null;
    if (o.kind === 'total') {
      const of = totals && !total && TOTALS.includes(o.fn as AggregateFn) ? walk(o.of, depth + 1, true) : null;
      return of && { kind: 'total', fn: o.fn as AggregateFn, of };
    }
    if (o.kind !== 'call' || typeof o.fn !== 'string' || !Object.hasOwn(SPECS, o.fn) || !Array.isArray(o.args)) return null;
    const fn = o.fn as ExpressionFunction;
    const [least, most] = SPECS[fn].args;
    if (o.args.length < least || o.args.length > most) return null;
    const args: Expression[] = [];
    for (const a of o.args) {
      const arg = walk(a, depth + 1, total);
      if (!arg) return null;
      args.push(arg);
    }
    return { kind: 'call', fn, args };
  };
  return walk(input, 0, false);
}

/** Every node of an expression, itself first. */
export function* nodesOf(e: Expression): Iterable<Expression> {
  yield e;
  if (e.kind === 'call') for (const a of e.args) yield* nodesOf(a);
  else if (e.kind === 'total') yield* nodesOf(e.of);
}
/** The ids of the columns an expression reads. */
export const columnsIn = (e: Expression): readonly string[] => [...new Set([...nodesOf(e)].flatMap((n) => (n.kind === 'column' ? [n.id] : [])))];

/** The kind of an expression's values, by the kinds of its columns; undefined when nothing says it, as for `empty`. */
export function kindOf(e: Expression, column: (id: string) => FormulaKind | undefined): FormulaKind | undefined {
  if (e.kind === 'column') return column(e.id);
  if (e.kind === 'total') return 'number';
  if (e.kind === 'value') return e.value === null ? undefined : typeof e.value === 'number' ? 'number' : typeof e.value === 'boolean' ? 'boolean' : 'text';
  const { kind } = SPECS[e.fn];
  if (typeof kind === 'string') return kind;
  const kinds = new Set(e.args.slice(kind).map((a) => kindOf(a, column)));
  kinds.delete(undefined);
  return kinds.size > 1 ? 'text' : [...kinds][0];
}

/** Makes an expression ready. `leaf` reads its columns, and its aggregates. */
export function compile<X>(e: Expression, leaf: (e: Extract<Expression, { kind: 'column' | 'total' }>) => Reader<X>): Reader<X> {
  if (e.kind === 'value') {
    const { value } = e;
    return () => value;
  }
  return e.kind === 'call' ? SPECS[e.fn].make(e.args.map((a) => compile(a, leaf))) : leaf(e);
}
