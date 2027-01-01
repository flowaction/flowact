/** The row order a person makes (`GridOptions.rowOrder`): by drag, by key, and from a menu. */
import type { Id } from '@flowact/data';
import { icon, type DrawnIcon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import { DRAG_START_PX, MOVE_COLUMN, type Core } from '../grid.ts';
import { planRowMove, rankedIds, rankingOf, type RowOrder, type RowPlace } from '../order.ts';

const STYLE = `
.fs-grid-grip{display:flex;align-items:center;justify-content:center;height:100%;margin-inline:-8px;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73));cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}
.fs-grid-grip[hidden]{display:none}
.fs-grid[data-moving],.fs-grid[data-moving] .fs-grid-grip{cursor:grabbing}
/* Where a dragged row lands: a line at the edge it goes to, or a frame around the row it goes into. */
.fs-grid-row[data-row-drop]::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border:0 solid var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-row[data-row-drop=before]::after{border-top-width:2px}
.fs-grid-row[data-row-drop=after]::after{border-bottom-width:2px}
.fs-grid-row[data-row-drop=into]::after{border-width:2px}
.fs-grid-row[data-row-drop=refused]::after{border:2px dashed var(--fs-grid-error,var(--fs-danger,#b91c1c))}
`;

/** Alt+arrow on a row, with `rowOrder`. */
const MOVES: Readonly<Record<string, 'up' | 'down' | 'out' | 'in'>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'out', ArrowRight: 'in' };

