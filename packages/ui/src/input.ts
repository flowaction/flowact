// What the text fields share: Input, Textarea, InputGroup, InputClear and PasswordInput.
import { icon } from './icons.ts';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

export type FieldSize = 'sm' | 'md' | 'lg';

/** What Input, Textarea, PasswordInput and NativeSelect all take. The rest of a native control's attributes go to it as they are. */
export interface TextProps {
  /** The text, when the app owns it. */
  value?: string;
  /** The text it starts with. A form reset comes back to it. */
  defaultValue?: string;
  disabled?: boolean;
  /** Keeps the text selectable, focusable and submitted, and refuses edits. */
  readOnly?: boolean;
  required?: boolean;
  /** Outside a Field, marks the control as wrong. Inside one, the Field decides. */
  invalid?: boolean;
}

export interface InputProps extends TextProps {
  /** The height of the button of the same size. */
  size?: FieldSize;
}

export interface TextareaProps extends TextProps {
  /** Grows and shrinks with its text, between `minRows` and `maxRows`. */
  autoResize?: boolean;
  /** 3 unless said. */
  minRows?: number;
  /** 12 unless said. A longer text scrolls inside. */
  maxRows?: number;
  /** The drag handle. `vertical` unless said, and `none` with `autoResize`. */
  resize?: 'none' | 'vertical';
}

export interface InputGroupProps {
  size?: FieldSize;
}

export interface InputClearMessages {
  /** The name of the button. */
  clear: string;
}
export interface InputClearProps {
  messages?: Partial<InputClearMessages>;
}
export const INPUT_CLEAR_MESSAGES: InputClearMessages = { clear: 'Clear' };

export interface PasswordInputMessages {
  /** The name of the button. It stays the same while the password shows: the pressed state says the rest. */
  show: string;
}
export interface PasswordInputProps extends InputProps {
  name?: string;
  /** What a password manager fills in. `current-password` unless said; a sign-up form wants `new-password`. */
  autoComplete?: 'current-password' | 'new-password' | 'off';
  /** Whether the password shows, when the app owns it. */
  visible?: boolean;
  defaultVisible?: boolean;
  messages?: Partial<PasswordInputMessages>;
}
export const PASSWORD_INPUT_MESSAGES: PasswordInputMessages = { show: 'Show password' };

const EDIT = ':is(input,select,textarea)';

/** The look of every box that takes a value. Invalid, disabled and read-only are read from the native attributes and ARIA. */
export const INPUT_CSS =
  '.fs-field[data-size="sm"]{height:var(--fs-control-sm)}.fs-field[data-size="lg"]{height:var(--fs-control-lg)}' +
  // The focus ring stays on a wrong field, so the keyboard user still sees where they are.
  '.fs-field:is([aria-invalid="true"],:has([aria-invalid="true"])){border-color:var(--fs-danger);--_shadow:var(--fs-field-invalid)}' +
  `.fs-field:is(:disabled,:has(> ${EDIT}:disabled)){opacity:.5;cursor:not-allowed}.fs-field ${EDIT}:disabled{cursor:not-allowed}` +
  `.fs-field:is([readonly],:has(> [readonly])){background:var(--fs-muted);--_shadow:0 0 #0000}` +
  '.fs-input{outline:none;appearance:none;min-width:0}.fs-input::placeholder{color:var(--fs-muted-fg);opacity:1}' +
  '.fs-input[type="file"]{padding-inline-start:4px;line-height:calc(var(--fs-control-md) - 2px)}.fs-input::file-selector-button{height:calc(100% - 8px);margin:0;margin-inline-end:8px;padding:0 10px;border:0;border-radius:var(--fs-radius-item);background:var(--fs-muted);color:var(--fs-fg);font:inherit;font-weight:500;line-height:1;cursor:pointer}' +
  // Two classes: a part that comes later brings .fs-field again, and its height would win over one class.
  '.fs-field.fs-textarea{display:block;height:auto;padding-block:8px;line-height:1.5;resize:vertical}.fs-textarea[data-resize="none"]{resize:none}' +
  // Rows are set through CSSOM by `fitRows`.
  '.fs-textarea[data-auto]{box-sizing:border-box;min-height:calc(var(--_min,3) * 1lh + 18px);max-height:calc(var(--_max,12) * 1lh + 18px)}' +
  // iOS zooms the page into a focused field whose text is below 16px.
  `@supports (-webkit-touch-callout:none){.fs-input,.fs-field ${EDIT}{font-size:max(16px,var(--fs-control-font-size))}}`;

