/** Row details (`GridOptions.rowDetail`): an area of the app's own under a record's row. */
import type { Id, Row } from '@flowact/data';
import { icon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import { foldedRow } from './folded.ts';
import { DETAIL_COLUMN, flip, type Core, type RowDetailFactory, type Slot } from '../grid.ts';

const STYLE = `
/* A row's detail: its own row under the record's, as wide as what the reader sees, whatever the columns scroll to. */
.fs-grid-detail{position:absolute;inset-inline-start:0;width:var(--fs-grid-w)}
.fs-grid-dcell{position:sticky;inset-inline-start:0;box-sizing:border-box;width:var(--fs-grid-vw);border-bottom:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));outline-offset:-2px}
.fs-grid-dcell:focus-visible{outline:2px solid var(--fs-grid-focus,var(--fs-ring,#2563eb))}
.fs-grid-open{display:flex;align-items:center;justify-content:center;height:100%;margin-inline:-8px;cursor:pointer}
.fs-grid-open>svg{transition:none}
.fs-grid-open[aria-expanded=true]>svg{transform:rotate(90deg)}
.fs-grid[dir=rtl] .fs-grid-open[aria-expanded=false]>svg{transform:rotate(180deg)}
`;

export function rowDetails<R>(core: Core<R>, own: RowDetailFactory<R> | undefined) {
  const { view, options, isPinned, bodyTop, rowSize, ariaRow, isTree, mounted, msgs, nameOf, source, open, doc, body, focusedIn, relayoutRows, grid, rowCount, drawHeaders, restoreFocus, rowTop, rowPos, pinnedTop, stuckOver, rowAxis, pinnedBottom, scrollToY, sync, setFocus, container } = core;
  adoptStyle(container, STYLE);
  const rowDetail = foldedRow(core, own);
  /** False while the only details are those of columns left out, and every column fits. */
  const on = (): boolean => own !== undefined || core.lay.folded.length > 0;

  let openIds: ReadonlySet<Id> = new Set(Array.isArray(view?.openDetails) ? view.openDetails : options.openDetails);
  /** The display rows with an open detail, ascending. */
  let openAt: readonly number[] = [];
  const detailHeights = new Map<Id, number>();
  /**
   * The details drawn so far, by record id.
   * ponytail: each one stays in the page until it shuts, which is what keeps its text and scroll; an app that opens
   * thousands at once and scrolls through them all holds them all. Release the untouched ones if that shows.
   */
  const details = new Map<Id, { readonly el: HTMLElement; readonly cell: HTMLElement; readonly box: HTMLElement; readonly view: ReturnType<RowDetailFactory<R>>; record: R }>();
  /** The height of the open detail under row `i`: as last measured, a guess before that, 0 when none is open. */
  const detailSize = (i: number): number => {
    const row = core.derived.rows[i];
    return row?.kind === 'record' && on() && openIds.has(row.id) && !isPinned(i) ? (detailHeights.get(row.id) ?? 4 * core.rh) : 0;
  };
  /** Puts each detail under its row, on screen or not. One whose row does not show now waits unseen. */
  const placeDetails = (): void => {
    for (const [id, d] of details) {
      const i = core.derived.indexOf(id);
      const on = i >= 0 && !isPinned(i);
      d.el.style.visibility = on ? '' : 'hidden';
      d.el.style.top = on ? `${bodyTop(i) + rowSize(i) - detailSize(i)}px` : '-100000px';
      if (!on) continue;
      d.el.setAttribute('aria-rowindex', String(ariaRow(i) + 1));
      if (isTree()) d.el.setAttribute('aria-level', String(Number(mounted.get(i)?.el.getAttribute('aria-level') ?? 1) + 1));
      d.cell.setAttribute('aria-colspan', String(core.lay.cols.length));
      d.cell.setAttribute('aria-label', msgs.detailOf(nameOf(d.record)));
    }
  };
  /** The detail of this grid's own an element is in. A grid inside a detail may have details too: those are not it. */
  const detailOf = (t: EventTarget | null): Element | null => (t instanceof Element && [...details.values()].find((d) => d.el.contains(t))?.el) || null;
  const idOfDetail = (el: Element): Id | undefined => [...details].find(([, d]) => d.el === el)?.[0];
  const shutDetail = (id: Id): void => {
    const d = details.get(id);
    if (!d) return;
    detailGauge.unobserve(d.cell);
    details.delete(id);
    detailHeights.delete(id);
    d.view.unmount?.();
    d.el.remove();
  };
  /** Draws the open details of `rows` and answers with the ones that are new, which stand last in the body. */
  const drawDetails = (rows: readonly number[]): ReadonlySet<Element> => {
    const fresh = new Set<Element>();
    for (const [id, d] of details) {
      const record = source.get(id) as R | undefined;
      // In range mode a record can leave the window and come back.
      if (!on() || !openIds.has(id) || (record === undefined && !open)) shutDetail(id);
      else if (record !== undefined && record !== d.record) d.view.update?.({ id, record: (d.record = record) });
    }
    if (on()) for (const i of rows) {
      const row = core.derived.rows[i];
      if (row?.kind !== 'record' || !openIds.has(row.id) || details.has(row.id) || isPinned(i)) continue;
      const [el, cell, box] = [doc.createElement('div'), doc.createElement('div'), doc.createElement('div')];
      el.className = 'fs-grid-detail';
      el.setAttribute('role', 'row');
      cell.className = 'fs-grid-dcell';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-colindex', '1');
      cell.tabIndex = -1;
      cell.append(box);
      el.append(cell);
      body.append(el);
      fresh.add(el);
      const record = source.get(row.id) as R;
      details.set(row.id, { el, cell, box, view: rowDetail(box, { id: row.id, record }), record });
      detailGauge.observe(cell, { box: 'border-box' });
    }
    placeDetails();
    return fresh;
  };
  const setOpen = (ids: readonly Id[]): void => {
    const had = focusedIn();
    openIds = new Set(ids);
    relayoutRows();
    grid.setAttribute('aria-rowcount', rowCount());
    drawHeaders();
    restoreFocus(had);
  };
  const toggleDetail = (id: Id): void => {
    if (isPinned(core.derived.indexOf(id))) return;
    const ids = [...flip(openIds, id)];
    setOpen(ids);
    options.onOpenDetailsChange?.(ids);
  };
  /** Focus on the detail under row `i`, scrolled into view. False when none is open there. */
  const focusDetail = (i: number): boolean => {
    const row = core.derived.rows[i];
    const d = row?.kind === 'record' ? details.get(row.id) : undefined;
    if (!d || !openAt.includes(i)) return false;
    const [y, h] = [rowTop(i + 1) - detailSize(i), detailSize(i)];
    const [from, to] = [rowPos() + pinnedTop() + stuckOver(i), rowPos() + rowAxis.viewport - pinnedBottom()];
    if (y < from || h > to - from) scrollToY(rowPos() + y - from);
    else if (y + h > to) scrollToY(rowPos() + y + h - to);
    sync();
    d.cell.focus({ preventScroll: true });
    return true;
  };
  /** Keys inside a detail are its own; on its cell they move out of it, up and down, and into its content. */
  const detailKey = (e: KeyboardEvent): boolean => {
    const el = detailOf(e.target);
    const id = el ? idOfDetail(el) : undefined;
    if (id === undefined) return false;
    const { cell } = details.get(id) as { readonly cell: HTMLElement };
    const at = core.derived.indexOf(id);
    if (e.target !== cell) {
      if (e.key !== 'Escape' || e.defaultPrevented) return true;
      cell.focus({ preventScroll: true });
    } else if (e.key === 'ArrowUp' || e.key === 'Escape') setFocus({ row: at, col: core.focus.col }, true);
    else if (e.key === 'ArrowDown') setFocus({ row: at + 1 < core.derived.rows.length + core.foot ? at + 1 : at, col: core.focus.col }, true);
    else if (e.key === 'Enter' || e.key === 'F2') cell.querySelector<HTMLElement>('input,select,textarea,button,a[href],[contenteditable],[tabindex]')?.focus();
    else return true;
    e.preventDefault();
    return true;
  };

  /** The button that opens and shuts a record's detail. None on a pinned row. */
  const drawOpen = (c: HTMLElement, id: Id, record: R, pinned: boolean): void => {
    let b = c.firstElementChild as HTMLElement | null;
    if (!b) {
      b = doc.createElement('span');
      b.className = 'fs-grid-open';
      b.setAttribute('role', 'button');
      b.tabIndex = -1;
      b.append(icon(container, 'chevron-right', options.icons));
      c.append(b);
    }
    b.hidden = pinned;
    b.setAttribute('aria-expanded', String(openIds.has(id)));
    b.setAttribute('aria-label', msgs.toggleDetail(!openIds.has(id), nameOf(record)));
  };

  /** Mounted rows and drawn details in display order. */
  const withDetails = (rows: readonly number[]): Element[] =>
    [
      ...rows.map((i) => [i, (mounted.get(i) as Slot).el] as const),
      ...openAt.flatMap((i) => {
        const d = details.get((core.derived.rows[i] as Extract<Row, { kind: 'record' }>).id);
        return d ? [[i + 0.5, d.el] as const] : [];
      }),
    ]
      .sort((a, b) => a[0] - b[0])
      .map(([, el]) => el);
  /** The details' own heights. Read on the next frame, for the reason above. */
  const detailGauge = new ResizeObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      const id = idOfDetail(e.target.parentElement as Element);
      const h = Math.ceil(e.borderBoxSize[0]?.blockSize ?? e.contentRect.height);
      if (id === undefined || !h || detailHeights.get(id) === h) continue;
      detailHeights.set(id, h);
      changed = true;
    }
    if (changed) requestAnimationFrame(() => void (core.destroyed || relayoutRows()));
  });

  return {
    detailSize, placeDetails, detailOf, idOfDetail, drawDetails, withDetails, setOpen, toggleDetail, detailKey, drawOpen,
    openIds: (): readonly Id[] => [...openIds],
    openAt: () => openAt,
    /** Keys of a record's row, with no modifier: the button's own, and the way down or up into an open detail. */
    rowKey(e: KeyboardEvent, id: Id): boolean {
      const { row, col } = core.focus;
      const press = core.lay.cols[col]?.id === DETAIL_COLUMN && (e.key === 'Enter' || e.key === ' ');
      if (press) toggleDetail(id);
      else if (!((e.key === 'ArrowDown' && focusDetail(row)) || (e.key === 'ArrowUp' && focusDetail(row - 1)))) return false;
      e.preventDefault();
      return true;
    },
    /** Finds the open details among the rows as derived now. */
    layOut: (): readonly number[] => (openAt = (on() ? [...openIds] : []).map((id) => core.derived.indexOf(id)).filter((i) => i >= 0 && !isPinned(i)).sort((a, b) => a - b)),
    /** Draws the open details again, after the columns left out changed. */
    redraw(): void {
      for (const [id, d] of details) d.view.update?.({ id, record: d.record });
    },
    /** How many stand above display row `i`. */
    above(i: number): number {
      let [lo, hi] = [0, openAt.length];
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if ((openAt[mid] as number) < i) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    },
    destroy(): void {
      detailGauge.disconnect();
      for (const d of details.values()) d.view.unmount?.();
    },
  };
}
