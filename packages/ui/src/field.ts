// What a Field does beyond wiring ids, which the behaviour library does: the words for the browser's checks, `required`
// handed down to whatever control is inside, the count, and its place in a Form.
import { INPUT_CSS } from './input.ts';
import { FIELD_NAMES } from './page.ts';
import { adoptWith } from './style.ts';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** A text, or one made from the control that failed, to name its limits. */
export type FieldMessage = string | ((control: Control) => string);

/** What a Field says by itself when the browser refuses a value, plus the text of the count. */
export interface FieldMessages {
  valueMissing: FieldMessage;
  typeMismatch: FieldMessage;
  patternMismatch: FieldMessage;
  tooLong: FieldMessage;
  tooShort: FieldMessage;
  rangeUnderflow: FieldMessage;
  rangeOverflow: FieldMessage;
  stepMismatch: FieldMessage;
  badInput: FieldMessage;
  count: (length: number, max: number | undefined) => string;
}

/** Errors by field name. A nested name is written with dots, `address.city`. */
export type FormErrors = Readonly<Record<string, string | readonly string[] | undefined>>;

export interface FieldProps {
  label?: string;
  description?: string;
  /** Shows at once and marks the control as wrong. Several are listed. Without it the Field shows what the Form or the browser found. */
  error?: string | readonly string[] | undefined;
  /** The name the control submits under when it has none of its own, and the one a Form's errors are matched with. */
  name?: string;
  /** Marks the label and makes the control inside required. */
  required?: boolean;
  /** Disables the control inside. */
  disabled?: boolean;
  /** Marks the control as wrong without a text. */
  invalid?: boolean;
  /** `horizontal` puts the label beside the control. `responsive` does so once its FieldGroup is 480 px wide. */
  orientation?: 'vertical' | 'horizontal' | 'responsive';
  /** Shows how long the text is, and its `maxlength`. */
  count?: boolean;
  messages?: Partial<FieldMessages>;
}

export interface FieldSetProps {
  legend: string;
  description?: string;
  /** Disables every control inside. */
  disabled?: boolean;
}

export const FIELD_MESSAGES: FieldMessages = {
  valueMissing: 'This field is required.',
  typeMismatch: (el) => (el.type === 'email' ? 'Enter a valid email address.' : el.type === 'url' ? 'Enter a full web address, such as https://example.com.' : 'Enter a valid value.'),
  patternMismatch: 'Use the requested format.',
  tooLong: (el) => `Use at most ${(el as HTMLInputElement).maxLength} characters.`,
  tooShort: (el) => `Use at least ${(el as HTMLInputElement).minLength} characters.`,
  rangeUnderflow: (el) => `Must be ${(el as HTMLInputElement).min} or more.`,
  rangeOverflow: (el) => `Must be ${(el as HTMLInputElement).max} or less.`,
  stepMismatch: 'This value is not one of the allowed steps.',
  badInput: 'Enter a valid value.',
  count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
};

export const FIELD_CLASS = { root: 'fs-form-item fs-form-field', label: 'fs-label', help: 'fs-help', count: 'fs-help is-num', error: 'fs-help is-error', set: 'fs-fieldset', legend: 'fs-legend' } as const;

const HORIZONTAL = 'grid-template-columns:minmax(96px,30%) minmax(0,1fr);column-gap:16px';
const horizontal = (at: string) => `${at}{${HORIZONTAL}}${at} > *{grid-column:2}${at} > .fs-label{grid-column:1;grid-row:1;padding-block-start:calc((var(--fs-control-md) - 1.3em) / 2)}`;

export const LABEL_CSS =
  // The behaviour library says through these two attributes that the control is required or disabled, in a Field and out.
  // This is the one place that reads them. The mark is not read out: the control says itself that it is required.
  '.fs-label[data-required]::after{content:" *";content:" *" / "";color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-label[data-disabled]{opacity:.5}';

