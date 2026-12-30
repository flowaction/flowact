import { INNER_BUTTON, INPUT_GROUP_CSS, type FieldSize } from './input.ts';
import type { Attrs } from './types.ts';

export interface NumberInputMessages {
  increase: string;
  decrease: string;
}
export const NUMBER_INPUT_MESSAGES: NumberInputMessages = { increase: 'Increase', decrease: 'Decrease' };

export interface NumberInputProps {
  /** Null while it is empty. */
  value?: number | null;
  /** The number it starts with. A form reset comes back to it. */
  defaultValue?: number | null;
  min?: number;
  max?: number;
  /** What a press adds. With it a typed number goes to the nearest step from `min` when focus leaves. Without it a press adds 1 and a typed number stays as it is. */
  step?: number;
  /** What Page Up, Page Down and Shift with an arrow move by. Ten steps unless said. */
  largeStep?: number;
  /** How the number shows and is read, `{ style: 'currency', currency: 'USD' }` for one. A percent is a fraction: 50% is 0.5. */
  format?: Intl.NumberFormatOptions;
  /** BCP 47 locale of the digits. Default: the page's, or the browser's. */
  locale?: string;
  /** Text before and after the number, such as a unit. */
  prefix?: string;
  suffix?: string;
  /** Where the step buttons are. `stacked` at the end unless said, `sides` puts one on each side. */
  stepper?: 'stacked' | 'sides' | 'none';
  /** Steps with the mouse wheel while focused. */
  wheel?: boolean;
  size?: FieldSize;
  name?: string;
  /** The id of a form elsewhere on the page. */
  form?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Outside a Field, marks the control as wrong. */
  invalid?: boolean;
  messages?: Partial<NumberInputMessages>;
}

export const NUMBER_INPUT_CSS =
  INPUT_GROUP_CSS +
  '.fs-number{min-width:0;width:100%}.fs-number .fs-input{font-variant-numeric:tabular-nums}' +
  '.fs-number-steps{flex:none;align-self:stretch;display:flex;flex-direction:column;width:26px;margin-block:-1px;margin-inline-end:calc(-1 * var(--fs-field-pad));border-inline-start:1px solid var(--fs-border)}' +
  '.fs-field.fs-input-group .fs-number-steps > .fs-btn{flex:1;width:100%;min-width:0;height:auto;border:0;border-radius:0;transform:none;--fs-icon-size:12px;--_fg:var(--fs-muted-fg)}.fs-number-steps > .fs-btn + .fs-btn{border-block-start:1px solid var(--fs-border)}.fs-input-group:has(> .fs-number-steps){overflow:hidden}' +
  '.fs-number-up{rotate:180deg}' +
  // Two halves of a field are too low for a finger.
  '@media (pointer:coarse){.fs-number-steps{flex-direction:row-reverse;width:72px}.fs-number-steps > .fs-btn + .fs-btn{border-block-start:0;border-inline-end:1px solid var(--fs-border)}}' +
  '.fs-number[data-stepper="sides"] .fs-input{text-align:center}';

/** Without a `step` and a `format`, every digit that was typed shows. The browser rounds at three. */
const PLAIN: Intl.NumberFormatOptions = { maximumFractionDigits: 15 };
export const numberFormat = (props: Pick<NumberInputProps, 'step' | 'format'>): Intl.NumberFormatOptions | undefined => props.format ?? ((props.step ?? 0) > 0 ? undefined : PLAIN);

/** A change the behaviour library is about to make. */
interface NumberChange {
  readonly reason: string;
  readonly event?: Event | undefined;
  cancel(): void;
}
/**
 * Without a `step` the library's own step of 1 is for the buttons alone, so its rounding of what was typed is called
 * off, and this gives true. A number outside `min` and `max` still goes to the nearest that fits.
 */
export function keepTyped(
  props: Pick<NumberInputProps, 'step' | 'min' | 'max' | 'format' | 'locale'>,
  next: number | null,
  change: NumberChange,
  parse: (text: string, locale?: string, format?: Intl.NumberFormatOptions) => number | null,
  pageLocale: (el: Element) => string | undefined,
): boolean {
  const { step, min = -Infinity, max = Infinity } = props;
  if ((step ?? 0) > 0 || change.reason !== 'input-commit' || next === null) return false;
  const at = change.event?.target as HTMLInputElement | null | undefined;
  const input = typeof at?.value === 'string' ? at : undefined;
  const typed = input ? parse(input.value, props.locale ?? pageLocale(input), numberFormat(props)) : next;
  if (typed === null || typed < min || typed > max || (!input && (next === min || next === max))) return false;
  change.cancel();
  return true;
}

export const NUMBER_BUTTON: Attrs = INNER_BUTTON;
