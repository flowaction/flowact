// Calculated columns as formulas of a sheet. No spreadsheet runs here, so `excel` below is a small reader of formulas with
// the documented rules of Excel, written apart from the code under test: a blank is 0 in a sum and "" in a text, an empty
// text in a sum is #VALUE!, comparisons take 15 digits, MIN passes over what is no number only in a reference, and so on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows, type Expression, type ExpressionFunction, type Scalar } from '@flowact/data';
import { dateSerial, readXlsx, toXlsx, type Cell, type StyledCell } from '@flowact/export';
import { calculatedColumns, parseFormula, sheetFormulas, type CalculatedColumn, type ColumnDef } from '../src/index.ts';
import { resolveColumn } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { sheetOf, type SheetOptions } from '../src/sheet.ts';

class Err {
  readonly code: string;
  constructor(code: string) {
    this.code = code;
  }
}
type Value = number | string | boolean | undefined | Err;
const TOKEN = /\s*(?:("(?:[^"]|"")*")|(\d+(?:\.\d+)?(?:E[+-]?\d+)?)|([A-Z]+)(\d+)(?![\w(])|([A-Z]+)|(<>|<=|>=|[-+*/&=<>(),]))/y;
const round15 = (n: number): number => Number(n.toPrecision(15));

/** The value of a formula. `cell` gives a cell by its reference, undefined for a blank one. */
function excel(text: string, cell: (ref: string) => Value): Value {
  let at = 0;
  let token = '';
  let kind = 0;
  let depth = 0;
  const next = (): void => {
    if (at >= text.length) return void ((token = ''), (kind = 0));
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(text);
    assert.ok(m, `Excel reads no further than ${at} in ${text}`);
    at = TOKEN.lastIndex;
    kind = [1, 2, 3, 5, 6].find((i) => m[i] !== undefined)!;
    token = kind === 3 ? m[3]! + m[4]! : m[kind]!;
  };
  const take = (s: string): void => {
    assert.equal(token, s, text);
    next();
  };
  type Arg = { readonly v: Value; readonly ref: boolean };
  const number = (v: Value): number | Err => (v instanceof Err ? v : v === undefined ? 0 : typeof v === 'boolean' ? +v : typeof v === 'number' ? v : v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : new Err('#VALUE!'));
  const finite = (n: number): Value => (Number.isFinite(n) ? n : new Err('#NUM!'));
  /** A decimal comma, as half of the world has: a fraction in a text would show. */
  const string = (v: Value): string | Err => (v instanceof Err ? v : v === undefined ? '' : typeof v === 'boolean' ? String(v).toUpperCase() : typeof v === 'number' ? String(round15(v)).replace('.', ',') : v);
  const compare = (a: Value, b: Value, op: string): Value => {
    if (a instanceof Err) return a;
    if (b instanceof Err) return b;
    const zero = (v: Value, like: Value): Value => (v !== undefined ? v : typeof like === 'string' ? '' : typeof like === 'boolean' ? false : 0);
    const rank = (v: Value): number => ['number', 'string', 'boolean'].indexOf(typeof v);
    const [x, y] = [zero(a, b), zero(b, a)];
    let d = rank(x) - rank(y);
    if (!d && typeof x === 'number') d = Math.sign(round15(x) - round15(y as number));
    else if (!d && typeof x === 'boolean') d = +x - +(y as boolean);
    else if (!d) {
      const same = (x as string).toLowerCase() === (y as string).toLowerCase();
      assert.ok(same || (op !== '<' && op !== '>' && op !== '<=' && op !== '>='), 'the order of texts is up to the language');
      d = same ? 0 : 1;
    }
    return { '=': d === 0, '<>': d !== 0, '<': d < 0, '>': d > 0, '<=': d <= 0, '>=': d >= 0 }[op]!;
  };
  const logical = (v: Value): boolean | Err => (v instanceof Err ? v : typeof v === 'string' ? new Err('#VALUE!') : !!v);
  const call = (name: string, args: readonly Arg[]): Value => {
    const failed = args.find((a) => a.v instanceof Err);
    if (failed && name !== 'IF') return failed.v;
    const n = (i: number): number => {
      const v = number(args[i]!.v);
      if (v instanceof Err) throw v;
      return v;
    };
    switch (name) {
      case 'IF': {
        const c = logical(args[0]!.v);
        const v = c instanceof Err ? c : args[c ? 1 : 2]!.v;
        return v === undefined ? 0 : v;
      }
      case 'AND':
      case 'OR': {
        const values = args.filter((a) => !(a.ref && (a.v === undefined || typeof a.v === 'string'))).map((a) => logical(a.v));
        if (!values.length) return new Err('#VALUE!');
        return values.find((v) => v instanceof Err) ?? (name === 'OR' ? values.includes(true) : !values.includes(false));
      }
      case 'NOT': {
        const v = logical(args[0]!.v);
        return v instanceof Err ? v : !v;
      }
      case 'MIN':
      case 'MAX': {
        const values: number[] = [];
        for (const a of args)
          if (!a.ref) {
            const v = number(a.v);
            if (v instanceof Err) return v;
            values.push(v);
          } else if (typeof a.v === 'number') values.push(a.v);
        return values.length ? Math[name === 'MIN' ? 'min' : 'max'](...values) : 0;
      }
      case 'ABS': return Math.abs(n(0));
      case 'INT': return Math.floor(n(0));
      case 'TRUNC': return Math.trunc(n(0));
      case 'DATE': return dateSerial({ y: n(0), m: n(1), d: n(2) })!;
      case 'ROUND': {
        // By the decimal digits, half away from zero.
        const [x, d] = [n(0), n(1)];
        const [m, e] = Math.abs(x).toExponential(14).split('e') as [string, string];
        const shifted = Number(`${m}e${Number(e) + d}`);
        if (shifted >= 1e15) return x;
        return (Math.sign(x) * Number(`${Math.floor(shifted + 0.5)}e${-d}`)) || 0;
      }
      case 'LOWER': {
        const v = string(args[0]!.v);
        return v instanceof Err ? v : v.toLowerCase();
      }
      case 'EXACT': return string(args[0]!.v) === string(args[1]!.v);
      default: throw new Error(`Excel has no ${name} here`);
    }
  };
  const primary = (): Arg => {
    const [t, k] = [token, kind];
    next();
    if (k === 1) return { v: t.slice(1, -1).replaceAll('""', '"'), ref: false };
    if (k === 2) return { v: Number(t), ref: false };
    if (k === 3) return { v: cell(t), ref: true };
    if (t === '-') {
      const v = number(primary().v);
      return { v: v instanceof Err ? v : -v, ref: false };
    }
    if (t === '(') {
      const { v } = binary(0);
      take(')');
      return { v, ref: false };
    }
    if (t === 'TRUE' || t === 'FALSE') return { v: t === 'TRUE', ref: false };
    assert.equal(k, 5, `${t} in ${text}`);
    assert.ok(++depth <= 64, 'functions 64 deep');
    take('(');
    const args: Arg[] = [];
    for (;;) {
      args.push(binary(0));
      if (token !== ',') break;
      next();
    }
    take(')');
    depth--;
    try {
      return { v: call(t, args), ref: false };
    } catch (e) {
      if (e instanceof Err) return { v: e, ref: false };
      throw e;
    }
  };
  const LEVELS = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/']];
  const binary = (level: number): Arg => {
    if (level === LEVELS.length) return primary();
    let left = binary(level + 1);
    while (kind === 6 && LEVELS[level]!.includes(token)) {
      const op = token;
      next();
      const right = binary(level + 1);
      const value = (): Value => {
        if (level === 0) return compare(left.v, right.v, op);
        if (level === 1) {
          const [a, b] = [string(left.v), string(right.v)];
          return a instanceof Err ? a : b instanceof Err ? b : a + b;
        }
        const [a, b] = [number(left.v), number(right.v)];
        if (a instanceof Err) return a;
        if (b instanceof Err) return b;
        return op === '/' && b === 0 ? new Err('#DIV/0!') : finite(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b);
      };
      left = { v: value(), ref: false };
    }
    return left;
  };
  next();
  const out = binary(0);
  assert.equal(token, '', `all of ${text} is read`);
  return out.v === undefined ? 0 : out.v;
}

