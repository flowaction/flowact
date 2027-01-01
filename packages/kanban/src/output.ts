/**
 * The board as one `@flowact/export` scene, for `paginate`, `toSvg` and `toPdf`. It draws the
 * screen's grid from the board's own sizes, without its scrolling: every lane and every card of each cell, a cell as
 * tall as its cards need (at least the screen's lane height).
 */
import type { Id } from '@flowact/data';
import { sceneColor, screenTextWidth } from '@flowact/dom/internal';
import { layoutText, textDirection, type Font, type MissingGlyph, type Scene, type SceneItem, type SceneOptions, type SceneText } from '@flowact/export';
import type { WipState } from './board.ts';
import { GAP } from './heights.ts';
import { STATE, type KanbanState } from './state.ts';
import type { Kanban } from './view.ts';

/** A card's box in scene px. */
export interface KanbanSceneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What a card template draws from: the card, its index in its cell, and its box. */
export interface KanbanSceneCardContext<R = unknown> {
  readonly id: Id;
  readonly record: R;
  readonly index: number;
  readonly box: KanbanSceneBox;
}

/**
 * `theme` names are the screen's `--fs-kb-*` CSS variables. `title` defaults to the board's accessible name. `visible`
 * is refused with `RangeError`: the scene is always the whole board.
 */
export interface KanbanSceneOptions<R = unknown> extends SceneOptions {
  /**
   * Draws a card's content in its box in place of its text, as the `card` factory does on screen. Without it a card
   * draws the text its `card` view writes. The relation count and `cardDate` text are drawn either way.
   */
  readonly card?: (ctx: KanbanSceneCardContext<R>) => readonly SceneItem[];
}

/** The screen's CSS variables (style.ts) and their values when the page sets none, white written out for the PDF writer. */
const THEME = {
  '--fs-kb-bg': '#f4f5f7',
  '--fs-kb-cell': '#e9ebef',
  '--fs-kb-card': '#ffffff',
  '--fs-kb-text': '#172b4d',
  '--fs-kb-muted': '#44546f',
  '--fs-kb-warn': '#8f3d00',
  '--fs-kb-over': '#ae2e24',
  '--fs-kb-late': '#ae2e24',
} as const;
type ThemeName = keyof typeof THEME;

/** The screen's sizes (view.ts, style.ts) in px. */
const COLUMN_PX = 272;
const COLLAPSED_PX = 48;
const HEAD_PX = 40;
const HEAD_LINE = 3;
const LANE_PX = 36;
const TOGGLE_PX = 24;
const FLEX_GAP = 4;
const TITLE_GAP = 6;
const CARD_PAD_Y = 6;
const CARD_PAD_X = 8;
const REL_PAD = 44;
const DATE_PAD = 20;
const DATE_BOTTOM = 4;
const TEXT_PX = 13;
const SMALL_PX = 11;
/** The column count is a `@flowact/ui-css` badge: its text size and inline padding without a theme. */
const BADGE_PX = 12;
const BADGE_PAD = 8;
const LINE_HEIGHT = 1.35;
const RING = 2;
/** What the relation marker's CSS `content` writes before the count: a two-way arrow and a no-break space. */
const REL_MARK = '⇄ ';

/** `auto`: the screen box is `dir="auto"`, so a line cut to `maxWidth` starts at the start of its own direction, as CSS starts a line too long for its box. */
type TextStyle = { readonly size: number; readonly weight?: SceneText['weight']; readonly fill: string; readonly anchor?: SceneText['anchor']; readonly maxWidth?: number; readonly maxLines?: number; readonly auto?: boolean };