/** Everything in the group is in the order it is written, so Tab follows the eye. */
export const INPUT_GROUP_CSS =
  INPUT_CSS +
  '.fs-input-group{cursor:text}.fs-input-group [hidden]{display:none}' +
  '.fs-input-group .fs-field{flex:1;width:auto;min-width:0;height:100%;padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;opacity:1}' +
  '.fs-input-group:focus-within:not(:has(:is(input,textarea,select):focus)){--_focus:0 0 #0000;border-color:var(--fs-field-border);border-bottom-color:var(--fs-field-border-bottom)}' +
  '.fs-input-group .fs-input::-webkit-search-cancel-button{display:none}' +
  '.fs-input-group .fs-btn:not([data-size]){--_h:var(--fs-control-xs);--_px:var(--fs-control-pad-xs)}.fs-input-group > .fs-btn:last-child{margin-inline-end:-6px}.fs-input-group > .fs-btn:first-child{margin-inline-start:-6px}' +
  '.fs-input-group:is(:has(> .fs-textarea),:has(> [data-block])){flex-wrap:wrap;height:auto;min-height:var(--fs-control-md);padding-block:6px}.fs-input-group > .fs-textarea.fs-field{height:auto;padding-block:2px}.fs-input-group:has(> [data-block]) > .fs-input:not(.fs-textarea){min-height:24px}' +
  '.fs-input-addon{display:inline-flex;align-items:center;flex:none;gap:6px;color:var(--fs-muted-fg);font-size:var(--fs-control-font-size);white-space:nowrap}.fs-input-addon > .fs-icon{color:inherit}' +
  '.fs-input-addon[data-block]{flex:1 0 100%}' +
  '.fs-input-group:has(> [data-variant="solid"]){overflow:hidden}.fs-input-addon[data-variant="solid"]{align-self:stretch;padding-inline:var(--fs-field-pad);background:var(--fs-addon-bg)}' +
  '.fs-input-addon[data-variant="solid"]:first-child{margin-inline-start:calc(-1 * var(--fs-field-pad));border-inline-end:1px solid var(--fs-border)}.fs-input-addon[data-variant="solid"]:last-child{margin-inline-end:calc(-1 * var(--fs-field-pad));border-inline-start:1px solid var(--fs-border)}';

/** The classes of each box, in one place for the four framework packages. */
export const INPUT_CLASS = {
  input: 'fs-field fs-input',
  textarea: 'fs-field fs-input fs-textarea',
  group: 'fs-field fs-input-group',
  /** The control inside a group that draws the box itself. */
  bare: 'fs-input',
  button: 'fs-btn',
} as const;

/** What a bare box carries beyond its own native attributes. */
export const inputAttrs = (props: { size?: FieldSize | undefined; invalid?: boolean | undefined }): Attrs => ({
  'data-size': props.size === 'md' ? undefined : props.size,
  ...(props.invalid === true && { 'aria-invalid': 'true' }),
});

export const textareaAttrs = (props: Pick<TextareaProps, 'autoResize' | 'resize' | 'invalid'>): Attrs => ({
  'data-auto': props.autoResize === true || undefined,
  'data-resize': props.resize ?? (props.autoResize === true ? 'none' : undefined),
  ...inputAttrs(props),
});

/** The rows a growing textarea stays between, through CSSOM, which a strict CSP allows. */
export function fitRows(el: HTMLElement | null | undefined, props: Pick<TextareaProps, 'minRows' | 'maxRows'>): void {
  for (const [name, rows] of [['--_min', props.minRows], ['--_max', props.maxRows]] as const)
    if (rows === undefined) el?.style.removeProperty(name);
    else el?.style.setProperty(name, String(rows));
}

/** The attributes of the small icon buttons inside a box. The caller adds the name. */
export const INNER_BUTTON: Attrs = { 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': true };

const adopt = adoptWith(INPUT_GROUP_CSS);

/** The cross of a clear button. */
export function mountClear(el: Element | null | undefined): void {
  if (!el) return;
  adopt(el);
  el.replaceChildren(icon(el, 'x'));
}

// Source: https://github.com/lucide-icons/lucide (eye, eye-off; ISC)
const EYE = 'M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0';
const EYE_OFF = 'M10.73 5.08a10.74 10.74 0 0 1 11.21 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.45 2.49M14.08 14.16a3 3 0 0 1-4.24-4.24M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14M2 2l20 20';

/** The eye of a password button. Which one shows follows the button's `aria-pressed`, in CSS, so nothing redraws it. */
// Limit: these two are not in the theme's icon sets, so a preset cannot swap them. Add `eye` and `eye-off` there to let it.
export function mountEye(el: Element | null | undefined): void {
  if (!el) return;
  adoptWith(INPUT_GROUP_CSS, PASSWORD_CSS)(el);
  const SVG = 'http://www.w3.org/2000/svg';
  el.replaceChildren(
    ...[EYE, EYE_OFF].map((d, off) => {
      const svg = el.ownerDocument.createElementNS(SVG, 'svg');
      svg.setAttribute('class', off ? 'fs-icon fs-eye-off' : 'fs-icon fs-eye');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const path = el.ownerDocument.createElementNS(SVG, 'path');
      path.setAttribute('d', d);
      svg.append(path);
      return svg;
    }),
  );
}

const PASSWORD_CSS = '.fs-btn[aria-pressed="true"] .fs-eye,.fs-btn:not([aria-pressed="true"]) .fs-eye-off{display:none}.fs-password .fs-btn[aria-pressed="true"]{--_bg:transparent;--_fg:var(--fs-fg);--_bar:0}';
