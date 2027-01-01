// What a form knows about itself beside its errors: the fields that were changed and visited, and the rows of a
// repeated part. The values stay in the page, so this holds only names, and the framework packages draw from it.
import { activeIn } from '@flowact/dom/internal';
import { hubOf } from './field.ts';
import { formValues } from './form.ts';
import { keepsFocus } from './submit.ts';

/** The repeated parts of a form by name, each with the values its rows start with. */
export type FormRows = Readonly<Record<string, readonly object[]>>;

export interface FormRow<Value = object> {
  /** Stays with the row wherever it moves. The key of the element that draws it. */
  readonly key: string;
  /** What its fields start with. What a person typed is in the fields, not here. */
  readonly value: Value;
}

export interface FormOptions<Rows extends FormRows = FormRows> {
  /** The repeated parts by name, with the rows each starts with: `{ lines: [{ title: 'Frames' }] }`. Read once. */
  rows?: Rows;
}

export interface FormStatus<Rows extends FormRows = FormRows> {
  /** Something differs from how the form started. */
  readonly dirty: boolean;
  /** The names whose value differs from the first one. A repeated part is in it once its rows were added, removed or moved. */
  readonly changed: readonly string[];
  /** The names of the fields the focus has left. */
  readonly visited: readonly string[];
  /** The rows of each repeated part in their order. Name their fields by place: `lines.0.title`. */
  readonly rows: { readonly [Name in keyof Rows]: readonly FormRow<Rows[Name][number]>[] };
}

/** What a Form needs of it. */
export interface FormLink {
  /** @internal `moved` runs with the name of a repeated part once its rows are drawn anew. */
  attach(form: HTMLFormElement, moved: (name: string) => void): () => void;
}

export interface FormActions<Rows extends FormRows = FormRows> extends FormLink {
  /** Puts a row at the end, or at a place, and focus into its first field. */
  add<Name extends keyof Rows & string>(name: Name, value: Rows[Name][number], at?: number): void;
  remove(name: keyof Rows & string, at: number): void;
  /** Moves a row to another place. What was typed goes with it. */
  move(name: keyof Rows & string, from: number, to: number): void;
  /** Every field and every row as they started, as a reset button does. */
  reset(): void;
  /** Takes what the form holds now as its start, for after a save. A reset puts back the `defaultValue` of each field, so give the fields what was saved. The rows take it by themselves. */
  keep(): void;
}

export interface FormStore<Rows extends FormRows = FormRows> extends FormActions<Rows> {
  read(): FormStatus<Rows>;
  subscribe(changed: () => void): () => void;
}

/** What `useForm` gives: the state and what changes it. */
export type FormHandle<Rows extends FormRows = FormRows> = FormStatus<Rows> & FormActions<Rows>;

const text = (value: FormDataEntryValue): string => (typeof value === 'string' ? `=${value}` : value.name === '' && value.size === 0 ? '' : `${value.name}/${value.size}/${value.lastModified}`);

/** What the form would send, with its disabled fields: an app disables them while it saves, and they hold their values. */
function dataOf(form: HTMLFormElement): FormData {
  const data = new FormData(form);
  for (const el of form.elements as Iterable<Element> as Iterable<HTMLInputElement | HTMLSelectElement>) {
    if (!el.name || !el.matches('input:disabled,select:disabled,textarea:disabled') || /^(submit|button|reset|image)$/.test(el.type)) continue;
    if ('selectedOptions' in el) for (const one of el.selectedOptions) data.append(el.name, one.value);
    else if (el.type === 'file') for (const file of el.files ?? []) data.append(el.name, file);
    else if (!/^(checkbox|radio)$/.test(el.type) || el.checked) data.append(el.name, el.value);
  }
  return data;
}

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
/** The value of a field, which is text, as the kind of value the row had there. */
function alike(was: unknown, now: unknown): unknown {
  if (Array.isArray(was)) return (now === undefined ? [] : [now].flat()).map((one) => alike(was[0], one));
  if (typeof was === 'number') return now === undefined || now === '' ? null : Number.isNaN(Number(now)) ? now : Number(now);
  if (typeof was === 'boolean') return now !== undefined && now !== 'false';
  return isPlain(was) && isPlain(now) ? merged(was, now, Object.keys(now)) : now;
}
/** A row with what its fields hold. What no field shows stays. */
const merged = (was: Record<string, unknown>, now: Record<string, unknown>, names: readonly string[]): object => ({ ...was, ...Object.fromEntries(names.map((name) => [name, alike(was[name], now[name])])) });

type Lists = Record<string, readonly FormRow[]>;
/** A field of a row by the key of its row, so it is the same field after a move. */
interface Spot {
  readonly list: string;
  readonly key: string;
  readonly rest: string;
}