interface Rec {
  readonly id: string;
  readonly a?: Scalar;
  readonly b?: Scalar;
  readonly t?: Scalar;
  readonly u?: Scalar;
  readonly d?: string | null;
  readonly e?: string | null;
  readonly w?: string | null;
  readonly ok?: boolean | null;
}
const defs: readonly ColumnDef<Rec>[] = [
  { id: 'a', header: 'A', type: 'number', value: (r) => r.a ?? null },
  { id: 'b', header: 'B', type: 'number', value: (r) => r.b ?? null },
  { id: 't', header: 'T', value: (r) => r.t ?? null },
  { id: 'u', header: 'U', value: (r) => r.u ?? null },
  { id: 'd', header: 'D', type: 'date', value: (r) => r.d ?? null },
  { id: 'e', header: 'E', type: 'date', value: (r) => r.e ?? null },
  { id: 'w', header: 'W', type: 'date', value: (r) => r.w ?? null },
  { id: 'ok', header: 'Ok', type: 'set', value: (r) => r.ok ?? null },
];
const parsed = (text: string, more: readonly { readonly id: string; readonly header: string }[] = []): Expression => {
  const made = parseFormula(text, [...defs, ...more]);
  assert.ok('expression' in made, `${text}: ${JSON.stringify(made)}`);
  return made.expression;
};
/** The sheet rows of `records` with the columns `calculated`, under one header row. */
function sheetFor(records: readonly Rec[], calculated: readonly CalculatedColumn[], options: SheetOptions<Rec> = {}, given = defs, format: 'xlsx' | 'csv' = 'xlsx') {
  const cols = calculatedColumns(given, { calculated }, { zone: 'UTC' }).map((c) => resolveColumn(c, 'UTC'));
  const byId = new Map(records.map((r) => [r.id, r]));
  const derived = deriveRows({ ids: () => [...byId.keys()], get: (id) => byId.get(String(id))! }, {});
  return sheetOf<Rec>({ name: 'S', shown: cols.map((c) => c.id), column: (id) => { const c = cols.find((x) => x.id === id); return c && [c, { id, width: 100, pin: null, hidden: false }]; }, treeId: undefined, derived, get: (id) => byId.get(String(id))!, groupBy: undefined, messages: DEFAULT_MESSAGES }, format, { formulas: sheetFormulas(), ...options });
}
const cellsOf = (sheet: ReturnType<typeof sheetFor>, row: number): readonly Cell[] => {
  const r = sheet.rows[row - 1]!;
  return 'cells' in r ? r.cells : r;
};
const formulaOf = (c: Cell | undefined): string | undefined => (c !== null && typeof c === 'object' && 'value' in c ? c.formula : undefined);
const plain = (c: Cell | undefined): Value => {
  const v = c !== null && typeof c === 'object' && 'value' in c ? c.value : (c ?? null);
  return v === null ? undefined : typeof v === 'object' ? dateSerial(v)! : v;
};
/** What a spreadsheet shows in each cell after it calculated the file, and that it is what the file held. */
function verify(sheet: ReturnType<typeof sheetFor>, note = ''): number {
  let formulas = 0;
  sheet.rows.forEach((_, i) => {
    const read = (ref: string): Value => {
      const [, letters, row] = /^([A-Z]+)(\d+)$/.exec(ref)!;
      const cell = cellsOf(sheet, Number(row))[[...letters!].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1];
      const f = formulaOf(cell);
      return f === undefined ? plain(cell) : excel(f, read);
    };
    for (const cell of cellsOf(sheet, i + 1)) {
      const f = formulaOf(cell);
      if (f === undefined) continue;
      formulas++;
      assert.ok(f.length <= 8192);
      const [got, held] = [excel(f, read), plain(cell)];
      const same = typeof got === 'number' && typeof held === 'number' ? Math.abs(got - held) <= 1e-14 * Math.abs(held) : got === held;
      assert.ok(same, `${note} row ${i + 1}: ${f} is ${got instanceof Err ? got.code : String(got)}, the grid has ${String(held)}`);
    }
  });
  return formulas;
}
const one = (text: string, r: Partial<Rec> = {}): string | undefined => {
  const sheet = sheetFor([{ id: 'x', ...r }], [{ id: 'c', header: 'C', expression: parsed(text) }]);
  verify(sheet, text);
  return formulaOf(cellsOf(sheet, 2).at(-1));
};

