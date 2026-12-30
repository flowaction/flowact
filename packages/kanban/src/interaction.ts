/**
 * Board interaction state that has no DOM in it: the card selection and stepping a position
 * (a focused card or a drop slot) across the lane x column grid with arrow keys.
 */
import type { Id } from '@flowact/data';

export interface Selection {
  /** Selected ids in the order they were selected. */
  readonly ids: readonly Id[];
  /** Where a Shift range starts. */
  readonly anchor: Id | null;
}

export const noSelection: Selection = { ids: [], anchor: null };

/**
 * `replace` selects only `id`, `toggle` adds or removes it, and `range` selects the run of `cellIds`
 * from the anchor to `id`. A range needs the anchor in the same cell; otherwise it acts as `replace`.
 */
export function selectCard(sel: Selection, id: Id, mode: 'replace' | 'toggle' | 'range', cellIds: readonly Id[]): Selection {
  if (mode === 'toggle') return sel.ids.includes(id) ? { ids: sel.ids.filter((x) => x !== id), anchor: id } : { ids: [...sel.ids, id], anchor: id };
  const from = mode === 'range' && sel.anchor !== null ? cellIds.indexOf(sel.anchor) : -1;
  const to = cellIds.indexOf(id);
  if (from < 0 || to < 0) return { ids: [id], anchor: id };
  return { ids: cellIds.slice(Math.min(from, to), Math.max(from, to) + 1), anchor: sel.anchor };
}

/** Drops ids that no longer exist; returns `sel` itself when nothing changed. */
export function pruneSelection(sel: Selection, exists: (id: Id) => boolean): Selection {
  const ids = sel.ids.filter(exists);
  const anchor = sel.anchor !== null && exists(sel.anchor) ? sel.anchor : null;
  return ids.length === sel.ids.length && anchor === sel.anchor ? sel : { ids, anchor };
}

/** A position in the grid: lane and column indexes and a position inside the cell. */
export interface GridPos {
  readonly lane: number;
  readonly column: number;
  readonly index: number;
}

export type StepKey = 'up' | 'down' | 'back' | 'forward' | 'home' | 'end';

/**
 * Moves `pos` one step. `slots(lane, column)` is how many positions a cell offers: cards for focus,
 * cards plus one for a drop slot, 0 for a collapsed or otherwise unreachable cell, which is skipped.
 * Up and down walk the cell and continue into the nearest reachable lane in the same column; back and
 * forward go to the nearest reachable column before or after in column order, in the same lane, and keep
 * the index where it fits. With nowhere to go the position stays.
 */
export function step(pos: GridPos, key: StepKey, slots: (lane: number, column: number) => number, lanes: number, columns: number): GridPos {
  const here = slots(pos.lane, pos.column);
  if (key === 'home') return { ...pos, index: 0 };
  if (key === 'end') return { ...pos, index: Math.max(0, here - 1) };
  if (key === 'up' && pos.index > 0) return { ...pos, index: Math.min(pos.index, here) - 1 };
  if (key === 'down' && pos.index < here - 1) return { ...pos, index: pos.index + 1 };
  const d = key === 'up' || key === 'back' ? -1 : 1;
  if (key === 'up' || key === 'down') {
    for (let lane = pos.lane + d; lane >= 0 && lane < lanes; lane += d) {
      const n = slots(lane, pos.column);
      if (n > 0) return { lane, column: pos.column, index: d < 0 ? n - 1 : 0 };
    }
    return pos;
  }
  for (let column = pos.column + d; column >= 0 && column < columns; column += d) {
    const n = slots(pos.lane, column);
    if (n > 0) return { lane: pos.lane, column, index: Math.min(pos.index, n - 1) };
  }
  return pos;
}

/**
 * The card that takes the tab stop when the card at `from` is no longer shown. `before` is what its cell
 * showed; `shown(lane)` is what each lane of the same column shows now, empty when closed or out of range.
 * In its own cell: the first later card still shown, else the last earlier one, else the card now at its
 * index. Then the nearest lane, below first on a tie: its first card below, its last card above. Null when
 * the column shows no card.
 */
export function successor(before: readonly Id[], from: { readonly lane: number; readonly index: number }, shown: (lane: number) => readonly Id[], lanes: number): Id | null {
  const cell = shown(from.lane);
  const here = new Set(cell);
  for (let i = from.index + 1; i < before.length; i++) if (here.has(before[i] as Id)) return before[i] as Id;
  for (let i = from.index - 1; i >= 0; i--) if (here.has(before[i] as Id)) return before[i] as Id;
  if (cell.length) return cell[Math.min(from.index, cell.length - 1)] as Id;
  for (let d = 1; d < lanes; d++) {
    const below = shown(from.lane + d);
    if (below.length) return below[0] as Id;
    const above = shown(from.lane - d);
    if (above.length) return above[above.length - 1] as Id;
  }
  return null;
}
