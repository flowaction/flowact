/**
 * Moving and renaming columns by hand: a header is dragged, by pointer or a long press, or moved by keys, and renamed in
 * place. Apart from view.ts and passed as the `columnEdit` option, so a board without it does not bundle it. It changes
 * nothing itself: the app gets the new columns and passes them to `setColumns`.
 */
import type { Scalar } from '@flowact/data';
import { activeIn, edgeScroll, holdPan, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, type EdgeScroll } from '@flowact/dom/internal';
import { adoptStyle } from '@flowact/ui-css';
import type { KanbanColumn } from './board.ts';
import { DEFAULT_COLUMN_MESSAGES, type KanbanColumnMessages } from './column-messages.ts';

const DRAG_THRESHOLD = 5;

const STYLE = `
.fs-kb-colhead[data-movable]{cursor:grab;touch-action:manipulation;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
.fs-kb-colhead[data-lifted]{opacity:.5}
.fs-kb-colline{position:absolute;top:0;left:0;z-index:3;width:3px;margin-left:-1.5px;border-radius:2px;background:var(--fs-kb-accent);pointer-events:none}
.fs-kb-colline[data-refused]{background:var(--fs-kb-over)}
.fs-kb-colname{flex:1 0 auto;width:0;min-width:160px;height:28px;margin:0;padding:0 6px;border:1px solid var(--fs-kb-accent);border-radius:var(--fs-radius-sm,4px);background:var(--fs-kb-card);color:var(--fs-kb-text);font:inherit;font-weight:600}
.fs-kb-colname:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-kb-accent));outline-offset:0}
.fs-kb-colname[aria-invalid=true]{border-color:var(--fs-kb-over)}
/* A collapsed column is narrower than a name, so its field reaches over the columns beside it. */
.fs-kb-colhead:has(>.fs-kb-colname){overflow:visible;z-index:4}
.fs-kb-colhead:has(>.fs-kb-colname)>.fs-kb-title{display:none}
@media (forced-colors:active){.fs-kb-colline{background:Highlight}}
`;

/** A change of the columns the user asked for: a move of column `id` to another place, or a new label for it. */
export interface KanbanColumnChange {
  readonly kind: 'move' | 'rename';
  readonly id: Scalar;
  /** The board's column definitions after the change, ready for `setColumns`. */
  readonly columns: readonly KanbanColumn[];
}

/** What the board hands its column editing. Called by the board, not by apps: it may gain and lose members in any release. */
export interface KanbanColumnEditContext {
  readonly root: HTMLElement;
  readonly rtl: boolean;
  readonly messages: Partial<KanbanColumnMessages> | undefined;
  /** The board's own options, read at each use. */
  options(): { readonly readOnly?: unknown; readonly canChangeColumn?: (change: KanbanColumnChange) => boolean | string };
  /** The definitions in force. */
  columns(): readonly KanbanColumn[];
  /** The header of each defined column, in the order of `columns`. */
  heads(): readonly { readonly el: HTMLElement; readonly toggle: HTMLElement }[];
  /** Whether a card is dragged or edited. */
  busy(): boolean;
  changed(change: KanbanColumnChange): void;
  announce(text: string): void;
  notice(text: string | null): void;
  readonly cancelled: string;
}

/** What the board calls of its column editing; see `KanbanColumnEditContext`. */
export interface KanbanColumnEditPart {
  /** The board was drawn again. */
  drawn(): void;
  destroy(): void;
}

/** The `columnEdit` option's type; `kanbanColumnEdit` is the one there is. */
export type KanbanColumnEdit = (context: KanbanColumnEditContext) => KanbanColumnEditPart;

/** `list` with the item at `from` put before the item that stood at `to` among the others. */
export const moved = <T>(list: readonly T[], from: number, to: number): T[] => {
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, list[from] as T);
  return next;
};

let instances = 0;

/**
 * The `columnEdit` option: lets the user reorder the columns by dragging a header or by keys, and rename one in place.
 * A separate export, so a board without it does not bundle it.
 */