export const FORM_FIELD_CSS =
  LABEL_CSS +
  '.fs-form-item.fs-form-field{width:100%;min-width:0;align-content:start}.fs-form-field > .fs-label{justify-self:start}.fs-form-field > .fs-help{margin:0}.fs-form-field [hidden]{display:none}' +
  '.fs-form-field > :is(.fs-btn,.fs-check,.fs-switch,.fs-choice){justify-self:start}.fs-form-field :is(.fs-select-root > .fs-select,.fs-combo-root,.fs-month-picker){width:100%}' +
  horizontal('.fs-form-field[data-orientation="horizontal"]') +
  `@container (min-width:480px){${horizontal('.fs-form-field[data-orientation="responsive"]')}}` +
  '.fs-help > ul{margin:0;padding-inline-start:16px}.fs-help.is-error > span:first-child{display:flex;margin-block-start:1px}' +
  '.fs-fieldset{display:grid;gap:16px;min-width:0;margin:0;padding:0;border:0}.fs-legend{padding:0;margin-block-end:12px;color:var(--fs-fg);font-size:16px;font-weight:600;line-height:1.3}.fs-fieldset > .fs-help{margin:-12px 0 0}.fs-fieldset[data-disabled] > .fs-legend{opacity:.5}' +
  '.fs-field-group{container-type:inline-size;display:grid;gap:20px;min-width:0;width:100%}';

const adopt = adoptWith(INPUT_CSS, FORM_FIELD_CSS);

export const asList = (error: string | readonly string[] | undefined): readonly string[] => (error === undefined || error === '' ? [] : typeof error === 'string' ? [error] : error);

/** `data-draft` is on a text input that is not the value, as in a TagsInput. Beside the picked ones of a Combobox the input only searches. */
const CONTROLS = 'input:not([type="hidden"],[type="button"],[type="submit"],[type="reset"],[data-draft],.fs-combo-chips > *),select,textarea';
/** Not those of a popover inside, as the month and the year over a calendar: they help to choose the value and are not it. */
const controls = (root: Element): Control[] => {
  const all = [...root.querySelectorAll<Control>(CONTROLS)].filter((el) => {
    const popover = el.closest('[popover]');
    return !popover || popover.contains(root);
  });
  // Beside a control of another library, the other inputs are parts of it, such as a box to tick in a text.
  const connected = all.filter((el) => el.hasAttribute('data-connected'));
  return connected.length ? connected : all;
};
const CHECKS = ['valueMissing', 'typeMismatch', 'patternMismatch', 'tooLong', 'tooShort', 'rangeUnderflow', 'rangeOverflow', 'stepMismatch', 'badInput'] as const;

export type Refusal = (typeof CHECKS)[number];
/** On a text input whose value the kit refused itself: which of the browser's checks that is, as no script can set those. */
export const REFUSED = 'data-refused';

/** What the browser has against a control, in the kit's words. Undefined while it is fine. */
export function controlError(el: Control, messages: Partial<FieldMessages> | undefined): string | undefined {
  if (!el.willValidate || el.validity.valid) return undefined;
  // A text the app set itself through setCustomValidity goes first.
  const check = CHECKS.find((one) => (el.validity.customError ? el.getAttribute(REFUSED) === one : el.validity[one]));
  if (!check) return el.validationMessage;
  const text = messages?.[check] ?? FIELD_MESSAGES[check];
  return typeof text === 'string' ? text : text(el);
}

/** The first thing the browser has against what is inside `root`. */
export function fieldError(root: Element | null | undefined, messages: Partial<FieldMessages> | undefined): string | undefined {
  for (const el of root ? controls(root) : []) {
    const text = controlError(el, messages);
    if (text !== undefined) return text;
  }
  return undefined;
}

/** A Field as the Form around it sees it. */
export interface FormEntry {
  readonly root: HTMLElement;
  name(): string | undefined;
  native(): string | undefined;
  set(errors: readonly string[]): void;
}

