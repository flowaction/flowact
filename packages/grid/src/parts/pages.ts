/** The rows a page at a time (`GridOptions.page`). */
import type { DerivedRows } from '@flowact/data';
import { lazyRows, type Core } from '../grid.ts';
import { topRows, type GridPage, type GridPageInfo, type Tops } from '../rows.ts';

/** A page as the grid keeps it. A saved view can hold anything, so a page that is no number is the first. */
export const pageOf = (page: GridPage | null): GridPage | null => {
  if (!page) return null;
  if (!Number.isInteger(page.size) || page.size < 1) throw new RangeError(`page.size must be a whole number above 0, got ${page.size}`);
  return { page: Math.max(1, Math.floor(page.page) || 1), size: page.size };
};

export function gridPages<R>(core: Core<R>, page: GridPage | null) {
  const { options, connection, open, toPage, commitEdit, scrollToY, rowAxis, refresh } = core;
  let paging = page;
  let tops: Tops | null = null;
  /** What the rows were last asked for with, and the page last reported. */
  let shape: string | undefined;
  let told = '';
  /** The rows of one page, with the pinned ones at its ends. A page past the last gives the last. */
  const onPage = (d: DerivedRows, { page, size }: GridPage): DerivedRows => {
    const { win, branches } = core.range ?? {};
    const len = d.rows.length;
    tops = !win ? topRows(d.rows, core.pt, len - core.pb) : (branches?.tops ?? { total: win.length, counted: win.counted, at: (k) => Math.min(k, win.length), of: (i) => i });
    // A full load on its way: the page asked for waits for its records.
    const empty = !win && !tops.total && connection?.complete === false;
    if (tops.counted && !empty && (page - 1) * size >= tops.total) paging = { page: (page = Math.max(1, Math.ceil(tops.total / size))), size };
    const from = tops.at((page - 1) * size);
    // Before the server has said how many rows there are, a page past those received holds one row that loads.
    const to = Math.max(tops.at(page * size), tops.counted ? 0 : from + 1);
    core.skipped = from - core.pt;
    const n = to - from + core.pt + core.pb;
    const rows = open ? lazyRows(() => n, (i) => d.rows[i + from]) : [...d.rows.slice(0, core.pt), ...d.rows.slice(from, to), ...d.rows.slice(len - core.pb)];
    return { ...d, rows, indexOf: (id) => toPage(d.indexOf(id), n) };
  };
  const pageInfo = (): GridPageInfo | null => (paging && tops ? { ...paging, pages: Math.max(1, Math.ceil(tops.total / paging.size)), total: tops.total } : null);
  const reportPage = (): void => {
    const info = pageInfo();
    const now = JSON.stringify(info);
    if (!info || core.destroyed || now === told) return;
    told = now;
    options.onPageChange?.(info);
  };
  const turnTo = (next: GridPage | null): void => {
    if (core.session) commitEdit(null);
    paging = next;
    if (core.focus.row >= 0 && core.focus.row < core.derived.rows.length) {
      core.focus = { row: core.pt, col: core.focus.col };
      core.focusRow = undefined;
    }
    core.goal = null;
    scrollToY(0);
    rowAxis.setScroll(0);
    refresh();
  };

  return {
    pageInfo, reportPage,
    page: () => paging,
    onPage: (d: DerivedRows): DerivedRows => (paging ? onPage(d, paging) : d),
    setPage(next: GridPage | null): void {
      const to = pageOf(next);
      if (to?.page !== paging?.page || to?.size !== paging?.size) turnTo(to);
    },
    /** Back to the first page when `asks`, the sort, filters, groups and search, are no longer those of the last call. */
    first(asks: string): void {
      if (paging && paging.page > 1 && shape !== undefined && asks !== shape) {
        paging = { ...paging, page: 1 };
        scrollToY(0);
        rowAxis.setScroll(0);
      }
      shape = asks;
    },
    /** Turns to the page of row `w` of all pages. */
    turnToRow(w: number): void {
      if (paging && tops && w >= 0 && toPage(w) < 0) turnTo({ ...paging, page: Math.floor(tops.of(w) / paging.size) + 1 });
    },
  };
}
