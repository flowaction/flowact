/** Column groups of a pivot that fold as its rows do. Nothing here is in a pivot that does not pass `gridPivotFolds`. */
import { icon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import type { ColumnSetting, ColumnState } from '../columns.ts';
import type { Core } from '../grid.ts';
import { DEFAULT_BAND_MESSAGES, type BandMessages, type GridMessages } from '../messages.ts';
import type { GridPivotPart, PivotBand } from '../pivot.ts';
import { bandKeys } from './band-keys.ts';

/** A saved state may hold lines of a view that is not here now: they fold again when it is. */
const MAX_FOLDS = 10_000;
const STYLE = `
.fs-grid-band[data-fold]{cursor:pointer}
.fs-grid-band[data-fold]>span{display:flex;align-items:center;gap:4px}
.fs-grid-band[data-fold]>span>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
.fs-grid-band .fs-grid-fold{flex:none}
`;

const isLine = (id: unknown): id is string => {
  try {
    const path: unknown = typeof id === 'string' && JSON.parse(id);
    return Array.isArray(path) && path.length > 0;
  } catch {
    return false;
  }
};
/** Whether the column `id` is of a line under the line `over`: both start with the JSON of their members. */
const isUnder = (id: string, over: string): boolean => id.startsWith(`${over.slice(0, -1)},`);

const ENGINE = {
  /** The folded column lines out of untrusted data: ids as `PivotBand.id` has them, each once. */
  settle(raw: unknown): Pick<ColumnState, 'collapsedColumns'> {
    const ids = [...new Set((Array.isArray(raw) ? raw : []).slice(0, MAX_FOLDS).filter(isLine))];
    return ids.length ? { collapsedColumns: ids } : {};
  },
  shown({ columns, collapsedColumns: closed }: ColumnState): readonly ColumnSetting[] {
    return closed ? columns.map((c) => (closed.some((over) => isUnder(c.id, over)) ? { ...c, hidden: true } : c)) : columns;
  },
  part<R>(core: Core<R>) {
    const { announce, container, doc, grid, options } = core;
    const msgs = { ...DEFAULT_BAND_MESSAGES, ...core.msgs } as Required<GridMessages> & BandMessages;
    adoptStyle(container, STYLE);

    const closed = (id: string): boolean => core.state.collapsedColumns?.includes(id) ?? false;
    /** Whether a band folds: one with lines under it, or whose lines a server left out because it is folded. */
    const folds = (b: PivotBand | undefined): b is PivotBand & { readonly id: string } => b?.id !== undefined && (b.filled === true || closed(b.id));
    let landing: string | null = null;
    /** The column the focus goes to while a band is toggled: the first of its own. */
    const land = (): number | undefined => (landing === null ? undefined : core.lay.cols.findIndex((c) => isUnder(c.id, landing!) || c.id.startsWith(landing!)));
    const toggle = (k: number, { id, label, from }: PivotBand & { readonly id: string }): void => {
      const { collapsedColumns = [], ...rest } = core.state;
      const open = closed(id);
      const next = open ? collapsedColumns.filter((x) => x !== id) : [...collapsedColumns, id];
      landing = id;
      core.focus = { row: k - core.top, col: from };
      core.commit(next.length ? { ...rest, collapsedColumns: next } : rest);
      const col = land()!;
      landing = null;
      core.setFocus({ row: k - core.top, col }, true);
      announce(msgs.bandToggled(label, !open, core.lay.cols.filter((c) => isUnder(c.id, id) || c.id.startsWith(id)).length));
    };
    grid.addEventListener('click', (e) => {
      const cell = (e.target as Element).closest<HTMLElement>('.fs-grid-band');
      const k = core.bandRows.indexOf(cell?.parentElement as HTMLElement);
      const b = cell && core.placed[k]?.find((x) => x.from + 1 === Number(cell.getAttribute('aria-colindex')));
      if (b && folds(b)) toggle(k, b);
    });

    return {
      ...bandKeys(core, (k, index, e) => {
        const b = core.placed[k]![index];
        if ((e.key !== 'Enter' && e.key !== ' ') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !folds(b)) return false;
        toggle(k, b);
        return true;
      }),
      landing: land,
      draw(c: HTMLElement, k: number, from: number): void {
        const b = core.placed[k]!.find((x) => x.from === from);
        if (!b || b.label === '') return;
        c.tabIndex = -1;
        if (!folds(b)) return;
        const open = !closed(b.id);
        c.dataset.fold = '';
        c.setAttribute('aria-expanded', String(open));
        c.setAttribute('aria-label', b.label);
        const label = c.firstElementChild as HTMLElement;
        const own = doc.createElement('span');
        own.dir = 'auto';
        own.textContent = b.label;
        // The whole band takes the press, and the band says what state it is in: the chevron only shows it.
        const chevron = doc.createElement('span');
        chevron.className = 'fs-grid-menu fs-grid-fold';
        chevron.setAttribute('aria-hidden', 'true');
        chevron.append(icon(container, 'chevron-right', options.icons));
        chevron.firstElementChild!.toggleAttribute('data-open', open);
        label.removeAttribute('dir');
        label.replaceChildren(chevron, own);
      },
    };
  },
};
export type PivotFoldEngine = typeof ENGINE;

/** A part for `gridPivotWith`: the user folds the column groups of a pivot, to the column of their total. */
export const gridPivotFolds = { folds: ENGINE } as unknown as GridPivotPart;
