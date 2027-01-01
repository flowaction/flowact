/** A short mark on a cell whose value changed from outside (`GridOptions.flashChanges`). */
import { sameValue, type Id } from '@flowact/data';
import { adoptStyle } from '../adopt-style.ts';
import { screenText } from '../columns.ts';
import { TOOLS, type Core } from '../grid.ts';

/** How long a mark stands, in ms. */
const SHOWN = 1500;
const LINE = 'var(--fs-grid-focus,var(--fs-ring,#2563eb))';
// The ring and the arrow tell it without the tint. The arrow stands in the padding, so it covers no text.
const STYLE = `
@media (prefers-reduced-motion:no-preference){
.fs-grid-cell[data-flash]{--fs-grid-cell-bg:var(--fs-grid-flash-bg,color-mix(in oklab,${LINE} 14%,var(--fs-grid-bg,var(--fs-bg,#fff))))}
.fs-grid-cell[data-flash]::after{content:'';position:absolute;inset:0;display:flex;align-items:center;justify-content:flex-end;font-size:8px;line-height:1;border:1px solid ${LINE};color:${LINE};pointer-events:none}
.fs-grid-cell[data-flash=up]::after{content:'▲';content:'▲'/''}
.fs-grid-cell[data-flash=down]::after{content:'▼';content:'▼'/''}
}
`;

export function flashing<R>(core: Core<R>) {
  const { container, source, msgs } = core;
  adoptStyle(container, STYLE);
  /** The records as they were last drawn. */
  const drawn = new Map<Id, R>();
  const marks = new Map<Id, Map<string, { readonly way: string; readonly until: number }>>();
  let timer = 0;
  const paint = (c: HTMLElement, id: Id, col: string): void => {
    const way = marks.get(id)?.get(col)?.way;
    if (way === undefined) c.removeAttribute('data-flash');
    else if (c.getAttribute('data-flash') !== way) c.setAttribute('data-flash', way);
  };
  const fade = (): void => {
    timer = 0;
    const now = performance.now();
    let next = Infinity;
    for (const [id, cols] of marks) {
      for (const [col, m] of cols) if (m.until <= now) cols.delete(col);
        else next = Math.min(next, m.until);
      if (!cols.size) marks.delete(id);
    }
    for (const [i, s] of core.mounted) {
      const row = core.derived.rows[i];
      if (row?.kind === 'record') for (const [d, c] of s.cells) paint(c, row.id, core.lay.cols[d]?.id ?? '');
    }
    if (next < Infinity) timer = window.setTimeout(fade, next - now);
  };
  return {
    draw(c: HTMLElement, id: Id, col: string, record: R): void {
      if (!drawn.has(id)) drawn.set(id, record);
      paint(c, id, col);
    },
    /** Before the rows are drawn again. `own`: the grid itself wrote what changed. */
    look(own: boolean): void {
      const until = performance.now() + SHOWN;
      const on = core.derived.rows[core.focus.row];
      const at = core.lay.cols[core.focus.col]?.id;
      if (!own)
        for (const [id, was] of drawn) {
          const now = source.get(id) as R | undefined;
          if (now === was || now === undefined) continue;
          for (const c of core.lay.cols) {
            if (TOOLS.has(c.id)) continue;
            const [a, b] = [c.value(was), c.value(now)];
            if (sameValue(a, b)) continue;
            let cols = marks.get(id);
            if (!cols) marks.set(id, (cols = new Map()));
            cols.set(c.id, { way: typeof a === 'number' && typeof b === 'number' ? (b > a ? 'up' : 'down') : '', until });
            // Only the cell the reader is on: a table that says every change says nothing else.
            if (c.id === at && on?.kind === 'record' && on.id === id && core.editingId() === undefined && core.focusedIn() !== null) core.announce(msgs.cellChanged(c.header, screenText(c, b, now)));
          }
        }
      drawn.clear();
      if (marks.size && !timer) timer = window.setTimeout(fade, SHOWN);
    },
    destroy: (): void => clearTimeout(timer),
  };
}