/** `#rgb` and `#rgba` written out to `#rrggbb` and `#rrggbbaa`, the forms the PDF writer reads. */
const longHex = (c: string): string => (/^#[\da-f]{3,4}$/i.test(c) ? `#${[...c.slice(1)].map((d) => d + d).join('')}` : c);

/**
 * The board as a scene of what its screen draws: the column headers with their
 * counts and WIP state, then each lane's header and cells with every card the cell holds, in board order. A collapsed
 * column keeps its narrow width and draws no cards; a collapsed lane draws its header only. In an `rtl` board the scene
 * mirrors as the screen does. With `cardHeight: 'auto'` every card is measured, the ones not on screen too, and a card
 * is taller than on screen where its text in the scene's font needs it. Selection, focus, drag and the editor are not
 * drawn. Must be called where the board is, in a browser, with the board shown: a card without a `card` template draws the text its screen `card` view writes.
 */
export function kanbanScene<R>(kanban: Kanban<R>, options: KanbanSceneOptions<R>): Scene {
  const state = STATE.get(kanban as Kanban<unknown>);
  if (!state) throw new TypeError('kanbanScene takes a board made by createKanban');
  const [opts, defs, cardHeight, laneHeight, dateOf, related, msgs, rtl, root] = state() as KanbanState<R>;
  const { store, card: factory, locale } = opts;
  const { fonts } = options;
  const [font] = fonts as [Font?];
  if (!font) throw new RangeError('kanbanScene needs at least one font');
  if (options.visible) throw new RangeError('kanbanScene draws the whole board; visible is not supported');
  const board = kanban.getBoard();
  const hasLanes = opts.lane !== undefined;
  const columnWidth = opts.columnWidth ?? COLUMN_PX;

  const theme = options.theme ?? 'screen';
  const css = theme === 'screen' ? root.ownerDocument.defaultView!.getComputedStyle(root) : null;
  const plain = sceneColor(root);
  const color = (name: ThemeName): string => longHex((typeof theme === 'function' ? theme(name) : css && plain(css.getPropertyValue(name).trim())) || THEME[name]);
  const [fg, muted, warn, over, lateFill] = (['--fs-kb-text', '--fs-kb-muted', '--fs-kb-warn', '--fs-kb-over', '--fs-kb-late'] as const).map(color) as [string, string, string, string, string];

  const widths = board.columns.map((c) => (kanban.isCollapsed('column', c.id) ? COLLAPSED_PX : columnWidth));
  const xs: number[] = [];
  let right = GAP;
  for (const w of widths) {
    xs.push(right);
    right += w + GAP;
  }
  const W = right + (widths.length ? 0 : GAP);
  /** A box given from the inline start edge, where the screen's grid puts it: mirrored in an RTL scene. */
  const x = (at: number, w = 0): number => (rtl ? W - at - w : at);

  const missing = new Map<number, MissingGlyph>();
  const line = (size: number): number => size * LINE_HEIGHT;
  /** Text widths in the screen's font: an `auto` line the screen cuts starts at the start of its own direction. */
  const screenWidth = screenTextWidth(root);
  /** Lines of `s` from `top`, each a CSS line box of the size, anchored at the inline start (or `anchor`) edge `at`. */
  const text = (s: string, at: number, top: number, st: TextStyle): SceneText[] => {
    if (st.maxWidth !== undefined && st.maxWidth <= 0) return [];
    const lh = line(st.size);
    const k = st.size / font.unitsPerEm;
    const base = top + (lh - (font.ascent - font.descent) * k) / 2 + font.ascent * k;
    const laid = layoutText(s, fonts, { size: st.size, maxLines: st.maxLines ?? 1, ...(st.maxWidth !== undefined && { maxWidth: st.maxWidth }), ...(locale !== undefined && { locale }) });
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    const cut = st.auto && st.maxWidth !== undefined && (screenWidth ? screenWidth(s, st.size, st.weight ?? 400) > st.maxWidth : laid.ellipsis);
    const anchor = cut ? ((textDirection(s) === 'rtl') === rtl ? 'start' : 'end') : (st.anchor ?? 'start');
    const ax = cut && anchor === 'end' ? at + st.maxWidth! : at;
    return laid.lines.map((l, i) => ({ kind: 'text', x: x(ax), y: base + i * lh, text: l.text, size: st.size, weight: st.weight ?? 400, fill: st.fill, anchor, width: l.width, runs: l.runs }));
  };
  const widthOf = (s: string, size: number): number => (s ? layoutText(s, fonts, { size }).lines[0]!.width : 0);

  // The screen card view writes each card's text into an element of the board for the length of one read.
  const probe = root.ownerDocument.createElement('div');
  probe.className = 'fs-kb-card';
  if (cardHeight === 'auto') probe.style.width = `${columnWidth - 2 * GAP}px`;
  root.append(probe);
  // An element not rendered gives no `innerText`: its card view's lines run together as `textContent`, or are dropped.
  if (!probe.checkVisibility({ visibilityProperty: true })) {
    probe.remove();
    throw new RangeError('kanbanScene needs the board shown on screen to read its card text');
  }
  // Corners as the screen draws them, so a theme's --fs-radius reaches the scene.
  const cornerOf = (e: Element | null): number => (e ? parseFloat(root.ownerDocument.defaultView!.getComputedStyle(e).borderTopLeftRadius) || 0 : 0);
  const cardRadius = cornerOf(probe);
  // The card border (`--fs-card-border-width`) insets the content as on screen and is drawn when its color is plain.
  const probeStyle = root.ownerDocument.defaultView!.getComputedStyle(probe);
  const cardBorder = parseFloat(probeStyle.borderTopWidth) || 0;
  const borderColor = plain(probeStyle.borderTopColor);
  const cardLine = cardBorder && /^(#|rgba?\()/.test(borderColor) ? borderColor : '';
  const padX = CARD_PAD_X + cardBorder;
  const padY = CARD_PAD_Y + cardBorder;
  const cellRadius = cornerOf(root.querySelector('.fs-kb-cell'));
  const view = factory(probe);
  const read = (record: R, index: number): string => {
    view.update(record, index);
    view.flush?.();
    // A framework flush can run a pending update that recreates the board, taking the probe out of the document.
    if (!probe.isConnected) throw new RangeError('kanbanScene read card text from a board that a card view flush recreated');
    return probe.innerText;
  };

  /** What a card draws. Its text is laid out only to measure it, and again where it is drawn. */
  interface Look {
    readonly id: Id;
    readonly record: R;
    readonly lines: readonly string[];
    readonly rel: number;
    readonly date: string;
    readonly late: boolean;
    readonly height: number;
  }
  const textRoom = (w: number, rel: number): number => w - padX - (rel ? REL_PAD + cardBorder : padX);
  const look = (id: Id, index: number, w: number): Look | undefined => {
    const record = store.get(id);
    if (record === undefined) return undefined;
    const lines = read(record, index).split('\n').map((s) => s.trim()).filter(Boolean);
    const rel = related.get(id)?.size ?? 0;
    const [date, late] = dateOf?.(record) ?? ['', false];
    let height = cardHeight === 'auto' ? 0 : cardHeight;
    if (cardHeight === 'auto') {
      // The relation count and the date are the board's own and change the card's padding, so they are in for the measure.
      const own = [rel && 'fs-kb-rel', date && 'fs-kb-date'].filter(Boolean).map((cls) => Object.assign(root.ownerDocument.createElement('span'), { className: cls }));
      probe.append(...own);
      height = probe.offsetHeight;
      for (const e of own) e.remove();
      if (!options.card) {
        const n = lines.reduce((sum, s) => sum + text(s, 0, 0, { size: TEXT_PX, fill: fg, maxWidth: textRoom(w, rel), maxLines: Infinity }).length, 0);
        height = Math.max(height, Math.ceil(padY + n * line(TEXT_PX) + (date ? DATE_PAD + cardBorder : padY)));
      }
    }
    return { id, record, lines, rel, date, late, height };
  };

  const items: SceneItem[] = [];
  const rows: number[] = [HEAD_PX];
  try {
    board.columns.forEach((col, ci) => {
      const at = xs[ci]!;
      const w = widths[ci]!;
      const shut = kanban.isCollapsed('column', col.id);
      // As view.ts decorate: a column under its own limit shows the worst of its per-lane limits.
      const worst = board.cells.reduce<WipState>((s, row) => {
        const c = row[ci]?.wip ?? 'ok';
        return c === 'over' || s === 'ok' ? c : s;
      }, 'ok');
      const inLane = col.wip === 'ok' && worst !== 'ok';
      const base = inLane ? worst : col.wip;
      const wip = base !== 'ok' && defs.get(col.id)?.limit?.policy === 'block' ? 'blocked' : base;
      const stateText = wip === 'ok' ? '' : msgs.wip(wip, inLane);
      const tone = wip === 'at' ? warn : over;
      const count = col.limit === null ? String(col.count) : `${col.count} / ${col.limit}`;
      const start = at + FLEX_GAP + TOGGLE_PX + FLEX_GAP;
      const top = (HEAD_PX - HEAD_LINE - line(TEXT_PX)) / 2;
      const head: SceneItem[] = wip === 'ok' ? [] : [{ kind: 'rect', x: x(at, w), y: HEAD_PX - HEAD_LINE, width: w, height: HEAD_LINE, fill: tone }];
      // The badge's own size and padding as the screen draws them, so a theme that changes them reaches the scene.
      const badge = root.querySelector('.fs-kb-count');
      const bcs = badge ? root.ownerDocument.defaultView!.getComputedStyle(badge) : null;
      const badgePx = parseFloat(bcs?.fontSize ?? '') || BADGE_PX;
      const badgePad = parseFloat(bcs?.paddingInlineStart ?? '') || BADGE_PAD;
      const countTop = top + (line(TEXT_PX) - line(badgePx)) / 2;
      if (shut) head.push(...text(count, start + badgePad, countTop, { size: badgePx, fill: muted }));
      else {
        const countW = widthOf(count, badgePx) + 2 * badgePad;
        const stateW = widthOf(stateText, SMALL_PX);
        // Only the label shrinks, with an ellipsis, as its CSS `overflow: hidden` lets it. The state span stays a flex item
        // when empty, so its gap counts too.
        const room = w - (start - at) - FLEX_GAP - countW - TITLE_GAP - stateW - TITLE_GAP;
        const labelW = Math.max(0, Math.min(widthOf(col.label, TEXT_PX), room));
        head.push(...text(col.label, start, top, { size: TEXT_PX, weight: 600, fill: fg, maxWidth: room, auto: true }));
        head.push(...text(count, start + labelW + TITLE_GAP + badgePad, countTop, { size: badgePx, fill: muted }));
        if (stateText) head.push(...text(stateText, start + labelW + TITLE_GAP + countW + TITLE_GAP, top + (line(TEXT_PX) - line(SMALL_PX)) / 2, { size: SMALL_PX, fill: tone }));
      }
      items.push({ kind: 'group', role: 'paragraph', name: msgs.column(col.label, col.count, col.limit, stateText), items: head });
    });

    let y = HEAD_PX;
    board.lanes.forEach((lane, li) => {
      if (hasLanes) {
        const start = GAP + TOGGLE_PX + FLEX_GAP;
        const top = y + GAP + (TOGGLE_PX - line(TEXT_PX)) / 2;
        const labelW = widthOf(lane.label, TEXT_PX);
        items.push({
          kind: 'group',
          role: 'paragraph',
          name: msgs.lane(lane.label, lane.count),
          items: [...text(lane.label, start, top, { size: TEXT_PX, weight: 600, fill: fg }), ...text(String(lane.count), start + labelW + TITLE_GAP, top, { size: TEXT_PX, fill: muted })],
        });
        y += LANE_PX;
        rows.push(y);
        if (kanban.isCollapsed('lane', lane.id)) return;
      }
      const open = board.columns.map((c) => !kanban.isCollapsed('column', c.id));
      const looks = board.cells[li]!.map((c, ci) => (open[ci] ? c.ids.map((id, i) => look(id, i, widths[ci]! - 2 * GAP)) : []));
      /** The top and bottom of each card of each cell, from the lane's top. */
      const spans = looks.map((cell) => {
        let end = 0;
        return cell.map((l) => {
          const top = end + GAP;
          end = top + (l?.height ?? (cardHeight === 'auto' ? -GAP : cardHeight));
          return [top, end] as const;
        });
      });
      const h = Math.max(laneHeight, ...spans.map((cell) => (cell.at(-1)?.[1] ?? 0) + GAP));
      board.columns.forEach((col, ci) => {
        const cell = board.cells[li]![ci]!;
        const at = xs[ci]!;
        const w = widths[ci]!;
        const cellItems: SceneItem[] = [{ kind: 'rect', x: x(at, w), y, width: w, height: h, radius: cellRadius, fill: color('--fs-kb-cell') }];
        if (cell.wip !== 'ok') cellItems.push({ kind: 'rect', x: x(at, w) + RING / 2, y: y + RING / 2, width: w - RING, height: h - RING, radius: Math.max(0, cellRadius - RING / 2), stroke: cell.wip === 'at' ? warn : over, strokeWidth: RING });
        looks[ci]!.forEach((l, i) => {
          if (l) cellItems.push(card(l, i, at + GAP, y + spans[ci]![i]![0], w - 2 * GAP));
        });
        const name = hasLanes ? `${col.label}, ${lane.label}` : col.label;
        items.push({ kind: 'group', role: 'figure', name: msgs.cell(name, cell.ids.length, cell.count, cell.limit, cell.wip === 'ok' ? '' : msgs.wip(cell.wip, false)), items: cellItems });
      });
      // A page breaks where it cuts no card of any cell. With cards of one height that is below every card.
      let reach = 0;
      for (const [top, end] of spans.flat().sort((a, b) => a[0] - b[0])) {
        if (reach && top > reach) rows.push(y + reach + Math.min(GAP, top - reach) / 2);
        reach = Math.max(reach, end);
      }
      if (reach) rows.push(y + reach + GAP / 2);
      y += h;
      rows.push(y);
    });
    rows.push(y + GAP);
  } finally {
    view.destroy();
    probe.remove();
  }

  /** A card at the inline start offset `at` and `top`: its box, its content, its relation count and date. */
  function card({ id, record, lines, rel, date, late, height }: Look, index: number, at: number, top: number, w: number): SceneItem {
    const box = { x: x(at, w), y: top, width: w, height };
    const inner: SceneItem[] = [];
    if (options.card) inner.push(...options.card({ id, record, index, box }));
    else {
      const room = textRoom(w, rel);
      let ty = top + padY;
      for (const s of lines) {
        if (ty >= top + height) break;
        const laid = text(s, at + padX, ty, { size: TEXT_PX, fill: color('--fs-kb-text'), maxWidth: room, maxLines: Infinity });
        inner.push(...laid);
        ty += laid.length * line(TEXT_PX);
      }
    }
    if (rel) inner.push(...text(`${REL_MARK}${rel}`, at + w - padX, top + padY, { size: SMALL_PX, fill: muted, anchor: 'end' }));
    if (date) inner.push(...text(date, at + padX, top + height - cardBorder - DATE_BOTTOM - line(SMALL_PX), { size: SMALL_PX, fill: late ? lateFill : muted, maxWidth: w - 2 * padX, auto: true }));
    const edge: SceneItem[] = cardLine ? [{ kind: 'rect', x: box.x + cardBorder / 2, y: top + cardBorder / 2, width: w - cardBorder, height: height - cardBorder, radius: Math.max(0, cardRadius - cardBorder / 2), stroke: cardLine, strokeWidth: cardBorder }] : [];
    return {
      kind: 'group',
      role: 'figure',
      name: [...lines, late && msgs.overdue, date].filter(Boolean).join(', ') || msgs.card,
      items: [{ kind: 'rect', ...box, radius: cardRadius, fill: color('--fs-kb-card') }, { kind: 'clip', ...box, items: inner }, ...edge],
    };
  }

  const H = rows.at(-1)!;
  const name = root.getAttribute('aria-label') ?? msgs.board;
  return {
    width: W,
    height: H,
    direction: rtl ? 'rtl' : 'ltr',
    lang: locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    title: options.title ?? name,
    fonts,
    items: [
      { kind: 'group', role: 'artifact', items: [{ kind: 'rect', x: 0, y: 0, width: W, height: H, fill: color('--fs-kb-bg') }] },
      { kind: 'group', role: 'figure', name, items },
    ],
    bands: { rows: [...new Set(rows)].filter((r) => r > 0 && r < H).sort((a, b) => a - b), columns: xs.slice(1).map((at) => x(at - GAP / 2)).sort((a, b) => a - b) },
    repeat: { top: HEAD_PX, start: 0 },
    missing: [...missing.values()],
  };
}
