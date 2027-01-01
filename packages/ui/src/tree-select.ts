// TreeSelect: a field that opens a tree to choose from. The tree and the popover are the kit's own; here are the words,
// the text of the closed field, and what the field does for the browser and the form.
import { INPUT_GROUP_CSS, type FieldSize } from './input.ts';
import { adoptWith } from './style.ts';
import { createStore, fillStore, onReset, STORE_CSS } from './submit.ts';
import type { TreeViewItem, TreeViewMessages, TreeViewProps } from './tree-view.ts';
import type { Attrs } from './types.ts';

export interface TreeSelectMessages extends TreeViewMessages {
  placeholder: string;
  /** Names the tree that opens. */
  options: string;
  clear: string;
  /** Names the search box. */
  search: string;
  /** Read out, not shown: how many items a search leaves. */
  results: (count: number) => string;
  /** Shown and read out when a search leaves none. */
  empty: string;
}
export const TREE_SELECT_MESSAGES: Omit<TreeSelectMessages, keyof TreeViewMessages> = {
  placeholder: 'Select',
  options: 'Options',
  clear: 'Clear',
  search: 'Search',
  results: (count) => `${count} ${count === 1 ? 'result' : 'results'}`,
  empty: 'No results',
};

export interface TreeSelectProps<Icon = string> extends Pick<TreeViewProps<Icon>, 'items' | 'checkStrategy' | 'defaultExpanded' | 'loadChildren' | 'lines'> {
  /** The chosen values, one at most unless `multiple`. */
  value?: readonly string[];
  /** The values it starts with. A form reset comes back to them. */
  defaultValue?: readonly string[];
  /** Gives every item a checkbox. `checkStrategy` says what the value lists. */
  multiple?: boolean;
  /**
   * Puts a search box over the tree. Typing leaves the items whose label holds the text, with the branches above them
   * open. An item it does not show keeps its state, and the checkbox of a branch then stands for the items shown.
   * Children that `loadChildren` has not brought yet are not searched.
   */
  searchable?: boolean;
  /** Without `multiple`, a branch only opens and cannot be chosen. */
  leavesOnly?: boolean;
  /** Names a value that is not among `items`, such as one whose branch is not loaded yet. Without it the value itself shows. */
  labelFor?: (value: string) => string | undefined;
  /** A button that empties it. */
  clearable?: boolean;
  placeholder?: string;
  size?: FieldSize;
  /** Each value is sent under it. */
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Outside a Field, marks the control as wrong. */
  invalid?: boolean;
  messages?: Partial<TreeSelectMessages>;
}

/** The item of a value, with the values of the branches above it. */
export function treeItemOf<Icon>(items: readonly TreeViewItem<Icon>[], value: string, above: readonly string[] = []): { item: TreeViewItem<Icon>; above: readonly string[] } | undefined {
  for (const item of items) {
    const found = item.value === value ? { item, above } : item.children && treeItemOf(item.children, value, [...above, item.value]);
    if (found) return found;
  }
  return undefined;
}
/** The text of the closed field. */
export const treeSelectText = (props: { items: readonly TreeViewItem<unknown>[]; labelFor?: TreeSelectProps['labelFor'] | undefined }, values: readonly string[]): string =>
  values.map((value) => treeItemOf(props.items, value)?.item.label ?? props.labelFor?.(value) ?? value).join(', ');
/** The branches open at first: the ones asked for, and those above what is chosen. */
export const treeSelectExpanded = (items: readonly TreeViewItem<unknown>[], values: readonly string[], more: readonly string[] | undefined): string[] => [
  ...new Set([...(more ?? []), ...values.flatMap((value) => treeItemOf(items, value)?.above ?? [])]),
];
/** Whether a press on this item of a tree for one value chooses it. */
export const treeSelectTakes = (props: { items: readonly TreeViewItem<unknown>[]; leavesOnly?: boolean | undefined }, value: string): boolean => {
  const item = treeItemOf(props.items, value)?.item;
  return item !== undefined && !item.disabled && !(props.leavesOnly === true && item.children !== undefined);
};