export function rowMoves<R>(core: Core<R>, rowOrder: RowOrder<R>) {
  const { doc, container, options, msgs, nameOf, parentOf, heldStill, source, writable, announce, failed, toggle, bring, setFocus, body, mounted, grid, rowTop, rowSize, track, edgeScroll, cellAtPoint, isPinned, headHeight, rowPos, pop, menuItem, backToCell, arrow } = core;
  const ranking = rankingOf(rowOrder);
  adoptStyle(container, STYLE);

  /** The handle of a record's row. None on a record the source keeps out of editing or a pinned one, which cannot be moved. */
  const drawGrip = (c: HTMLElement, record: R, locked: boolean, pinned: boolean): void => {
    let grip = c.firstElementChild as HTMLElement | null;
    if (!grip) {
      grip = doc.createElement('span');
      grip.className = 'fs-grid-grip';
      grip.setAttribute('role', 'button');
      grip.tabIndex = -1;
      grip.setAttribute('aria-haspopup', 'menu');
      grip.append(icon(container, 'grip-vertical', options.icons));
      c.append(grip);
    }
    grip.hidden = locked || pinned;
    grip.setAttribute('aria-label', msgs.moveRow(nameOf(record)));
  };

  /** The records a move of row `id` takes, in display order: the selected ones when it is one of them. A row goes along with a parent that moves. */
  const movedWith = (id: Id): readonly Id[] => {
    const ids = core.selRows.has(id) ? core.derived.rows.flatMap((r) => (r.kind === 'record' && core.selRows.has(r.id) ? [r.id] : [])) : [id];
    const set = new Set(ids);
    return ids.filter((x) => !within(parentOf(x), set));
  };
  /** Whether `id` or a parent above it is one of `ids`. */
  const within = (id: Id | null, ids: ReadonlySet<Id>): boolean => {
    const seen = new Set<Id>();
    for (let at = id; at !== null && !seen.has(at); at = parentOf(at)) {
      if (ids.has(at)) return true;
      seen.add(at);
    }
    return false;
  };
  const groupOf = (id: Id): string | null | undefined => {
    const row = core.whole.rows[core.whole.indexOf(id)];
    return row?.kind === 'record' ? row.group : undefined;
  };
  const pinnedId = (id: Id): boolean => {
    const w = core.whole.indexOf(id);
    return w < core.pt || w >= core.whole.rows.length - core.pb;
  };
  /** Why `ids` cannot go beside or into `target`, as the text the reader hears. Null when they can. */
  const refusesMove = (ids: readonly Id[], target: Id, place: RowPlace): string | null => {
    const still = heldStill();
    if (still !== null) return still;
    const parent = place === 'into' ? target : parentOf(target);
    /** A last child a shut parent hides stands where that parent does. */
    const at = parent !== null && core.whole.indexOf(target) < 0 ? parent : target;
    const may = (id: Id): boolean => {
      if (!source.transact || !writable(id) || groupOf(id) !== groupOf(at) || pinnedId(id) || pinnedId(at)) return false;
      if (parent === parentOf(id)) return true;
      return rowOrder.parent !== undefined && core.query.parent !== undefined && rowOrder.canDrop?.({ record: source.get(id) as R, to: { parent } }) !== false;
    };
    return within(parent, new Set(ids)) || !ids.every(may) ? msgs.moveRefused : null;
  };

  /** Moves the records and says where they went. One transaction, so one undo step. */
  const moveRows = (ids: readonly Id[], target: Id, place: RowPlace): void => {
    const refusal = refusesMove(ids, target, place);
    if (refusal !== null) return announce(refusal);
    if (ids.includes(target)) return;
    const plan = planRowMove(rankedIds(source, ranking), ids, target, place, parentOf, (id) => ranking.rank(source.get(id) as R), ranking.order);
    if (!plan) return;
    const moved = new Set(ids);
    const lead = ids[0] as Id;
    const name = nameOf(source.get(target) as R);
    try {
      source.transact?.((draft) => {
        for (const [id, rank] of plan.ranks) draft.update(id, (r) => ranking.place(r, rank, moved.has(id) && parentOf(id) !== plan.parent ? plan.parent : undefined));
      });
    } catch (err) {
      return announce(failed(err));
    }
    // A row that went into a shut one stays in view.
    const into = plan.parent === null ? -1 : core.derived.indexOf(plan.parent);
    const row = core.derived.rows[into];
    if (row?.kind === 'record' && row.hasChildren && !row.expanded) toggle(into);
    const at = bring(core.whole.indexOf(lead));
    if (at >= 0) setFocus({ row: at, col: core.focus.col }, true);
    announce(msgs.rowsMoved(ids.length, place, name));
  };

  /** The keyboard and menu moves of row `id`: up and down past a neighbor, out of the parent, into the row above. */
  const stepRow = (id: Id, to: 'up' | 'down' | 'out' | 'in'): void => {
    const still = heldStill();
    if (still !== null) return announce(still);
    const ids = movedWith(id);
    const [first, last] = [ids[0] as Id, ids.at(-1) as Id];
    const parent = parentOf(first);
    /** `id` and the rows around it that stay, among the children of its parent in its group. */
    const beside = (id: Id): Id[] => core.whole.rows.slice(core.pt, core.whole.rows.length - core.pb).flatMap((r) => (r.kind === 'record' && (r.id === id || !ids.includes(r.id)) && parentOf(r.id) === parentOf(id) && r.group === groupOf(id) ? [r.id] : []));
    const before = beside(first);
    const after = beside(last);
    const prev = before[before.indexOf(first) - 1];
    const next = after[after.indexOf(last) + 1];
    if (to === 'up' && prev !== undefined) moveRows(ids, prev, 'before');
    else if (to === 'down' && next !== undefined) moveRows(ids, next, 'after');
    else if (to === 'out' && parent !== null) moveRows(ids, parent, 'after');
    else if (to === 'in' && prev !== undefined && core.query.parent) {
      const child = rankedIds(source, ranking).findLast((x) => parentOf(x) === prev && !ids.includes(x));
      if (child === undefined) moveRows(ids, prev, 'into');
      else moveRows(ids, child, 'after');
    }
  };

  /** The row drag under way: what it moves and where it would land. */
  let moving: { readonly ids: readonly Id[]; to: { readonly target: Id; readonly place: RowPlace; readonly refusal: string | null } | null } | null = null;
  const markDrop = (row: number, place: RowPlace | null, refused = false): void => {
    for (const el of body.querySelectorAll('[data-row-drop]')) el.removeAttribute('data-row-drop');
    const el = place && mounted.get(row)?.el;
    if (el) el.dataset.rowDrop = refused ? 'refused' : place;
  };
  const endMove = (): void => {
    core.endGesture?.();
    moving = null;
    markDrop(-1, null);
    grid.removeAttribute('data-moving');
  };
  /**
   * The place under content y: the upper part of a row is before it, the lower part after it, and in a tree whose
   * parent can change the middle is into it. After an open parent is before its first child, where the line is drawn.
   */
  const dropAt = (row: number, y: number): { readonly target: Id; readonly place: RowPlace } | null => {
    const r = core.derived.rows[row];
    if (r?.kind !== 'record') return null;
    if (y >= rowTop(core.derived.rows.length) && !core.pb) {
      let target = r.id;
      for (let p = parentOf(target), n = 0; p !== null && n < core.derived.rows.length; p = parentOf(p), n++) target = p;
      return { target, place: 'after' };
    }
    const at = (y - rowTop(row)) / rowSize(row);
    const nests = rowOrder.parent !== undefined && core.query.parent !== undefined;
    if (nests && ((at >= 0.25 && at < 0.75) || (at >= 0.75 && r.hasChildren && r.expanded))) return { target: r.id, place: 'into' };
    return { target: r.id, place: at < 0.5 ? 'before' : 'after' };
  };
  const startMove = (e: PointerEvent, id: Id): void => {
    let { clientX: x, clientY: y } = e;
    const [x0, y0] = [x, y];
    track(e, {
      move: (ev) => {
        ({ clientX: x, clientY: y } = ev);
        if (moving || Math.hypot(x - x0, y - y0) < DRAG_START_PX) return;
        moved = true;
        const still = heldStill();
        if (still !== null) {
          endMove();
          return announce(still);
        }
        moving = { ids: movedWith(id), to: null };
        grid.dataset.moving = '';
      },
      tick: () => {
        if (!moving) return;
        edgeScroll(x, y);
        const { row } = cellAtPoint(x, y);
        const drop = isPinned(row) ? null : dropAt(row, y - grid.getBoundingClientRect().top - headHeight() + rowPos());
        moving.to = drop && !moving.ids.includes(drop.target) ? { ...drop, refusal: refusesMove(moving.ids, drop.target, drop.place) } : null;
        markDrop(row, moving.to && moving.to.place, moving.to?.refusal != null);
      },
      up: () => {
        const drop = moving;
        endMove();
        if (drop?.to) moveRows(drop.ids, drop.to.target, drop.to.place);
      },
      cancel: endMove,
    });
  };
  /** Set when the press on a handle became a drag, so the click that ends it opens no menu. */
  let moved = false;
  /** The moves of a row as a menu, for a user who cannot drag: a press on the handle, or Enter on its cell. */
  const openMoves = (row: number): void => {
    const r = core.derived.rows[row];
    const cell = mounted.get(row)?.cells.get(core.lay.index.get(MOVE_COLUMN) ?? -1);
    if (r?.kind !== 'record' || !cell) return;
    const still = heldStill();
    if (still !== null) return announce(still);
    if (!writable(r.id)) return announce(msgs.moveRefused);
    const items: [string, Parameters<typeof stepRow>[1], DrawnIcon?][] = [[msgs.moveUp, 'up', 'arrow-up'], [msgs.moveDown, 'down', 'arrow-down']];
    if (rowOrder.parent && core.query.parent) items.push([msgs.moveOut, 'out'], [msgs.moveIn, 'in']);
    pop.open(cell, 'menu', msgs.moveRow(nameOf(source.get(r.id) as R)), items.map(([label, to, name]) => menuItem(label, () => stepRow(r.id, to), name)), backToCell);
  };

  return {
    drawGrip,
    rankedIds: () => rankedIds(source, ranking),
    /** Escape during a drag, and the keys that move the focused row or open its menu. */
    key(e: KeyboardEvent): boolean {
      const row = core.derived.rows[core.focus.row];
      if (moving && e.key === 'Escape') endMove();
      else if (row?.kind === 'record' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const to = e.altKey ? MOVES[arrow(e.key)] : undefined;
        if (to) stepRow(row.id, to);
        else if (core.lay.cols[core.focus.col]?.id === MOVE_COLUMN && !e.altKey && (e.key === 'Enter' || e.key === ' ')) openMoves(core.focus.row);
        else return false;
      } else return false;
      e.preventDefault();
      return true;
    },
    /** A press on a handle. */
    press(e: PointerEvent, id: Id): void {
      moved = false;
      if (writable(id)) startMove(e, id);
    },
    /** The click that ends it: the menu, unless the press became a drag. */
    click(row: number): void {
      if (!moved) openMoves(row);
      moved = false;
    },
  };
}