test('a column becomes a formula over the cells of its row, with the value as the result', () => {
  const r: Rec = { id: 'x', a: 10, b: 4, t: 'Kit', u: 'kit', d: '2027-01-30', e: '2027-02-02', w: '2027-02-02T18:30:00', ok: true };
  const cases: readonly (readonly [string, string])[] = [
    ['[A] * [B]', 'IF(OR(A2="",B2=""),"",A2*B2)'],
    ['[A] - ([B] - 1)', 'IF(OR(A2="",B2=""),"",A2-(B2-1))'],
    ['[A] / [B]', 'IF(OR(A2="",B2=""),"",IF(B2=0,"",A2/B2))'],
    ['-[A] * 0.5', 'IF(A2="","",(-A2)*0.5)'],
    ['[T] & " x"', 'C2&" x"'],
    ['[T] = [U]', 'EXACT(LOWER(C2),LOWER(D2))'],
    ['[A] > 5', 'IF(A2="",FALSE,A2>5)'],
    ['if([Ok], [A], 0)', 'IF(H2=TRUE,IF(A2="","",A2),0)'],
    ['round([A] / 3, 2)', 'IF(A2="","",ROUND(A2/3,2))'],
    ['min([A], [B])', 'IF(AND(A2="",B2=""),"",MIN(A2,B2))'],
    ['ifEmpty([A], 0)', 'IF(A2="",0,A2)'],
    ['days([D], [W])', 'IF(OR(G2="",E2=""),"",INT(G2)-E2)'],
    ['addDays([D], [B])', 'IF(OR(E2="",B2=""),"",E2+TRUNC(B2))'],
    ['[D] < "2027-03-01"', 'IF(E2="",FALSE,E2<DATE(2027,3,1))'],
    ['[A] = empty', '(IF(A2="","",A2))=""'],
  ];
  for (const [text, formula] of cases) {
    const made = one(text, r);
    if (text !== '[A] = empty' && text !== 'days([D], [W])') assert.equal(made, formula, text);
    else assert.ok(made, text);
  }
});