/** Small letters without accents, so `orleans` finds Orléans. */
const fold = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export interface TreeSearch<Icon> {
  readonly items: readonly TreeViewItem<Icon>[];
  /** The branches with a found item below them. */
  readonly expanded: string[];
  readonly count: number;
}
/** What a search leaves of a tree: the found items, all that is below a found branch, and the branches above. */
export function treeSearch<Icon>(items: readonly TreeViewItem<Icon>[], query: string): TreeSearch<Icon> {
  const text = fold(query.trim());
  const expanded: string[] = [];
  let count = 0;
  const walk = (all: readonly TreeViewItem<Icon>[]): TreeViewItem<Icon>[] =>
    all.flatMap((item) => {
      const own = fold(item.label).includes(text);
      if (own) count++;
      const below = walk(item.children ?? []);
      if (below.length > 0) expanded.push(item.value);
      return own ? [item] : below.length > 0 ? [{ ...item, children: below }] : [];
    });
  return { items: walk(items), expanded, count };
}
/** The words of the status line under the search box. */
export const treeSearchStatus = (query: string, count: number, messages: Partial<TreeSelectMessages> | undefined): string => {
  const words = { ...TREE_SELECT_MESSAGES, ...messages };
  return query.trim() === '' ? '' : count === 0 ? words.empty : words.results(count);
};

const leavesOf = (items: readonly TreeViewItem<unknown>[]): string[] => items.flatMap((item) => (item.children?.length ? leavesOf(item.children) : [item.value]));
/**
 * The checked values after a press in a searched tree: `next` lists the checked leaves of `shown`, and the leaves the
 * search hides keep their state. A value that is not among `items` stays.
 */
export function treeSelectMerge(items: readonly TreeViewItem<unknown>[], shown: readonly TreeViewItem<unknown>[], values: readonly string[], next: readonly string[], strategy: TreeSelectProps['checkStrategy']): string[] {
  const found = values.map((value) => treeItemOf(items, value)?.item);
  const leaves = new Set(leavesOf(found.filter((item) => item !== undefined)));
  for (const value of leavesOf(shown)) leaves.delete(value);
  for (const value of next) leaves.add(value);
  const out = values.filter((_, i) => found[i] === undefined);
  const walk = (item: TreeViewItem<unknown>): boolean => {
    if (!item.children?.length) {
      if (leaves.has(item.value)) out.push(item.value);
      return leaves.has(item.value);
    }
    const at = out.push(item.value);
    const whole = item.children.map(walk).every(Boolean);
    if (whole && strategy === 'trunk') out.length = at;
    if (!whole || (strategy ?? 'leaf') === 'leaf') out.splice(at - 1, 1);
    return whole;
  };
  items.forEach(walk);
  return out;
}

/**
 * The keys between the search box and the tree, on the element that holds both. Down or Enter goes from the box to the
 * first item found, and Up goes from the first item back. Escape empties a box with text before it closes the popover.
 */
export function mountTreeSearch(root: Element | null): void {
  if (!root) return;
  // The property and not a listener: a framework may call this again for the same element.
  (root as HTMLElement).onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    const input = root.querySelector('input') as HTMLInputElement;
    const items = [...root.querySelectorAll<HTMLElement>('[role=treeitem]')];
    if (e.target === input && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      // Enter would send a form around it.
      e.preventDefault();
      const text = fold(input.value.trim());
      const found = text === '' ? undefined : items.find((item) => fold(item.querySelector('.fs-tree-text')?.textContent ?? '').includes(text));
      (found ?? items.find((item) => item.tabIndex === 0) ?? items[0])?.focus();
    } else if (e.target === input && e.key === 'Escape' && input.value !== '') {
      e.preventDefault();
      e.stopPropagation();
      // The element's own setter: React hides a write through the property from itself.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.key === 'ArrowUp' && e.target === items[0]) {
      e.preventDefault();
      input.focus();
    }
  };
}

export const TREE_SELECT_CLASS = { root: 'fs-tree-select', field: 'fs-field fs-input-group fs-tree-select-field', input: 'fs-input', popup: 'fs-tree-select-pop', search: 'fs-tree-select-search', box: 'fs-tree-select-box', group: 'fs-field fs-input-group', status: 'fs-tree-select-status' } as const;
export const TREE_SELECT_CSS =
  INPUT_GROUP_CSS +
  STORE_CSS +
  '.fs-tree-select{position:relative;display:block;min-width:0;width:100%}.fs-tree-select-field{position:relative;cursor:pointer}.fs-tree-select-field > .fs-input{cursor:inherit;text-overflow:ellipsis}.fs-tree-select-field:not([data-readonly]):has(> [readonly]){background:var(--fs-field-bg);--_shadow:var(--fs-field-shadow)}.fs-tree-select-field:is([data-readonly],:has(> :disabled)){cursor:default}' +
  '.fs-popover.fs-tree-select-pop > .fs-popover-body{max-height:min(320px,calc(var(--_room) - 2 * var(--fs-pop-border-width)));padding:4px}.fs-tree-select-pop{min-width:200px;max-width:calc(100vw - 16px)}' +
  // The box stays while the tree scrolls under it.
  '.fs-tree-select-search{display:grid;gap:4px;min-width:0}.fs-tree-select-box{position:sticky;inset-block-start:-4px;z-index:2;margin:-4px;padding:4px;background:var(--fs-pop-bg,var(--fs-bg))}.fs-tree-select-status{padding:8px;color:var(--fs-muted-fg);font-size:13px;text-align:center}' +
  '.fs-tree-select-status:not([data-empty]){position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';
