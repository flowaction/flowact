/** Range mode: the rows of a server that sends them a window at a time (`GridOptions.connection`). */
import type { DerivedRows, Id, Row, RowWindow, ServerQuery } from '@flowact/data';
import { openBranches } from '../branches.ts';
import { groupItems } from '../group.ts';
import { lazyRows, setText, type Core, type Slot } from '../grid.ts';

/**
 * A range window's rows as `DerivedRows.rows` reads them. The array reads through to the window, so a block arriving
 * costs nothing beyond the rows drawn: copying 100,000 ids on every block would. A row not arrived, or whose record
 * the store no longer has, is a hole.
 */
function windowRows(win: RowWindow, has: (id: Id) => boolean): Pick<DerivedRows, 'rows' | 'indexOf'> {
  /** Where each id was last read. Rows stay where they landed, so this is where it still is unless a row above left. */
  const seen = new Map<Id, number>();
  const idAt = (i: number): Id | undefined => {
    const id = win.id(i);
    return id !== undefined && has(id) ? id : undefined;
  };
  const rowAt = (i: number): Row | undefined => {
    const id = idAt(i);
    if (id === undefined) return undefined;
    seen.set(id, i);
    return { kind: 'record', id, group: null, level: 0, hasChildren: false, expanded: false, context: false };
  };
  return {
    rows: lazyRows(() => win.length, rowAt),
    indexOf(id) {
      const at = seen.get(id);
      if (at !== undefined && idAt(at) === id) return at;
      for (let i = 0; i < win.length; i++) {
        if (idAt(i) !== id) continue;
        seen.set(id, i);
        return i;
      }
      return -1;
    },
  };
}

export function serverRows<R>(core: Core<R>) {
  const { wideCell, toggled, setToggle, errorAt, msgs, message, doc, open, zone, groupText, scrollToY, rowAxis, source, branched, refresh, rowsKeyOf, searchWords } = core;

  /** Range mode: a row that has not arrived. Busy while its block loads; the block's error and a retry once it failed. */
  const drawPending = (slot: Slot, i: number, active: boolean): void => {
    const { el } = slot;
    const g = wideCell(slot);
    g.tabIndex = active ? 0 : -1;
    g.style.paddingInlineStart = '8px';
    const parts = toggled.get(g)!;
    setToggle(parts.toggle, null);
    const error = errorAt(i);
    if (error === undefined) {
      delete g.dataset.error;
      setText(parts.label, msgs.loading);
      el.setAttribute('aria-busy', 'true');
    } else {
      const note = msgs.loadError(message(error));
      // Kept across redraws: focusing the cell on the press redraws it, and a new button would lose the click.
      if (g.dataset.error !== note) {
        g.dataset.error = note;
        const retry = doc.createElement('button');
        retry.type = 'button';
        retry.className = 'fs-btn fs-grid-retry';
        retry.dataset.variant = 'outline';
        retry.dataset.size = 'xs';
        retry.tabIndex = -1;
        retry.textContent = msgs.retry;
        parts.label.replaceChildren(note, retry);
      }
      el.removeAttribute('aria-busy');
    }
    el.removeAttribute('aria-level');
    el.removeAttribute('aria-expanded');
    el.removeAttribute('aria-selected');
  };

  /**
   * Range mode: the rows of the server window for the current sort and filters. A new query opens a new window, asked
   * for from row 0, so the grid scrolls back to the top.
   */
  const rangeRows = (rows: NonNullable<typeof open>): DerivedRows => {
    const words = searchWords();
    const { filters, where } = core.dated();
    const { support, calc, state } = core;
    const calculated = calc?.sent({ ...state, filters, where }, support);
    const q: ServerQuery = { sort: core.state.sort, filters, zone, ...(where && { where }), ...(words && { search: words.join(' ') }), ...(core.state.group?.length && { group: groupItems(core.state.group, groupText) }), ...(core.query.parent && support?.tree && { tree: true }), ...(calculated?.length && { calculated }) };
    const key = JSON.stringify(q);
    if (core.range?.key !== key) {
      if (core.range) {
        core.range.stop();
        scrollToY(0);
        rowAxis.setScroll(0);
      }
      const has = (id: Id): boolean => source.get(id) !== undefined;
      const branches = branched() ? openBranches(rows, q, has, () => refresh(), core.footers) : null;
      const one = branches ? null : rows(q);
      const win = (branches?.win ?? one)!;
      const unsubscribe = one?.subscribe(refresh);
      core.range = {
        key,
        rowsKey: rowsKeyOf(q),
        query: q,
        win,
        branches,
        view: branches ? { rows: lazyRows(() => win.length, branches.rowAt), indexOf: branches.indexOf } : windowRows(one!, has),
        stop() {
          unsubscribe?.();
          win.dispose();
        },
      };
    }
    core.range.branches?.layout(core.query.expandedGroups, core.query.expanded);
    return { ...core.range.view, count: core.range.win.length, totals: {} };
  };

  return { drawPending, rangeRows };
}
