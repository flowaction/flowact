/** The aggregates of groups under their own columns (`GridOptions.groupTotals`): in the group row, in a row after the group, or both. */
import type { DerivedRows, Row } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import { INDENT_PX, setText, syncCells, type Core, type Layout, type Slot } from '../grid.ts';
import { withFooters } from '../rows.ts';
import { aggText, footLabel, groupLabel, nameSpan, showsTotals } from '../sheet.ts';

const STYLE = `
.fs-grid-sum>.fs-grid-cell{display:flex;font-weight:600;background:var(--fs-grid-cell-bg,var(--fs-grid-group-bg,var(--fs-surface-1,#fafafa)))}
.fs-grid-sum>.fs-grid-cell>span:not(.fs-grid-toggle){flex:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.fs-grid-sum>.fs-grid-cell>.fs-grid-aggfn{flex:0 1 auto;white-space:pre}
.fs-grid-sum>.fs-grid-sumname>.fs-grid-text{flex:0 1 auto}
`;

type GroupRow = Extract<Row, { kind: 'group' }>;

export function groupTotals<R>(core: Core<R>, mode: 'header' | 'footer' | 'both') {
  const { msgs, toggled, setToggle, container, makeCell, makeFootCell, withToggle, columnsFor, release } = core;
  adoptStyle(container, STYLE);

  /** The layout each slot's cells were made for: a copy that sticks outlives one. */
  const madeFor = new WeakMap<Slot, Layout<R>>();
  let span: { readonly of: Layout<R>; readonly at: readonly [number, number] } | undefined;
  /** The display columns the name covers. */
  const name = (): readonly [number, number] => (span?.of === core.lay ? span : (span = { of: core.lay, at: nameSpan(core.lay.cols, core.lay.left, core.lay.right) })).at;

  const draw = (slot: Slot, row: GroupRow, active: boolean): void => {
    const { el, cells } = slot;
    const { lay, focus } = core;
    const [from, to] = name();
    if (madeFor.get(slot) !== lay || !slot.group?.classList.contains('fs-grid-sumname')) {
      for (const c of cells.values()) release(c);
      cells.clear();
      const g = withToggle(makeCell(from, 'gridcell'));
      g.classList.add('fs-grid-sumname');
      let width = 0;
      for (let d = from; d < to; d++) width += lay.widths[d] as number;
      g.style.width = `${width}px`;
      // The name reads from the start whatever the values under its column do.
      g.style.textAlign = '';
      delete g.dataset.numeric;
      if (to - from > 1) g.setAttribute('aria-colspan', String(to - from));
      el.replaceChildren((slot.group = g));
      madeFor.set(slot, lay);
    }
    const g = slot.group;
    const onName = focus.col >= from && focus.col < to;
    g.tabIndex = active && onName ? 0 : -1;
    const depth = row.depth + (row.footer ? 1 : 0);
    g.style.paddingInlineStart = `${8 + depth * INDENT_PX}px`;
    const parts = toggled.get(g)!;
    setToggle(parts.toggle, row.footer ? null : !row.collapsed);
    const totals = showsTotals(row, mode);
    const own = totals ? lay.cols.slice(from, to) : [];
    const label = row.footer ? footLabel(row, core.groupBy, own, msgs) : msgs.groupRow(groupLabel(row, core.groupBy, own, msgs.aggregate), row);
    setText(parts.label, label);
    const stale = core.staleShown();
    el.classList.add('fs-grid-sum');
    el.classList.toggle('fs-grid-stale', stale);
    const late = (s: string): string => (stale && s ? `${s} (${msgs.staleAggregates})` : s);
    g.title = late(label);

    const want = columnsFor(active && !onName ? [focus.col] : []).filter((d) => d < from || d >= to);
    syncCells(el, cells, want, makeFootCell, release, from === 0 ? g : undefined);
    for (const [d, c] of cells) {
      c.tabIndex = active && d === focus.col ? 0 : -1;
      const col = lay.cols[d]!;
      const full = totals ? aggText(col, row.aggregates[col.id], msgs.aggregate) : '';
      const fn = col.agg?.fn ? full.indexOf(' ') + 1 : 0;
      setText(c.firstChild!, full.slice(0, fn));
      setText(c.lastChild!, full.slice(fn));
      c.title = late(full);
    }
    el.setAttribute('aria-level', String(depth + 1));
    if (row.footer) el.removeAttribute('aria-expanded');
    else el.setAttribute('aria-expanded', String(!row.collapsed));
    el.removeAttribute('aria-selected');
  };

  /** The column a move across starts from: the name is one cell, left from either of its ends. */
  const from = (key: string, col: number): number => {
    const [start, end] = name();
    return col < start || col >= end ? col : key === 'ArrowRight' ? end - 1 : start;
  };

  const footers = mode !== 'header';
  /** `d` with the rows after the groups. A server's groups place their own, over the rows that have not arrived. */
  const place = (d: DerivedRows): DerivedRows => (footers && !core.open ? withFooters(d) : d);

  return { draw, from, footers, place };
}
