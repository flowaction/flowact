/**
 * Formatting rules: looks that cells of a column get by their value, kept in `ColumnState.formatRules`.
 *
 * A rule is plain data and read as untrusted data: at most `MAX_RULES`, and one that is malformed is dropped. The first
 * rule of a column that fills a cell fills it, and the first that draws a bar draws it. The largest, the average and the
 * ends of a scale are taken from every record the filters leave, on every page and in folded groups too, once per
 * derived result. In a pivot they are taken from the cells of the innermost levels, as a subtotal would outweigh them.
 *
 * A fill is the rule's color at `TINT` over the table's background. So little of any color leaves the text of a light
 * and of a dark theme its contrast, and a rule needs no text color of its own. The color is never the only sign: what a
 * rule marks is bold, a bar has a length, and the cell's description says the rule in words.
 *
 * Nothing here is in a grid that does not pass `gridFormatRules`: the grid only calls the function it is given.
 */
import { relativeDates, type ColumnFilter, type Id, type RelativeFilter, type Scalar } from '@flowact/data';
import type { SceneItem } from '@flowact/export';
import { adoptStyle } from './adopt-style.ts';
import { cellTest, isActive, optionText, parseFilter, type Column } from './columns.ts';
import type { Core } from './grid.ts';
import { datesOf } from './group.ts';
import { DEFAULT_FORMAT_MESSAGES, type FormatMessages, type GridMessages } from './messages.ts';
import { PIVOT_ROWS } from './pivot.ts';

/** What a rule's color says: the theme's status colors, and a muted one. */
export type FormatTone = 'danger' | 'warning' | 'success' | 'info' | 'neutral';
/** A tone, or a color as `#rrggbb`, which has no word of its own: give such a rule a `name`. */
export type FormatColor = FormatTone | `#${string}`;

/**
 * A look for cells of a column. `col` is the column's id; in a pivot it is `value:0` for the first of `GridPivot.values`,
 * `value:1` for the next, the calculated ones after them. `name` is what the cell says to a screen reader in place of the
 * rule in words, as in `Over budget`; a scale and a bar say the place of the number after it.
 */
export type FormatRule = { readonly col: string; readonly name?: string } & (
  /** The cells a filter would find. */
  | { readonly kind: 'match'; readonly filter: ColumnFilter; readonly color: FormatColor }
  /** The `count` largest numbers, or the smallest. Those equal to the last one count too. */
  | { readonly kind: 'rank'; readonly count: number; readonly pick?: 'largest' | 'smallest'; readonly color: FormatColor }
  | { readonly kind: 'average'; readonly side: 'over' | 'under'; readonly color: FormatColor }
  /** Every number, by its place between the smallest and the largest. Of three colors the second is halfway. `none` is the table's background. */
  | { readonly kind: 'scale'; readonly colors: readonly (FormatColor | 'none')[] }
  /** Every number as a bar in its cell, from zero. */
  | { readonly kind: 'bar'; readonly color: FormatColor }
);

declare const formatsBrand: unique symbol;
/** The `formatRules` option's type, a function whose shape is internal: `gridFormatRules` makes one. */
export type GridFormatRules = ((internal: never) => unknown) & { readonly [formatsBrand]: true };
declare const dialogBrand: unique symbol;
/** The type of `GridFormatRulesOptions.dialog`, a function whose shape is internal: `formatRulesDialog` is its one value. */
export type FormatRulesDialog = ((internal: never) => unknown) & { readonly [dialogBrand]: true };

export interface GridFormatRulesOptions {
  /** `formatRulesDialog`: lets the user add, order and delete the rules of a column, from its menu. Default: the rules are the app's alone. */
  readonly dialog?: FormatRulesDialog;
}

export const MAX_RULES = 50;
const MAX_NAME = 200;
const MAX_COUNT = 1000;
const TINT = 0.32;
/** By tone: the theme's variable and its default. */
const TONES: Readonly<Record<FormatTone, readonly [string, string]>> = {
  danger: ['--fs-danger', '#db2b33'],
  warning: ['--fs-warning', '#eba002'],
  success: ['--fs-success', '#2fa24d'],
  info: ['--fs-info', '#0097d6'],
  neutral: ['--fs-muted-fg', '#6b6b73'],
};
export const TONE_NAMES = Object.keys(TONES) as readonly FormatTone[];
const BG = 'var(--fs-grid-bg,var(--fs-bg,#fff))';
// The rule's look is a variable of its own, set with no weight, so a flash and a class of the app's `cellClass` go over it.
const STYLE = `
:where(.fs-grid-cell[data-format]){--fs-grid-cell-bg:var(--fs-grid-format);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.fs-grid-cell[data-format=strong]{font-weight:600}
`;

