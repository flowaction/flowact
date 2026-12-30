// The browser's own select, with the box of the other fields around it.
import { INPUT_CSS, type FieldSize } from './input.ts';
import type { Item, ItemGroup } from './types.ts';

/** Options under a heading, an `<optgroup>`. */
type OptionGroup = ItemGroup & { readonly disabled?: boolean };

export interface NativeSelectProps {
  items: readonly (Item | OptionGroup)[];
  value?: string;
  defaultValue?: string;
  /** Shows while nothing is chosen. It cannot be chosen, and submits nothing. */
  placeholder?: string;
  size?: FieldSize;
  disabled?: boolean;
  required?: boolean;
  /** Outside a Field, marks the select as wrong. Inside one, the Field decides. */
  invalid?: boolean;
}

export const NATIVE_SELECT_CLASS = 'fs-field fs-native-select';
export const NATIVE_SELECT_CSS = INPUT_CSS + '.fs-native-select > select:has(option[value=""]:disabled:checked){color:var(--fs-muted-fg)}.fs-native-select > span{display:flex;pointer-events:none;color:var(--fs-muted-fg)}';

export const isGroup = (item: Item | OptionGroup): item is OptionGroup => 'items' in item;

/** The value a select starts with: the app's, or nothing while there is a placeholder to show. */
export const firstValue = (props: Pick<NativeSelectProps, 'value' | 'defaultValue' | 'placeholder'>): string | undefined => props.value ?? props.defaultValue ?? (props.placeholder === undefined ? undefined : '');

/**
 * Reports a choice, puts the app's value back when the app kept the old one, and follows a form reset: to `defaultValue`,
 * or nowhere when the app owns the value and named no default. The other fields do the same.
 */
export function mountNativeSelect(el: HTMLSelectElement, read: () => Pick<NativeSelectProps, 'value' | 'defaultValue' | 'placeholder'>, change: (value: string) => void): () => void {
  const keep = () => {
    const { value } = read();
    if (value !== undefined && el.value !== value) el.value = value;
  };
  const report = (value: string) => {
    change(value);
    setTimeout(keep);
  };
  const onChange = () => report(el.value);
  const onReset = (event: Event) => {
    if (event.target !== el.form) return;
    // The browser resets the form once every listener has run.
    setTimeout(() => {
      if (event.defaultPrevented) return;
      const { value, defaultValue, placeholder } = read();
      const to = defaultValue ?? (placeholder === undefined ? undefined : '');
      if (value === undefined) {
        if (to !== undefined) el.value = to;
      } else if (defaultValue !== undefined && defaultValue !== value) report(defaultValue);
      else keep();
    });
  };
  // A reset event stays inside its shadow root.
  const root = el.getRootNode();
  el.addEventListener('change', onChange);
  root.addEventListener('reset', onReset);
  return () => {
    el.removeEventListener('change', onChange);
    root.removeEventListener('reset', onReset);
  };
}
