// A text in a fixed shape, such as a phone number: the field writes the fixed characters while the person types the rest.
import type { InputProps } from './input.ts';

export interface MaskedInputProps extends InputProps {
  /** `0` takes a digit, `a` a letter and `*` either. Any other character is written by the field, and so is one after a backslash. */
  mask: string;
}

interface Slot {
  /** What it takes. A fixed character has none. */
  readonly takes?: RegExp;
  readonly char: string;
}
const TAKES: Readonly<Record<string, RegExp>> = { '0': /[0-9]/, a: /\p{L}/u, '*': /[\p{L}\p{N}]/u };
const slotsOf = (mask: string): Slot[] =>
  [...mask.matchAll(/\\(.)|(.)/gsu)].map(([, fixed, char]) => {
    const takes = fixed === undefined ? TAKES[char as string] : undefined;
    return { char: (fixed ?? char) as string, ...(takes && { takes }) };
  });

function fit(text: string, mask: string): { shown: string; typed: string } {
  const chars = [...text];
  let [shown, typed, waiting, at] = ['', '', '', 0];
  for (const { takes, char } of slotsOf(mask)) {
    if (!takes) {
      waiting += char;
      // Written at once when the person typed it too, else only before the next character, so Backspace gets past it.
      if (chars[at] === char) {
        at++;
        shown += waiting;
        waiting = '';
      }
      continue;
    }
    while (at < chars.length && !takes.test(chars[at] as string)) at++;
    if (at >= chars.length) break;
    shown += waiting + chars[at];
    typed += chars[at++];
    waiting = '';
  }
  return { shown, typed };
}

/** The text in the shape of the mask: `maskText('0212345678', '00-0000-0000')` is `02-1234-5678`. */
export const maskText = (text: string, mask: string): string => fit(text, mask).shown;
/** Only what the person typed, without the fixed characters. */
export const unmaskText = (text: string, mask: string): string => fit(text, mask).typed;

/** `pattern` lets the browser and a Field refuse a text that is not complete. */
export const maskAttrs = (mask: string): { inputMode: 'numeric' | undefined; pattern: string } => {
  const slots = slotsOf(mask);
  const fixed = (char: string) => char.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  return {
    inputMode: slots.every(({ takes }) => !takes || takes === TAKES['0']) ? 'numeric' : undefined,
    pattern: slots.map(({ takes, char }) => takes?.source ?? fixed(char)).join(''),
  };
};

/** Keeps the text of an input in shape while it is typed, and the caret where it was. */
export function mountMask(input: HTMLInputElement, read: () => string): () => void {
  // Past the setter a framework may have put on the element, or it would not see the change.
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  const shape = (): boolean => {
    const shown = maskText(input.value, read());
    if (shown === input.value) return false;
    const caret = maskText(input.value.slice(0, input.selectionStart ?? input.value.length), read()).length;
    write?.call(input, shown);
    if (input.matches(':focus')) input.setSelectionRange(caret, caret);
    return true;
  };
  // Captured, so whoever else listens on the input reads the text in shape.
  const onInput = (event: Event) => void ((event as InputEvent).isComposing || shape());
  const onComposed = () => void (shape() && input.dispatchEvent(new Event('input', { bubbles: true })));
  input.addEventListener('input', onInput, true);
  input.addEventListener('compositionend', onComposed);
  return () => {
    input.removeEventListener('input', onInput, true);
    input.removeEventListener('compositionend', onComposed);
  };
}