test('an empty cell, a zero and every kind of value give what the grid gives', () => {
  const rows: Rec[] = [];
  const pick = <T>(list: readonly T[], n: number): T => list[n % list.length]!;
  for (let i = 0; i < 60; i++)
    rows.push({
      id: `r${i}`,
      a: pick([null, 0, 3, -2.5, 0.1, 1e15, 2, '', 1.005, 7, 1e300], i), b: pick([4, null, 0, 0.2, -1, 3, 1e10], i * 3 + 1),
      t: pick(['', 'Kit', null, 'É', 'kit', '12', 'a"b', '=1+1', 'ΣΑΣ'], i), u: pick(['KIT', null, 'é', '', 'σας', 'A"B'], i * 5),
      d: pick(['2027-01-30', null, '2028-02-29', '1900-01-05', '2027-03-01'], i), e: pick(['2027-03-01', '', '9999-12-31', '2027-01-30'], i * 7 + 2), w: pick(['2027-01-30T00:00:00', null, '2027-03-01T23:59:59'], i * 11),
      ok: pick([true, false, null], i),
    });
  // Seeded, so a failure comes back.
  let seed = 7;
  const random = (n: number): number => (seed = (seed * 48_271) % 2_147_483_647) % n;
  const call = (fn: ExpressionFunction, ...args: Expression[]): Expression => ({ kind: 'call', fn, args });
  const value = (v: Scalar): Expression => ({ kind: 'value', value: v });
  const column = (id: string): Expression => ({ kind: 'column', id });
  type Want = 'number' | 'text' | 'date' | 'boolean';
  const make = (want: Want, depth: number): Expression => {
    const n = (w: Want = 'number'): Expression => make(w, depth - 1);
    const any = (): Want => pick(['number', 'text', 'date', 'boolean'] as const, random(4));
    if (random(30) === 0) return value(null);
    if (depth > 0 && random(5) === 0) return random(2) ? call('if', n('boolean'), n(want), ...(random(3) ? [n(want)] : [])) : call('ifEmpty', n(want), n(want));
    if (want === 'number') {
      if (depth <= 0 || random(4) === 0) return random(4) ? column(pick(['a', 'b'], random(2))) : value(pick([0, 1, 2.5, -3, 1e-7, 100], random(6)));
      switch (random(9)) {
        case 0: return call('round', n(), value(pick([0, 2, -1], random(3))));
        case 1: return call(random(2) ? 'min' : 'max', n(), n(), ...(random(2) ? [n()] : []));
        case 2: return call(random(2) ? 'abs' : 'negate', n());
        case 3: return call('days', n('date'), n('date'));
        default: return call(pick(['add', 'subtract', 'multiply', 'divide'] as const, random(4)), n(), n());
      }
    }
    if (want === 'date') return depth <= 0 || random(2) ? (random(5) ? column(pick(['d', 'e'], random(2))) : random(3) ? value('2027-03-01') : column('w')) : random(2) ? call('addDays', n('date'), n()) : call(random(2) ? 'min' : 'max', n('date'), n('date'));
    if (want === 'text') return depth <= 0 || random(2) ? (random(4) ? column(pick(['t', 'u'], random(2))) : value(pick(['x', '', 'KIT', '"', 'é'], random(5)))) : call('join', n(), n(random(2) ? 'text' : 'number'));
    if (depth <= 0) return random(4) ? column('ok') : value(random(2) === 0);
    switch (random(6)) {
      case 0: return call(random(2) ? 'and' : 'or', n('boolean'), n('boolean'));
      case 1: return call('not', n('boolean'));
      case 2: return call('isEmpty', n(any()));
      default: {
        const w = any();
        return call(pick(['equals', 'notEquals', 'lessThan', 'greaterThan', 'atMost', 'atLeast'] as const, random(6)), n(w), n(w));
      }
    }
  };
  let formulas = 0;
  let columns = 0;
  for (let i = 0; i < 1500; i++) {
    const first = make(pick(['number', 'text', 'date', 'boolean'] as const, i), 1 + (i % 4));
    // A second one reads the first: a formula that gives an empty text is not a blank cell.
    const second = call(pick(['add', 'ifEmpty', 'max', 'join', 'equals', 'isEmpty'] as const, i), column('c'), ...(i % 6 === 5 ? [] : [column(pick(['a', 'b', 't'], i))]));
    const sheet = sheetFor(rows, [{ id: 'c', header: 'C', expression: first }, { id: 'c2', header: 'C2', expression: second }]);
    const n = verify(sheet, JSON.stringify(first));
    formulas += n;
    columns += n > 0 ? 1 : 0;
  }
  assert.ok(formulas > 60_000 && columns > 1000, `${formulas} formulas in ${columns} sheets`);
});