export function kanbanColumnEdit(core: KanbanColumnEditContext): KanbanColumnEditPart {
  const { root, rtl } = core;
  const doc = root.ownerDocument;
  const win = doc.defaultView as Window;
  const msgs: KanbanColumnMessages = { ...DEFAULT_COLUMN_MESSAGES, ...core.messages };
  adoptStyle(root, STYLE);
  const help = doc.createElement('div');
  help.id = `fs-kb-cols${++instances}`;
  help.hidden = true;
  help.textContent = msgs.columnKeys;
  const line = doc.createElement('div');
  line.className = 'fs-kb-colline';
  root.append(help);

  const editable = (): boolean => core.options().readOnly !== true;
  const indexOf = (target: EventTarget | null): number => {
    const head = (target as Element | null)?.closest?.('.fs-kb-colhead');
    return head ? core.heads().findIndex((h) => h.el === head) : -1;
  };

  /** The text of a change the app has been told of, said once the board shows it: a framework passes the columns back later. */
  let awaited: { readonly change: KanbanColumnChange; readonly text: string; readonly left: number } | null = null;
  const settle = (): void => {
    if (!awaited) return;
    const { change, text, left } = awaited;
    const now = core.columns();
    const at = now.findIndex((c) => c.id === change.id);
    const shown = change.kind === 'rename' ? now[at]?.label === change.columns.find((c) => c.id === change.id)?.label : now.map((c) => c.id).join() === change.columns.map((c) => c.id).join();
    if (!shown) return;
    awaited = null;
    // The board keeps its first column in place through a change, which would hide that it was the one that moved.
    root.scrollLeft = left;
    core.heads()[at]?.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    core.announce(text);
  };
  /** Why the app refuses `change`, or null. */
  const refusal = (change: KanbanColumnChange, label: string): string | null => {
    const answer = core.options().canChangeColumn?.(change) ?? true;
    return answer === true ? null : msgs.columnRefused(label, answer || '');
  };
  /** Tells the app of `next`, or the user why it was refused. `text` is said once the board shows the change. */
  const finish = (next: KanbanColumnChange, why: string | null, text: string): void => {
    core.notice(why);
    if (why !== null) return core.announce(why);
    awaited = { change: next, text, left: root.scrollLeft };
    core.changed(next);
    settle();
  };
  const moveChange = (from: number, to: number): KanbanColumnChange => {
    const columns = core.columns();
    return { kind: 'move', id: columns[from]!.id, columns: moved(columns, from, to) };
  };
  const move = (from: number, to: number): void => {
    const columns = core.columns();
    const { label } = columns[from]!;
    if (from === to) return core.announce(msgs.columnNotMoved(label, from + 1, columns.length));
    const next = moveChange(from, to);
    finish(next, refusal(next, label), msgs.columnMoved(label, to + 1, columns.length));
  };

  // Renaming.
  let naming: { readonly input: HTMLInputElement; readonly id: Scalar; readonly head: HTMLElement } | null = null;
  const endNaming = (focus: boolean): void => {
    const s = naming;
    if (!s) return;
    naming = null;
    s.input.remove();
    core.notice(null);
    if (focus) core.heads().find((h) => h.el === s.head)?.toggle.focus({ preventScroll: true });
  };
  const saveName = (byKey: boolean): void => {
    const s = naming;
    if (!s) return;
    const columns = core.columns();
    const was = columns.find((c) => c.id === s.id);
    const label = s.input.value.trim();
    // An empty name and the one it had are no change.
    if (!was || !label || label === was.label) return endNaming(byKey);
    const next: KanbanColumnChange = { kind: 'rename', id: s.id, columns: columns.map((c) => (c === was ? { ...c, label } : c)) };
    const why = refusal(next, was.label);
    if (why !== null && byKey) {
      // The field stays, so the name can be put right.
      s.input.setAttribute('aria-invalid', 'true');
      core.notice(why);
      return core.announce(why);
    }
    endNaming(byKey);
    finish(next, why, msgs.columnRenamed(was.label, label));
  };
  const rename = (i: number): void => {
    const head = core.heads()[i];
    const column = core.columns()[i];
    if (!head || !column || naming || core.busy() || !editable()) return;
    const input = doc.createElement('input');
    input.className = 'fs-kb-colname';
    input.dir = 'auto';
    input.value = column.label;
    input.setAttribute('aria-label', msgs.columnName(column.label));
    input.addEventListener('keydown', (e) => {
      // The board's own keys, its undo among them, are not for a field.
      e.stopPropagation();
      // Safari sends the Enter that ends a composition after compositionend, with only keyCode 229 to mark it.
      if (e.isComposing || e.keyCode === 229 || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault();
      if (e.key === 'Enter') saveName(true);
      else endNaming(true);
    });
    input.addEventListener('blur', () => {
      // A redraw that moves the header takes the focus and gives it back, so it is read once that is over.
      win.setTimeout(() => void (naming?.input === input && activeIn(root) !== input && saveName(false)));
    });
    naming = { input, id: column.id, head: head.el };
    head.el.append(input);
    input.focus();
    input.select();
  };

  // Dragging.
  interface Drag {
    readonly from: number;
    readonly head: HTMLElement;
    readonly pointer: number;
    readonly x0: number;
    readonly y0: number;
    /** The columns when it started: an index means nothing once they changed. */
    readonly columns: readonly KanbanColumn[];
    readonly target: EventTarget | null;
    /** A touch waits for the long press; a mouse or a pen for the threshold. */
    timer: number;
    /** What is being moved, once it is. */
    ghost: HTMLElement | null;
    touch: boolean;
    /** Whether the pointer went anywhere since the lift. */
    went: boolean;
    x: number;
    y: number;
    to: number;
    asked: number;
    refused: string | null;
  }
  let drag: Drag | null = null;
  let scroller: EdgeScroll | null = null;
  let off: AbortController | null = null;
  let suppressClick = false;
  const endDrag = (): void => {
    if (drag) {
      win.clearTimeout(drag.timer);
      drag.ghost?.remove();
      drag.head.removeAttribute('data-lifted');
    }
    drag = null;
    scroller?.stop();
    scroller = null;
    off?.abort();
    off = null;
    line.remove();
  };
  const cancelDrag = (): void => {
    const lifted = drag?.ghost;
    endDrag();
    if (lifted) core.announce(core.cancelled);
  };
  /** The place under the pointer, by the middle of the other headers, and the line that shows it. */
  const follow = (): void => {
    const d = drag;
    if (!d?.ghost) return;
    d.ghost.style.transform = `translate(${d.x + 8}px, ${d.y + 8}px)`;
    const boxes = core.heads().map((h) => h.el.getBoundingClientRect());
    const before = (x: number): boolean => (rtl ? x > d.x : x < d.x);
    d.to = boxes.filter((b, i) => i !== d.from && before(b.left + b.width / 2)).length;
    line.hidden = d.to === d.from;
    if (d.to !== d.asked) {
      d.asked = d.to;
      const { label } = d.columns[d.from]!;
      d.refused = d.to === d.from ? null : refusal(moveChange(d.from, d.to), label);
      line.toggleAttribute('data-refused', d.refused !== null);
    }
    // Beside the header it goes before, or after the last one.
    const at = d.to < d.from ? d.to : d.to + 1;
    const box = boxes[Math.min(at, boxes.length - 1)]!;
    const atStart = at < boxes.length;
    const x = atStart === rtl ? box.right + 4 : box.left - 4;
    const view = root.getBoundingClientRect();
    line.style.height = `${root.querySelector<HTMLElement>('.fs-kb-grid')!.offsetHeight}px`;
    line.style.transform = `translateX(${x - view.left - root.clientLeft + root.scrollLeft}px)`;
  };
  const lift = (): void => {
    const d = drag;
    if (!d) return;
    const ghost = doc.createElement('div');
    ghost.className = 'fs-kb-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    const card = doc.createElement('div');
    card.className = 'fs-kb-card';
    card.textContent = d.columns[d.from]!.label;
    ghost.append(card);
    d.ghost = ghost;
    d.head.dataset.lifted = '';
    root.append(ghost, line);
    core.notice(null);
    scroller = edgeScroll(root, follow);
    follow();
  };
  const startDrag = (from: number, e: PointerEvent): void => {
    const touch = e.pointerType === 'touch';
    drag = { from, head: core.heads()[from]!.el, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, columns: core.columns(), target: e.target, timer: 0, ghost: null, touch, went: !touch, x: e.clientX, y: e.clientY, to: from, asked: from, refused: null };
    if (touch) drag.timer = win.setTimeout(() => (holdPan(root, e.pointerId, () => drag !== null, e.target), lift()), LONG_PRESS_MS);
    else holdPan(root, e.pointerId, () => drag !== null, e.target);
    off = new AbortController();
    const { signal } = off;
    win.addEventListener('pointermove', onMove, { signal });
    win.addEventListener('pointerup', onUp, { signal });
    win.addEventListener('pointercancel', (p) => void (p.pointerId === drag?.pointer && cancelDrag()), { signal });
    win.addEventListener(
      'keydown',
      (k) => {
        if (k.key !== 'Escape') return;
        k.preventDefault();
        k.stopPropagation();
        cancelDrag();
      },
      { capture: true, signal },
    );
  };
  function onMove(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    const far = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    d.x = e.clientX;
    d.y = e.clientY;
    if (far > LONG_PRESS_TOLERANCE_PX) d.went = true;
    if (!d.ghost) {
      // A finger that moves before the long press scrolls.
      if (d.touch) return void (far > LONG_PRESS_TOLERANCE_PX && endDrag());
      if (far < DRAG_THRESHOLD) return;
      lift();
    }
    follow();
    // Only across: the headers stay at the top edge, where a drag over them would scroll the board up.
    const view = root.getBoundingClientRect();
    scroller?.move(e.clientX, view.top + view.height / 2);
  }
  function onUp(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.ghost) return endDrag();
    // The click that ends a drag from the collapse button must not press it.
    if (d.touch) d.target?.addEventListener('touchend', (t) => t.preventDefault(), { once: true });
    suppressClick = true;
    win.setTimeout(() => void (suppressClick = false));
    endDrag();
    if (d.touch && !d.went) rename(d.from);
    else move(d.from, d.to);
  }

  const listening = new AbortController();
  const { signal } = listening;
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary || drag || core.busy() || !editable() || (e.target as Element).closest('.fs-kb-colname')) return;
      const from = indexOf(e.target);
      if (from >= 0) startDrag(from, e);
    },
    { signal },
  );
  root.addEventListener(
    'click',
    (e) => {
      if (!suppressClick) return;
      e.stopPropagation();
      e.preventDefault();
    },
    { capture: true, signal },
  );
  root.addEventListener('contextmenu', (e) => void (drag?.touch && e.preventDefault()), { signal });
  root.addEventListener('dblclick', (e) => void ((e.target as Element).closest('button, input') || rename(indexOf(e.target))), { signal });
  root.addEventListener(
    'keydown',
    (e) => {
      const i = indexOf(e.target);
      if (i < 0 || drag || core.busy() || !editable()) return;
      if (e.key === 'F2') rename(i);
      else if (e.ctrlKey && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) move(i, Math.min(Math.max(i + ((e.key === 'ArrowRight') !== rtl ? 1 : -1), 0), core.columns().length - 1));
      else return;
      e.preventDefault();
    },
    { signal },
  );

  return {
    drawn() {
      const on = editable();
      core.heads().forEach(({ el, toggle }) => {
        el.toggleAttribute('data-movable', on);
        if (on) toggle.setAttribute('aria-describedby', help.id);
        else toggle.removeAttribute('aria-describedby');
      });
      if (naming && !core.heads().some((h) => h.el === naming!.head)) endNaming(false);
      if (drag && drag.columns.map((c) => c.id).join() !== core.columns().map((c) => c.id).join()) cancelDrag();
      else follow();
      settle();
    },
    destroy() {
      endDrag();
      endNaming(false);
      listening.abort();
    },
  };
}
