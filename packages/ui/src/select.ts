// What a select needs on top of the behaviour library, in one place, so the
// four framework packages share it. Nothing here names the library: it reads
// the @flowact/ui-css classes of the parts and the ARIA relation between
// them.
import type { Attrs, Item, ListEntry } from './types.ts';

/** Every word a Select can put on screen or into the accessibility tree by itself. */
export interface SelectMessages {
  /** Stands in for the chosen label while nothing is chosen and no placeholder is given. */
  placeholder: string;
  /** The name of the button that empties the value. */
  clear: string;
  /** Stands for the labels past `maxLabels`. */
  more: (count: number) => string;
}

export const SELECT_MESSAGES: SelectMessages = { placeholder: 'Select', clear: 'Clear', more: (count) => `${count} more` };

export type SelectSize = 'sm' | 'md' | 'lg';

/** What Select and Combobox take besides their value. */
export interface SelectOptions {
  items: readonly ListEntry[];
  /** Attributes for the control: its accessible name, plus what a host such as a data grid pushes (aria-invalid, aria-describedby). */
  aria?: Attrs;
  placeholder?: string;
  size?: SelectSize;
  disabled?: boolean;
  /** Can be focused and is submitted, but does not open or change. */
  readOnly?: boolean;
  required?: boolean;
  /** Marks the value as wrong. A field around the control does the same by itself. */
  invalid?: boolean;
  /** Shows a button that empties the value. */
  clearable?: boolean;
  /** The name the value is submitted under. Nothing is submitted while nothing is chosen. */
  name?: string;
  /** The id of the form it belongs to, when it is outside that form. */
  form?: string;
  /** Names a value that is not among `items`, such as one the server has not listed yet. Without it the value itself shows. */
  labelFor?: (value: string) => string | undefined;
  open?: boolean;
  /** Opens as soon as it is mounted: a cell editor that is only a list. */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * One value or several, never a mix. With `value` the app owns it: a control whose app keeps the old value keeps
 * showing the old one. With `defaultValue` alone the control owns it, and a form reset returns to it.
 */
export interface OneValue {
  multiple?: false;
  value?: string | null;
  defaultValue?: string | null;
  /** `null` once it is emptied. */
  onChange?: (value: string | null) => void;
}
export interface ManyValues {
  multiple: true;
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (value: string[]) => void;
}
export type ValueProps = OneValue | ManyValues;

interface SelectOnly extends SelectOptions {
  /** A hint for the browser's autofill, such as `country`. */
  autoComplete?: string;
  /** Lays the open list over the control, with the chosen item on it. Off unless asked for. */
  alignItemWithTrigger?: boolean;
  messages?: Partial<SelectMessages>;
}
export interface SelectOneProps extends SelectOnly, OneValue {}
export interface SelectManyProps extends SelectOnly, ManyValues {
  /** How many labels the closed control shows before it counts the rest. */
  maxLabels?: number;
}
export type SelectProps = SelectOneProps | SelectManyProps;

/** The control's own text and icon, the parts of an item, and the clear button beside the control. */
export const SELECT_CSS =
  '.fs-select-root{position:relative}.fs-select[data-size="sm"]{height:var(--fs-control-sm)}.fs-select[data-size="lg"]{height:var(--fs-control-lg)}' +
  '.fs-select-value{display:flex;align-items:center;gap:8px;min-width:0}.fs-select-text{overflow:hidden;text-overflow:ellipsis}.fs-select-text.is-placeholder{color:var(--fs-muted-fg)}' +
  '.fs-select-clear{position:absolute;inset-block:0;margin-block:auto;inset-inline-end:calc(var(--fs-field-pad) + var(--fs-icon-size) + 4px)}.fs-select-root:has(> .fs-select-clear) .fs-select-chev{margin-inline-start:24px}' +
  '.fs-select[aria-invalid="true"]{border-color:var(--fs-danger);--_shadow:var(--fs-field-invalid)}.fs-select:disabled{opacity:.5;cursor:not-allowed}.fs-select[aria-readonly="true"]{background:var(--fs-muted);cursor:default}' +
  '.fs-select-list{max-height:min(var(--available-height,100vh),320px)}.fs-select-list [hidden]{display:none}.fs-select-list .fs-sep{margin:4px -4px}.fs-item-group{display:grid;gap:1px}' +
  '.fs-glyph{display:flex}.fs-item-icon{display:flex;flex:none;color:var(--fs-muted-fg)}.fs-item-desc{display:block;margin-block-start:2px;overflow:hidden;text-overflow:ellipsis;color:var(--fs-muted-fg);font-size:12px;font-weight:400;line-height:1.3}' +
  '.fs-item:has(.fs-item-desc){height:auto;min-height:var(--fs-control-sm);padding-block:6px;line-height:1.3}';

const CONTROL = '[role=combobox]';
/** What @flowact/ui-css shows a menu item the keyboard is on with. */
const ACTIVE = 'is-active';

/** One child of the list. An item stands in `items` alone, so a template draws items in one place. */
export interface ListRow {
  readonly key: string;
  readonly type: 'item' | 'group' | 'separator';
  readonly label: string;
  readonly items: readonly Item[];
}

export const listRows = (entries: readonly ListEntry[]): ListRow[] =>
  entries.map((entry, index) =>
    'type' in entry
      ? { key: `${entry.type} ${index}`, type: entry.type, label: entry.type === 'group' ? entry.label : '', items: entry.type === 'group' ? entry.items : [] }
      : { key: `item ${entry.value}`, type: 'item', label: entry.label, items: [entry] },
  );

const itemOf = (entries: readonly ListEntry[], value: unknown): Item | undefined => {
  for (const row of listRows(entries)) for (const item of row.items) if (item.value === value) return item;
  return undefined;
};

/** Leaves out what nobody set, as exactOptionalPropertyTypes asks, so the library and a field around it keep their defaults. */
export const given = <T extends object>(props: T): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };

