/**
 * Formatting rules (`gridFormatRules`) in an XLSX sheet: a conditional format where the spreadsheet has the same rule
 * and the cells hold what the rule reads, else the look the cells have now. A bar has no plain look, so one that cannot
 * be a conditional format is left out.
 */
import type { Id } from '@flowact/data';
import { conditionalFormats, dateSerial, type Cell, type CellValue, type ConditionalFormat, type ConditionalStyle, type HexColor, type Sheet, type SheetRange } from '@flowact/export';
import { sceneColor } from '@flowact/dom/internal';
import type { Column } from './columns.ts';
import { paintHex, type FormatPart, type FormatRule, type Paint } from './format-rules.ts';

declare const sheetFormatsBrand: unique symbol;
/** The type of `SheetOptions.formatRules`, a function whose shape is internal: `sheetFormatRules` is its one value. */
export type SheetFormatRules = ((internal: never) => unknown) & { readonly [sheetFormatsBrand]: true };

export interface FormattedLine<R> {
  /** Its row in the sheet, from 0. */
  readonly row: number;
  readonly id: Id;
  readonly record: R;
}
export type WriteFormatRules = <R>(sheet: Sheet, root: Element, part: FormatPart<R>, lines: readonly FormattedLine<R>[], cols: readonly (Column<R> | undefined)[]) => Sheet;

/** Blocks a conditional format may name. More, as with a total after every few rows, and the cells take plain looks. */
const MAX_RANGES = 500;
/** A longer text has no place in a formula of a spreadsheet, which takes such a file for a damaged one. */
const MAX_TEXT = 255;
const WHITE = '#ffffff';

const valueOf = (cell: Cell | undefined): CellValue => (cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : (cell ?? null));
const serialOf = (v: CellValue): number | null => (typeof v === 'number' ? v : v !== null && typeof v === 'object' ? dateSerial(v) : null);
const runs = (at: readonly number[]): readonly (readonly [number, number])[] => {
  const out: [number, number][] = [];
  for (const n of at) {
    const last = out.at(-1);
    if (last && n === last[0] + last[1]) last[1]++;
    else out.push([n, 1]);
  }
  return out;
};

