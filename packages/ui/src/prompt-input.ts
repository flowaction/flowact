import { BUTTON_CSS, buttonAttrs } from './button.ts';
import { ATTACHMENT_STYLE, fileDetail, type AttachmentMessages, type AttachmentProps } from './attachment.ts';
import { ICON_PATHS } from './glyph.ts';
import { icon } from './icons.ts';
import { INPUT_GROUP_CSS } from './input.ts';
import { adoptWith } from './style.ts';
import type { Attrs, Loose } from './types.ts';

export type FileRejectionReason = 'file-type' | 'file-too-large' | 'file-too-small' | 'too-many-files';
export interface RejectedFile {
  readonly file: File;
  readonly reasons: readonly (FileRejectionReason | (string & {}))[];
}
export interface PromptFileChange {
  readonly added: readonly File[];
  readonly removed: readonly File[];
  readonly rejected: readonly RejectedFile[];
}

/** Every word a prompt input puts on screen or into the accessibility tree by itself. */
export interface PromptInputMessages extends AttachmentMessages {
  send: string;
  stop: string;
  attach: string;
  /** The name of the list of files. */
  files: string;
  /** What stands under a file's name. */
  detail: (file: File) => string;
  /** Read out after files came or went. */
  changed: (change: PromptFileChange) => string;
}

const names = (files: readonly File[]) => files.map((file) => file.name).join(', ');
export const PROMPT_INPUT_MESSAGES: Omit<PromptInputMessages, keyof AttachmentMessages> = {
  send: 'Send',
  stop: 'Stop',
  attach: 'Attach files',
  files: 'Attachments',
  detail: fileDetail,
  changed: ({ added, removed, rejected }) => [added.length && `Added ${names(added)}.`, removed.length && `Removed ${names(removed)}.`, rejected.length && `Not accepted: ${names(rejected.map((one) => one.file))}.`].filter(Boolean).join(' '),
};

export interface PromptMessage {
  readonly text: string;
  readonly files: readonly File[];
}

export interface PromptInputProps {
  /** The accessible name of the text field. */
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /**
   * Gets the text and the files, and the field empties after. Return a promise that settles once the message is taken:
   * the field waits for it, sends nothing else until then, and keeps everything when it is rejected. Never while it is
   * busy, there is nothing to send, or a file is on its way by `fileState`.
   */
  onSubmit?: (message: PromptMessage) => void | Promise<unknown>;
  /** An answer is being made: the send button stops it instead. Typing goes on. */
  busy?: boolean;
  onStop?: () => void;
  /** `enter` sends with Enter and breaks the line with Shift+Enter. `mod+enter` sends with Ctrl or Command and Enter. */
  submitOn?: 'enter' | 'mod+enter';
  placeholder?: string;
  /** The name the text submits under in a form around it. */
  name?: string;
  disabled?: boolean;
  /** 1 unless said. */
  minRows?: number;
  /** 8 unless said. A longer text scrolls inside. */
  maxRows?: number;
  /** Takes files: a button, a drop on the box, and a paste. */
  attach?: boolean;
  files?: readonly File[];
  defaultFiles?: readonly File[];
  onFilesChange?: (files: File[]) => void;
  /** As the `accept` of a file input. */
  accept?: string;
  maxFiles?: number;
  /** In bytes. */
  maxSize?: number;
  onReject?: (rejected: readonly RejectedFile[]) => void;
  /** How the upload of a file goes, for an app that starts it before sending. */
  fileState?: (file: File) => Pick<AttachmentProps, 'state' | 'progress' | 'detail'> | undefined;
  messages?: Partial<PromptInputMessages>;
}

/** Undefined takes the default, so a framework may hand on what nobody set. */
export const promptWords = (messages: Partial<PromptInputMessages> | undefined): typeof PROMPT_INPUT_MESSAGES => ({ ...PROMPT_INPUT_MESSAGES, ...messages });

/** The library marks the box a file is held over. This is the one rule that reads it. */
const DRAG_CSS = '.fs-prompt[data-dragging]{border-style:dashed;border-color:var(--fs-primary);background:color-mix(in oklab,var(--fs-primary) 8%,var(--fs-field-bg))}';
const OWN_CSS =
  '.fs-field.fs-prompt{flex-direction:column;align-items:stretch;gap:6px;height:auto;padding:8px;border-radius:var(--fs-radius-card);cursor:text}.fs-prompt-root{width:100%;min-width:0}.fs-prompt:has(.fs-prompt-text:disabled){opacity:.5;cursor:not-allowed}' +
  '.fs-field.fs-prompt:focus-within:not(:has(textarea:focus)){--_focus:0 0 #0000;border-color:var(--fs-field-border);border-bottom-color:var(--fs-field-border-bottom)}' +
  '.fs-prompt-text.fs-prompt-text{box-sizing:border-box;width:100%;min-height:calc(var(--_min,1) * 1lh + 8px);max-height:calc(var(--_max,8) * 1lh + 8px);margin:0;padding:4px 6px;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:1.5;resize:none;box-shadow:none}@supports (-webkit-touch-callout:none){.fs-prompt-text.fs-prompt-text{font-size:16px}}' +
  '.fs-prompt-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;cursor:default}.fs-prompt-send{margin-inline-start:auto}.fs-prompt-send[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-prompt-files{display:flex;flex-wrap:wrap;gap:8px}.fs-prompt-files:empty{display:none}.fs-prompt-files > .fs-attach{outline:none}.fs-prompt-files > .fs-attach:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  '.fs-prompt-mark{display:inline-flex}.fs-prompt-mark.is-stop > .fs-icon,.fs-prompt-mark:not(.is-stop) > i{display:none}.fs-prompt-mark > i{width:10px;height:10px;border-radius:2px;background:currentColor}@media (forced-colors:active){.fs-prompt-mark > i{forced-color-adjust:none;background:ButtonText}}';