/** The behaviour library asks this for a value's label. Undefined without `labelFor`, so it goes on remembering the labels it has seen. */
export const labelOf = (props: { items: readonly ListEntry[]; labelFor?: SelectOptions['labelFor'] | undefined }): ((value: string) => string) | undefined =>
  props.labelFor && ((value) => itemOf(props.items, value)?.label ?? props.labelFor?.(value) ?? value);

/** The icon beside the label of the closed control. Several values show none. */
export const chosenIcon = (items: readonly ListEntry[], value: unknown): string | undefined => itemOf(items, value)?.icon;

/** Says only what the app said, so what a field around the control gives it stays. */
export const controlAttrs = (props: { aria?: Attrs | undefined; invalid?: boolean | undefined; size?: SelectSize | undefined }): Attrs => ({
  ...props.aria,
  ...(props.invalid && { 'aria-invalid': 'true' }),
  ...(props.size && { 'data-size': props.size }),
});

/** The open list carries the same name as its trigger, so a screen reader says what it belongs to. */
export const ariaLabel = (aria: Attrs | undefined): string | undefined => (typeof aria?.['aria-label'] === 'string' ? aria['aria-label'] : undefined);

/**
 * Focus stays on the trigger, so the trigger says whether the list is open.
 * Tab always belongs to the host, a data grid for instance.
 */
export const ownsKey = (event: KeyboardEvent): boolean =>
  event.key !== 'Tab' && (event.defaultPrevented || (event.target as HTMLElement | null)?.getAttribute('aria-expanded') === 'true');

/** The list opens in the root its select lives in, and `document` does not find an id inside a shadow root. */
const byId = (root: HTMLElement, id: string | null | undefined): HTMLElement | null => (id ? (root.getRootNode() as Document | ShadowRoot).getElementById(id) : null);

