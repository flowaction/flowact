/** Group headers that stay in view (`GridOptions.stickyGroups`). */
import type { DerivedRows, Row } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import type { Core, Slot } from '../grid.ts';
import { groupSpans, type GroupSpan } from '../rows.ts';

const STYLE = `
/* The headers of the groups now scrolled through, drawn over the rows, under the pinned ones. */
.fs-grid-stuck{position:absolute;top:100%;inset-inline-start:0;z-index:-1;visibility:visible}
`;

export function stickyGroups<R>(core: Core<R>) {
  const { doc, open, toWhole, rowPos, pinnedTop, rowAt, rowTop, drawGroup, container, pinTop, toggle, setFocus } = core;
  adoptStyle(container, STYLE);

  // Copies for the eye alone: the group rows themselves stay in their places, where a screen reader and the keyboard find them.
  const stuckBox = doc.createElement('div');
  stuckBox.className = 'fs-grid-stuck';
  stuckBox.setAttribute('aria-hidden', 'true');
  const stuckRows: (Slot & { cols?: unknown })[] = [];
  /** The groups whose header stays now, outermost first, with how far the next group pushed it up. */
  let stuck: readonly { readonly row: number; readonly push: number }[] = [];
  let spans: { readonly of: DerivedRows; readonly at: ReturnType<typeof groupSpans> } | null = null;
  const spansNow = (): ReturnType<typeof groupSpans> => (spans?.of === core.derived ? spans : (spans = { of: core.derived, at: groupSpans(core.derived.rows) })).at;
  /** The groups row `i` is in, itself when it is a group, outermost first: their rows, and where each ends. */
  const groupsOver = (i: number): readonly GroupSpan[] => {
    if (open) return (core.range?.branches?.groupsOver(toWhole(i)) ?? []).map((g) => ({ row: g.row - core.skipped, end: g.end - core.skipped }));
    const { own, outer, end } = spansNow();
    const out: GroupSpan[] = [];
    for (let g = own[i] ?? -1; g >= 0; g = outer[g] as number) out.unshift({ row: g, end: end[g] as number });
    return out;
  };
  /** The height the headers kept over row `i` take: one row for each group it is in. */
  const stuckOver = (i: number): number => (i >= 0 ? core.rh * groupsOver(i).filter((g) => g.row !== i).length : 0);
  const stuckNow = (): typeof stuck => {
    const out: { row: number; push: number }[] = [];
    if (core.derived.rows.length <= core.pt + core.pb) return out;
    const y = rowPos() + pinnedTop();
    for (let at = y; ; at += core.rh) {
      const g = groupsOver(rowAt(at))[out.length];
      // A server's group row can have left the window; there is no header to draw then.
      if (!g || rowTop(g.row) >= at || core.derived.rows[g.row]?.kind !== 'group') break;
      out.push({ row: g.row, push: Math.min(0, rowTop(g.end) - at - core.rh) });
    }
    return out;
  };
  const drawStuck = (): void => {
    stuck = stuckNow();
    stuck.forEach(({ row, push }, d) => {
      let s = stuckRows[d];
      if (!s) {
        const el = doc.createElement('div');
        el.setAttribute('role', 'row');
        stuckBox.append(el);
        stuckRows.push((s = { el, cells: new Map(), group: null, stamp: -1 }));
      }
      s.el.hidden = false;
      s.el.style.top = `${d * core.rh + push}px`;
      s.el.style.zIndex = String(-d);
      const cols = core.colAxis.range();
      if (s.stamp === core.stamp && s.cols === cols && s.el.dataset.row === String(row)) return;
      s.stamp = core.stamp;
      s.cols = cols;
      s.el.dataset.row = String(row);
      const r = core.derived.rows[row] as Extract<Row, { kind: 'group' }>;
      const cls = core.rowClass?.(r, undefined);
      s.el.className = cls ? `fs-grid-row ${cls}` : 'fs-grid-row';
      drawGroup(s, r, false);
    });
    for (const s of stuckRows.slice(stuck.length)) s.el.hidden = true;
  };
  pinTop.append(stuckBox);
  // The copy takes no focus. A press goes to the group row it stands for, which comes into view under its own groups.
  for (const type of ['pointerdown', 'mousedown', 'dblclick', 'click'] as const)
    stuckBox.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'mousedown') e.preventDefault();
      const el = (e.target as Element).closest<HTMLElement>('[data-row]');
      if (type !== 'click' || !el || core.session) return;
      const row = Number(el.dataset.row);
      if ((e.target as Element).closest('.fs-grid-toggle')) toggle(row);
      setFocus({ row, col: core.focus.col }, true);
    });
  return { stuckOver, stuckNow, drawStuck, stuck: () => stuck };
}