export const PROMPT_INPUT_STYLE: readonly string[] = [INPUT_GROUP_CSS, BUTTON_CSS, ...ATTACHMENT_STYLE, OWN_CSS, DRAG_CSS];

/** Whether there is nothing to send now: no text and no file, one still on its way, or the last message not taken yet. */
export const promptBlocked = (props: Pick<Loose<PromptInputProps>, 'fileState'>, text: string, files: readonly File[], sending: boolean): boolean =>
  sending || (text.trim() === '' && files.length === 0) || files.some((file) => ['uploading', 'processing'].includes(props.fileState?.(file)?.state ?? ''));

/** One button for both, so the focus on it stays when an answer starts. One that cannot send says so and keeps the focus too. */
export function promptSend(props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'messages'>, blocked: boolean): { attrs: Attrs; mark: string } {
  const words = promptWords(props.messages);
  const busy = props.busy === true;
  return {
    attrs: { ...buttonAttrs({ variant: busy ? 'secondary' : 'primary', size: 'sm', label: busy ? words.stop : words.send, disabled: props.disabled === true }), 'aria-disabled': !busy && blocked ? 'true' : undefined },
    mark: busy ? 'fs-prompt-mark is-stop' : 'fs-prompt-mark',
  };
}

/** The arrow and the square. Which one shows follows the class. */
export function mountSend(el: Element | null | undefined): void {
  if (!el) return;
  el.replaceChildren(icon(el, 'arrow-up'), el.ownerDocument.createElement('i'));
}
export function mountClip(el: Element | null | undefined): void {
  if (el) el.replaceChildren(icon(el, 'check', { check: ICON_PATHS.paperclip }));
}

/** The behaviour library's controllers, as far as they are used here. */
export interface PromptText {
  getValue(): string;
  setValue(value: string): unknown;
  clear(): unknown;
  focus(): void;
}
export interface PromptFiles {
  getValue(): readonly File[];
  setValue(files: readonly File[]): unknown;
  clear(): unknown;
}

/** Which prompts wait for the promise of `onSubmit`. A second key may come before the framework has drawn the first. */
const waiting = new WeakSet<PromptText>();
/** Sends what is there and empties the fields, at once or when the promise of `onSubmit` says that it went. `sending` hears of the wait. */
export function sendPrompt(text: PromptText, files: PromptFiles, props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'onSubmit' | 'fileState'>, sending: (on: boolean) => void): void {
  const message = { text: text.getValue(), files: [...files.getValue()] };
  if (props.busy || props.disabled || promptBlocked(props, message.text, message.files, waiting.has(text))) return;
  const answer = props.onSubmit?.(message);
  if (typeof answer?.then !== 'function') {
    text.clear();
    files.clear();
    return;
  }
  waiting.add(text);
  sending(true);
  // Nothing catches a rejection here: a message that did not go out must not pass in silence.
  void answer
    .then(() => {
      // Nothing when the component has left meanwhile. What was typed or picked since stays.
      const now = text.getValue() as string | undefined;
      if (now?.startsWith(message.text)) text.setValue(now.slice(message.text.length));
      const held = files.getValue() as readonly File[] | undefined;
      if (held?.length) files.setValue(held.filter((file) => !message.files.includes(file)));
    })
    .finally(() => {
      waiting.delete(text);
      sending(false);
    });
}

/** A press of the button. The second press of a double click must not stop what the first one started. */
export function pressSend(event: MouseEvent, text: PromptText, files: PromptFiles, props: Pick<Loose<PromptInputProps>, 'busy' | 'disabled' | 'onSubmit' | 'onStop' | 'fileState'>, sending: (on: boolean) => void): void {
  if (!props.busy) sendPrompt(text, files, props, sending);
  else if (event.detail < 2) props.onStop?.();
}

/** Keeps the caret, and a phone's keyboard, where they are while the button is pressed. */
export const keepFocus = (event: Pick<Event, 'preventDefault'>): void => event.preventDefault();
/** A press on the empty part of the box goes to the text. */
export function pressBox(event: Pick<Event, 'target' | 'currentTarget'>, text: PromptText): void {
  if (event.target === event.currentTarget || (event.target as Element).classList.contains('fs-prompt-bar')) text.focus();
}

/** What a screen reader hears after files came or went. Sending empties the list too, which is not news. */
export const promptChanged = (change: PromptFileChange & { readonly reason: string }, messages: Partial<PromptInputMessages> | undefined): string | null => (change.reason === 'imperative' || change.reason === 'reset' ? null : promptWords(messages).changed(change));

/** A picked file as an attachment. */
export function promptFile(file: File, props: Pick<Loose<PromptInputProps>, 'fileState' | 'messages'>): Loose<AttachmentProps> & { readonly preview: File | undefined } {
  const own = props.fileState?.(file);
  return { name: file.name, size: 'sm', state: own?.state, progress: own?.progress, detail: own?.detail ?? promptWords(props.messages).detail(file), messages: props.messages, preview: file.type.startsWith('image/') ? file : undefined };
}

export const adoptPrompt: (el: Element | null | undefined) => void = adoptWith(...PROMPT_INPUT_STYLE);
