// What a checkbox, a radio group and a switch share: the row of a control and its text, its rules, and its props.
import { CHOICE_CSS } from '@flowact/ui-css';
import { SPINNER_CSS } from './parts.ts';
import type { Attrs } from './types.ts';

export type ChoiceSize = 'sm' | 'md';
export type ChoiceVariant = 'plain' | 'card';

/** What a control that holds a value takes for a form. */
export interface ChoiceFormProps {
  /** The name the value submits under. Without one it submits nothing. */
  name?: string;
  /** The id of a form elsewhere on the page. */
  form?: string;
  required?: boolean;
  disabled?: boolean;
  /** Keeps the focus and the submitted value, and stops changes. */
  readOnly?: boolean;
}

export interface ChoiceProps extends ChoiceFormProps {
  /** Pressing it presses the control. */
  label?: string;
  /** Read after the name, and outside it. */
  description?: string;
  size?: ChoiceSize;
  /** `card` draws a box whose whole area presses the control. */
  variant?: ChoiceVariant;
}

export interface CheckboxProps extends ChoiceProps {
  checked?: boolean;
  /** Checked at first, and again after a form reset. */
  defaultChecked?: boolean;
  /** Shows that only a part is chosen, whatever `checked` says. A press asks for checked; the app takes this off. */
  indeterminate?: boolean;
  /** What it submits while checked, and its entry in a `CheckboxGroup`. `on` unless said. */
  value?: string;
  onChange?: (checked: boolean) => void;
}

/** Icons in the thumb: SVG path data on a 24 x 24 box, or trusted SVG markup. */
export interface SwitchIcons {
  readonly on: string;
  readonly off: string;
}

export interface SwitchProps extends ChoiceProps {
  checked?: boolean;
  defaultChecked?: boolean;
  /** What it submits while on. `on` unless said. */
  value?: string;
  /** True draws a check and a cross. */
  icons?: boolean | SwitchIcons;
  /** Shows that the change is being saved, and holds the switch until then. */
  loading?: boolean;
  onChange?: (checked: boolean) => void;
}

export interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

export interface ChoiceGroupProps extends ChoiceFormProps {
  items: readonly ChoiceItem[];
  /** The visible name of the group. A group inside a field takes the field's label instead. */
  label?: string;
  description?: string;
  size?: ChoiceSize;
  variant?: ChoiceVariant;
}

export interface RadioGroupProps extends ChoiceGroupProps {
  orientation?: 'vertical' | 'horizontal';
  /** Null chooses nothing. */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
}

/** Every word a checkbox group puts on screen by itself. */
export interface CheckboxGroupMessages {
  selectAll: string;
}

export const CHECKBOX_GROUP_MESSAGES: CheckboxGroupMessages = { selectAll: 'Select all' };

export interface CheckboxGroupProps extends ChoiceGroupProps {
  value?: readonly string[];
  defaultValue?: readonly string[];
  /** A first checkbox that follows the others and sets them all. */
  selectAll?: boolean;
  messages?: Partial<CheckboxGroupMessages>;
  onChange?: (value: string[]) => void;
}

const CONTROLS = ':is(.fs-check,.fs-radio,.fs-switch)';
const OFF = ':is(:disabled,[aria-disabled="true"])';