test('a cell the formula could get wrong stays a value', () => {
  const kept = (text: string, r: Partial<Rec>): void => assert.equal(one(text, r), undefined, `${text} ${JSON.stringify(r)}`);
  // A step that the grid rounds to 15 digits and Excel does not.
  kept('[A] * [A] - 1.21', { a: 1.1 });
  assert.ok(one('[A] * [A] - 0.2', { a: 1.1 }));
  // A text where a number belongs, a number written as a text, and an error.
  kept('[T] * 2', { t: '12' });
  kept('[A] * 2', { a: 'two' });
  // Texts in order, a fraction in a text, a date in a text.
  kept('[T] < [U]', { t: 'a', u: 'b' });
  kept('[A] & " kg"', { a: 1.5 });
  kept('[D] & ""', { d: '2027-01-30' });
  // Dates before March 1900 and after 9999.
  kept('addDays([D], 1)', { d: '1900-02-28' });
  kept('addDays([D], 1)', { d: '9999-12-31' });
  kept('if([Ok], [D], "none")', { ok: true, d: '2027-01-30' });
  // Equal in 15 digits, not in the grid.
  kept('[A] = 0.3', { a: 0.1 + 0.2 });
  // More digits than Excel reads in a constant.
  kept('[A] = 1234567890123456', { a: 1 });
  // In one column, the rows that can have it do.
  const sheet = sheetFor([{ id: '1', a: 2 }, { id: '2', a: 'two' }, { id: '3', a: 5 }], [{ id: 'c', header: 'C', expression: parsed('[A] * 2') }]);
  assert.deepEqual([2, 3, 4].map((n) => formulaOf(cellsOf(sheet, n).at(-1))), ['IF(A2="","",A2*2)', undefined, 'IF(A4="","",A4*2)']);
  assert.equal(plain(cellsOf(sheet, 3).at(-1)), '#VALUE!');
});

