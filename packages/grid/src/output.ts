/**
 * The grid as an output scene: every derived row over the visible columns, not
 * only the mounted ones, drawn as the screen draws them. Pivot header bands, the column header row, record and group
 * rows with their tree indent and toggle, and the summary row. Selection, focus, the filter row, menus, and editors
 * are left out. Cell text follows the screen: `screen`, then `format`, then the value as text.
 */
import type { Row } from '@flowact/data';
import { sceneColor, screenTextWidth } from '@flowact/dom/internal';
import { layoutText, textDirection, type MissingGlyph, type Scene, type SceneGroup, type SceneItem, type SceneOptions, type SceneRole, type SceneText } from '@flowact/export';
import type { PlainGrid } from './grid.ts';
import { aggText, footLabel, groupLabel, nameSpan, showsTotals, text, type SheetView } from './sheet.ts';
import { headsOf } from './span.ts';
import { STATE } from './state.ts';

/** A cell's box in scene px. */
export interface GridSceneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * `theme` names the grid's CSS variables `--fs-grid-bg`, `--fs-grid-fg`, `--fs-grid-head-bg`, `--fs-grid-group-bg` and
 * `--fs-grid-line`; `'screen'` also takes the grid's computed font size, the others 16 px. `title` defaults to the
 * grid's `label`, else `messages.sheet`. `visible` keeps the rows and unpinned columns scrolled into view,
 * and throws `RangeError` for a grid with no size on screen, hidden or detached.
 */
export interface GridSceneOptions<R> extends SceneOptions {
  /** Derived rows `from` (inclusive) to `to` (exclusive), by index into `getRows().rows`, the page shown when the grid has pages. Without it and without `visible`, every page. `'selected'` draws the selected records alone, as `gridSheet` writes them: flat, with no group row and no summary row. A pivot draws every line. */
  readonly rows?: { readonly from: number; readonly to: number } | 'selected';
  /**
   * By column id: scene items for a record cell in place of its text, as `render` and `mount` draw it on screen. Clipped
   * to the cell. Undefined keeps the cell's text.
   */
  readonly cells?: Readonly<Record<string, (row: Extract<Row, { kind: 'record' }>, record: R, box: GridSceneBox) => readonly SceneItem[] | undefined>>;
}

/** The stylesheet's colour defaults, by CSS variable, as `#rrggbb`, which the PDF writer takes. */
const COLORS = {
  '--fs-grid-bg': '#ffffff',
  '--fs-grid-fg': '#1f2328',
  '--fs-grid-head-bg': '#f4f4f5',
  '--fs-grid-group-bg': '#fafafa',
  '--fs-grid-line': '#e4e4e7',
  '--fs-grid-note': '#2563eb',
} as const;
type ColorName = keyof typeof COLORS;
/** The shared theme token each colour variable falls back to in the stylesheet, read when the variable itself is unset. */
const TOKENS: Readonly<Record<ColorName, string>> = {
  '--fs-grid-bg': '--fs-bg',
  '--fs-grid-fg': '--fs-fg',
  '--fs-grid-head-bg': '--fs-surface-1',
  '--fs-grid-group-bg': '--fs-surface-1',
  '--fs-grid-line': '--fs-border',
  '--fs-grid-note': '--fs-primary',
};
/** Screen CSS: cell inline padding, tree indent and toggle width, header gap, sort mark size, wrapping cell leading. */
const PAD = 8;
const INDENT = 16;
const GAP = 4;
const SORT_SIZE = 11;
const WRAP_LEADING = 1.4;
/** The corner of a cell with a note, px. */
const NOTE = 8;
/** The grid's own cap on a row's height. */
const MAX_ROW = 100_000;
/** The columns of controls the grid adds, not imported: grid.ts would bring its stylesheet and closures into this function's bundle. */
const TOOL = /^fs-(?:select|move|detail)$/;
const NUMBER = 'fs-number';