/** Holds the state of one form, on the page or not yet. */
export function createForm<Rows extends FormRows = FormRows>(options: FormOptions<Rows> = {}): FormStore<Rows> {
  let count = 0;
  const row = (list: string, value: object): FormRow => ({ key: `${list}-${++count}`, value });
  let first: Lists = Object.fromEntries(Object.entries(options.rows ?? {}).map(([list, values]) => [list, values.map((value) => row(list, value))]));
  let status: FormStatus = { dirty: false, changed: [], visited: [], rows: first };
  const listeners = new Set<() => void>();

  let form: HTMLFormElement | undefined;
  let moved: (name: string) => void = () => {};
  let base = new Map<string, string>();
  /** Someone touched the form, so what it holds is no longer how it started. Until then a control may still be settling in. */
  let begun = false;
  const left = new Set<Element>();

  const show = (next: Partial<FormStatus>) => {
    const to = { ...status, ...next };
    if (to.rows === status.rows && to.changed.join('\n') === status.changed.join('\n') && to.visited.join('\n') === status.visited.join('\n')) return;
    status = to;
    for (const listener of [...listeners]) listener();
  };

  const spotOf = (name: string): Spot | undefined => {
    for (const [list, rows] of Object.entries(status.rows)) {
      const [, at, rest] = name.startsWith(`${list}.`) ? (/^(\d+)(?:\.(.*))?$/s.exec(name.slice(list.length + 1)) ?? []) : [];
      const key = at === undefined ? undefined : rows[Number(at)]?.key;
      if (key !== undefined) return { list, key, rest: rest ?? '' };
    }
    return undefined;
  };
  const idOf = (name: string): string => {
    const spot = spotOf(name);
    return spot ? `\0${JSON.stringify([spot.list, spot.key, spot.rest])}` : name;
  };
  /** Everything the form holds, by field. */
  const hold = (): Map<string, string> => {
    const out = new Map<string, string>();
    for (const [name, value] of form ? dataOf(form) : []) out.set(idOf(name), `${out.get(idOf(name)) ?? ''}${text(value)}\n`);
    return out;
  };
  /** The name a field has now. Undefined for one whose row is gone, or was not there at the start: the list says that. */
  const nameOf = (id: string): string | undefined => {
    if (!id.startsWith('\0')) return id;
    const [list, key, rest] = JSON.parse(id.slice(1)) as [string, string, string];
    const at = status.rows[list]?.findIndex((one) => one.key === key) ?? -1;
    return at < 0 || !first[list]?.some((one) => one.key === key) ? undefined : [list, at, ...(rest ? [rest] : [])].join('.');
  };

  const begin = () => {
    if (begun) return;
    base = hold();
    begun = true;
  };
  const look = () => {
    if (!form) return;
    const now = hold();
    const changed = Object.keys(first).filter((list) => status.rows[list]?.map((one) => one.key).join() !== first[list]?.map((one) => one.key).join());
    for (const id of new Set([...now.keys(), ...base.keys()])) {
      const name = base.get(id) === now.get(id) ? undefined : nameOf(id);
      if (name !== undefined) changed.push(name);
    }
    const entries = [...hubOf(form).entries];
    for (const el of left) if (!el.isConnected) left.delete(el);
    const visited = [...left].flatMap((el) => entries.find((entry) => entry.root === el)?.name() ?? ((el as HTMLInputElement).name || []));
    show({ changed, dirty: changed.length > 0, visited: [...new Set(visited)] });
  };
  let waiting: ReturnType<typeof setTimeout> | undefined;
  /** Once a framework has drawn what the event changed. */
  const later = () => {
    // Filled in without a press or a key, by a password manager for one: the start is what it was when the form came up.
    begun = true;
    clearTimeout(waiting);
    waiting = setTimeout(look);
  };

  const focusIn = (prefix: string): boolean => {
    const root = [...hubOf(form!).entries].map((entry) => ({ el: entry.root as Element, name: entry.name() ?? '' }));
    const all = [...root, ...[...form!.elements].map((el) => ({ el, name: (el as HTMLInputElement).name }))].filter(({ name }) => name === prefix || name?.startsWith(`${prefix}.`));
    all.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
    for (const { el } of all) {
      const to = [el, ...el.querySelectorAll('*')].find((one) => (one as HTMLElement).tabIndex >= 0 && one.checkVisibility()) as HTMLElement | undefined;
      if (to) {
        to.focus();
        return true;
      }
    }
    return false;
  };
  /** Shows other rows. `focus` names the row that takes focus, `undefined` keeps it where it is, even when its element moves. */
  const turn = (list: string, rows: readonly FormRow[], focus?: number) => {
    begin();
    const had = form && activeIn(form);
    const inside = had && form!.contains(had) ? (had as HTMLElement) : undefined;
    // Where focus goes when no row is left: what follows the one that had it, such as the button that adds one.
    const order = inside ? [...form!.querySelectorAll<HTMLElement>('*')].filter((el) => el.tabIndex >= 0) : [];
    show({ rows: { ...status.rows, [list]: rows } });
    // Two frames: some frameworks draw in the first.
    const root = form;
    if (root) requestAnimationFrame(() => requestAnimationFrame(() => {
      if (form !== root) return;
      moved(list);
      look();
      if (!inside) return;
      const now = activeIn(root);
      const lost = !now || now === root.ownerDocument.body;
      if (inside.isConnected && focus === undefined) return void (lost && inside.focus());
      if ((!lost && focus === undefined) || focusIn(`${list}.${Math.max(0, focus ?? 0)}`) || !lost) return;
      const at = order.indexOf(inside);
      [...order.slice(at), ...order.slice(0, Math.max(0, at)).reverse()].find((el) => el.isConnected && el.checkVisibility())?.focus();
    }));
  };
  /** What a row would start with now. A box that is off sends nothing. */
  const heldBy = (path: string, value: object): object => {
    if (!form) return value;
    const fields = ([...form.elements] as HTMLInputElement[]).filter((el) => el.name?.startsWith(`${path}.`)).map((el) => [el.name.slice(path.length + 1).split('.')[0]!, el] as const);
    // A number field that started empty says by its markup that it holds a number.
    const numbers = fields.filter(([name, el]) => (value as Record<string, unknown>)[name] == null && (/^(number|range)$/.test(el.type) || el.dataset['slot']?.startsWith('number-input'))).map(([name]) => [name, 0]);
    const now = path.split('.').reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], formValues(form, dataOf(form)));
    return merged({ ...value, ...Object.fromEntries(numbers) }, isPlain(now) ? now : {}, [...new Set(fields.map(([name]) => name))]);
  };
  const rowsOf = (list: string): readonly FormRow[] => status.rows[list] ?? [];

  const store: FormStore = {
    read: () => status,
    subscribe(changed) {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    add(list, value, at = rowsOf(list).length) {
      const place = Math.max(0, Math.min(at, rowsOf(list).length));
      turn(list, rowsOf(list).toSpliced(place, 0, row(list, value)), place);
    },
    remove(list, at) {
      const rows = rowsOf(list);
      if (rows[at]) turn(list, rows.toSpliced(at, 1), Math.min(at, rows.length - 2));
    },
    move(list, from, to) {
      const rows = rowsOf(list);
      const one = rows[from];
      if (one && rows[to] && from !== to) turn(list, rows.toSpliced(from, 1).toSpliced(to, 0, one));
    },
    reset() {
      if (form) form.reset();
      else show({ rows: first });
    },
    keep() {
      base = hold();
      first = Object.fromEntries(Object.entries(status.rows).map(([list, rows]) => [list, rows.map((one, at) => ({ ...one, value: heldBy(`${list}.${at}`, one.value) }))]));
      show({ rows: first });
      begun = true;
      left.clear();
      look();
    },
    attach(el, tell) {
      form = el;
      moved = tell;
      base = hold();
      begun = false;
      const onLeave = (event: FocusEvent) => {
        if (keepsFocus(event)) return;
        const target = event.target as Element;
        const root = [...hubOf(el).entries].find((entry) => entry.root.contains(target))?.root ?? target;
        if (root.contains(event.relatedTarget as Node | null)) return;
        left.add(root);
        later();
      };
      const onReset = (event: Event) => {
        if (event.target !== el) return;
        // The browser empties the controls after the event, and only when nothing stopped the reset.
        setTimeout(() => {
          if (event.defaultPrevented || form !== el) return;
          left.clear();
          show({ rows: first });
          requestAnimationFrame(() => requestAnimationFrame(look));
        });
      };
      const on: [string, (event: never) => void, boolean][] = [['pointerdown', begin, true], ['keydown', begin, true], ['input', later, false], ['change', later, false], ['focusout', onLeave, false], ['reset', onReset, false]];
      for (const [type, run, capture] of on) el.addEventListener(type, run as EventListener, capture);
      return () => {
        clearTimeout(waiting);
        for (const [type, run, capture] of on) el.removeEventListener(type, run as EventListener, capture);
        if (form !== el) return;
        form = undefined;
        // The fields are gone with what was typed, so the next time it opens it starts over.
        queueMicrotask(() => {
          if (form) return;
          left.clear();
          show({ rows: first, dirty: false, changed: [], visited: [] });
        });
      };
    },
  };
  return store as unknown as FormStore<Rows>;
}
