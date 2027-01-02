/** Cell ranges (`GridOptions.cellSelection`): selecting them by pointer, clearing them, and the fill handle and its keys. */
import type { Id, Row } from '@flowact/data';
import type { CellFocus } from '@flowact/virtual';
import { adoptStyle } from '../adopt-style.ts';
import type { Column } from '../columns.ts';
import { MODIFIERS, sameRow, type CellError, type Core, type Pasted } from '../grid.ts';
import { clearRanges, copyBlock, deselectCell, putRange, recordsBetween, type GridSelection, type GridQuerySelection, type Rect } from '../selection.ts';

const STYLE = `
.fs-grid-fill{position:absolute;inset-inline-end:0;bottom:0;width:7px;height:7px;background:var(--fs-grid-focus,var(--fs-ring,#2563eb));cursor:crosshair}
`;

const FILL_ARROWS: Readonly<Record<string, { readonly down: boolean; readonly grow: boolean }>> = {
  ArrowDown: { down: true, grow: true },
  ArrowUp: { down: true, grow: false },
  ArrowRight: { down: false, grow: true },
  ArrowLeft: { down: false, grow: false },
};
/** A fill target: down to display row `at`, or right to display column `at`. */
type FillTo = { readonly down: boolean; readonly at: number };
const RANGE_LINE = 'var(--fs-grid-focus,var(--fs-ring,#2563eb))';

/**
 * Clears cells through the checks and the one write a paste of empty cells goes through, so the lot is one undo step,
 * and tells `done` how many. A cell of a column with no `set`, or of a record the source keeps out of editing, is left
 * alone and counted in neither number; one whose column cannot read an empty value is refused, as that paste is
 * refused. False when not one of them may be written or read empty.
 */
export function clearCells<R>(core: Core<R>, rows: readonly Id[], cols: readonly Column<R>[], done: (cells: number, rejected: readonly CellError[]) => void): boolean {
  const cells: Pasted<R>[] = [];
  const refused: CellError[] = [];
  for (const id of rows) {
    // Range mode: a row whose record has not arrived is neither cleared nor counted.
    const record = core.source.get(id) as R | undefined;
    if (record === undefined) continue;
    for (const def of cols) {
      if (!core.opens(def, id)) continue;
      const value = core.valueOf(def, '', record, true);
      if (value instanceof Error) refused.push({ row: id, col: def.id, text: '', message: value.message });
      else cells.push({ id, def, value, record, text: '' });
    }
  }
  if (!cells.length && !refused.length) return false;
  core.writeChecked(cells, refused, (written, rejected) => {
    if (written !== null) done(written, rejected);
  });
  return true;
}

