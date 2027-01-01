/** Notes on cells (`GridOptions.notes`): the mark of a cell that has one, and the popup that shows, writes and deletes it. */
import type { Id } from '@flowact/data';
import { isoDateTime } from '@flowact/time';
import { adoptStyle } from '../adopt-style.ts';
import { localText, timeOf, type Column } from '../columns.ts';
import { TOOLS, type Core } from '../grid.ts';

export interface CellNote {
  readonly text: string;
  readonly author?: string;
  /** When it was written, as ISO 8601 text. Shown in the grid's zone and locale. */
  readonly at?: string;
}

export interface GridNotesOptions<R> {
  /** The note of the record's cell in a column. Called for every cell drawn. */
  readonly read: (record: R, column: string) => CellNote | undefined;
  /**
   * The record with another note in that cell, or with none for undefined. The grid gives the text alone: put the
   * author and the time on it here. Without it notes are read and not changed.
   */
  readonly write?: (record: R, column: string, note: CellNote | undefined) => R;
  /** Draws the text of an open note into `el`, such as one with links. Default: the text as it is. */
  readonly render?: (el: HTMLElement, note: CellNote) => void;
}

declare const notesBrand: unique symbol;
/** The `notes` option's type, a function whose shape is internal: `gridNotes` makes one. */
export type GridNotes<R> = ((internal: never) => unknown) & { readonly [notesBrand]: (record: R) => R };

/** How long the pointer rests before a note opens or shuts, in ms. */
const WAIT = 400;
const INK = 'var(--fs-grid-note,var(--fs-primary,#2563eb))';
// A corner drawn by a clip, not by borders: forced colors paint transparent borders. Printed though browsers print no backgrounds.
const STYLE = `
.fs-grid-note{position:absolute;top:0;inset-inline-end:0;width:12px;height:12px;cursor:pointer}
.fs-grid-note::before{content:'';position:absolute;top:0;inset-inline-end:0;width:8px;height:8px;background:${INK};clip-path:polygon(0 0,100% 0,100% 100%);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.fs-grid[dir=rtl] .fs-grid-note::before{clip-path:polygon(0 0,100% 0,0 100%)}
.fs-grid-cell[data-merge-under]>.fs-grid-note.fs-grid-note.fs-grid-note{opacity:1}
.fs-grid-note-box{display:grid;gap:8px;padding:8px;line-height:1.4}
.fs-grid-note-by{display:flex;flex-wrap:wrap;gap:0 8px;color:var(--fs-grid-muted,var(--fs-muted-fg,#6b6b73));font-size:calc(12px * var(--fs-text-scale,1))}
.fs-grid-note-by>b{color:var(--fs-fg,#1f2328);font-weight:600}
.fs-grid-note-text{white-space:pre-wrap;overflow-wrap:anywhere}
.fs-grid-note-box>textarea{box-sizing:border-box;width:280px;max-width:100%;min-height:80px;padding:6px 8px;border:var(--fs-field-border-width,1px) solid var(--fs-field-border,var(--fs-border,#d9d9d9));border-radius:var(--fs-radius-field,4px);background:var(--fs-field-bg,var(--fs-input,Field));color:var(--fs-fg,FieldText);font:inherit;resize:vertical}
.fs-grid-note-box>textarea:focus{outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb));outline-offset:-1px}
.fs-grid-note-box>.fs-grid-edit-msg{margin:0}
.fs-grid-note-do{display:flex;flex-wrap:wrap;gap:8px}
@media (pointer:coarse){.fs-grid-note{width:24px;height:24px}}
@media (forced-colors:active){.fs-grid-note::before{forced-color-adjust:none;background:CanvasText}
.fs-grid-row[aria-selected=true] .fs-grid-note::before{background:HighlightText}}
`;

interface Spot {
  readonly id: Id;
  readonly col: string;
}

