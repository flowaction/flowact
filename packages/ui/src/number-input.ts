import { numberReader, type NumberReader } from '@flowact/export';
import { FIELD_MESSAGES, REFUSED, type Refusal } from './field.ts';
import { INNER_BUTTON, INPUT_GROUP_CSS, type FieldSize } from './input.ts';
import { submitFilled } from './submit.ts';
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
type Typed = Pick<NumberInputProps, 'step' | 'min' | 'max' | 'format' | 'locale'>;
type Parse = (text: string, locale?: string, format?: Intl.NumberFormatOptions) => number | null;
type PageLocale = (el: Element) => string | undefined;

const readers = new Map<string | undefined, NumberReader>();
/** True for digits the locale does not write that way. The library leaves out every group separator, so it takes `1,5` in `en-US` for 15. */
function misread(text: string, locale: string | undefined): boolean {
  let reader = readers.get(locale);
  if (!reader) readers.set(locale, (reader = numberReader(locale)));
  const found = reader.read(text);
  return found !== undefined && found.value === undefined;
}

/**
 * Keeps a typed number as it is. Digits the locale does not write that way change nothing. Without a `step` the
 * library's own step of 1 is for the buttons alone, so its rounding of what was typed is called off. True for a change
 * that was called off. A number outside `min` and `max` still goes to the nearest that fits, which `mountNumber` says.
 */
export function keepTyped(props: Typed, next: number | null, change: NumberChange, parse: Parse, pageLocale: PageLocale): boolean {
  const { step, min = -Infinity, max = Infinity } = props;
  if (next === null) return false;
  const at = change.event?.target as HTMLInputElement | null | undefined;
  const input = typeof at?.value === 'string' ? at : undefined;
  if (change.reason === 'input-change' && input && misread(input.value, props.locale ?? pageLocale(input))) {
    change.cancel();
    return true;
  }
  if ((step ?? 0) > 0 || change.reason !== 'input-commit') return false;
  const typed = input ? parse(input.value, props.locale ?? pageLocale(input), numberFormat(props)) : next;
  if (typed === null || typed < min || typed > max || (!input && (next === min || next === max))) return false;
  change.cancel();
  return true;
}

const setValue = (input: HTMLInputElement, text: string): void => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, text);

/**
 * Attaches a mounted NumberInput. A typed number that does not fit goes to the nearest that does, and one that cannot be
 * read is taken out, when Enter is pressed or the focus leaves. The same press may send the form, and then nobody would
 * have seen the change: so the input is invalid, with the reason, until the next press.
 */
export function mountNumber(root: HTMLElement, read: () => Typed, parse: Parse, pageLocale: PageLocale): () => void {
  const page = root.ownerDocument;
  const stop = submitFilled(root);
  /** The input that was typed in, until what is in it is taken. */
  let typed: HTMLInputElement | undefined;
  let release: (() => void) | undefined;

  const hold = (input: HTMLInputElement, why: Refusal, limit = ''): void => {
    if (input.validity.customError) return;
    if (limit) input.setAttribute(why === 'rangeUnderflow' ? 'min' : 'max', limit);
    const text = FIELD_MESSAGES[why];
    const said = typeof text === 'string' ? text : text(input);
    input.setAttribute(REFUSED, why);
    input.setCustomValidity(said);
    let clicks = 0;
    // A screen reader clicks without a press before it. The first click is the one that took the focus away.
    const next = (event: Event) => (event.type !== 'click' || clicks++ > 0) && release?.();
    const events = ['keydown', 'pointerdown', 'click'];
    for (const name of events) page.addEventListener(name, next, true);
    release = () => {
      release = undefined;
      for (const name of events) page.removeEventListener(name, next, true);
      for (const name of ['min', 'max', REFUSED]) input.removeAttribute(name);
      if (input.validationMessage === said) input.setCustomValidity('');
    };
  };

  const onInput = (event: Event): void => {
    // The hidden input that the form sends says so too when it gets its number.
    if ((event.target as HTMLInputElement).type === 'hidden') return;
    release?.();
    typed = event.target as HTMLInputElement;
  };
  const onTaken = (event: Event): void => {
    const input = typed;
    if (!input || event.target !== input || (event.type === 'keydown' && ((event as KeyboardEvent).key !== 'Enter' || (event as KeyboardEvent).isComposing))) return;
    const props = read();
    const { step = 0, min = -Infinity, max = Infinity } = props;
    const locale = props.locale ?? pageLocale(input);
    const format = numberFormat(props);
    if (misread(input.value, locale)) {
      setValue(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      typed = undefined;
      return hold(input, 'badInput');
    }
    typed = undefined;
    const value = parse(input.value, locale, format);
    if (value === null) return;
    const shown = (limit: number): string => new Intl.NumberFormat(locale, format).format(limit);
    const steps = step > 0 ? (value - (min === -Infinity ? 0 : min)) / step : 0;
    if (value < min) hold(input, 'rangeUnderflow', shown(min));
    else if (value > max) hold(input, 'rangeOverflow', shown(max));
    else if (Math.abs(steps - Math.round(steps)) > 1e-9) hold(input, 'stepMismatch');
  };
  // Before the library, which puts its own number in on the same events.
  root.addEventListener('input', onInput, true);
  root.addEventListener('keydown', onTaken, true);
  root.addEventListener('focusout', onTaken, true);
  return () => {
    stop();
    release?.();
    root.removeEventListener('input', onInput, true);
    root.removeEventListener('keydown', onTaken, true);
    root.removeEventListener('focusout', onTaken, true);
  };
}

export const NUMBER_BUTTON: Attrs = INNER_BUTTON;