/** The option the list is on, through the ARIA relation rather than any library attribute. */
function activeOption(root: HTMLElement): HTMLElement | null {
  return byId(root, root.querySelector(CONTROL)?.getAttribute('aria-activedescendant'));
}

/**
 * Tab in an open list picks the option the list is on. Native and capturing, so
 * it runs before the list closes and before a cell editor saves. The option is
 * pressed, so whoever owns the value hears it once. A list of several values
 * only closes: Tab there would undo a choice as often as make one.
 */
export function tabPicks(root: HTMLElement): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const option = activeOption(root);
    if (option?.closest('[aria-multiselectable="true"]') === null) option.click();
  };
  root.addEventListener('keydown', onKeyDown, true);
  return () => root.removeEventListener('keydown', onKeyDown, true);
}

/**
 * Mirrors the ARIA active option onto the `is-active` class @flowact/ui-css
 * marks a menu item with, so the list shows where the keyboard is without
 * reading an attribute of the library.
 */
export function trackActiveOption(root: HTMLElement): () => void {
  const trigger = root.querySelector(CONTROL);
  if (trigger === null) return () => {};
  let marked: HTMLElement | null = null;
  const apply = () => {
    const next = activeOption(root);
    if (next === marked) return;
    marked?.classList.remove(ACTIVE);
    next?.classList.add(ACTIVE);
    marked = next;
  };
  const moving = new MutationObserver(apply);
  moving.observe(trigger, { attributes: true, attributeFilter: ['aria-activedescendant'] });
  apply();
  return () => {
    moving.disconnect();
    marked?.classList.remove(ACTIVE);
  };
}

/**
 * Holds the open list to at least the width of its trigger, or of the `box` the control sits in, so a long label is
 * not cut off. The list is found through the control's aria-controls.
 */
export function trackTriggerWidth(root: HTMLElement, box?: Element | null): () => void {
  const trigger = root.querySelector(CONTROL);
  if (!(trigger instanceof HTMLElement)) return () => {};
  let frame = 0;
  const apply = () => {
    const list = byId(root, trigger.getAttribute('aria-controls'))?.closest<HTMLElement>('.fs-pop');
    if (!list) return;
    const width = `${(box ?? trigger).getBoundingClientRect().width}px`;
    // Written through CSSOM, which a strict CSP allows where a style attribute is blocked. Writing the same width
    // again is a resize WebKit reports as a loop.
    if (list.style.minWidth === width) return;
    list.style.minWidth = width;
  };
  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(apply);
  };
  // The list is in the DOM one frame after the trigger says it is open.
  const soon = () => {
    apply();
    later();
  };
  const size = new ResizeObserver(later);
  size.observe(box ?? trigger);
  const opening = new MutationObserver(soon);
  opening.observe(trigger, { attributes: true, attributeFilter: ['aria-controls', 'aria-expanded'] });
  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    opening.disconnect();
  };
}

/**
 * An empty control submits nothing. The library keeps a text area in the form for the browser's own `required` check,
 * and that one submits an empty text under the name. Another control of the same name keeps what it submits.
 */
export function dropEmpty(root: HTMLElement): () => void {
  const page = root.getRootNode();
  const onFormData = (event: Event) => {
    const field = root.querySelector<HTMLTextAreaElement>('textarea[name]');
    if (!field || field.form !== event.target || field.disabled || field.value !== '') return;
    const { formData } = event as FormDataEvent;
    const all = formData.getAll(field.name);
    const empty = all.indexOf('');
    if (empty < 0) return;
    formData.delete(field.name);
    all.forEach((one, index) => index !== empty && formData.append(field.name, one));
  };
  page.addEventListener('formdata', onFormData);
  return () => page.removeEventListener('formdata', onFormData);
}

/** Everything a framework package attaches to a mounted select root. */
export function mountSelect(root: HTMLElement): () => void {
  const off = [tabPicks(root), trackTriggerWidth(root), trackActiveOption(root), dropEmpty(root)];
  return () => off.forEach((stop) => stop());
}