test('a cell that holds something else than the grid leaves the formula out', () => {
  const made = { id: 'c', header: 'C', expression: parsed('[A] * 2') };
  const last = (given: readonly ColumnDef<Rec>[], options: SheetOptions<Rec> = {}): string | undefined => formulaOf(cellsOf(sheetFor([{ id: 'x', a: 90 }], [made], options, given), 2).at(-1));
  assert.equal(last(defs), 'IF(A2="","",A2*2)');
  const formatted = defs.map((d) => (d.id === 'a' ? { ...d, format: (v: Scalar) => `$${String(v)}` } : d));
  assert.equal(last(formatted), undefined, 'the text of a format');
  assert.equal(last(formatted, { currency: { a: 'USD' } }), 'IF(A2="","",A2*2)', 'the number, as a currency');
  const { value: _, ...bare } = defs[0]!;
  assert.equal(last([{ ...bare, type: 'number', duration: { read: (r: Rec) => Number(r.a), write: (r: Rec) => r } } as unknown as ColumnDef<Rec>, ...defs.slice(1)]), undefined, 'a length is a part of a day');
  assert.equal(last(defs, { columns: [{ id: 'b' }, { id: 'c' }] }), undefined, 'a column left out');
  assert.equal(last(defs, { columns: [{ id: 'b' }, { id: 'a' }, { id: 'c', format: 'decimal' }] }), 'IF(B2="","",B2*2)', 'the columns as the sheet has them');
});

test('text from a user stands in quotes, and a file holds it', async () => {
  const evil = '"&HYPERLINK("http://x","y")&"';
  const expression: Expression = { kind: 'call', fn: 'join', args: [{ kind: 'column', id: 't' }, { kind: 'value', value: evil }] };
  const sheet = sheetFor([{ id: 'x', t: '=cmd' }], [{ id: 'c', header: '=C()', expression }]);
  assert.equal(verify(sheet), 1);
  assert.equal(formulaOf(cellsOf(sheet, 2).at(-1)), 'C2&"""&HYPERLINK(""http://x"",""y"")&"""');
  const back = await readXlsx(await toXlsx({ sheets: [sheet] }), { full: true });
  const cell = (back.sheets[0]!.rows[1] as { cells: readonly Cell[] }).cells?.at(-1) ?? (back.sheets[0]!.rows[1] as readonly Cell[]).at(-1);
  assert.deepEqual([(cell as StyledCell).value, (cell as StyledCell).formula], [`=cmd${evil}`, 'C2&"""&HYPERLINK(""http://x"",""y"")&"""']);
  for (const value of ['a\nb', '\0', 'x'.repeat(256)]) assert.equal(formulaOf(cellsOf(sheetFor([{ id: 'x' }], [{ id: 'c', header: 'C', expression: { kind: 'call', fn: 'join', args: [{ kind: 'column', id: 't' }, { kind: 'value', value }] } }]), 2).at(-1)), undefined);
});

test('a formula too long or too deep stays a value, and is refused fast', () => {
  let nested = 'ifEmpty([A], [B])';
  for (let i = 0; i < 14; i++) nested = `ifEmpty(min(${nested}, [B]) + 1, [A])`;
  const t = performance.now();
  assert.equal(one(nested, { a: 1, b: 2 }), undefined);
  assert.ok(performance.now() - t < 2000);
  assert.equal(one(Array.from({ length: 60 }, () => 'abs(').join('') + '[A]' + ')'.repeat(60), { a: 1 })?.startsWith('IF('), true);
});

test('without the option, and as CSV, the sheet has values alone', () => {
  const made = [{ id: 'c', header: 'C', expression: parsed('[A] * 2') }];
  const { formulas: _, ...none } = { formulas: undefined };
  assert.equal(formulaOf(cellsOf(sheetFor([{ id: 'x', a: 1 }], made, {}, defs, 'csv'), 2).at(-1)), undefined);
  const sheet = sheetFor([{ id: 'x', a: 1 }], made, { ...none, formulas: undefined as never });
  assert.equal(cellsOf(sheet, 2).at(-1), 2);
});