/** A column's `align` as a text anchor. */
const anchor = (align: 'start' | 'center' | 'end' | undefined): SceneText['anchor'] => (align === 'center' ? 'middle' : (align ?? 'start'));
const group = (role: SceneRole, items: SceneItem[], name?: string): SceneGroup => ({ kind: 'group', role, ...(name === undefined ? {} : { name }), items });

/**
 * The grid's scene, for `paginate` and the writers. Headers repeat on every page (`repeat.top`), start-pinned columns
 * repeat at the start edge (`repeat.start`), and pages cut between rows and between columns. A right-to-left grid
 * gives a mirrored scene. A pivot that shows a note in place of its table gives that note. Throws in range mode,
 * where the grid holds only the loaded rows, and for a grid `createGrid` or `createPlainGrid` did not make.
 */
export function gridScene<R>(grid: PlainGrid<R>, options: GridSceneOptions<R>): Scene {
  const read = STATE.get(grid);
  if (!read) throw new TypeError('gridScene takes a grid that createGrid or createPlainGrid made');
  const [root, lay, source, rh, placed, pview, refusal, footNow, query, , msgs, range, locale, heights, overNow, seen, whole, sheet, number, , formats] = read();
  if (range) throw new Error('gridScene is not available in range mode: the grid holds only the loaded rows');
  const { fonts, theme = 'screen' } = options;
  const font = fonts[0];
  if (!font) throw new RangeError('gridScene needs at least one font');
  const view = root.ownerDocument.defaultView;
  const css = theme === 'screen' && view ? view.getComputedStyle(root) : null;
  const plain = sceneColor(root);
  const token = (name: string): string => (css ? plain(css.getPropertyValue(name).trim()) : '');
  const color = (name: ColorName): string => (typeof theme === 'function' ? theme(name) : token(name) || token(TOKENS[name])) || COLORS[name];
  const [bg, fg, headBg, groupBg, line] = (['--fs-grid-bg', '--fs-grid-fg', '--fs-grid-head-bg', '--fs-grid-group-bg', '--fs-grid-line'] as const).map(color) as [string, string, string, string, string];
  const size = (css && parseFloat(css.fontSize)) || 16;
  const rtl = root.dir === 'rtl';
  const tree = root.getAttribute('role') === 'treegrid';
  const title = options.title ?? root.getAttribute('aria-label') ?? msgs.sheet;
  const lang = locale ?? (root.ownerDocument.documentElement.lang || Intl.DateTimeFormat().resolvedOptions().locale);
  const sheetView = (): Partial<SheetView<unknown>> => sheet('xlsx') as Partial<SheetView<unknown>>;
  /** Whether a record is selected, when only those are drawn. */
  const picked = options.rows === 'selected' ? sheetView().picked : undefined;
  const between = typeof options.rows === 'object' ? options.rows : undefined;
  const [foot, over] = picked ? [0, 0] : [footNow, overNow];
  const derived = between || options.visible ? grid.getRows() : whole;
  const sorted = grid.getColumnState().sort.filter((s) => lay.index.has(s.col));
  const scene = (items: SceneItem[], width: number, height: number, top: number, start: number, rows: number[], columns: number[]) => ({
    width,
    height,
    direction: rtl ? ('rtl' as const) : ('ltr' as const),
    lang,
    title,
    items,
    bands: { rows, columns },
    repeat: { top, start },
    fonts,
    missing: [...missing.values()],
  });

  /** Text widths in the screen's font, which decide whether the screen cuts a line. */
  const screenWidth = screenTextWidth(root);
  /**
   * A one-line text in the content box [u0, u1] from the start edge, cut with an ellipsis, on the row at `y`. In a
   * `dir="auto"` screen box (`auto`) a line the screen cuts starts at the start of its own direction, as CSS starts a
   * line too long for its box at the box's start whatever its `text-align`.
   */
  const ascent = font.ascent / font.unitsPerEm;
  const em = (font.ascent - font.descent) / font.unitsPerEm;
  let mirror = (u0: number, u1: number): [number, number] => [u0, u1];
  /** Each character no font has, once: a table repeats it in every cell. */
  const missing = new Map<number, MissingGlyph>();
  const say = (s: string, u0: number, u1: number, y: number, align: SceneText['anchor'], weight: SceneText['weight'] = 400, px = size, auto = false): SceneText | null => {
    if (!s || u1 <= u0) return null;
    const laid = layoutText(s, fonts, { size: px, maxWidth: u1 - u0, maxLines: 1, locale: lang });
    const [l] = laid.lines;
    if (!l?.text) return null;
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    const cut = auto && (screenWidth ? screenWidth(s, px, weight) > u1 - u0 : laid.ellipsis);
    const anchor = cut ? ((textDirection(s) === 'rtl') === rtl ? 'start' : 'end') : align;
    const [x0, x1] = mirror(u0, u1);
    const x = anchor === 'middle' ? (x0 + x1) / 2 : (anchor === 'end') !== rtl ? x1 : x0;
    // The line box is the row less its bottom border, the glyphs centred in it as CSS centres the font's ascent and descent.
    const baseline = y + (rh - 1 - em * px) / 2 + ascent * px;
    return { kind: 'text', x, y: baseline, text: l.text, size: px, weight, fill: fg, anchor, width: l.width, runs: l.runs };
  };
  const texts = (...t: (SceneText | null)[]): SceneItem[] => t.filter((x) => x !== null);

  /** A wrapping cell's padding above and below its lines, as the stylesheet computes it from the row height. */
  const wrapPad = Math.max(0, (rh - 1 - WRAP_LEADING * size) / 2);
  /** The lines of a wrapping cell's text in the box [u0, u1], laid out here: the scene has no DOM to read them off. */
  const wrapLines = (s: string, u0: number, u1: number): { readonly text: string; readonly width: number; readonly runs: SceneText['runs'] }[] => {
    if (!s || u1 <= u0) return [];
    const laid = layoutText(s, fonts, { size, maxWidth: u1 - u0, locale: lang });
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    return laid.lines.filter((l) => l.text);
  };
  /** A wrapping cell as one text item per line, from the top of the row down. */
  const sayWrapped = (s: string, u0: number, u1: number, y: number, align: SceneText['anchor'], weight: SceneText['weight'] = 400): SceneItem[] =>
    wrapLines(s, u0, u1).map((l, k): SceneText => {
      const [x0, x1] = mirror(u0, u1);
      const x = align === 'middle' ? (x0 + x1) / 2 : (align === 'end') !== rtl ? x1 : x0;
      const line = y + wrapPad + k * WRAP_LEADING * size;
      return { kind: 'text', x, y: line + (WRAP_LEADING * size - em * size) / 2 + ascent * size, text: l.text, size, weight, fill: fg, anchor: align, width: l.width, runs: l.runs };
    });

  if (refusal && root.hidden) {
    const note = refusal.textContent ?? '';
    const width = layoutText(note, fonts, { size }).lines[0]!.width + 2 * PAD;
    return scene([group('paragraph', texts(say(note, PAD, width - PAD, PAD, 'start')))], width, rh + 2 * PAD, 0, 0, [], []);
  }

  // Columns: the visible ones but the selection column, and with `visible` only the unpinned ones scrolled into view.
  let shown = lay.cols.flatMap((c, d) => (TOOL.test(c.id) ? [] : [d]));
  if (options.visible) {
    if (!root.clientWidth || !root.clientHeight) throw new RangeError('gridScene visible needs the grid shown on screen, with a size');
    const from = Math.abs(root.scrollLeft);
    const to = from + root.clientWidth - lay.leftWidth - lay.rightWidth;
    let u = 0;
    const center = new Set<number>();
    for (let d = lay.left; d < lay.right; d++) {
      const w = lay.widths[d]!;
      if (u < to && u + w > from) center.add(d);
      u += w;
    }
    shown = shown.filter((d) => d < lay.left || d >= lay.right || center.has(d));
  }
  const starts: number[] = [];
  let width = 0;
  for (const d of shown) {
    starts.push(width);
    width += lay.widths[d]!;
  }
  const W = width;
  if (rtl) mirror = (u0, u1) => [W - u1, W - u0];
  const startWidth = shown.reduce((w, d) => (d < lay.left ? w + lay.widths[d]! : w), 0);
  const at = new Map(shown.map((d, k) => [d, k]));

  // Rows: header bands, the column headers, the body rows asked for, the summary row.
  const head = placed.length + 1;
  const from = Math.max(0, between?.from ?? 0);
  const to = between?.to ?? derived.rows.length;
  /** The display indexes the scene holds. Pinned rows stand at the two ends of the list, so `visible` can skip some between. */
  const list = (options.visible ? seen() : derived.rows.map((_, i) => i)).filter((i) => {
    const row = derived.rows[i];
    return i >= from && i < to && (!picked || (row?.kind === 'record' && picked(row.id)));
  });
  /** The rows above the body: the headers, and a summary row at the top. */
  const above = head + over;

  /** The cells of a record over `shown`: each one's own column, its start, and its width, the covered ones left out. */
  const cellsOf = (record: unknown): { readonly d: number; readonly u: number; readonly w: number }[] => {
    const heads = headsOf(lay.cols, record, lay.left, lay.right, lay.tree);
    const out: { d: number; u: number; w: number }[] = [];
    shown.forEach((d, k) => {
      const own = heads?.[d] ?? d;
      const last = out.at(-1);
      // With `visible` the covering column may itself be scrolled out: its cell starts at the first shown one.
      if (last && last.d === own) last.w += lay.widths[d]!;
      else out.push({ d: own, u: starts[k]!, w: lay.widths[d]! });
    });
    return out;
  };

  /**
   * A record row's height. With `rowHeights` it is what the app asked for, or what the wrapping columns need with
   * their text laid out again here; the screen may have broken the lines elsewhere, so a row can differ by a line.
   */
  const heightOf = (row: Row | undefined): number => {
    if (!heights || row?.kind !== 'record') return rh;
    const want = heights === 'auto' ? 'auto' : heights(source.get(row.id) as R);
    if (want !== 'auto') return Number.isFinite(want) ? Math.min(Math.max(want, rh), MAX_ROW) : rh;
    const record = source.get(row.id);
    let tall = rh;
    for (const { d, u, w } of cellsOf(record)) {
      const col = lay.cols[d]!;
      if (!col.wrap) continue;
      const v = col.value(record);
      const s = col.screen ? col.screen(v) : col.format ? col.format(v, record) : text(v);
      const lines = wrapLines(s, u + PAD, u + w - PAD).length;
      if (lines) tall = Math.max(tall, Math.ceil(2 * wrapPad + lines * WRAP_LEADING * size) + 1);
    }
    return Math.min(tall, MAX_ROW);
  };
  /** The top of each body row in `list`, and after the last of them the body's height. */
  const tops: number[] = [0];
  for (const i of list) tops.push((tops.at(-1) as number) + heightOf(derived.rows[i]));
  const body = tops.at(-1) as number;
  const H = (above + foot) * rh + body;

  const backs: SceneItem[] = [{ kind: 'rect', x: 0, y: 0, width: W, height: H, fill: bg }, { kind: 'rect', x: 0, y: 0, width: W, height: head * rh, fill: headBg }];
  const rule = (y: number, h = rh) => backs.push({ kind: 'line', x1: 0, y1: y + h - 0.5, x2: W, y2: y + h - 0.5, stroke: line, strokeWidth: 1 });
  const rows: SceneItem[] = [];
  const cuts: number[] = [];

  // Pivot bands: one header cell across its columns, a line at its start edge.
  placed.forEach((band, k) => {
    const y = k * rh;
    const cells: SceneItem[] = [];
    for (const b of band) {
      const first = at.get(b.from);
      if (first === undefined) continue;
      let last = first;
      while (last + 1 < shown.length && shown[last + 1]! < b.to) last++;
      const u0 = starts[first]!;
      const u1 = starts[last]! + lay.widths[shown[last]!]!;
      const x = mirror(u0, u0)[0];
      backs.push({ kind: 'line', x1: x + (rtl ? -0.5 : 0.5), y1: y, x2: x + (rtl ? -0.5 : 0.5), y2: y + rh, stroke: line, strokeWidth: 1 });
      // The band's start border pushes its label 1 px further in.
      cells.push(group('header', texts(say(b.label, u0 + 1 + PAD, u1 - PAD, y, 'start', 600, size, true))));
    }
    rule(y);
    rows.push(group('row', cells));
  });

  // Column headers: the label aligned as the column, then the sort mark and its priority at the end. The column menu
  // button the screen puts after them is left out, so an end-aligned label ends where the menu would start.
  const hy = placed.length * rh;
  rule(hy);
  rows.push(
    group(
      'row',
      shown.map((d, k) => {
        const col = lay.cols[d]!;
        const rank = sorted.findIndex((s) => s.col === col.id);
        const dir = sorted[rank]?.dir;
        const mark = dir ? `${dir === 'asc' ? '▲' : '▼'}${sorted.length > 1 ? rank + 1 : ''}` : '';
        const u1 = starts[k]! + lay.widths[d]! - PAD;
        const sort = say(mark, starts[k]! + PAD, u1, hy, 'end', 600, SORT_SIZE);
        return group('header', texts(say(col.id === NUMBER ? '' : col.header, starts[k]! + PAD, u1 - (sort ? sort.width + GAP : 0), hy, anchor(col.align), 600, size, true), sort));
      }),
    ),
  );

  // Body rows.
  const collapsed = rtl ? '◂' : '▸';
  const groupDepth = query.groupBy?.length ?? 0;
  const lines: SceneItem[] = [];
  const cols = shown.map((d) => lay.cols[d]!);
  const count = (to: number): number => shown.filter((d) => d < to).length;
  const note = pview ? undefined : sheetView().note;
  const ink = note && color('--fs-grid-note');
  /** Where groups show their totals, read at the first group row. */
  let mode: SheetView<unknown>['groupTotals'] | null = null;
  for (const [n, i] of list.entries()) {
    const row = derived.rows[i];
    const y = above * rh + (tops[n] as number);
    const h = (tops[n + 1] as number) - (tops[n] as number);
    cuts.push(y);
    if (row?.kind === 'group') backs.push({ kind: 'rect', x: 0, y, width: W, height: h, fill: groupBg });
    rule(y, h);
    if (!row) continue;
    if (row.kind === 'group') {
      const u = PAD + (row.depth + (row.footer ? 1 : 0)) * INDENT;
      if (mode === null) mode = sheetView().groupTotals;
      if (mode) {
        const [first, to] = nameSpan(cols, count(lay.left), count(lay.right));
        const totals = showsTotals(row, mode);
        const own = totals ? cols.slice(first, to) : [];
        const label = row.footer ? footLabel(row, query.groupBy, own, msgs) : msgs.groupRow(groupLabel(row, query.groupBy, own, msgs.aggregate), row);
        const toggle = row.footer ? null : say(row.collapsed ? collapsed : '▾', starts[first]! + u, starts[first]! + u + INDENT, y, 'start', 600);
        const cells = [group('cell', texts(toggle, say(label, starts[first]! + u + (toggle ? INDENT : 0), (starts[to] ?? W) - PAD, y, 'start', 600, size, true)))];
        cols.forEach((col, k) => {
          if (k < first || k >= to) cells.push(group('cell', texts(say(totals ? aggText(col, row.aggregates[col.id], msgs.aggregate) : '', starts[k]! + PAD, (starts[k + 1] ?? W) - PAD, y, anchor(col.align), 600))));
        });
        lines.push(group('row', cells));
        continue;
      }
      const label = msgs.groupRow(groupLabel(row, query.groupBy, lay.cols, msgs.aggregate), row);
      lines.push(group('row', [group('cell', texts(say(row.collapsed ? collapsed : '▾', u, u + INDENT, y, 'start', 600), say(label, u + INDENT, W - PAD, y, 'start', 600, size, true)))]));
      continue;
    }
    const record = source.get(row.id);
    const at = cellsOf(record);
    const drawn = at.map(({ d, u, w }) => {
      const col = lay.cols[d]!;
      const role = pview && d === lay.tree ? 'header' : 'cell';
      const [x] = mirror(u, u + w);
      const look = formats?.paint(col, row.id, record, { x, y, width: w, height: h - 1 }, bg, typeof theme === 'function' ? theme : token);
      if (look) backs.push(...look.items);
      const weight = look?.strong ? 600 : 400;
      const made = options.cells?.[col.id]?.(row, record as R, { x, y, width: w, height: h });
      if (made) return group(role, [{ kind: 'clip', x, y, width: w, height: h, items: [...made] }]);
      let u0 = u + PAD;
      let toggle: SceneText | null = null;
      if (d === lay.tree && !picked) {
        u0 += ((row.group === null ? 0 : groupDepth) + row.level) * INDENT;
        if (tree) {
          toggle = say(row.hasChildren ? (row.expanded ? '▾' : collapsed) : '', u0, u0 + INDENT, y, 'start');
          u0 += INDENT;
        }
      }
      const v = col.value(record);
      const s = col.id === NUMBER ? number!(row.id) : col.screen ? col.screen(v) : col.format ? col.format(v, record) : text(v);
      if (col.wrap) return group(role, [...texts(toggle), ...sayWrapped(s, u0, u + w - PAD, y, anchor(col.align), weight)]);
      return group(role, texts(toggle, say(s, u0, u + w - PAD, y, anchor(col.align), weight, size, true)));
    });
    const cells = drawn.map((g, k): SceneGroup => {
      const { d, u, w } = at[k]!;
      if (!ink || !note(record, lay.cols[d]!.id)) return g;
      const [x0, x1] = mirror(u, u + w);
      const [x, inner] = rtl ? [x0, x0 + NOTE] : [x1, x1 - NOTE];
      return { ...g, items: [...g.items, { kind: 'path', d: `M ${inner} ${y} L ${x} ${y} L ${x} ${y + NOTE} Z`, fill: ink }] };
    });
    lines.push(group('row', cells));
  }

  // The summary row: each aggregate with its function name, the total label in the tree column; a pivot's total line.
  const summary = (y: number): void => {
    backs.push({ kind: 'rect', x: 0, y, width: W, height: rh, fill: headBg }, { kind: 'line', x1: 0, y1: y + 0.5, x2: W, y2: y + 0.5, stroke: line, strokeWidth: 1 });
    rule(y);
    const total = pview?.total;
    rows.push(
      group(
        'row',
        shown.map((d, k) => {
          const col = lay.cols[d]!;
          const v = pview ? (total ? (col.format ? col.format(col.value(total), total) : text(col.value(total))) : '') : col.agg ? aggText(col, derived.totals[col.id], msgs.aggregate) : d === lay.tree ? msgs.total : '';
          // Below its top border, one px lower than a body cell's text.
          return group('cell', texts(say(v, starts[k]! + PAD, starts[k]! + lay.widths[d]! - PAD, y + 1, anchor(col.align), 600)));
        }),
      ),
    );
  };
  if (over) summary(head * rh);
  rows.push(...lines);
  if (foot) {
    cuts.push(H - rh);
    summary(H - rh);
  }
  cuts.push(H);

  const edges = [...starts.slice(1), W].map((u) => (rtl ? W - u : u));
  return scene([group('artifact', backs), group('table', rows, title)], W, H, above * rh, startWidth, cuts, edges);
}
