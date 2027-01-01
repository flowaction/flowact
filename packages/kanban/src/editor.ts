/**
 * Card editors. The board owns the dialog, the keys that open and close it, validation, and the write;
 * an editor fills the element it is given and reads its draft, as a card view fills its card element.
 */
import type { FieldOf, Id, Relation, RelationField, Scalar, Store } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import { isFloating, type DurationField, type TimeField } from '@flowact/time';
import { changedValue, createDurationEditor, createPlainRangeEditor, createPlainTimeEditor, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import { access } from './board.ts';
import { icon, type IconMap } from './icons.ts';
import type { KanbanMessages } from './messages.ts';

/** A record field the default card editor shows. */
export interface CardField<R> {
  /** The record key the field reads and writes. */
  readonly key: keyof R & string;
  readonly label: string;
  /** Default `text`, which writes the text. `number` writes a number, or null when empty. `select` writes the chosen option's value. */
  readonly type?: 'text' | 'number' | 'select';
  /** Choices of a `select` field. */
  readonly options?: readonly { readonly value: Scalar; readonly label: string }[];
  /** Checks the value before it is written: a message keeps the editor open and marks the field. */
  readonly validate?: (value: unknown, record: R) => string | null;
  /**
   * Reads and writes a time through a field, in place of `type`, on the `@flowact/time-editor` editor: a date input
   * for a date-only value, a date and time input otherwise, in the board's `zone`. The save writes in the notation the
   * record had, and only when the value changed. `key` names the input and is the key `validate` checks.
   */
  readonly time?: TimeField<R>;
  /** With `time`: the end of a range whose start is `time`, both entered in one group. A date-only end is inclusive. */
  readonly end?: TimeField<R>;
  /**
   * Reads and writes a length through a field, in place of `type`: work units (`1d 4h`) for the 'work' basis, clock
   * hours and minutes for 'elapsed'. Written like `time`.
   */
  readonly duration?: DurationField<R>;
  /** Required for a `duration` field of the 'work' basis: the work day and week its format (`workUnits`) counts with. */
  readonly workDay?: { readonly hoursPerDay: number; readonly daysPerWeek: number };
  /**
   * Edits the card's relations through a field, in place of `type`: the relations listed with a remove button each,
   * and a combobox that adds a relation to a card found by `cardName`. A new relation is `{ source }`; the others are
   * written back as they were, `kind` included. A relation to a missing record is listed as missing and kept unless
   * removed.
   */
  readonly relations?: FieldOf<R, readonly Relation[]> | RelationField<R>;
  /** With `relations`: the name a card is listed and found by. Default: its id. */
  readonly cardName?: (record: R) => string;
}

export interface CardEditorContext<R> {
  readonly record: R;
  /** The board's `fields` option. */
  readonly fields: readonly CardField<R>[];
}

export interface CardEditor<R> {
  /**
   * The draft as a patch of the record, read on save. A throw refuses the draft and shows its message.
   * The board writes only the keys whose value differs from the record at open: Dates compare by time, arrays and
   * plain objects by their entries, anything else by `Object.is`.
   */
  read(): Partial<R>;
  /** Called once when the editor closes: saved, cancelled, discarded because its card was removed, or the board destroyed. */
  destroy?(): void;
}

/**
 * Fills `el`, already in the open dialog, with the editor of one card. The dialog focuses the first
 * focusable control, or the one with `autofocus`. A control named after a field key (`name`) gets
 * that field's validation mark.
 */
export type CardEditorFactory<R> = (el: HTMLElement, ctx: CardEditorContext<R>) => CardEditor<R>;

/** What the default editor's time inputs take from the board: its `zone`, `timeEditorMessages`, and its options of the same names. */
export interface TimeEditing extends Pick<TimeEditorOptions, 'calendar' | 'dateGrid' | 'segmentedInput' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart'> {
  readonly zone: string;
  readonly messages: Partial<TimeEditorMessages>;
}

/** What the default editor's relation fields take from the board. */
export interface RelationEditing<R> {
  readonly store: Store<R>;
  readonly messages: KanbanMessages;
  readonly icons: IconMap | undefined;
}

/**
 * One labeled control per field: a native input or select, a relation list for a `relations` field, or a `@flowact/time-editor` editor for a `time` or
 * `duration` field. Each field writes onto what the fields before it wrote, so fields under one key all keep.
 */
