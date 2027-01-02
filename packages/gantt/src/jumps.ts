/** Buttons at the edges of the timeline that go to the bars out of view (`GanttOptions.barJumps`). */
import type { Id } from '@flowact/data';
import { activeIn, adoptStyle } from '@flowact/dom/internal';
import type { Minute } from '@flowact/scheduling';
import { spanX, type TimeScale } from '@flowact/timeline';
import { DEFAULT_JUMP_MESSAGES, type GanttJumpMessages } from './strip-messages.ts';
import { formatMinute, type TaskSpan } from './tasks.ts';

/** What the Gantt hands its jump buttons. */
export interface GanttBarJumpsContext {
  readonly root: HTMLElement;
  readonly right: HTMLElement;
  /** The layer the buttons go over. */
  readonly under: HTMLElement;
  readonly rh: number;
  readonly messages: Partial<GanttJumpMessages> | undefined;
  spans(): ReadonlyMap<Id, TaskSpan>;
  scale(): TimeScale;
  viewX(): number;
  /** The rows drawn, and the task and the body y of each. */
  rows(): { readonly start: number; readonly end: number };
  idAt(row: number): Id | undefined;
  rowY(row: number): number;
  /** The task of the bar or the table row the focus is in. */
  taskOf(el: Element | null): Id | undefined;
  /** Half of a milestone. */
  reach(): number;
  nameOf(id: Id): string;
  focusBar(id: Id): boolean;
  scrollToTask(id: Id): boolean;
  announce(text: string): void;
}

/** What the Gantt calls of its jump buttons. */
export interface GanttBarJumpsPart {
  /** Follows the rows and every scroll. */
  paint(): void;
}

/** The `barJumps` option's type; `ganttBarJumps` is the one there is. */
export type GanttBarJumps = (context: GanttBarJumpsContext) => GanttBarJumpsPart;

const INK = 'var(--fs-gantt-link,var(--fs-time-dependency,#475569))';
// Each row is as wide as the body, so its button keeps to the edge of the view without a write per scroll.
const STYLE = `
.fs-gantt-jumps>div{display:flex;align-items:center;left:0;width:100%}
.fs-gantt-jumps>div[data-side=right]{justify-content:flex-end}
.fs-gantt[dir=rtl] .fs-gantt-jumps>div{flex-direction:row-reverse}
.fs-gantt-jump{position:sticky;left:4px;right:4px;flex:none;box-sizing:border-box;width:24px;height:min(24px,100%);padding:0;border:1px solid var(--fs-grid-line,var(--fs-border,#e4e4e7));border-radius:var(--fs-radius-item,4px);background:var(--fs-grid-bg,var(--fs-bg,#fff));color:${INK};cursor:pointer;pointer-events:auto}
.fs-gantt-jump::before{content:'';position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-4px 0 0 -2px;box-sizing:border-box;border:solid currentColor;border-width:0 0 2px 2px;rotate:45deg}
[data-side=right]>.fs-gantt-jump::before{margin-left:-5px;rotate:225deg}
.fs-gantt-jump:hover{background:color-mix(in srgb,${INK} 12%,var(--fs-grid-bg,var(--fs-bg,#fff)))}
.fs-gantt-jump:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb))}
`;

/**
 * The `barJumps` option: a row whose bar is out of view has a button at the edge that bar is past, which goes to it, and
 * Alt+G does so for the row the focus is in. A separate export, so a Gantt without it does not bundle it.
 */
export const ganttBarJumps: GanttBarJumps = (core) => {
  const { root, right, rh } = core;
  const msg = { ...DEFAULT_JUMP_MESSAGES, ...core.messages };
  const doc = root.ownerDocument;
  adoptStyle(root, STYLE);
  const box = doc.createElement('div');
  box.className = 'fs-gantt-layer fs-gantt-jumps';
  core.under.after(box);
  const ids = new WeakMap<Element, Id>();
  const day = (t: number): string => formatMinute(t as Minute).slice(0, 10);
  /** The bar of a task, unless it is outside the scale, where no scroll gets to it. */
  const spanOf = (id: Id | undefined): TaskSpan | undefined => {
    const span = id === undefined ? undefined : core.spans().get(id);
    const scale = core.scale();
    return span && Math.max(span.end, span.start + 1) > scale.origin && span.start < scale.end ? span : undefined;
  };
  const spare: HTMLElement[] = [];
  const make = (): HTMLElement => {
    const row = doc.createElement('div');
    row.style.height = `${rh}px`;
    const b = Object.assign(doc.createElement('button'), { type: 'button', className: 'fs-gantt-jump' });
    // Not a Tab stop per row: Alt+G is its key.
    b.tabIndex = -1;
    row.append(b);
    return row;
  };
  // A press on a button is none on the timeline, which would start a drag or drop the selection.
  for (const type of ['pointerdown', 'dblclick'] as const) box.addEventListener(type, (e) => e.stopPropagation());
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = ids.get((e.target as Element).parentElement!);
    if (id !== undefined) core.focusBar(id);
  });
  root.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.code !== 'KeyG' && e.key.toLowerCase() !== 'g')) return;
    if ((e.target as Element).closest('input,select,textarea,dialog')) return;
    const id = core.taskOf(activeIn(root));
    const span = spanOf(id);
    if (!span) return;
    e.preventDefault();
    core.scrollToTask(id!);
    core.announce(msg.jumped(core.nameOf(id!), day(span.start), day(Math.max(span.start, span.end - 1))));
  });
  return {
    paint() {
      const [scale, view, width, { start, end }] = [core.scale(), core.viewX(), right.clientWidth, core.rows()];
      let n = 0;
      for (let i = start; i < end; i++) {
        const id = core.idAt(i);
        const span = spanOf(id);
        if (!span) continue;
        const at = spanX(scale, span.start, span.end);
        const reach = at.width ? 0 : core.reach();
        const side = at.x + at.width + reach <= view ? 'left' : at.x - reach >= view + width ? 'right' : undefined;
        if (!side) continue;
        let row = box.children[n++] as HTMLElement | undefined;
        if (!row) box.append((row = spare.pop() ?? make()));
        const top = `${core.rowY(i)}px`;
        if (row.style.top !== top) row.style.top = top;
        if (row.dataset.side !== side) row.dataset.side = side;
        ids.set(row, id!);
        const label = msg.jumpTo(core.nameOf(id!), day(span.start));
        const b = row.firstElementChild as HTMLElement;
        if (b.title !== label) {
          b.title = label;
          b.setAttribute('aria-label', label);
        }
      }
      while (box.children.length > n) {
        const row = box.lastElementChild as HTMLElement;
        row.remove();
        spare.push(row);
      }
    },
  };
};
