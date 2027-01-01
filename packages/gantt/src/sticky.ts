/**
 * Parent rows that stay in view (`GanttOptions.stickyParents`): which rows stay, and their copies in the task grid. The
 * Gantt draws the copies beside them from the same `stuckNow`, so both panes agree at every scroll position.
 */
import type { DerivedRows, Row } from '@flowact/data';
import { adoptStyle } from '@flowact/ui-css';

const STYLE = `
.fs-grid-stuck{position:absolute;top:100%;inset-inline-start:0;z-index:-1;visibility:visible}
.fs-grid-stuck>.fs-grid-row{background:var(--fs-grid-bg,var(--fs-bg,#fff))}
`;

/** A row element of the grid, as its `Slot`. */
interface Copy {
  readonly el: HTMLElement;
  readonly cells: Map<number, HTMLElement>;
  group: HTMLElement | null;
  stamp: number;
  readonly copy: true;
}

/** What is read and called of the grid's `Core`. */
interface GridCore {
  readonly doc: Document;
  readonly container: HTMLElement;
  readonly pinTop: HTMLElement;
  readonly derived: DerivedRows;
  readonly lay: { readonly tree: number };
  readonly rh: number;
  readonly stamp: number;
  readonly focus: { readonly col: number };
  readonly session: unknown;
  readonly rowAxis: { readonly viewport: number };
  readonly toggled: WeakMap<HTMLElement, { readonly label: HTMLElement }>;
  rowPos(): number;
  drawGroup(slot: Copy, row: Extract<Row, { kind: 'group' }>, active: boolean): void;
  drawRecord(slot: Copy, row: Extract<Row, { kind: 'record' }>, i: number, active: boolean, onlyNew?: boolean): void;
  toggle(row: number): void;
  setFocus(next: { row: number; col: number }, move: boolean): void;
}

/** A row that stays, and how far the end of its branch pushed it up, 0 or less. */
export interface StuckRow {
  readonly row: number;
  readonly push: number;
}

/** Per row the parent or group row it stands in (-1 for none), and per such row the index after the last row of its branch. */
export function branchSpans(rows: readonly Row[]): { readonly outer: Int32Array; readonly end: Int32Array } {
  const outer = new Int32Array(rows.length);
  const end = new Int32Array(rows.length);
  const open: { readonly row: number; readonly depth: number }[] = [];
  const shut = (depth: number, at: number): void => {
    while (open.length && open.at(-1)!.depth >= depth) end[open.pop()!.row] = at;
  };
  let groups = 0;
  rows.forEach((row, i) => {
    if (row.kind === 'group') groups = row.depth + 1;
    const depth = row.kind === 'group' ? row.depth : (row.group === null ? 0 : groups) + row.level;
    shut(depth, i);
    outer[i] = open.at(-1)?.row ?? -1;
    if (row.kind === 'group' || (row.hasChildren && row.expanded)) open.push({ row: i, depth });
  });
  shut(0, rows.length);
  return { outer, end };
}

/** The rows that stay with the view at content y `y`, outermost first, at most `most` of them. */
export function stuckAt({ outer, end }: ReturnType<typeof branchSpans>, y: number, rh: number, most: number): readonly StuckRow[] {
  const out: StuckRow[] = [];
  while (out.length < most) {
    const at = y + out.length * rh;
    const over = branchesOver(outer, end, Math.floor(at / rh));
    const row = over[out.length];
    if (row === undefined || row * rh >= at) break;
    out.push({ row, push: Math.min(0, end[row]! * rh - at - rh) });
  }
  return out;
}

/** The open parents and groups row `i` is in, itself when it is one, outermost first. */
export function branchesOver(outer: Int32Array, end: Int32Array, i: number): readonly number[] {
  const out: number[] = [];
  for (let p = i < outer.length && i >= 0 ? (end[i] ? i : outer[i]!) : -1; p >= 0; p = outer[p]!) out.unshift(p);
  return out;
}

export function stickyParents(core: GridCore) {
  adoptStyle(core.container, STYLE);
  // Copies for the eye alone: the rows themselves stay in their places, where a screen reader and the keyboard find them.
  const box = core.doc.createElement('div');
  box.className = 'fs-grid-stuck';
  box.setAttribute('aria-hidden', 'true');
  core.pinTop.append(box);
  let copies: Copy[] = [];
  let lay: unknown;
  let stuck: readonly StuckRow[] = [];
  let spans: (ReturnType<typeof branchSpans> & { readonly of: DerivedRows }) | undefined;
  const spansNow = () => (spans?.of === core.derived ? spans : (spans = { of: core.derived, ...branchSpans(core.derived.rows) }));
  /** Half the pane at most, so a deep tree in a low one still shows the rows under it. */
  const most = (): number => Math.floor(core.rowAxis.viewport / 2 / core.rh);
  const stuckNow = (): readonly StuckRow[] => stuckAt(spansNow(), core.rowPos(), core.rh, most());
  /** The height the rows kept over row `i` take. */
  const stuckOver = (i: number): number => {
    const { outer, end } = spansNow();
    return core.rh * Math.min(most(), branchesOver(outer, end, i).filter((p) => p !== i).length);
  };
  /** `cols`: the columns in view changed, and nothing else. */
  const drawStuck = (cols = false): void => {
    stuck = stuckNow();
    if (lay !== core.lay) {
      lay = core.lay;
      for (const c of copies) c.el.remove();
      copies = [];
    }
    stuck.forEach(({ row, push }, d) => {
      let s = copies[d];
      if (!s) {
        const el = core.doc.createElement('div');
        el.className = 'fs-grid-row';
        el.setAttribute('role', 'row');
        box.append(el);
        copies.push((s = { el, cells: new Map(), group: null, stamp: -1, copy: true }));
      }
      s.el.hidden = false;
      s.el.style.top = `${d * core.rh + push}px`;
      s.el.style.zIndex = String(-d);
      const same = s.stamp === core.stamp && s.el.dataset.row === String(row);
      if (same && !cols) return;
      s.stamp = core.stamp;
      s.el.dataset.row = String(row);
      const r = core.derived.rows[row]!;
      if (r.kind === 'group') return core.drawGroup(s, r, false);
      core.drawRecord(s, r, row, false, same);
      // What an app draws in a cell is not reached twice; the branch toggle still takes the pointer.
      for (const [k, c] of s.cells) (k === core.lay.tree ? core.toggled.get(c)!.label : c).inert = true;
    });
    for (const s of copies.slice(stuck.length)) s.el.hidden = true;
  };
  // A copy takes no focus. A press goes to the row it stands for, which comes into view under its own parents.
  for (const type of ['pointerdown', 'mousedown', 'dblclick', 'click'] as const)
    box.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'mousedown') e.preventDefault();
      const el = (e.target as Element).closest<HTMLElement>('[data-row]');
      if (type !== 'click' || !el || core.session) return;
      const row = Number(el.dataset.row);
      if ((e.target as Element).closest('.fs-grid-toggle')) core.toggle(row);
      core.setFocus({ row, col: core.focus.col }, true);
    });
  return { stuckOver, stuckNow, drawStuck, stuck: () => stuck };
}