const adopt = adoptWith(TREE_SELECT_CSS);

/** The closed field is a combobox that opens a tree, or with `searchable` a dialog with a search box and a tree. */
export const treeSelectAttrs = (open: boolean, invalid: boolean | undefined, searchable?: boolean): Attrs => ({
  role: 'combobox',
  'aria-haspopup': searchable ? 'dialog' : 'tree',
  'aria-expanded': String(open),
  ...(invalid === true && { 'aria-invalid': 'true' }),
});

export interface TreeSelectState {
  readonly values: readonly string[];
  readonly text: string;
  readonly open: boolean;
  readonly name?: string | undefined;
  readonly form?: string | undefined;
  readonly required?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
}
export interface TreeSelectHandle {
  /** For the tree, so the field can point at it while it is open. */
  readonly id: string;
  update(): void;
  destroy(): void;
}

let count = 0;

export function mountTreeSelect(root: HTMLElement, read: () => TreeSelectState, on: { open: (open: boolean) => void; reset: () => void }): TreeSelectHandle {
  adopt(root);
  const field = root.firstElementChild as HTMLElement;
  const input = field.querySelector('input') as HTMLInputElement;
  const view = root.ownerDocument.defaultView as Window;
  const store = createStore(field, true, () => input.focus());
  const id = `fs-tree-select-${++count}`;
  let last: readonly string[] | undefined;
  let fieldName: string | null = null;
  let ownRequired = false;

  const update = () => {
    const { values, text, open, name, form, required } = read();
    if (last === undefined || last.join('\n') !== values.join('\n')) {
      const told = last !== undefined;
      last = values;
      fillStore(store, values);
      if (told) store.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (open) input.setAttribute('aria-controls', id);
    else input.removeAttribute('aria-controls');
    // A reset of the form empties it, and a Field gives it the name that belongs to the values.
    if (input.value !== text) input.value = text;
    const given = input.getAttribute('name');
    if (given !== null) {
      fieldName = given;
      input.removeAttribute('name');
    }
    store.name = name ?? fieldName ?? '';
    if (form === undefined) store.removeAttribute('form');
    else store.setAttribute('form', form);
    if (required) {
      if (!store.required) store.required = true;
      ownRequired = true;
    } else if (ownRequired) store.required = ownRequired = false;
    if (store.disabled !== input.disabled) store.disabled = input.disabled;
    if (store.required) input.setAttribute('aria-required', 'true');
    else input.removeAttribute('aria-required');
  };

  const locked = () => read().readOnly === true || input.matches(':disabled');
  let wasOpen = false;
  /** On the window, before the popover hears of the press: this field is outside of it, so it closes. */
  const onPress = () => {
    wasOpen = read().open;
    pressed = false;
  };
  let pressed = false;
  /**
   * As it is pressed, like a native select: the field before it may lose its error as it loses the focus, and by the end
   * of the press this one has moved from under the pointer.
   */
  const onDown = (e: MouseEvent) => {
    if ((e.target as Element).closest('button')) return e.preventDefault();
    if (e.button || locked()) return;
    // The browser would focus the field after the tree has the focus.
    e.preventDefault();
    pressed = true;
    toggle();
  };
  const toggle = () => {
    input.focus();
    on.open(!wasOpen);
  };
  /** A press without a mouse, such as one of a screen reader or on the label. */
  const onClick = (e: Event) => {
    if (!pressed && !(e.target as Element).closest('button') && !locked()) toggle();
    pressed = false;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== input || locked() || !['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) || e.ctrlKey || e.metaKey) return;
    // Enter would send the form.
    e.preventDefault();
    on.open(true);
  };
  view.addEventListener('pointerdown', onPress, true);
  field.addEventListener('mousedown', onDown);
  field.addEventListener('click', onClick);
  field.addEventListener('keydown', onKey);
  const stop = onReset(root, () => store.form, () => {
    on.reset();
    update();
  });
  const watch = new MutationObserver(update);
  watch.observe(input, { attributes: true, attributeFilter: ['name', 'disabled'] });
  watch.observe(store, { attributes: true, attributeFilter: ['required'] });
  update();
  return {
    id,
    update,
    destroy() {
      watch.disconnect();
      stop();
      view.removeEventListener('pointerdown', onPress, true);
      field.removeEventListener('mousedown', onDown);
      field.removeEventListener('click', onClick);
      field.removeEventListener('keydown', onKey);
      store.remove();
    },
  };
}
