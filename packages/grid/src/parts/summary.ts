/** What the numbers in the selected cells add up to (`GridOptions.selectionSummary`, `Grid.getSelectionSummary`). */
import type { Id, Scalar } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import { optionText, type Column } from '../columns.ts';
import type { Core } from '../grid.ts';

const STYLE = `
.fs-grid-status{box-sizing:border-box;height:32px;padding:0 8px;overflow:hidden;line-height:31px;text-align:end;text-overflow:ellipsis;white-space:nowrap;font-size:calc(12px * var(--fs-text-scale,1));font-variant-numeric:tabular-nums;border-top:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));background:var(--fs-grid-head-bg,var(--fs-surface-1,#f4f4f5));color:var(--fs-grid-fg,var(--fs-fg,#1f2328))}
.fs-grid:has(~.fs-grid-status){height:calc(100% - 32px)}
`;

/** The selected cells in numbers. Text, dates, empty cells and everything else that is no number are in `cells` alone. */
export interface SelectionSummary {
  /** The selected cells shown now. */
  readonly cells: number;
  /** How many of them hold a number: what the rest is worked out from. */
  readonly numbers: number;
  readonly sum: number;
  /** Null without a number, like `min` and `max`. */
  readonly average: number | null;
  readonly min: number | null;
  readonly max: number | null;
}

export function summaryOf(values: Iterable<Scalar>): SelectionSummary {
  let [cells, numbers, sum, min, max] = [0, 0, 0, Infinity, -Infinity];
  for (const v of values) {
    cells++;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    numbers++;
    sum += v;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  // 0.1 + 0.2: the last digits of a float are the adding, not the cells.
  const tidy = (n: number): number => Number(n.toPrecision(15));
  return numbers ? { cells, numbers, sum: tidy(sum), average: tidy(sum / numbers), min, max } : { cells, numbers, sum: 0, average: null, min: null, max: null };
}

export function selectionSummary<R>(core: Core<R>) {
  const { container, doc, options, msgs, pos, source, defOf } = core;
  const status = options.selectionSummary ? doc.createElement('div') : null;
  if (status) {
    adoptStyle(container, STYLE);
    status.className = 'fs-grid-status';
    status.setAttribute('role', 'status');
    if (core.rtl) status.dir = 'rtl';
    container.append(status);
  }
  const plain = new Intl.NumberFormat(options.locale, { maximumFractionDigits: 2, useGrouping: options.locale !== undefined });

  /** The selected cells shown now by record, each once however many ranges hold it. */
  const held = (): ReadonlyMap<Id, ReadonlySet<Column<R>>> => {
    const out = new Map<Id, Set<Column<R>>>();
    for (const r of core.sel.ranges) {
      const cols = r.cols.flatMap((c) => (pos.col(c) < 0 ? [] : (defOf(c) ?? [])));
      for (const id of r.rows) {
        if (pos.row(id) < 0) continue;
        const at = out.get(id);
        if (at) for (const c of cols) at.add(c);
        else out.set(id, new Set(cols));
      }
    }
    return out;
  };
  // ponytail: every look reads every selected cell. A million cells take some 50 ms, once a frame at most; keep running sums if a drag over that many is slow.
  const read = (): { readonly summary: SelectionSummary; readonly only: Column<R> | undefined } | null => {
    const cols = new Set<Column<R>>();
    const values: Scalar[] = [];
    for (const [id, defs] of held()) {
      const record = source.get(id);
      if (record === undefined) continue;
      for (const c of defs) {
        if (core.spans?.covered(id, c.id)) continue;
        const v = c.value(record);
        if (typeof v === 'number') cols.add(c);
        values.push(v);
      }
    }
    return values.length ? { summary: summaryOf(values), only: cols.size === 1 ? [...cols][0] : undefined } : null;
  };

  let told = 'null';
  let frame = 0;
  const tell = (): void => {
    frame = 0;
    if (core.destroyed) return;
    const now = read();
    const key = JSON.stringify(now?.summary ?? null);
    if (key === told) return;
    told = key;
    if (status) {
      // Numbers of one column read as its cells do; those of several have no one way to be written.
      const c = now?.only;
      const show = (n: number): string => (c?.screen ? c.screen(n) : c?.format ? optionText(c, Math.round(n * 100) / 100) : plain.format(n));
      status.title = status.textContent = now ? msgs.selectionSummary(now.summary, show) : '';
    }
    options.onSelectionSummaryChange?.(now?.summary ?? null);
  };
  return {
    summary: (): SelectionSummary | null => read()?.summary ?? null,
    /** The selection, the rows or the columns changed. Worked out once a frame, so a drag over many cells does it no more often than it is seen. */
    look(): void {
      if ((status || options.onSelectionSummaryChange) && !frame) frame = requestAnimationFrame(tell);
    },
    destroy(): void {
      cancelAnimationFrame(frame);
      status?.remove();
    },
  };
}