function notesPart<R>(core: Core<R>, { read, write, render }: GridNotesOptions<R>) {
  const { container, doc, grid, msgs, options, pop, rtl, source } = core;
  adoptStyle(container, STYLE);
  // A press on the popup's own text keeps the focus in it, in every browser.
  pop.el.tabIndex = -1;
  const times = localText(options, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const marks = new WeakMap<Element, Spot & { readonly el: HTMLElement }>();
  /** What the popup holds now: a note under the pointer, one read with the focus in it, one being written, or nothing of this part. */
  let mode: 'hover' | 'read' | 'write' | null = null;
  /** The cell the pointer rests on, and the one whose note is open. */
  let hot: Element | null = null;
  let shown: Element | null = null;
  let timer = 0;

  const of = (record: R, col: string): CellNote | undefined => {
    const note = read(record, col);
    return note?.text ? note : undefined;
  };
  const takes = (id: Id, def: Column<R>): boolean => {
    const record = source.get(id);
    return write !== undefined && source.transact !== undefined && record !== undefined && core.writable(id) && (!def.editable || def.editable(record));
  };
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const button = (label: string, run: () => void, variant: 'primary' | 'ghost' = 'ghost'): HTMLElement => {
    const b = el('button', 'fs-btn', label);
    b.type = 'button';
    b.dataset.variant = variant;
    b.dataset.size = 'sm';
    b.addEventListener('click', run);
    return b;
  };

  const put = (at: Spot, def: Column<R>, text: string): void => {
    if (!takes(at.id, def)) return core.announce(msgs.editRefused(def.header));
    try {
      source.transact?.((draft) => draft.update(at.id, (r) => write!(r, at.col, text.trim() ? { text } : undefined)));
    } catch (err) {
      const why = core.failed(err);
      core.announce(why);
      // The popup is still closing. It opens again with what the user wrote, which is nowhere else.
      requestAnimationFrame(() => void (core.destroyed || openAt(at.id, at.col, text, why)));
    }
  };

  /** Opens the popup under `cell`. Only a hover leaves the focus where it is. */
  const show = (cell: HTMLElement, at: Spot, as: 'hover' | 'read' | 'write', draft?: string, why?: string): void => {
    const def = core.defOf(at.col);
    const record = source.get(at.id);
    if (!def || record === undefined) return;
    const note = of(record, at.col);
    const can = takes(at.id, def);
    const label = msgs.noteOn(def.header);
    const box = el('div', 'fs-grid-note-box');
    const acts = el('div', 'fs-grid-note-do');
    const area = el('textarea', '');
    /** What the closing popup writes, undefined to leave the note as it is. */
    let kept: string | undefined;
    const close = (text?: string): void => {
      kept = text;
      mode = as === 'write' ? 'read' : mode;
      pop.close();
    };
    if (as === 'write') {
      area.value = draft ?? note?.text ?? '';
      area.dir = 'auto';
      area.setAttribute('aria-label', label);
      area.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) close(area.value);
      });
      box.append(area);
      if (why) box.append(el('div', 'fs-grid-edit-msg', why));
      acts.append(button(msgs.saveNote, () => close(area.value), 'primary'), button(msgs.cancelNote, () => close()));
    } else {
      const by = el('div', 'fs-grid-note-by');
      const time = note?.at ? (isoDateTime.parse(note.at, core.zone) ?? timeOf(note.at)) : null;
      if (note?.author) by.append(el('b', '', note.author));
      if (note?.at) by.append(el('span', '', time ? times.time(time) : note.at));
      const text = el('div', 'fs-grid-note-text');
      text.dir = 'auto';
      if (note && render) render(text, note);
      else text.textContent = note?.text ?? '';
      if (by.firstChild) box.append(by);
      box.append(text);
      if (can) acts.append(button(msgs.editNote, () => openAt(at.id, at.col)));
    }
    if (can && note) acts.append(button(msgs.deleteNote, () => close('')));
    // The popup focuses the first field or button it is given: the text field, or nothing while the note is read.
    pop.open(cell, 'dialog', label, [box], () => {
      const was = mode;
      const text = was === 'write' ? area.value : kept;
      mode = shown = null;
      if (text !== undefined && (text.trim() || note) && text !== note?.text) put(at, def, text);
      if (was !== 'hover' || pop.el.contains(core.focused())) core.backToCell();
    });
    mode = as;
    shown = cell;
    if (acts.firstChild) box.append(acts);
    const [a, b, page] = [cell.getBoundingClientRect(), pop.el.getBoundingClientRect(), doc.documentElement];
    if (b.bottom > page.clientHeight) pop.el.style.top = `${Math.max(0, a.top - b.height)}px`;
    const out = rtl ? -b.left : b.right - page.clientWidth;
    const side = rtl ? 'right' : 'left';
    if (out > 0) pop.el.style[side] = `${Math.max(0, parseFloat(pop.el.style[side]) - out)}px`;
    if (as === 'write') return;
    if (as === 'read') pop.el.focus({ preventScroll: true });
    core.announce(note?.text ?? '');
  };

  /** Goes to the cell and opens its note: for writing where it may be changed, else for reading. False when there is nothing to open. */
  const openAt = (id: Id, col: string, draft?: string, why?: string, reading = false): boolean => {
    const def = core.defOf(col);
    const record = source.get(id);
    const at = core.whole.indexOf(id);
    if (!def || TOOLS.has(col) || record === undefined || at < 0 || !core.lay.index.has(col) || core.spans?.covered(id, col)) return false;
    const can = takes(id, def) && !reading;
    if (!can && !of(record, col)) return false;
    if (core.session) core.commitEdit(null);
    if (core.session) return false;
    clearTimeout(timer);
    pop.close();
    core.setFocus({ row: core.bring(at), col: core.lay.index.get(col)! }, true);
    const cell = core.mounted.get(core.focus.row)?.cells.get(core.focus.col);
    if (!cell) return false;
    show(cell, { id, col }, can ? 'write' : 'read', draft, why);
    return true;
  };

  /** The pointer came to rest on `cell`, one with a note, or on none. */
  const aim = (cell: Element | null): void => {
    if (cell === hot) return;
    hot = cell;
    clearTimeout(timer);
    if (mode === 'hover' ? cell === shown : mode || !cell) return;
    timer = window.setTimeout(() => {
      if (mode === 'hover') pop.close();
      const at = cell && marks.get(cell);
      // A menu that is open, the app's too, would close for the note.
      if (at && cell.isConnected && !mode && !core.session && !doc.querySelector(':popover-open:not([popover=manual])')) show(cell as HTMLElement, at, 'hover');
    }, WAIT);
  };
  const cellOf = (t: EventTarget | null): Element | null => {
    const cell = (t as Element).closest('.fs-grid-cell');
    return cell && marks.has(cell) ? cell : null;
  };

  const off = new AbortController();
  const { signal } = off;
  grid.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && aim(e.buttons ? null : cellOf(e.target)), { signal });
  grid.addEventListener('pointerleave', () => aim(null), { signal });
  // A note that waits would open in the middle of a drag.
  grid.addEventListener('pointerdown', () => clearTimeout(timer), { signal, capture: true });
  pop.el.addEventListener('pointerenter', () => mode === 'hover' && aim(shown), { signal });
  pop.el.addEventListener('pointerleave', () => aim(null), { signal });
  // A scroll gives the cell under the pointer to another record.
  doc.addEventListener(
    'scroll',
    (e) => {
      if (pop.el.contains(e.target as Node)) return;
      hot = null;
      clearTimeout(timer);
      if (mode === 'hover') pop.close();
    },
    { signal, capture: true, passive: true },
  );
  // Before the grid's own handlers: a second tap on a cell, and a double click, would open its editor.
  for (const type of ['click', 'dblclick'])
    grid.addEventListener(
      type,
      (e) => {
        const at = (e.target as Element).closest('.fs-grid-note') && marks.get(cellOf(e.target)!);
        if (!at) return;
        e.stopPropagation();
        if (type === 'click') openAt(at.id, at.col, undefined, undefined, true);
      },
      { signal, capture: true },
    );
  // Escape gives up the text before the browser closes the popup, which writes it on any other way out.
  pop.el.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !mode || e.isComposing) return;
      e.preventDefault();
      mode = 'read';
      pop.close();
    },
    { signal },
  );
  pop.el.addEventListener(
    'focusout',
    () =>
      mode &&
      mode !== 'hover' &&
      // Where the focus goes is known once it is there.
      requestAnimationFrame(() => void (mode && mode !== 'hover' && !pop.el.contains(core.focused()) && pop.close())),
    { signal },
  );

  return {
    of,
    /** The mark of a body cell, written on every draw after the cell's content. */
    draw(c: HTMLElement, id: Id, col: string, record: R): void {
      let own = marks.get(c);
      if (!of(record, col)) {
        own?.el.remove();
        marks.delete(c);
        return;
      }
      if (own?.id !== id) {
        const mark = own?.el ?? el('span', 'fs-grid-note');
        mark.role = 'button';
        mark.setAttribute('aria-label', msgs.openNote);
        marks.set(c, (own = { id, col, el: mark }));
      }
      if (own.el.parentElement !== c) c.append(own.el);
    },
    /** Shift+F2 on a record's cell. */
    key(e: KeyboardEvent): boolean {
      const row = core.derived.rows[core.focus.row];
      if (e.key !== 'F2' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || row?.kind !== 'record' || !core.isData(core.focus.col)) return false;
      e.preventDefault();
      openAt(row.id, core.lay.cols[core.focus.col]!.id);
      return true;
    },
    open: (id: Id, col: string): boolean => openAt(id, col),
    destroy(): void {
      off.abort();
      clearTimeout(timer);
    },
  };
}
export type NotesPart<R> = ReturnType<typeof notesPart<R>>;

/**
 * The `notes` option: notes the user reads, writes and deletes on single cells, kept in the record by `read` and
 * `write`. Only a bundle that imports it holds the code.
 */
export const gridNotes = <R>(options: GridNotesOptions<R>): GridNotes<R> => ((core: Core<R>) => notesPart(core, options)) as unknown as GridNotes<R>;
