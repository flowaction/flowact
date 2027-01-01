/** Editing a whole row at once (`GridOptions.rowEditing`, `Grid.editRow`): an editor in each cell that takes one, and one write. */
import { sameValue, type Id, type Scalar } from '@flowact/data';
import { icon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import type { Column } from '../columns.ts';
import { partOf, type CellWrite, type Core, type Editor } from '../grid.ts';
import { text } from '../sheet.ts';

const STYLE = `
.fs-grid-editor[data-row]:not(:focus-within){width:100%;overflow:hidden}
.fs-grid-editor[data-row]:not(:focus-within)>:is(.fs-grid-edit-msg,.fs-grid-edit-bar){display:none}
.fs-grid-editor[data-row]>:is(input:not([type=checkbox]),select){width:0;min-width:100%}
.fs-grid-editor[data-row]:not(:focus-within)>:is(input,select,textarea):not([aria-invalid=true]){border-color:var(--fs-field-border,var(--fs-border-strong,#a1a1aa));box-shadow:none}
.fs-grid-editor[data-row]:not(:focus-within)>textarea{min-width:0;height:var(--fs-grid-rh)}
/* Under the cell and no wider than it, so it leaves the editor beside it free. */
.fs-grid-editor[data-row]>.fs-grid-edit-msg{box-sizing:border-box;width:0;min-width:100%}
.fs-grid-cell[data-editing]:focus-within{z-index:3}
.fs-grid-edit-bar{position:absolute;top:100%;inset-inline-start:0;display:flex;gap:4px;padding-top:4px;pointer-events:none}
.fs-grid-edit-bar>.fs-btn{pointer-events:auto;--_h:max(var(--fs-control-xs),24px);flex:none;background:var(--fs-pop-bg,var(--fs-grid-bg,var(--fs-bg,#fff)));box-shadow:var(--fs-elev-popover,none)}
`;

/** One cell of the row: its editor, what the editor held when it opened, and the cell's value as last seen. */
interface Item {
  readonly col: string;
  own: Editor;
  start: Scalar | Error;
  seen: Scalar;
  error?: string;
}

/** What the grid asks of a row's open editors. */
export interface ManyEditors {
  /** Puts the editor of column `col` in `box`, when record `row` is the one edited and the column has one. */
  place(box: HTMLElement, row: Id, col: string): boolean;
  /** The display columns whose cells hold an editor: they stay in the page while the edit is open. */
  cols(): number[];
  has(t: Node): boolean;
  /** In the row itself, where a press that misses an editor ends nothing. */
  holds(t: Node): boolean;
  /** Puts the focus in the first refused editor, else in the one that had it. */
  focus(): void;
  key(e: KeyboardEvent): void;
  /** What is wrong with the row once the user changed a value in it, with the name of each cell, or null. Each value is checked against the record as the others leave it. */
  check(): string | null | PromiseLike<string | null>;
  /** The changed cells of the last check. */
  cells(): readonly unknown[];
  /** `note` is what the whole row says: that it is checked, or why the store refused it. */
  paint(kind: string, note: string): void;
  /** A cell of the row is gone: its column, or the place it was shown in. */
  lost(): boolean;
  /** Takes the editors out of the page, kept for a row that comes back. */
  detach(): void;
  /** A write from elsewhere: a cell the user has not changed shows it, and one the user has keeps the draft and says so. */
  look(): void;
  end(saved: boolean): void;
}

const same = (a: Scalar | Error, b: Scalar | Error): boolean => (a instanceof Error || b instanceof Error ? a instanceof Error && b instanceof Error && a.message === b.message : sameValue(a, b));

export function rowEditing<R>(core: Core<R>) {
  const { container, doc, msgs, options, source, opens, defOf, makeEditor, readDraft, checkValue, noteEditor, focusEditor, focused, begin, editInput, commitEdit, cancelEdit, setFocus, announce, nameOf, isPinned, bring, openDetail, redrawDetails, message } = core;
  adoptStyle(container, STYLE);

  /** Starts the edit of a shown record's row with the focus in `col`, or in the first cell that takes an editor. */
  const start = (id: Id, col?: string, typed: string | null = null): boolean => {
    const at = core.derived.indexOf(id);
    const cols = [...core.lay.cols, ...(isPinned(at) ? [] : core.lay.folded)].filter((c) => opens(c, id));
    if (at < 0 || !cols.length) return false;
    const record = (): R => source.get(id) as R;
    const items: Item[] = [];
    let active: Item;
    const open = (def: Column<R>, key: string | null): Item => {
      const r = record();
      const seen = def.value(r);
      let own: Editor | undefined;
      const mine = (): Item | undefined => items.find((i) => i.own === own);
      // An editor may report a change while it is built; no item has it yet.
      own = makeEditor(def, r, seen, key, () => {
        const i = mine();
        if (!i) return;
        delete i.error;
        editInput();
      });
      const { wrap, control } = own;
      wrap.dataset.row = '';
      wrap.addEventListener('focusin', () => {
        active = mine() ?? active;
        if (bar.parentElement !== wrap) wrap.append(bar);
      });
      // A key already is the draft, so the value it replaced is what the cell started with.
      return { col: def.id, own, seen, start: key === null ? readDraft(control, def, r) : seen };
    };
    const button = (label: string, name: 'check' | 'x', run: () => void): HTMLButtonElement => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'fs-btn';
      Object.assign(b.dataset, { variant: 'outline', size: 'xs', icon: '' });
      // Enter and Escape do the same from every editor, so Tab passes these by.
      b.tabIndex = -1;
      b.setAttribute('aria-label', label);
      b.append(icon(container, name, options.icons));
      b.addEventListener('click', run);
      return b;
    };
    const bar = doc.createElement('div');
    bar.className = 'fs-grid-edit-bar';
    bar.append(button(msgs.saveRow, 'check', () => commitEdit(null)), button(msgs.cancelRow, 'x', cancelEdit));
    // The focus stays in the editor, so a refused value leaves the user in it.
    bar.addEventListener('mousedown', (e) => e.preventDefault());

    for (const c of cols) items.push(open(c, c.id === col ? typed : null));
    active = items.find((i) => i.col === col) ?? (items[0] as Item);
    let sent: readonly CellWrite<R>[] = [];
    /** Whether the cell still takes its edit: the record may have changed, and another cell may cover it now. */
    const takes = (i: Item): boolean => opens(defOf(i.col), id);
    const draft = (i: Item): Scalar | Error => readDraft(i.own.control, defOf(i.col) as Column<R>, record());
    const headed = (i: Item): string => defOf(i.col)?.header ?? i.col;

    const go = (i: Item, select = false): void => {
      active = i;
      const d = core.lay.index.get(i.col);
      if (d !== undefined) setFocus({ row: core.derived.indexOf(id), col: d }, true, false);
      else i.own.wrap.scrollIntoView({ block: 'nearest' });
      focusEditor(i.own.control);
      const el = i.own.control.el;
      if (select && el instanceof doc.defaultView!.HTMLInputElement) el.select();
    };

    const many: ManyEditors = {
      place(box, row, c) {
        const i = row === id ? items.find((x) => x.col === c) : undefined;
        if (!i) return false;
        const { wrap } = i.own;
        if (wrap.parentElement !== box) {
          wrap.parentElement?.removeAttribute('data-editing');
          box.dataset.editing = '';
          box.append(wrap);
        }
        return true;
      },
      cols: () => items.flatMap((i) => core.lay.index.get(i.col) ?? []),
      has: (t) => items.some((i) => i.own.wrap.contains(t)),
      holds: (t) => active.own.wrap.closest('[role=row]')?.contains(t) === true,
      focus: () => go(items.find((i) => i.error !== undefined) ?? active),
      key(e) {
        if (e.key === 'Enter' && (e.target as Element).closest('.fs-grid-edit-bar')) return;
        if (e.key !== 'Enter' && e.key !== 'Tab') return;
        e.preventDefault();
        if (e.key === 'Enter') return commitEdit(null);
        go(items.at((items.indexOf(active) + (e.shiftKey ? -1 : 1)) % items.length) as Item, true);
      },
      check() {
        const all = items.map((i) => {
          delete i.error;
          const value = draft(i);
          return { i, def: defOf(i.col) as Column<R>, value: value instanceof Error ? null : value, why: value instanceof Error ? value.message : null, changed: !same(value, i.start) };
        });
        const changed = all.filter((c) => c.changed);
        sent = changed.map(({ def, value }) => ({ id, def, value }));
        if (!changed.length) return null;
        const waiting: PromiseLike<void>[] = [];
        // The cells left alone too: an end that was fine may now come before its start.
        for (const { i, def, value, why } of all) {
          const put = (m: string | null | undefined): void => void (m != null && (i.error = m));
          let answer: string | null | PromiseLike<string | null>;
          try {
            answer = why ?? checkValue(def, value, changed.reduce((r, o) => (o.i === i || o.why !== null || !o.def.set ? r : o.def.set(r, o.value)), record()));
          } catch (err) {
            answer = message(err);
          }
          if (answer === null || typeof answer === 'string') put(answer);
          else waiting.push(answer.then(put, (err: unknown) => put(message(err))));
        }
        const wrong = (): string | null => {
          const bad = items.flatMap((i) => (i.error === undefined ? [] : [{ header: headed(i), message: i.error }]));
          return bad.length ? msgs.rowInvalid(bad) : null;
        };
        return waiting.length ? Promise.all(waiting).then(wrong) : wrong();
      },
      // Without those that stopped taking an edit while a check ran, which are not saved.
      cells: () => (sent = sent.filter((c) => opens(c.def, id))),
      paint(kind, note) {
        const some = items.some((i) => i.error !== undefined);
        for (const i of items) {
          const whole = i === active && !(kind === 'error' && some);
          noteEditor(i.own, headed(i), i.error !== undefined ? 'error' : whole ? kind : 'editing', i.error ?? (whole ? note : ''));
        }
      },
      lost: () => items.some((i) => !defOf(i.col) || !(core.lay.index.has(i.col) || i.own.wrap.isConnected)),
      detach() {
        for (const { own } of items) {
          own.wrap.parentElement?.removeAttribute('data-editing');
          own.wrap.remove();
        }
      },
      look() {
        const now = record();
        const kept: string[] = [];
        const gone = items.filter((i) => !takes(i));
        if (gone.length === items.length) {
          cancelEdit();
          return announce(msgs.editDiscarded(headed(active)));
        }
        for (const i of gone) {
          if (!same(draft(i), i.start)) kept.push(msgs.editDiscarded(headed(i)));
          items.splice(items.indexOf(i), 1);
          if (i === active) {
            active = items[0] as Item;
            // Before the other editor goes: focus that leaves the row would save it.
            if (i.own.wrap.contains(focused())) focusEditor(active.own.control);
          }
          i.own.control.destroy?.();
          i.own.wrap.parentElement?.removeAttribute('data-editing');
          i.own.wrap.remove();
        }
        if (gone.length) redrawDetails();
        for (const i of items) {
          const def = defOf(i.col) as Column<R>;
          const value = def.value(now);
          if (Object.is(value, i.seen)) continue;
          if (!same(draft(i), i.start)) {
            i.seen = value;
            kept.push(msgs.changedElsewhere(def.header, (def.screen ?? text)(value)));
            continue;
          }
          const had = i.own.wrap.contains(focused());
          const was = i.own;
          // What was wrong with the value that is gone says nothing of this one.
          delete i.error;
          Object.assign(i, open(def, null));
          was.control.destroy?.();
          was.wrap.replaceWith(i.own.wrap);
          if (had) focusEditor(i.own.control);
        }
        if (kept.length) announce(kept.join('. '));
      },
      end(saved) {
        redrawDetails();
        announce(saved ? msgs.rowSaved(sent.length) : msgs.rowCancelled);
      },
    };

    // In view before its detail opens, so that the detail is drawn.
    setFocus({ row: at, col: core.lay.index.get(active.col) ?? core.focus.col }, true);
    if (cols.some((c) => !core.lay.index.has(c.id))) openDetail(id);
    begin(
      {
        get wrap() {
          return active.own.wrap;
        },
        get msg() {
          return active.own.msg;
        },
        control: {
          get el() {
            return active.own.control.el;
          },
          read: () => null,
          ownsKey: (e) => active.own.control.ownsKey?.(e) === true,
          ownsFocus: (el) => items.some(({ own }) => partOf(own.wrap, el, (x) => own.control.ownsFocus?.(x) === true)),
          destroy() {
            for (const { own } of items) own.control.destroy?.();
            many.detach();
          },
        },
        seen: null,
        spot: undefined,
        many,
      },
      { row: id, col: active.col },
    );
    redrawDetails();
    go(active);
    announce(msgs.rowEditing(nameOf(record()), items.length));
    return true;
  };

  return {
    start,
    /** `Grid.editRow`: turns to the record's page, and ends the edit that is open first. */
    edit(id: Id, col?: string): boolean {
      if (core.session?.many && core.editingId() === id) return true;
      if (core.session) commitEdit(null);
      if (core.session) return false;
      if (core.whole.indexOf(id) < 0) return false;
      bring(core.whole.indexOf(id));
      return start(id, col);
    },
  };
}
