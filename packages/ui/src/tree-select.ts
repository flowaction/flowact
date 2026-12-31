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
}
export const TREE_SELECT_MESSAGES: Pick<TreeSelectMessages, 'placeholder' | 'options' | 'clear'> = { placeholder: 'Select', options: 'Options', clear: 'Clear' };

export interface TreeSelectProps<Icon = string> extends Pick<TreeViewProps<Icon>, 'items' | 'checkStrategy' | 'defaultExpanded' | 'loadChildren' | 'lines'> {
  /** The chosen values, one at most unless `multiple`. */
  value?: readonly string[];
  /** The values it starts with. A form reset comes back to them. */
  defaultValue?: readonly string[];
  /** Gives every item a checkbox. `checkStrategy` says what the value lists. */
  multiple?: boolean;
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

export const TREE_SELECT_CLASS = { root: 'fs-tree-select', field: 'fs-field fs-input-group fs-tree-select-field', input: 'fs-input', popup: 'fs-tree-select-pop' } as const;
export const TREE_SELECT_CSS =
  INPUT_GROUP_CSS +
  STORE_CSS +
  '.fs-tree-select{position:relative;display:block;min-width:0;width:100%}.fs-tree-select-field{position:relative;cursor:pointer}.fs-tree-select-field > .fs-input{cursor:inherit;text-overflow:ellipsis}.fs-tree-select-field:not([data-readonly]):has(> [readonly]){background:var(--fs-field-bg);--_shadow:var(--fs-field-shadow)}.fs-tree-select-field:is([data-readonly],:has(> :disabled)){cursor:default}' +
  '.fs-popover.fs-tree-select-pop > .fs-popover-body{max-height:min(320px,calc(var(--_room) - 2 * var(--fs-pop-border-width)));padding:4px}.fs-tree-select-pop{min-width:200px;max-width:calc(100vw - 16px)}';
const adopt = adoptWith(TREE_SELECT_CSS);

/** The closed field is a combobox that opens a tree. */
export const treeSelectAttrs = (open: boolean, invalid: boolean | undefined): Attrs => ({
  role: 'combobox',
  'aria-haspopup': 'tree',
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
