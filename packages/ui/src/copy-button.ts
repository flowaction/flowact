import { BUTTON_CSS, buttonAttrs } from './button.ts';
import { ICON_PATHS } from './glyph.ts';
import { icon } from './icons.ts';
import { adoptWith } from './style.ts';
import type { Attrs, ButtonSize, ButtonVariant } from './types.ts';

/** Every word a copy button puts on screen or into the accessibility tree by itself. */
export interface CopyButtonMessages {
  copy: string;
  copied: string;
  failed: string;
}
export const COPY_BUTTON_MESSAGES: CopyButtonMessages = { copy: 'Copy', copied: 'Copied', failed: 'Copy failed' };

export interface CopyButtonProps {
  /** The text to copy, or what gives it at the press. */
  value: string | (() => string);
  /** `ghost` unless said. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  /** Shows the word beside the icon. */
  showLabel?: boolean;
  messages?: Partial<CopyButtonMessages>;
}

export type CopyState = 'idle' | 'copied' | 'failed';

/** What `useClipboard` takes. */
export interface ClipboardOptions {
  /** What a screen reader hears after a copy. */
  messages?: Partial<Pick<CopyButtonMessages, 'copied' | 'failed'>>;
}

const OWN_CSS = '.fs-copy-mark{display:inline-flex}.fs-copy-mark > :not(:first-child),.fs-copy-mark.is-copied > :first-child,.fs-copy-mark.is-failed > :first-child{display:none}.fs-copy-mark.is-copied > :nth-child(2),.fs-copy-mark.is-failed > :nth-child(3){display:block}.fs-copy-mark.is-copied{color:color-mix(in oklab,var(--fs-success) 72%,var(--fs-fg))}.fs-copy-mark.is-failed{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}';
export const COPY_BUTTON_STYLE: readonly string[] = [BUTTON_CSS, OWN_CSS];
const adopt = adoptWith(...COPY_BUTTON_STYLE);

type Look = { readonly [K in 'variant' | 'size' | 'disabled' | 'showLabel' | 'messages']?: CopyButtonProps[K] | undefined };
const word = (state: CopyState, messages: Look['messages']) => (state === 'idle' ? (messages?.copy ?? COPY_BUTTON_MESSAGES.copy) : (messages?.[state] ?? COPY_BUTTON_MESSAGES[state]));

/** The name stays the same while the mark changes: what happened is read out, not renamed. */
export function copyView(props: Look, state: CopyState): { attrs: Attrs; mark: string; text: string | undefined } {
  return {
    attrs: buttonAttrs({ variant: props.variant ?? 'ghost', size: props.size ?? 'sm', disabled: props.disabled === true, ...(props.showLabel !== true && { label: word('idle', props.messages) }) }),
    mark: `fs-copy-mark is-${state}`,
    text: props.showLabel === true ? word(state, props.messages) : undefined,
  };
}

/** The three marks. Which one shows follows the class. */
export function mountCopy(el: Element | null | undefined): void {
  if (!el) return;
  adopt(el);
  el.replaceChildren(icon(el, 'check', { check: ICON_PATHS.copy }), icon(el, 'check'), icon(el, 'x'));
}

/** Writes to the clipboard, and the old way on a page without https, where browsers offer no clipboard. */
async function write(text: string, button: Element): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const doc = button.ownerDocument;
    const field = doc.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    // Beside the button, since a modal dialog lets nothing outside it be selected.
    button.after(field);
    field.select();
    const done = doc.execCommand('copy');
    field.remove();
    (button as HTMLElement).focus({ preventScroll: true });
    return done;
  }
}

export interface Copier {
  /** Copies `text`, says how it went, and gives whether the browser let it. */
  copy(text: string, button?: Element): Promise<boolean>;
  press(button: HTMLElement): Promise<void>;
  stop(): void;
}

/** What a press does. `draw` gets the state, which goes back after two seconds. */
export function createCopier(read: () => { value?: CopyButtonProps['value']; messages?: CopyButtonProps['messages'] | undefined }, draw: (state: CopyState) => void, say: (text: string) => void, onCopy?: (done: boolean) => void): Copier {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const copier: Copier = {
    async copy(text, button = document.activeElement ?? document.body) {
      const done = await write(text, button);
      const state = done ? 'copied' : 'failed';
      draw(state);
      say(word(state, read().messages));
      onCopy?.(done);
      clearTimeout(timer);
      timer = setTimeout(() => draw('idle'), 2000);
      return done;
    },
    async press(button) {
      const { value = '' } = read();
      await copier.copy(typeof value === 'function' ? value() : value, button);
    },
    stop: () => clearTimeout(timer),
  };
  return copier;
}