export function fieldEditor<R>(el: HTMLElement, { record, fields }: CardEditorContext<R>, { zone, messages, ...host }: TimeEditing, board: RelationEditing<R>): CardEditor<R> {
  const doc = el.ownerDocument;
  const field = (control: HTMLInputElement | HTMLSelectElement) => inputGroup(el, control, board.icons);
  const labeled = (f: CardField<R>, control: HTMLElement, tag: 'label' | 'div' = 'label'): HTMLElement => {
    const name = doc.createElement('span');
    name.className = 'fs-label';
    name.textContent = f.label;
    const label = doc.createElement(tag);
    label.className = 'fs-kb-field';
    label.append(name, control);
    el.append(label);
    // Not the sections of `segmentedInput`: the input behind them holds the value.
    for (const input of control.querySelectorAll<HTMLInputElement>('input:not([role=spinbutton])')) input.name = f.key;
    return name;
  };
  /** `value`, an editor's read; while it is undefined (partly entered, reversed, not a length) the save stops on the input. */
  const entered = <T>(root: HTMLElement, value: T | undefined): T => {
    if (value !== undefined) return value;
    // The shared editors mark a wrong value when focus leaves it; Enter saves without leaving the input.
    activeIn(root)?.dispatchEvent(new FocusEvent('blur'));
    const bad = root.querySelector<HTMLInputElement>(':invalid');
    bad?.focus();
    throw new Error(bad?.validationMessage);
  };
  const notation = (field: TimeField<R>) => (isFloating(field, record) ? ('date-time' as const) : undefined);
  const writes = fields.map((f): ((next: R) => R) => {
    if (f.relations !== undefined) {
      const field = access(f.relations);
      const list = relationList(el, record, field.read(record) ?? [], f.cardName, board);
      const name = labeled(f, list.element, 'div');
      name.id = `${list.element.id}-label`;
      list.element.setAttribute('aria-labelledby', name.id);
      return (next) => {
        const v = list.read();
        return v === undefined ? next : ({ ...next, ...field.patch(next, v) } as R);
      };
    }
    if (f.time && f.end) {
      const { time: from, end: to } = f;
      const was = { start: from.read(record, zone) ?? null, end: to.read(record, zone) ?? null };
      const floating = { start: notation(from), end: notation(to) };
      const range = createPlainRangeEditor(doc.createElement('div'), { label: f.label, ...was, dateOnly: from.dateOnly, zone, recordZone: { start: from.zone?.(record), end: to.zone?.(record) }, floating, ...host, messages });
      labeled(f, range.element, 'div');
      return (next) => {
        const r = entered(range.element, range.read());
        const start = changedValue(r.start, was.start);
        const end = changedValue(r.end, was.end);
        const moved = start === undefined ? next : from.write(next, start, zone);
        return end === undefined ? moved : to.write(moved, end, zone);
      };
    }
    if (f.time) {
      const field = f.time;
      const was = field.read(record, zone) ?? null;
      const editor = createPlainTimeEditor(doc.createElement('div'), { label: f.label, value: was, dateOnly: field.dateOnly, zone, recordZone: field.zone?.(record), floating: notation(field), ...host, messages });
      labeled(f, editor.element);
      return (next) => {
        const v = changedValue(entered(editor.element, editor.read()), was);
        return v === undefined ? next : field.write(next, v, zone);
      };
    }
    if (f.duration) {
      const field = f.duration;
      const was = field.read(record) ?? null;
      const basis = field.basis === 'work' ? { basis: 'work' as const, ...f.workDay! } : { basis: 'elapsed' as const };
      const editor = createDurationEditor(doc.createElement('div'), { ...basis, label: f.label, value: was, messages });
      labeled(f, editor.element);
      return (next) => {
        const m = changedValue(entered(editor.element, editor.read()), was);
        return m === undefined ? next : field.write(next, m);
      };
    }
    const value = record[f.key] as unknown;
    let control: HTMLInputElement | HTMLSelectElement;
    let read: () => unknown;
    if (f.type === 'select') {
      const select = (control = doc.createElement('select'));
      const options = f.options ?? [];
      // A value outside the options stays selected, so opening and saving never changes it.
      const all = options.some((o) => o.value === value) ? options : [{ value: value as Scalar, label: value == null ? '' : String(value) }, ...options];
      for (const o of all) select.add(new Option(o.label, '', false, o.value === value));
      read = () => all[select.selectedIndex]?.value ?? null;
    } else {
      const input = (control = doc.createElement('input'));
      input.type = f.type ?? 'text';
      if (f.type === 'number') input.step = 'any';
      input.value = value == null ? '' : String(value);
      read = f.type === 'number' ? () => (input.value === '' ? null : input.valueAsNumber) : () => input.value;
    }
    control.name = f.key;
    labeled(f, field(control));
    return (next) => ({ ...next, [f.key]: read() });
  });
  // The whole record: the board writes only the keys whose value differs from it.
  return { read: () => writes.reduce((next, write) => write(next), record) as Partial<R> };
}

/** `control` in a `@flowact/ui-css` input group; a select gets its chevron. */
function inputGroup(host: HTMLElement, control: HTMLInputElement | HTMLSelectElement, icons: IconMap | undefined): HTMLElement {
  const box = host.ownerDocument.createElement('div');
  box.className = 'fs-field';
  box.append(control);
  if (control instanceof HTMLSelectElement) box.appendChild(icon(host, 'chevron-down', icons)).classList.add('fs-select-chev');
  return box;
}