export function cellRanges<R>(core: Core<R>) {
  const { container, doc, sx, pos, cellAtPoint, track, edgeScroll, apply, focusRect, span, setFocus, source, defOf, opens, valueOf, writeChecked, announce, msgs, show, fill, actOn, cellSel, dataCols, rtl, adopt, isData, arrow, reveal, grid, focused } = core;
  adoptStyle(container, STYLE);

  /** Keyboard fill mode: the source, its corner rows (to notice a re-derive that moved them), the selection the preview replaced, and the target. */
  let filling: { readonly from: Rect; readonly top: Row | undefined; readonly bottom: Row | undefined; readonly before: GridSelection; to: FillTo | null } | null = null;
  let selSets: readonly { readonly rows: ReadonlySet<Id>; readonly cols: ReadonlySet<string> }[] = [];
  const fillHandle = doc.createElement('div');
  fillHandle.className = 'fs-grid-fill';
  fillHandle.setAttribute('aria-hidden', 'true');

  const inRange = (i: number, d: number): boolean => {
    const r = core.derived.rows[i];
    // A cell is in a range when its own column is, whatever it covers.
    const id = core.lay.cols[core.spans ? core.spans.head(i, d) : d]?.id;
    return r?.kind === 'record' && id !== undefined && selSets.some((s) => s.rows.has(r.id) && s.cols.has(id));
  };

  /** Range fill and an outline on the edges of the selected cells. Only mounted cells are drawn, so a range follows virtualization. */
  const drawRangeCell = (c: HTMLElement, i: number, d: number): void => {
    const on = selSets.length > 0 && inRange(i, d);
    c.setAttribute('aria-selected', String(on));
    c.toggleAttribute('data-range', on);
    if (!on) {
      c.style.boxShadow = '';
      return;
    }
    const last = core.spans ? core.spans.end(i, d) : d;
    const edges = [
      inRange(i - 1, d) ? '' : `inset 0 2px 0 0 ${RANGE_LINE}`,
      inRange(i, last + 1) ? '' : `inset ${-2 * sx}px 0 0 0 ${RANGE_LINE}`,
      inRange(i + 1, d) ? '' : `inset 0 -2px 0 0 ${RANGE_LINE}`,
      inRange(i, d - 1) ? '' : `inset ${2 * sx}px 0 0 0 ${RANGE_LINE}`,
    ];
    c.style.boxShadow = edges.filter(Boolean).join(',');
  };

  /** Display cell of the active range's anchor, else the focused cell. */
  const anchorCell = (): CellFocus => {
    const r = core.sel.ranges.at(-1);
    const row = r?.rows[0] === undefined ? -1 : core.derived.indexOf(r.rows[0]);
    const col = r?.cols[0] === undefined ? -1 : pos.col(r.cols[0]);
    return row >= 0 && col >= 0 ? { row, col } : core.focus;
  };

  /** The cell a typed key edits: where the range that ends at the focus was started, as in a spreadsheet, else the focused one. */
  const editCell = (): CellFocus => {
    const { focus } = core;
    const r = core.sel.ranges.at(-1);
    return r && core.derived.indexOf(r.rows.at(-1)!) === focus.row && pos.col(r.cols.at(-1)!) === focus.col ? anchorCell() : focus;
  };

  /**
   * Follows a pointer drag over body cells, auto-scrolling near the edges. `onCell` gets each new
   * cell under the pointer; `onEnd` the last one when the button is released; `onCancel` nothing, when the browser
   * took the gesture over and the drag has to leave no trace.
   */
  const drag = (e: PointerEvent, onCell: (to: CellFocus) => void, onEnd: (to: CellFocus) => void, onCancel: () => void): void => {
    let x = e.clientX;
    let y = e.clientY;
    let last = cellAtPoint(x, y);
    const visit = (): void => {
      const to = cellAtPoint(x, y);
      if (to.row === last.row && to.col === last.col) return;
      last = to;
      onCell(to);
    };
    track(e, {
      move: (ev) => {
        x = ev.clientX;
        y = ev.clientY;
      },
      tick: () => {
        edgeScroll(x, y);
        visit();
      },
      up: () => {
        visit();
        onEnd(last);
      },
      cancel: onCancel,
    });
  };

  /** Plain press: a new range on drag. Shift: the active range now ends here. Ctrl/Cmd: another range. */
  const startRange = (e: PointerEvent, at: CellFocus): void => {
    const add = e.ctrlKey || e.metaKey;
    const row = core.derived.rows[at.row];
    const col = core.lay.cols[at.col];
    const before = core.sel;
    if (add && !e.shiftKey && row?.kind === 'record' && col && inRange(at.row, at.col)) {
      apply(deselectCell(core.sel, row.id, col.id));
      return;
    }
    const from = e.shiftKey ? anchorCell() : at;
    let base = e.shiftKey || add ? core.sel : clearRanges(core.sel);
    // Like a spreadsheet, the cell that was active before Ctrl+click stays in the selection.
    const seed = add && !core.sel.ranges.length && focusRect() ? span(core.focus, core.focus) : null;
    if (seed) base = putRange(core.sel, seed, true);
    const put = (to: CellFocus): void => {
      const r = span(from, to);
      if (r) apply(putRange(base, r, add));
    };
    if (e.shiftKey || add) put(at);
    else apply(base);
    drag(
      e,
      put,
      (to) => {
        if (to.row !== at.row || to.col !== at.col) setFocus(to, true);
      },
      // A swipe the browser turned into a scroll selected nothing: the selection goes back to the one it pressed on.
      () => apply(before),
    );
  };

  /**
   * Delete over a range of cells clears them: the cells a copy would take, which are the ones shown now. False when
   * they are one or none, when several ranges do not line up into a block, and when no cell may be cleared: Delete
   * then opens an empty editor.
   */
  const clearRange = (): boolean => {
    const block = core.sel.ranges.length ? copyBlock(core.sel.ranges, pos) : null;
    if (!block || block.rows.length * block.cols.length < 2) return false;
    return clearCells(core, block.rows, block.cols.flatMap((c) => defOf(c) ?? []), (cells, rejected) => announce(msgs.cleared(cells, rejected)));
  };

  /** The far corner of the source and its fill target. */
  const fillCorner = (from: Rect, to: FillTo | null): CellFocus =>
    to ? (to.down ? { row: to.at, col: from.right } : { row: from.bottom, col: to.at }) : { row: from.bottom, col: from.right };

  /** Draws the source and target as the selection, without announcing it. */
  const previewFill = (from: Rect, to: FillTo | null, before: GridSelection): void => {
    const r = span({ row: from.top, col: from.left }, fillCorner(from, to));
    if (r) show(putRange(before, r, false), true);
  };

  /** Ends a fill gesture, pointer or keyboard: puts back the selection the preview replaced, writes, and selects source and target. */
  const endFill = (from: Rect, to: FillTo | null, before: GridSelection): void => {
    const r = span({ row: from.top, col: from.left }, fillCorner(from, to));
    show(before, true);
    if (!to || !r) return;
    const was = core.sel;
    fill(from, to, () => void (core.sel === was && apply(putRange(before, r, false))));
  };

  const startFill = (e: PointerEvent): void => {
    const from = actOn();
    if (!from) return;
    const before = core.sel;
    let to: FillTo | null = null;
    drag(
      e,
      (cell) => {
        to = cell.row > from.bottom ? { down: true, at: cell.row } : cell.col > from.right ? { down: false, at: cell.col } : null;
        previewFill(from, to, before);
      },
      () => endFill(from, to, before),
      // Nothing filled: `endFill` with no target only puts the preview's selection back.
      () => endFill(from, null, before),
    );
  };

  /** Alt+Enter: fill mode on what a fill handle drag would fill from. False when there is nothing to fill from or nothing can be written. */
  const startKeyFill = (): boolean => {
    const from = cellSel && source.transact && !core.session && core.focus.row >= 0 ? actOn() : null;
    if (!from) return false;
    filling = { from, top: core.derived.rows[from.top], bottom: core.derived.rows[from.bottom], before: core.sel, to: null };
    announce(msgs.fillMode(recordsBetween(core.derived.rows, from.top, from.bottom).length, dataCols(from.left, from.right).length, rtl));
    return true;
  };

  /** Leaves fill mode and puts back the selection its preview replaced. `redraw` false for a caller that redraws anyway. */
  function cancelFill(redraw = true): void {
    if (!filling) return;
    const { before } = filling;
    filling = null;
    if (redraw) show(before, true);
    else adopt(before);
    announce(msgs.fillCancelled);
  }

  /** The next record row after (`dir` 1) or before (-1) display row `i`, or -1. */
  const recordRow = (i: number, dir: 1 | -1): number => {
    for (let p = i + dir; p >= 0 && p < core.derived.rows.length; p += dir) if (core.derived.rows[p]?.kind === 'record') return p;
    return -1;
  };

  /** One Shift+arrow step of the fill target. Down and Right grow it on their axis (switching axis starts it over), Up and Left shrink it. */
  const fillStep = (from: Rect, to: FillTo | null, down: boolean, grow: boolean): FillTo | null => {
    const edge = down ? from.bottom : from.right;
    const at = to?.down === down ? to.at : edge;
    if (!grow && at === edge) return to;
    const next = down ? recordRow(at, grow ? 1 : -1) : at + (grow ? 1 : -1);
    if (grow && (down ? next < 0 : !isData(next))) return to;
    return next > edge ? { down, at: next } : null;
  };

  /** Keys of the keyboard fill mode. Any other key leaves the mode and returns false. */
  const fillModeKey = (e: KeyboardEvent, f: NonNullable<typeof filling>): boolean => {
    if (MODIFIERS.has(e.key)) return true;
    const step = FILL_ARROWS[arrow(e.key)];
    if (step && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      f.to = fillStep(f.from, f.to, step.down, step.grow);
      reveal(fillCorner(f.from, f.to));
      previewFill(f.from, f.to, f.before);
      const { to } = f;
      announce(msgs.fillTarget(to ? (to.down ? recordsBetween(core.derived.rows, f.from.bottom + 1, to.at).length : dataCols(f.from.right + 1, to.at).length) : 0, to?.down ?? true, rtl));
      return true;
    }
    if (e.key === 'Enter' && f.to) {
      e.preventDefault();
      filling = null;
      endFill(f.from, f.to, f.before);
      return true;
    }
    cancelFill();
    if (e.key !== 'Enter' && e.key !== 'Escape') return false;
    e.preventDefault();
    return true;
  };

  grid.addEventListener('focusout', () => {
    if (!filling) return;
    queueMicrotask(() => {
      if (!grid.contains(focused())) cancelFill();
    });
  });

  return {
    anchorCell, editCell, startRange, clearRange, cancelFill,
    /** Draws a cell's part of the selection, and the fill handle at the corner of `on`. */
    draw(c: HTMLElement, i: number, d: number, on: Rect | null): void {
      drawRangeCell(c, i, d);
      if (on?.bottom === i && (core.spans ? core.spans.head(i, on.right) : on.right) === d) c.append(fillHandle);
      else if (fillHandle.parentElement === c) fillHandle.remove();
    },
    adopt(ranges: GridSelection['ranges']): void {
      selSets = ranges.map((r) => ({ rows: new Set(r.rows), cols: new Set(r.cols) }));
    },
    /** After a derive: ends fill mode when the source rows moved. */
    settle(): void {
      if (filling && !(sameRow(core.derived.rows[filling.from.top], filling.top) && sameRow(core.derived.rows[filling.from.bottom], filling.bottom))) cancelFill(false);
    },
    /** Ends fill mode and leaves the selection as its preview drew it. */
    leave(): void {
      filling = null;
    },
    /** A press on the fill handle. */
    press(e: PointerEvent): boolean {
      if (e.target !== fillHandle) return false;
      // Keeps focus where it is: the drag ends on a different cell than the one pressed.
      e.preventDefault();
      startFill(e);
      return true;
    },
    key(e: KeyboardEvent): boolean {
      if (filling && fillModeKey(e, filling)) return true;
      if (!e.altKey || e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.shiftKey || !startKeyFill()) return false;
      e.preventDefault();
      return true;
    },
  };
}
