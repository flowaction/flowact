/** Finding text in the rows (`GridOptions.search`, `findNext`). */
import { deriveRows, type DerivedRows, type Id, type Row } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import { cellText, createFinder, screenText, searchWords, type CellText, type Column, type Finder } from '../columns.ts';
import { DETAIL_COLUMN, type Core, type GridSearch } from '../grid.ts';
import type { GridFound } from '../messages.ts';

const STYLE = `
/* After the selection and the range, which share this specificity: a user looking for a word sees it inside a selection too. */
.fs-grid-body .fs-grid-cell[data-found]{background:var(--fs-grid-found-bg,var(--fs-warning-subtle,#ffefdb));color:var(--fs-grid-found-fg,var(--fs-on-warning-subtle,#865900))}
.fs-grid-body .fs-grid-cell[data-found=current]{box-shadow:inset 0 0 0 var(--fs-focus-width,2px) currentColor}
@media (forced-colors:active){.fs-grid-body .fs-grid-cell[data-found]{forced-color-adjust:none;background:Mark;color:MarkText}}
`;

export function gridSearch<R>(core: Core<R>) {
  const { container, toPage, open, ordered, source, toWhole, parentOf, refresh, options, announce, msgs, bring, setFocus, focusedIn, pivot, support, render } = core;
  adoptStyle(container, STYLE);

  /** The search running now: its words and whether it also filters the rows. Null when there is none. */
  let search: { readonly words: readonly string[]; readonly filter: boolean } | null = null;
  /** The searched columns' screen text, kept across searches, and the words over it. */
  let cells: CellText<R> | null = null;
  let finder: Finder<R> | null = null;
  /** The searched columns in display order. The made text goes only when these change, not on a width drag: the columns `cells` was made for, compared by identity: a rebuilt column reads its text again. */
  let searchCols: readonly Column<R>[] = [];
  /** The match `findNext` is on: its display row, and its record id except in range mode, where a row may not have arrived. */
  let found: { readonly row: number; readonly id: Id | null } | null = null;
  /** Matching rows in display order, those inside a collapsed row included. Kept per derivation. */
  let matched: { readonly of: DerivedRows; readonly rows: readonly Extract<Row, { kind: 'record' }>[] } | null = null;
  /** The row count the live region last gave for the search, so each new count is announced once. */
  let saidRows = -1;

  /**
   * Builds the finder for the search and the layout. The made text is indexed by display column and reads each
   * column's `screen`, `format` and `value`, so it stands only while the same column objects are shown in the same
   * order: a width drag, a resort, a pin and a new search text keep it. `setColumns` resolves every definition into a
   * new column, so it makes the text again even for a column that did not change; comparing the ids instead would
   * keep the text of a column whose `format` or `value` the app just replaced.
   */
  function refreshFinder(): void {
    if (!search) {
      cells = null;
      finder = null;
      searchCols = [];
      return;
    }
    // A column left out of a narrow grid is searched as the others are.
    const cols = core.lay.folded.length ? [...core.lay.cols, ...core.lay.folded] : core.lay.cols;
    if (!cells || cols.length !== searchCols.length || cols.some((c, d) => c !== searchCols[d])) {
      searchCols = cols;
      cells = cellText(cols);
    }
    finder = createFinder(cells, search.words, core.spans?.heads);
  }

  /** Display row of the current match now, -1 when there is none. */
  function foundRow(): number {
    if (!found) return -1;
    const at = found.id === null ? toPage(found.row) : core.derived.indexOf(found.id);
    return at >= 0 && at < core.derived.rows.length ? at : -1;
  }

  /**
   * Matching rows in display order. Rows folded away are matches too, so while a tree or group row is collapsed the
   * rows are derived again with nothing folded: one derive per search, next to the cell text the search already made.
   */
  const matchRows = (): readonly Extract<Row, { kind: 'record' }>[] => {
    if (!finder || open) return [];
    if (matched?.of === core.derived) return matched.rows;
    const folded = (core.query.collapsed?.size ?? 0) > 0 || (core.query.collapsedGroups?.size ?? 0) > 0 || core.query.expanded !== undefined || core.query.expandedGroups !== undefined;
    const { collapsed: _c, collapsedGroups: _g, expanded: _e, expandedGroups: _x, ...flat } = core.derivedQuery;
    const all = folded ? deriveRows(ordered(), { ...flat, aggregates: [] }).rows : core.local.rows;
    // Filtering leaves only matches and the ancestors kept as context; without it every record is a row, so each is tested.
    const hit = finder.match;
    const rows = all.filter((r): r is Extract<Row, { kind: 'record' }> => r.kind === 'record' && (search?.filter ? !r.context : hit(source.get(r.id) as R)));
    matched = { of: core.derived, rows };
    return rows;
  };

  const foundNow = (): GridFound | null => {
    if (!finder) return null;
    if (open) return { at: foundRow() < 0 ? 0 : toWhole(foundRow()) + 1, count: core.whole.rows.length };
    const list = matchRows();
    const id = found?.id ?? null;
    return { at: id === null ? 0 : list.findIndex((r) => r.id === id) + 1, count: list.length };
  };

  /** Opens the collapsed rows that hide a match, so `findNext` can reach it. */
  const expandTo = (row: Extract<Row, { kind: 'record' }>): void => {
    let next = core.query;
    if (core.query.parent) {
      const above = new Set<Id>();
      for (let p = parentOf(row.id); p !== null && p !== row.id && !above.has(p); p = parentOf(p)) above.add(p);
      if (core.query.expanded) next = { ...next, expanded: new Set([...core.query.expanded, ...above]) };
      else if (core.query.collapsed?.size) next = { ...next, collapsed: new Set([...core.query.collapsed].filter((id) => !above.has(id))) };
    }
    if (row.group !== null) {
      // The row's group is the JSON path of its group values, and each prefix of it is a group row's key.
      const path = JSON.parse(row.group) as readonly unknown[];
      const above = new Set(path.map((_, n) => JSON.stringify(path.slice(0, n + 1))));
      if (core.query.expandedGroups) next = { ...next, expandedGroups: new Set([...core.query.expandedGroups, ...above]) };
      else if (core.query.collapsedGroups?.size) next = { ...next, collapsedGroups: new Set([...core.query.collapsedGroups].filter((key) => !above.has(key))) };
    }
    if (next === core.query) return;
    core.query = next;
    refresh();
    options.onQueryChange?.(core.query);
  };

  /** The column header and cell text the live region names for a match. */
  const foundCell = (row: number, col: number): [string, string] => {
    const r = core.derived.rows[row];
    const c = searchCols[col] ?? core.lay.cols[col];
    const record = r?.kind === 'record' ? source.get(r.id) : undefined;
    return [c?.header ?? '', c && record !== undefined ? screenText(c, c.value(record), record) : ''];
  };

  const findNext = (step: 1 | -1 = 1): boolean => {
    if (!finder) return false;
    let at: number;
    let id: Id | null = null;
    if (open) {
      const n = core.whole.rows.length;
      if (!n) {
        announce(msgs.found(null, '', ''));
        return false;
      }
      const from = foundRow();
      at = from < 0 ? (step < 0 ? toWhole(core.derived.rows.length - 1) : toWhole(0)) : (toWhole(from) + step + n) % n;
      // A group row is no match: the next one that opens or a record row is.
      for (let k = 0; k < n && core.whole.rows[at]?.kind === 'group'; k++) at = (at + step + n) % n;
      if (core.whole.rows[at]?.kind === 'group') {
        announce(msgs.found(null, '', ''));
        return false;
      }
    } else {
      const list = matchRows();
      if (!list.length) {
        announce(msgs.found(null, '', ''));
        return false;
      }
      const was = found?.id ?? null;
      const k = was === null ? -1 : list.findIndex((r) => r.id === was);
      const row = list[k < 0 ? (step < 0 ? list.length - 1 : 0) : (k + step + list.length) % list.length] as Extract<Row, { kind: 'record' }>;
      id = row.id;
      if (core.whole.indexOf(id) < 0) expandTo(row);
      at = core.whole.indexOf(id);
      if (at < 0) return false;
    }
    found = { row: at, id };
    at = bring(at);
    const r = core.derived.rows[at];
    const record = r?.kind === 'record' ? source.get(r.id) : undefined;
    const hit = record === undefined ? [] : finder.found(record);
    // Range mode: the server matched the row, so one whose own text holds no word keeps the column the user was in.
    const col = hit[0] ?? core.focus.col;
    core.stamp++;
    // A match in a column left out is in the row's detail.
    const away = col >= core.lay.cols.length;
    if (away && id !== null) core.openDetail(id);
    setFocus({ row: at, col: away ? (core.lay.index.get(DETAIL_COLUMN) ?? 0) : col }, true, focusedIn() !== null);
    announce(msgs.found(foundNow(), ...foundCell(at, col)));
    return true;
  };

  /** The given search with its words, or null when it holds none. */
  const searchOf = (next: GridSearch | null): typeof search => {
    const words = next ? searchWords(next.text) : [];
    return words.length ? { words, filter: next?.filter !== false } : null;
  };
  const sameSearch = (a: typeof search, b: typeof search): boolean =>
    a === b || (a !== null && b !== null && a.filter === b.filter && a.words.length === b.words.length && a.words.every((w, i) => w === b.words[i]));
  /** A pivot has no record text to search, and in range mode only a server that declares `search` can match or filter. */
  const refuses = (next: NonNullable<typeof search>): boolean => pivot !== undefined || (open !== undefined && (support?.search !== true || !next.filter));

  const setSearch = (next: GridSearch | null): boolean => {
    const want = searchOf(next);
    if (want && refuses(want)) {
      // Said while the grid is being built too: nothing else tells the app that the search it gave is not running.
      announce(msgs.cannotSearch);
      return false;
    }
    if (sameSearch(want, search)) return true;
    const refiltered = search?.filter === true || want?.filter === true || open !== undefined;
    search = want;
    found = null;
    matched = null;
    saidRows = -1;
    refreshFinder();
    if (refiltered) refresh();
    else {
      core.stamp++;
      render();
    }
    return true;
  };

  return {
    setSearch, findNext, foundNow, refreshFinder,
    /** The search the grid is made with, before its first derive, so the first rows are already searched. A refused one is said at once. */
    start(): void {
      const first = searchOf(options.search ?? null);
      if (first && refuses(first)) announce(msgs.cannotSearch);
      else search = first;
    },
    words: (): readonly string[] | null => search && search.words,
    filters: (): boolean => search?.filter === true,
    /** The rows a filtering search keeps. */
    keep: (): ((record: R) => boolean) | null => (finder && search?.filter ? finder.match : null),
    /** The display columns of a record's cells that hold a search word, and which of them is the current match. */
    marks(record: R, row: number): { readonly hit: readonly number[]; readonly now: number } | null {
      const hit = finder && finder.found(record);
      return hit && { hit, now: hit.length > 0 && row === foundRow() ? (hit[0] as number) : -1 };
    },
    /** Says how many rows a filtering search left, once for each number. */
    say(rows: number): void {
      if (rows >= 0 && rows !== saidRows) announce(msgs.rowsFound((saidRows = rows)));
    },
  };
}