/** The fields of each form. A field finds its form through the page, so no framework context is needed and mounting order does not matter. */
export interface FormHub {
  readonly entries: Set<FormEntry>;
  /** Set once a Form drives the form. */
  paint?: () => void;
}
const hubs = new WeakMap<HTMLFormElement, FormHub>();
export function hubOf(form: HTMLFormElement): FormHub {
  let hub = hubs.get(form);
  if (!hub) hubs.set(form, (hub = { entries: new Set() }));
  return hub;
}

export interface FieldState {
  /** What the Form found. */
  readonly errors: readonly string[];
  readonly count: string;
}
export const FIELD_START: FieldState = { errors: [], count: '' };

export interface Mounted {
  /** After the props changed. */
  update(): void;
  stop(): void;
}

/** What names and focuses a control that is not a native one. */
const ROLES = ':is([role="combobox"],[role="radiogroup"],[role="listbox"],[role="spinbutton"],[role="textbox"]):not([role="toolbar"] *)';
export const controlOf = (el: Element): Element | null => (el.matches(ROLES) ? el : el.querySelector(ROLES));

/** Attaches a mounted Field. `show` gets what the Field has to draw, only when it changed. */
export function mountField(root: HTMLElement, read: () => Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'>, show: (state: FieldState) => void): Mounted {
  adopt(root);
  let state = FIELD_START;
  const put = (next: Partial<FieldState>) => {
    const to = { ...state, ...next };
    if (to.count === state.count && to.errors.join('\n') === state.errors.join('\n')) return;
    state = to;
    show(state);
  };

  /** What `required` was put on here, so it comes off again and a control's own stays. */
  const given = new Map<Element, string>();
  const require = () => {
    if (read().required !== true) {
      for (const [el, name] of given) el.removeAttribute(name);
      return given.clear();
    }
    const native = controls(root);
    // One of several checkboxes is the group's to require, not each box's.
    const boxes = native.filter((el) => el.type === 'checkbox').length;
    const want = (el: Element, name: string, value: string) => {
      if (el.hasAttribute(name)) return;
      el.setAttribute(name, value);
      given.set(el, name);
    };
    for (const el of native) if (el.type !== 'checkbox' || boxes === 1) want(el, 'required', '');
    for (const el of root.querySelectorAll(ROLES)) if (!el.matches(CONTROLS)) want(el, 'aria-required', 'true');
  };

  const count = () => {
    if (read().count !== true) return put({ count: '' });
    const el = controls(root).find((one) => 'maxLength' in one) as HTMLInputElement | undefined;
    if (el) put({ count: (read().messages?.count ?? FIELD_MESSAGES.count)(el.value.length, el.maxLength < 0 ? undefined : el.maxLength) });
  };

  const form = root.closest('form');
  const hub = form ? hubOf(form) : undefined;
  const entry: FormEntry = {
    root,
    name: () => read().name ?? (controls(root).find((el) => el.name !== '') ?? root.querySelector<HTMLInputElement>('input[type="hidden"][name]'))?.name,
    native: () => fieldError(root, read().messages),
    set: (errors) => put({ errors }),
  };
  hub?.entries.add(entry);

  const update = () => {
    for (const el of controls(root)) FIELD_NAMES.get(el)?.(read().name);
    require();
    count();
  };
  const later = () => setTimeout(count);
  const added = new MutationObserver(update);
  // The behaviour library puts the name on the first control it finds, which may be one part of a date.
  added.observe(root, { childList: true, subtree: true, attributeFilter: ['name'] });
  root.addEventListener('input', count);
  root.addEventListener('focusin', count);
  form?.addEventListener('reset', later);
  update();
  hub?.paint?.();
  return {
    update,
    stop() {
      added.disconnect();
      for (const [el, name] of given) el.removeAttribute(name);
      root.removeEventListener('input', count);
      root.removeEventListener('focusin', count);
      form?.removeEventListener('reset', later);
      hub?.entries.delete(entry);
    },
  };
}