/** Rules of a control as a native button, its text, the card, and the groups. */
const ROW_CSS =
  `${CONTROLS}{position:relative;box-sizing:border-box;margin:0;padding:0;font:inherit;appearance:none;cursor:pointer}.fs-switch{border:0}` +
  // The press area reaches 24 px around a 16 px box.
  `${CONTROLS}::before{content:"";position:absolute;inset:-4px}${CONTROLS}${OFF}{opacity:.5;cursor:not-allowed}${CONTROLS}[aria-readonly="true"],[aria-readonly="true"] .fs-radio{cursor:default}` +
  '.fs-check[aria-readonly="true"][aria-checked="false"],[aria-readonly="true"] .fs-radio[aria-checked="false"]{background:var(--fs-muted)}' +
  ':is(.fs-check,.fs-radio)[aria-invalid="true"],[aria-invalid="true"] :is(.fs-check,.fs-radio){border-color:var(--fs-danger)}:is(.fs-check,.fs-radio)[aria-invalid="true"]:not(:focus-visible),[aria-invalid="true"] :is(.fs-check,.fs-radio):not(:focus-visible){outline:var(--fs-check-invalid-width) solid var(--fs-danger);outline-offset:1px}.fs-switch[aria-invalid="true"]:not(:focus-visible){outline:1px solid var(--fs-danger);outline-offset:1px}' +
  '.fs-check[data-size="sm"],.fs-radio[data-size="sm"]{--fs-check-size:14px}.fs-switch[data-size="sm"]{--fs-switch-w:26px;--fs-switch-h:14px;--fs-switch-thumb-off:10px;--fs-switch-thumb-on:10px}' +
  '.fs-check-on,.fs-check-mixed,.fs-switch-on{display:none}.fs-check[aria-checked="true"] > .fs-check-on,.fs-check[aria-checked="mixed"] > .fs-check-mixed{display:inline-flex}' +
  '.fs-switch > i{display:inline-flex;align-items:center;justify-content:center;color:var(--fs-muted-fg)}.fs-switch[aria-checked="true"] > i{color:var(--fs-primary)}.fs-switch > i > span{width:75%;height:75%}.fs-switch-off{display:inline-flex}.fs-switch[aria-checked="true"] .fs-switch-off{display:none}.fs-switch[aria-checked="true"] .fs-switch-on{display:inline-flex}.fs-switch > i .fs-icon{width:100%;height:100%;stroke-width:2px}.fs-switch > i > .fs-spinner{border-width:1.5px}' +
  '.fs-choice-row{position:relative;box-sizing:border-box;display:inline-flex;align-items:flex-start;gap:8px;max-width:100%;color:var(--fs-fg);font-size:var(--fs-control-font-size);line-height:1.3;text-align:start}' +
  `.fs-choice-row > ${CONTROLS}{z-index:1}.fs-choice-row > :is(.fs-check,.fs-radio){margin-block-start:calc((1.3em - var(--fs-check-size)) / 2)}.fs-choice-row > .fs-switch{margin-block-start:calc((1.3em - var(--fs-switch-h)) / 2)}` +
  '.fs-choice-text{display:grid;gap:2px;min-width:0}.fs-choice-text:has(> label:empty:only-child){display:none}.fs-choice-label{cursor:pointer}.fs-choice-label::after{content:"";position:absolute;inset:-3px 0}.fs-choice-desc{color:var(--fs-muted-fg);font-size:12px}.fs-choice-text a{position:relative;z-index:1;color:var(--fs-accent)}' +
  `.fs-choice-row:has(> ${CONTROLS}${OFF}){color:var(--fs-muted-fg)}.fs-choice-row:has(> ${CONTROLS}${OFF}) .fs-choice-label{cursor:not-allowed}` +
  '.fs-choice-card{display:flex;width:100%;padding:12px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-card-bg)}.fs-choice-card .fs-choice-label{font-weight:500}.fs-choice-card .fs-choice-label::after{inset:0}.fs-choice-card:hover{border-color:var(--fs-border-strong)}.fs-choice-card:has(> [aria-checked="true"]){border-color:var(--fs-primary);background:var(--fs-selected-bg)}' +
  // The input the form reads is as large as the control with its text. The browser puts its message on a missing value
  // below that input, and at 1 px the message would cover the control.
  ':is(.fs-choice-row,.fs-choices) > input{inset:0!important;width:100%!important;height:100%!important}' +
  '.fs-choices{position:relative;display:grid;gap:10px;justify-items:start;min-width:0}.fs-choices > .fs-help{margin-block-start:-6px}.fs-choices-across{display:flex;flex-wrap:wrap;gap:10px 20px}.fs-choices-across > :is(.fs-label,.fs-help){flex-basis:100%}.fs-choices-across > .fs-choice-card{flex:1 1 180px;width:auto}.fs-choices-nested{margin-inline-start:calc(var(--fs-check-size) + 8px)}' +
  '@media (forced-colors:active){.fs-switch:not(:focus-visible){outline:1px solid ButtonText}.fs-switch > i{forced-color-adjust:none;background:ButtonText;color:ButtonFace}.fs-switch[aria-checked="true"] > i{background:HighlightText;color:Highlight}.fs-choice-card:has(> [aria-checked="true"]){border-color:Highlight}}';

/** What every control here adopts. */
export const CHOICE_STYLE = [CHOICE_CSS, SPINNER_CSS, ROW_CSS] as const;

export const choiceClass = (variant: ChoiceVariant | undefined): string => (variant === 'card' ? 'fs-choice-row fs-choice-card' : 'fs-choice-row');
export const choicesClass = (orientation?: RadioGroupProps['orientation']): string => (orientation === 'horizontal' ? 'fs-choices fs-choices-across' : 'fs-choices');

/** Names a control by the label in its own row, also inside a Field, whose label would otherwise hide it. An ARIA name of the app's wins. */
export const ownName = (id: string, aria: Readonly<Record<string, unknown>>): Attrs => (aria['aria-label'] || aria['aria-labelledby'] ? {} : { 'aria-labelledby': `${id}-label` });

/** Joins ids for `aria-describedby`, leaving out what is not there. */
export const idList = (...ids: readonly (string | false | null | undefined)[]): string | undefined => ids.filter(Boolean).join(' ') || undefined;

/** The label and description ids of a group, which name it. The app's own ARIA attributes stay. */
export function groupAttrs(id: string, props: Pick<ChoiceGroupProps, 'label' | 'description'>, aria: Attrs = {}): Attrs {
  const describedBy = idList(aria['aria-describedby'] as string | undefined, props.description && `${id}-desc`);
  return { ...(props.label && { 'aria-labelledby': `${id}-label` }), ...(describedBy && { 'aria-describedby': describedBy }) };
}