let serial = 0;
/** Matches the combobox lists at most. */
const MATCHES = 50;

/**
 * The relations of `record` with a remove button each, and a combobox (APG list autocomplete) that adds one. `read`
 * gives the new list, or undefined when nothing was added or removed.
 */
function relationList<R>(host: HTMLElement, record: R, was: readonly Relation[], cardName: ((record: R) => string) | undefined, { store, messages, icons }: RelationEditing<R>) {
  const doc = host.ownerDocument;
  const uid = `fs-kb-rel${++serial}`;
  const self = store.ids().find((id) => store.get(id) === record);
  const nameOf = (id: Id): string => {
    const r = store.get(id);
    return r === undefined ? messages.missingCard(id) : (cardName?.(r) ?? String(id));
  };
  let items = was;
  let matches: Id[] = [];
  let active = -1;

  const element = doc.createElement('div');
  element.id = uid;
  element.setAttribute('role', 'group');
  const list = doc.createElement('ul');
  list.className = 'fs-kb-rels';
  const input = doc.createElement('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.placeholder = messages.addRelation;
  input.setAttribute('aria-label', messages.addRelation);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', `${uid}-options`);
  const options = doc.createElement('ul');
  options.id = `${uid}-options`;
  options.className = 'fs-kb-options';
  options.setAttribute('role', 'listbox');
  options.setAttribute('aria-label', messages.addRelation);
  const status = doc.createElement('div');
  status.className = 'fs-kb-sr';
  status.setAttribute('role', 'status');
  element.append(list, inputGroup(host, input, icons), options, status);

  const describe = (r: Relation): string => messages.relation(nameOf(r.source), r.kind);
  const renderList = (): void => {
    list.replaceChildren(
      ...items.map((r, i) => {
        const item = doc.createElement('li');
        const text = describe(r);
        const remove = doc.createElement('button');
        remove.type = 'button';
        remove.className = 'fs-btn';
        Object.assign(remove.dataset, { variant: 'ghost', size: 'xs', icon: '' });
        remove.append(icon(host, 'x', icons));
        remove.setAttribute('aria-label', messages.removeRelation(text));
        remove.addEventListener('click', () => {
          items = items.filter((_, j) => j !== i);
          renderList();
          status.textContent = messages.relationChanged(false, text);
          (list.querySelectorAll('button')[Math.min(i, items.length - 1)] ?? input).focus();
        });
        item.append(text, remove);
        return item;
      }),
    );
    list.hidden = items.length === 0;
  };
  const renderOptions = (): void => {
    const open = matches.length > 0;
    input.setAttribute('aria-expanded', String(open));
    options.hidden = !open;
    options.replaceChildren(
      ...matches.map((id, i) => {
        const option = doc.createElement('li');
        option.id = `${uid}-option${i}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(i === active));
        option.textContent = nameOf(id);
        // Keeps focus in the combobox, so the click adds and typing goes on.
        option.addEventListener('mousedown', (e) => e.preventDefault());
        option.addEventListener('click', () => add(id));
        return option;
      }),
    );
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `${uid}-option${active}`);
      options.children[active]?.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  };
  /** Lists the cards whose name holds the typed text, without the card itself and the cards it already relates to. */
  const find = (): void => {
    const text = input.value.trim().toLowerCase();
    const taken = new Set(items.map((r) => r.source));
    matches = [];
    active = -1;
    // Limit: linear scan of every card per keystroke; index the names if boards outgrow ~100k cards.
    for (const id of store.ids()) {
      if (id === self || taken.has(id) || !nameOf(id).toLowerCase().includes(text)) continue;
      if (matches.push(id) === MATCHES) break;
    }
    renderOptions();
  };
  const close = (): void => {
    matches = [];
    active = -1;
    renderOptions();
  };
  const add = (id: Id): void => {
    items = [...items, { source: id }];
    renderList();
    input.value = '';
    close();
    status.textContent = messages.relationChanged(true, describe({ source: id }));
  };

  input.addEventListener('input', () => (input.value.trim() ? find() : close()));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const open = matches.length > 0;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) find();
      if (!matches.length) return;
      active = e.key === 'ArrowDown' ? (active + 1) % matches.length : (active <= 0 ? matches.length : active) - 1;
      renderOptions();
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault();
      add(matches[active] as Id);
    } else if (e.key === 'Escape' && (open || input.value)) {
      // The dialog closes on an Escape nobody took; here it closes the list, then clears the text.
      e.preventDefault();
      if (open) close();
      else input.value = '';
    }
  });
  renderList();
  renderOptions();
  return { element, read: (): readonly Relation[] | undefined => (items === was ? undefined : items) };
}