const write: WriteFormatRules = (sheet, root, part, given, cols) => {
  const view = root.ownerDocument.defaultView;
  const css = view?.getComputedStyle(root);
  const plain = sceneColor(root);
  const hex = (p: Paint): HexColor => paintHex(p, WHITE, (name) => plain(css?.getPropertyValue(name).trim() ?? '')) as HexColor;
  const lines = given.filter((l) => part.takes(l.id));
  if (!lines.length) return sheet;
  const rows = sheet.rows.map((row) => ('cells' in row ? { ...row, cells: [...row.cells] } : { cells: [...row] }));
  const across = runs(lines.map((l) => l.row));
  const formats: ConditionalFormat[] = [];
  const keys = new Map<string, number[]>();
  cols.forEach((col, c) => {
    const key = col && part.keyOf(col);
    if (key && part.rulesOf(key).length) keys.set(key, [...(keys.get(key) ?? []), c]);
  });
  for (const [key, at] of keys) {
    const ranges = across.flatMap(([row, count]) => runs(at).map(([col, n]): SheetRange => ({ row, col, rows: count, cols: n })));
    const cells = lines.flatMap(({ row, record }) => at.map((c) => ({ own: cols[c]!.value(record), cell: valueOf(rows[row]!.cells[c]) })));
    const blank = cells.some(({ cell }) => cell === null || cell === '');
    /** Every number stands in its cell as a number, those of a length as a part of a day: in the same order, and as far apart. */
    const linear = cells.every(({ own, cell }) => (typeof own === 'number' ? typeof cell === 'number' : typeof cell !== 'number'));
    /** The sheet has every number the rule is taken from, and no other. */
    const whole = linear && cells.reduce((n, { own }) => n + Number(typeof own === 'number' && Number.isFinite(own)), 0) === part.counted(key);
    const same = cells.every(({ own, cell }) => own === cell || (own === '' && cell === null));
    const days = cols[at[0]!]!.type === 'date' && cells.every(({ own, cell }) => own === null || own === '' || serialOf(cell) !== null);
    const conditional = (rule: FormatRule): ConditionalFormat | null => {
      if (ranges.length > MAX_RANGES) return null;
      if (rule.kind === 'bar') return whole ? { kind: 'bar', color: hex([rule.color]), ranges } : null;
      if (rule.kind === 'scale') return whole ? { kind: 'scale', colors: rule.colors.map((c) => hex([c])) as [HexColor, HexColor], ranges } : null;
      const style: ConditionalStyle = { bold: true, fill: hex([rule.color]) };
      if (rule.kind === 'rank') return whole ? { kind: 'rank', count: rule.count, ...(rule.pick && { pick: rule.pick }), ranges, style } : null;
      if (rule.kind === 'average') return whole ? { kind: 'average', side: rule.side, ranges, style } : null;
      const f = rule.filter;
      // A comparison takes an empty cell for 0, where the grid finds no number.
      const compares = !blank && same && linear;
      if ('value' in f && typeof f.value === 'string' && f.value.replace(/[~?*]/g, '~$&').length > MAX_TEXT) return null;
      if (f.kind === 'compare') return compares ? { kind: 'compare', op: f.op, value: f.value, ranges, style } : null;
      const within = (min: number | undefined, max: number | undefined): ConditionalFormat | null =>
        min !== undefined && max !== undefined ? { kind: 'compare', op: 'between', value: min, to: max, ranges, style } : min !== undefined ? { kind: 'compare', op: 'atLeast', value: min, ranges, style } : max !== undefined ? { kind: 'compare', op: 'atMost', value: max, ranges, style } : null;
      if (f.kind === 'number') return compares ? within(f.min, f.max) : null;
      if (f.kind === 'date') {
        const day = (s: string | undefined): number | undefined => (s === undefined ? undefined : (dateSerial({ y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)) }) ?? undefined));
        const [from, to] = [day(f.from), day(f.to)];
        if (!days || blank || (f.from !== undefined && from === undefined) || (f.to !== undefined && to === undefined)) return null;
        // To the last second of the day.
        return within(from, to === undefined ? undefined : to + 86_399 / 86_400);
      }
      const words = same && cells.every(({ cell }) => cell === null || typeof cell === 'string');
      if (f.kind === 'text' && words && !cols[at[0]!]!.values) return f.op === 'equals' || f.op === 'notEquals' ? { kind: 'compare', op: f.op, value: f.value, ranges, style } : { kind: 'text', op: f.op, text: f.value, ranges, style };
      return null;
    };
    const made = part.rulesOf(key).map(conditional);
    // One order for all of them: where a fill cannot be a conditional format, every fill is a plain one.
    const all = made.every((m, i) => m !== null || part.rulesOf(key)[i]!.kind === 'bar');
    formats.push(...made.filter((m): m is ConditionalFormat => m !== null && (all || m.kind === 'bar')));
    if (all) continue;
    for (const { row, id, record } of lines)
      for (const c of at) {
        const hit = part.hit(cols[c]!, id, record);
        if (!hit?.fill) continue;
        const cell = rows[row]!.cells[c] ?? null;
        const own = cell !== null && typeof cell === 'object' && 'value' in cell ? cell : { value: cell };
        rows[row]!.cells[c] = { ...own, style: { ...own.style, fill: hex(hit.fill), ...(hit.strong && { bold: true }) } };
      }
  }
  return { ...sheet, rows, ...(formats.length && { conditionalFormats: conditionalFormats(formats) }) };
};

/** `gridSheet(grid, { formatRules: sheetFormatRules })`: the sheet carries the looks of `gridFormatRules`, as conditional formats where the spreadsheet has the same rule. */
export const sheetFormatRules = write as unknown as SheetFormatRules;