const isColor = (v: unknown): v is FormatColor => typeof v === 'string' && (Object.hasOwn(TONES, v) || /^#[0-9a-f]{6}$/i.test(v));

export function parseRule(input: unknown): FormatRule | null {
  const o = (typeof input === 'object' && input !== null ? input : {}) as Readonly<Record<string, unknown>>;
  if (typeof o.col !== 'string') return null;
  const head = { col: o.col, ...(typeof o.name === 'string' && o.name.trim() && { name: o.name.trim().slice(0, MAX_NAME) }) };
  if (o.kind === 'scale') {
    const { colors } = o;
    return Array.isArray(colors) && (colors.length === 2 || colors.length === 3) && colors.every((c) => c === 'none' || isColor(c)) ? { ...head, kind: 'scale', colors: [...colors] } : null;
  }
  const { color } = o;
  if (!isColor(color)) return null;
  if (o.kind === 'match') {
    const filter = parseFilter(o.filter);
    return filter && isActive(filter) ? { ...head, kind: 'match', filter, color } : null;
  }
  if (o.kind === 'rank') return Number.isInteger(o.count) && (o.count as number) > 0 && (o.count as number) <= MAX_COUNT && [undefined, 'largest', 'smallest'].includes(o.pick as undefined) ? { ...head, kind: 'rank', count: o.count as number, ...(o.pick === 'smallest' && { pick: 'smallest' }), color } : null;
  if (o.kind === 'average') return o.side === 'over' || o.side === 'under' ? { ...head, kind: 'average', side: o.side, color } : null;
  return o.kind === 'bar' ? { ...head, kind: 'bar', color } : null;
}

/** Rules from untrusted input, those that are malformed left out. */
export const parseRules = (input: unknown): readonly FormatRule[] => (Array.isArray(input) ? input.flatMap((r) => parseRule(r) ?? []).slice(0, MAX_RULES) : []);

/** A color, or the place `at` between it and a second one. */
export type Paint = readonly [from: FormatColor | 'none', to?: FormatColor | 'none', at?: number];
export interface Hit {
  readonly fill?: Paint;
  /** From where to where in the cell, 0 to 1. */
  readonly bar?: { readonly paint: Paint; readonly from: number; readonly to: number };
  /** A rule marks the cell, rather than placing it among the others. */
  readonly strong: boolean;
  readonly words: string;
}
type Mark = Partial<Omit<Hit, 'words'>> & { readonly words: string };

/** A color over `bg`, as `#rrggbb`. `read` gives a theme variable's color, empty when unset. */
export function paintHex([from, to, at = 0]: Paint, bg: string, read: (name: string) => string | undefined): `#${string}` {
  const rgb = (c: FormatColor | 'none'): number[] => {
    const hex = c === 'none' ? bg : c.startsWith('#') ? c : read(TONES[c as FormatTone][0]) || TONES[c as FormatTone][1];
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  const [a, b, under] = [rgb(from), rgb(to ?? from), rgb('none')];
  return `#${a.map((v, i) => Math.round((v + (b[i]! - v) * at) * TINT + under[i]! * (1 - TINT)).toString(16).padStart(2, '0')).join('')}`;
}

const cssColor = (c: FormatColor | 'none'): string => (c === 'none' ? BG : c.startsWith('#') ? c : `var(${TONES[c as FormatTone].join()})`);
export const paintCss = ([from, to, at = 0]: Paint): string => `color-mix(in srgb,${to ? `color-mix(in srgb,${cssColor(to)} ${at * 100}%,${cssColor(from)})` : cssColor(from)} ${TINT * 100}%,${BG})`;

/** A rule as a function of a cell's value, over the numbers of its column. `text` is what the rule looks for, in words. */
export function markOf<R>(rule: FormatRule, col: Pick<Column<R>, 'value' | 'values'>, numbers: () => Float64Array, text: string, msgs: FormatMessages): (record: R) => Mark | null {
  const number = (record: R): number | null => {
    const v = col.value(record);
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  if (rule.kind === 'match' || rule.kind === 'rank' || rule.kind === 'average') {
    const { color } = rule;
    const mark: Mark = { fill: [color], strong: true, words: rule.name ?? msgs.formatCell(color.startsWith('#') ? null : msgs.formatTone(color as FormatTone), text) };
    if (rule.kind === 'match') {
      const test = cellTest(col, rule.filter);
      return (r) => (test(r) ? mark : null);
    }
    const all = numbers();
    if (!all.length) return () => null;
    const up = rule.kind === 'average' ? rule.side === 'over' : rule.pick !== 'smallest';
    const rank = rule.kind === 'rank' ? Math.min(rule.count, all.length) : 0;
    const limit = rank ? all.slice().sort()[up ? all.length - rank : rank - 1]! : all.reduce((a, b) => a + b / all.length, 0);
    // The sum of decimals is off in the last digits, so the average of equal numbers is not quite theirs.
    const off = rank ? 0 : Math.abs(limit) * 1e-12;
    return (r) => {
      const v = number(r);
      return v !== null && ((rank > 0 && v === limit) || (up ? v > limit + off : v < limit - off)) ? mark : null;
    };
  }
  // A name alone would say the same of every number.
  const say = (own: string): string => (rule.name ? `${rule.name}: ${own}` : own);
  let [min, max] = [Infinity, -Infinity];
  for (const v of numbers()) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (rule.kind === 'bar') {
    const [low, high, far] = [Math.min(min, 0), Math.max(max, 0), Math.max(-min, max)];
    const at = (v: number): number => (v - low) / (high - low);
    return (r) => {
      const v = number(r);
      if (v === null || !(far > 0)) return null;
      return { bar: { paint: [rule.color], from: at(Math.min(v, 0)), to: at(Math.max(v, 0)) }, words: say(msgs.formatShare(Math.round((v / far) * 100))) };
    };
  }
  const steps = rule.colors.length - 1;
  return (r) => {
    const v = number(r);
    if (v === null) return null;
    const at = max > min ? (v - min) / (max - min) : 0;
    const k = Math.min(Math.floor(at * steps), steps - 1);
    return { fill: [rule.colors[k]!, rule.colors[k + 1]!, at * steps - k], words: say(msgs.formatPlace(Math.round(at * 100))) };
  };
}

/** The first fill and the first bar of the rules, and the words of both. */
export function hitOf<R>(marks: readonly ((record: R) => Mark | null)[], record: R): Hit | null {
  let fill: Mark | undefined;
  let bar: Mark | undefined;
  for (const mark of marks) {
    const m = mark(record);
    if (m?.fill) fill ??= m;
    if (m?.bar) bar ??= m;
  }
  if (!fill && !bar) return null;
  return { ...(fill && { fill: fill.fill! }), ...(bar && { bar: bar.bar! }), strong: fill?.strong === true, words: [...new Set([fill?.words, bar?.words])].filter((w) => w).join('; ') };
}

const VALUE = 'value:';
/** Whether the JSON array of a pivot line's members names one on the innermost level, and no member that stands for others. */
function inner(id: string, levels: number): boolean {
  const path = JSON.parse(id) as readonly unknown[];
  return path.length === levels && !path.some((m) => Array.isArray(m) && m[0] === 'others');
}

export interface FormatPart<R> {
  readonly rules: readonly FormatRule[];
  /** Takes the rules of a state, as untrusted data. */
  take(input: unknown): void;
  /** The days the rules on a moving date stand for now. */
  moving(): readonly unknown[];
  /** What a state keeps of them. */
  saved(): { readonly formatRules?: readonly FormatRule[] };
  start(core: Core<R>): void;
  draw(c: HTMLElement, col: Column<R>, id: Id, record: R): void;
  /** The column menu's items. */
  items(id: string, anchor: Element): [string, () => void][];
  /** The cell in an output: what lies under its text, and whether the text is bold. */
  paint(col: Column<R>, id: Id, record: R, box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }, bg: string, read: (name: string) => string | undefined): { readonly items: readonly SceneItem[]; readonly strong: boolean } | null;
  /** What a rule names the column by, null for one no rule is for. */
  keyOf(col: Pick<Column<R>, 'id'>): string | null;
  /** Whether rules are for this row: in a pivot, a line of the innermost level. */
  takes(id: Id): boolean;
  rulesOf(key: string): readonly FormatRule[];
  /** How many cells the largest and the average are taken from. */
  counted(key: string): number;
  hit(col: Column<R>, id: Id, record: R): Hit | null;
}
export type FormatEngine = <R>() => FormatPart<R>;
/** What the dialog reads. */
export interface FormatDialogHost<R> {
  readonly core: Core<R>;
  readonly part: FormatPart<R>;
  readonly key: string;
  readonly def: Column<R>;
  readonly anchor: Element;
  /** A rule in words. */
  readonly text: (rule: FormatRule) => string;
}
export interface FormatDialog {
  readonly label: (msgs: Required<GridMessages>) => string;
  readonly open: <R>(host: FormatDialogHost<R>) => void;
}

/** What a filter looks for, in words. */
export function filterText<R>(f: ColumnFilter, col: Column<R>, msgs: Required<GridMessages> & FormatMessages): string {
  const show = (v: Scalar): string => (v === null || v === '' ? msgs.empty : col.screen && v !== undefined ? col.screen(v) || String(v) : optionText(col, v));
  const range = (a: Scalar | undefined, b: Scalar | undefined): string => msgs.formatRange(a === undefined ? null : show(a), b === undefined ? null : show(b));
  switch (f.kind) {
    case 'text':
      return `${msgs.operator(f.op)} ${f.value}`;
    case 'compare':
      return `${msgs.compareNumber(f.op)} ${show(f.value)}`;
    case 'number':
      return range(f.min, f.max);
    case 'date':
      return range(f.from, f.to);
    case 'set':
      return f.values.map(show).join(', ');
    case 'blank':
      return f.blank ? msgs.isBlank : msgs.isNotBlank;
    case 'relative':
      return msgs.relativeDates(f.unit, f.from, f.to);
  }
}

/** What a rule looks for, in words. */
export const ruleText = <R>(rule: FormatRule, col: Column<R>, msgs: Required<GridMessages> & FormatMessages): string =>
  rule.kind === 'match' ? filterText(rule.filter, col, msgs) : rule.kind === 'rank' ? msgs.formatRank(rule.count, rule.pick ?? 'largest') : rule.kind === 'average' ? msgs.formatAverage(rule.side) : rule.kind === 'scale' ? msgs.formatScale : msgs.formatBar;

function formatsPart<R>(dialog: FormatDialog | undefined): FormatPart<R> {
  let core!: Core<R>;
  let given: unknown;
  let rules: readonly FormatRule[] = [];
  /** The derived rows and the rules the two tables below are of. */
  let of: unknown;
  let at: unknown;
  let marks = new Map<string, readonly ((record: R) => Mark | null)[]>();
  let numbers = new Map<string, Float64Array>();

  const fresh = (): void => {
    if (of === core.derived && at === rules) return;
    [of, at] = [core.derived, rules];
    marks = new Map();
    numbers = new Map();
  };
  const levels = (axis: 'rows' | 'columns'): number => core.pivot?.[axis]?.length ?? 0;
  const keyOf = ({ id }: Pick<Column<R>, 'id'>): string | null => {
    if (!core.pivot) return id;
    const end = id.lastIndexOf(']') + 1;
    return id !== PIVOT_ROWS && inner(id.slice(0, end), levels('columns')) ? VALUE + id.slice(end) : null;
  };
  const takes = (id: Id): boolean => !core.pivot || inner(String(id), levels('rows'));
  const numbersOf = (key: string): Float64Array => {
    fresh();
    let all = numbers.get(key);
    if (!all) {
      const out: number[] = [];
      const add = (v: Scalar): void => void (typeof v === 'number' && Number.isFinite(v) && out.push(v));
      if (core.pivot) {
        const cols = (core.pview?.columns ?? []).filter((c) => keyOf(c) === key);
        for (const line of core.pview?.lines ?? []) if (takes(line.id)) for (const c of cols) add(c.value(line));
      } else {
        const def = core.defOf(key);
        const { filter } = core.derivedQuery;
        if (def)
          for (const id of core.source.ids()) {
            const record = core.source.get(id);
            if (record !== undefined && (!filter || filter(record))) add(def.value(record));
          }
      }
      numbers.set(key, (all = Float64Array.from(out)));
    }
    return all;
  };
  const msgsNow = (): Required<GridMessages> & FormatMessages => ({ ...DEFAULT_FORMAT_MESSAGES, ...core.msgs });
  const daysOf = (f: RelativeFilter) => relativeDates(f, { zone: core.zone, ...datesOf(core.groupText) });
  const marksOf = (col: Column<R>): readonly ((record: R) => Mark | null)[] => {
    fresh();
    let own = marks.get(col.id);
    if (!own) {
      const key = keyOf(col);
      const msgs = msgsNow();
      own = rules
        // The grid holds only some rows of a server, so none of them is known to be the largest.
        .filter((r) => r.col === key && (r.kind === 'match' || !core.open || core.pivot !== undefined))
        .map((r) => {
          const rule = r.kind === 'match' && r.filter.kind === 'relative' ? { ...r, filter: daysOf(r.filter) } : r;
          return markOf(rule, col, () => numbersOf(r.col), ruleText(r, col, msgs), msgs);
        });
      marks.set(col.id, own);
    }
    return own;
  };
  const hit = (col: Column<R>, id: Id, record: R): Hit | null => {
    const own = rules.length ? marksOf(col) : [];
    return own.length && takes(id) ? hitOf(own, record) : null;
  };

  return {
    get rules() {
      return rules;
    },
    take(input) {
      if (input === rules || input === given) return;
      given = input;
      rules = parseRules(input);
    },
    moving: () => rules.flatMap((r) => (r.kind === 'match' && r.filter.kind === 'relative' ? [daysOf(r.filter)] : [])),
    saved: () => (rules.length ? { formatRules: rules } : {}),
    start(own) {
      core = own;
      adoptStyle(core.container, STYLE);
    },
    draw(c, col, id, record) {
      const h = hit(col, id, record);
      if (!h) {
        if (c.dataset.format === undefined) return;
        delete c.dataset.format;
        c.style.removeProperty('--fs-grid-format');
        c.removeAttribute('aria-description');
        return;
      }
      c.dataset.format = h.strong ? 'strong' : '';
      const base = h.fill ? paintCss(h.fill) : c.dataset.pin ? BG : 'transparent';
      const [from, to] = [(h.bar?.from ?? 0) * 100, (h.bar?.to ?? 0) * 100];
      c.style.setProperty('--fs-grid-format', h.bar ? `linear-gradient(to ${core.rtl ? 'left' : 'right'},transparent ${from}%,${paintCss(h.bar.paint)} ${from}% ${to}%,transparent ${to}%) center/calc(100% - 4px) calc(100% - 6px) no-repeat,${base}` : base);
      c.setAttribute('aria-description', h.words);
    },
    items(id, anchor) {
      const def = core.pivot ? (core.pview?.columns.find((c) => c.id === id) as Column<R> | undefined) : core.defOf(id);
      const key = def && keyOf(def);
      if (!dialog || !def || !key) return [];
      return [[dialog.label(core.msgs), () => dialog.open({ core, part: this, key, def, anchor, text: (rule) => ruleText(rule, def, msgsNow()) })]];
    },
    paint(col, id, record, { x, y, width, height }, bg, read) {
      const h = hit(col, id, record);
      if (!h) return null;
      const items: SceneItem[] = h.fill ? [{ kind: 'rect', x, y, width, height, fill: paintHex(h.fill, bg, read) }] : [];
      if (h.bar) {
        const long = (width - 4) * (h.bar.to - h.bar.from);
        const start = (width - 4) * h.bar.from;
        items.push({ kind: 'rect', x: x + 2 + (core.rtl ? width - 4 - start - long : start), y: y + 3, width: long, height: height - 6, fill: paintHex(h.bar.paint, bg, read) });
      }
      return { items, strong: h.strong };
    },
    keyOf,
    takes,
    rulesOf: (key) => rules.filter((r) => r.col === key),
    counted: (key) => numbersOf(key).length,
    hit,
  };
}

/** The `formatRules` option's value: cells get a look by the rules of `ColumnState.formatRules`. Made once, outside the render. */
export function gridFormatRules({ dialog }: GridFormatRulesOptions = {}): GridFormatRules {
  const engine: FormatEngine = <R>() => formatsPart<R>(dialog as unknown as FormatDialog | undefined);
  return engine as unknown as GridFormatRules;
}
