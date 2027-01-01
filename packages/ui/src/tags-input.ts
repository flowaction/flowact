// Free tags in a field. The behaviour library has none, so the whole of it is here: the frameworks render the field with
// its text input, and this adds the tags before it.
import { activeIn } from '@flowact/dom/internal';
import { INNER_BUTTON, INPUT_GROUP_CSS, type FieldSize } from './input.ts';
import { icon } from './icons.ts';
import { adoptWith } from './style.ts';
import { createStore, fillStore, keepsFocus, onReset, STORE_CSS } from './submit.ts';

export interface TagsInputMessages {
  /** The name of the list of tags. */
  tags: string;
  remove: (tag: string) => string;
  clear: string;
  /** Read out after a change, or after a tag was not taken. */
  added: (tag: string) => string;
  removed: (tag: string) => string;
  duplicate: (tag: string) => string;
  full: (max: number) => string;
  refused: (tag: string) => string;
}
export const TAGS_INPUT_MESSAGES: TagsInputMessages = {
  tags: 'Tags',
  remove: (tag) => `Remove ${tag}`,
  clear: 'Clear all',
  added: (tag) => `${tag} added`,
  removed: (tag) => `${tag} removed`,
  duplicate: (tag) => `${tag} is already there`,
  full: (max) => `No more than ${max}`,
  refused: (tag) => `${tag} is not allowed`,
};

export interface TagsInputProps {
  value?: readonly string[];
  /** The tags it starts with. A form reset comes back to them. */
  defaultValue?: readonly string[];
  /** Characters that end a tag, besides Enter. A comma unless said. Pasted text is split at them and at new lines. */
  separators?: readonly string[];
  /** The most tags. */
  max?: number;
  /** Takes the same tag twice. */
  duplicates?: boolean;
  /** False refuses a tag, and a text takes its place. */
  validate?: (tag: string) => boolean | string;
  /** Makes a tag of what is typed when focus leaves. True unless said. */
  addOnBlur?: boolean;
  /** A button that takes all tags away. */
  clearable?: boolean;
  placeholder?: string;
  size?: FieldSize;
  /** Each tag is sent under it. */
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Outside a Field, marks the control as wrong. */
  invalid?: boolean;
  messages?: Partial<TagsInputMessages>;
}
/** What a framework package hands over on every render. */
export interface TagsInputState extends TagsInputProps {
  onChange?: ((value: string[]) => void) | undefined;
}
export interface TagsHandle {
  /** Takes what the last render said. Also puts back tags the app did not accept. */
  update(state: TagsInputState): void;
  destroy(): void;
}

/** The props the wrappers read. The rest goes to the text input. */
export const TAGS_INPUT_PROPS = [
  'value', 'defaultValue', 'onChange', 'separators', 'max', 'duplicates', 'validate', 'addOnBlur', 'clearable', 'placeholder', 'size', 'name', 'form', 'required', 'disabled', 'readOnly', 'invalid', 'messages',
] as const;

export const TAGS_INPUT_CLASS = 'fs-field fs-input-group fs-tags';
export const TAGS_INPUT_CSS =
  INPUT_GROUP_CSS +
  STORE_CSS +
  '.fs-field.fs-tags{position:relative;flex-wrap:wrap;gap:4px;height:auto;min-height:var(--fs-control-md);padding-block:4px}.fs-field.fs-tags[data-size="sm"]{height:auto;min-height:var(--fs-control-sm);padding-block:2px}.fs-field.fs-tags[data-size="lg"]{height:auto;min-height:var(--fs-control-lg)}.fs-tags > .fs-input{flex:1 1 64px;height:24px}.fs-tags:has(.fs-tag) > .fs-input::placeholder{color:transparent}' +
  '.fs-tags-list{display:contents}.fs-field.fs-tags:has(.fs-tag){padding-inline-start:4px}' +
  // Inside the field only: Tag has the same class and a look of its own.
  '.fs-tags .fs-tag{display:inline-flex;align-items:center;max-width:100%;min-width:0;height:24px;padding-inline-start:8px;border-radius:var(--fs-radius-item);background:var(--fs-secondary-bg,var(--fs-muted));box-shadow:inset 0 0 0 1px var(--fs-border);color:var(--fs-fg);font-size:calc(var(--fs-control-font-size) - 1px);line-height:1;cursor:default}.fs-tags .fs-tag > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.4}.fs-tags .fs-tag:not(:has(button)){padding-inline-end:8px}' +
  '.fs-input-group .fs-tag > .fs-btn{--_h:24px;--fs-icon-size:12px;--_fg:var(--fs-muted-fg);border:0;margin:0}.fs-tags .fs-tag:has(:focus){box-shadow:var(--fs-focus-ring)}.fs-tags .fs-tag > .fs-btn:focus{--_focus:0 0 #0000}.fs-tags .fs-tag.is-same{background:var(--fs-warning-subtle)}' +
  '@media (forced-colors:active){.fs-tags .fs-tag{outline:1px solid ButtonText;outline-offset:-1px}.fs-tags .fs-tag:has(:focus){outline:2px solid Highlight}}';
const adopt = adoptWith(TAGS_INPUT_CSS);

const same = (a: readonly string[] | undefined, b: readonly string[] | undefined): boolean => a === b || (a?.length === b?.length && a?.every((one, i) => one === b?.[i]) === true);

export function mountTagsInput(root: HTMLElement, first: TagsInputState): TagsHandle {
  adopt(root);
  const doc = root.ownerDocument;
  const input = root.querySelector('input') as HTMLInputElement;
  const list = doc.createElement('span');
  list.className = 'fs-tags-list';
  list.setAttribute('role', 'list');
  input.before(list);
  const status = doc.createElement('span');
  status.className = 'fs-unseen';
  status.setAttribute('role', 'status');
  const clear = doc.createElement('button');
  dressButton(clear);
  const store = createStore(root, true, () => input.focus());
  root.append(clear, status);

  let state = first;
  let current: readonly string[] = first.value ?? first.defaultValue ?? [];
  let drawn: readonly string[] | undefined;
  let ownRequired = false;
  /** The name a Field put on the input, which is taken off it at once. */
  let fieldName: string | null = null;
  /** The tags that were there already when they were typed again. */
  let marked: ReadonlySet<string> = new Set();

  const say = () => ({ ...TAGS_INPUT_MESSAGES, ...state.messages });
  const locked = () => input.disabled || input.matches(':disabled') || state.readOnly === true;
  const separators = () => state.separators ?? [','];
  const buttons = () => [...list.querySelectorAll('button')];

  function dressButton(button: HTMLButtonElement) {
    button.type = 'button';
    button.className = 'fs-btn';
    button.tabIndex = -1;
    for (const [name, value] of Object.entries(INNER_BUTTON)) button.setAttribute(name, value === true ? '' : String(value));
    button.append(icon(root, 'x'));
  }

  let lockedNow: boolean | undefined;
  function draw(notify: boolean) {
    const off = locked();
    const changed = !same(drawn, current);
    if (changed || off !== lockedNow) {
      const { remove } = say();
      // Limit: every tag is drawn again on a change. Keep the ones that stay if a field ever holds thousands.
      const focused = buttons().findIndex((button) => button.matches(':focus'));
      list.replaceChildren(
        ...current.map((tag) => {
          const item = doc.createElement('span');
          item.className = 'fs-tag';
          item.setAttribute('role', 'listitem');
          const text = doc.createElement('span');
          text.textContent = tag;
          item.append(text);
          if (!off) {
            const button = doc.createElement('button');
            dressButton(button);
            button.setAttribute('aria-label', remove(tag));
            item.append(button);
          }
          return item;
        }),
      );
      if (focused >= 0) focusTag(focused);
    }
    drawn = current;
    mark();
    lockedNow = off;
    list.hidden = current.length === 0;
    if (current.length === 0) list.setAttribute('role', 'none');
    else list.setAttribute('role', 'list');
    list.setAttribute('aria-label', say().tags);
    // Its faded tags are off, not hard to read.
    if (input.matches(':disabled')) list.setAttribute('aria-disabled', 'true');
    else list.removeAttribute('aria-disabled');
    clear.hidden = off || state.clearable !== true || current.length === 0;
    clear.setAttribute('aria-label', say().clear);
    if (changed) {
      fillStore(store, current);
      if (notify) store.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  const mark = () => [...list.children].forEach((item, at) => item.classList.toggle('is-same', marked.has(drawn?.[at] ?? '')));

  function dress() {
    // A Field names and disables the input. The name belongs to the values, not to the text being typed.
    const given = input.getAttribute('name');
    if (given !== null) {
      fieldName = given;
      input.removeAttribute('name');
    }
    store.name = state.name ?? fieldName ?? '';
    if (state.form === undefined) store.removeAttribute('form');
    else store.setAttribute('form', state.form);
    if (state.required === true) {
      // Written again, even the same mark is a change to the observer below, which calls this.
      if (!store.required) store.required = true;
      ownRequired = true;
    } else if (ownRequired) store.required = ownRequired = false;
    store.disabled = input.disabled;
    if (store.required) input.setAttribute('aria-required', 'true');
    else input.removeAttribute('aria-required');
  }

  function commit(next: readonly string[]) {
    // Also when the app owns the value: a second tag may come before it draws. `update` puts back what it says.
    current = next;
    state.onChange?.([...next]);
    if (state.value === undefined) draw(true);
  }

  const split = (text: string): string[] => {
    let parts = text.split(/[\n\r\t]+/);
    for (const one of separators()) parts = parts.flatMap((part) => part.split(one));
    return parts.map((part) => part.trim()).filter(Boolean);
  };

  /** Takes what it can and gives back what it could not. */
  function add(text: string): string {
    const next = [...current];
    const left: string[] = [];
    const twins = new Set<string>();
    const news: string[] = [];
    const words = say();
    for (const part of split(text)) {
      const checked = state.validate?.(part) ?? true;
      const tag = typeof checked === 'string' ? checked : part;
      const twice = state.duplicates !== true && next.includes(tag);
      const full = state.max !== undefined && next.length >= state.max;
      if (checked === false || twice || full) {
        left.push(part);
        news.push(checked === false ? words.refused(part) : twice ? words.duplicate(tag) : words.full(state.max as number));
        if (twice) twins.add(tag);
      } else {
        next.push(tag);
        news.push(words.added(tag));
      }
    }
    if (news.length) status.textContent = news.join('. ');
    marked = twins;
    if (next.length > current.length) commit(next);
    return left.join(separators()[0] ?? ' ');
  }
  /** With an event, so whatever else follows the text knows. */
  function write(text: string) {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /** The marks last until the next edit, which this is not. */
  function take(text: string) {
    const left = add(text);
    const twins = marked;
    write(left);
    marked = twins;
    mark();
  }
  function addTyped() {
    if (input.value.trim() !== '') take(input.value);
  }
  function remove(at: number) {
    const tag = current[at];
    if (tag === undefined || locked()) return;
    status.textContent = say().removed(tag);
    commit(current.filter((_, i) => i !== at));
  }
  /** After a removal by key, focus goes to the tag that took the place, else to the text. */
  const focusTag = (at: number) => (buttons()[at] ?? input).focus();

  /** The key belongs to the input method. WebKit ends the composition first and says so only through the old code. */
  const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;
  const onKey = (e: KeyboardEvent) => {
    if (composing(e)) return;
    // This key says where focus goes now, not a removal that still waits for its frame.
    moveTo = undefined;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || locked()) return;
    if (e.target === input) {
      const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
      if ((e.key === 'Enter' || separators().includes(e.key)) && input.value.trim() !== '') {
        e.preventDefault();
        addTyped();
      } else if (separators().includes(e.key)) e.preventDefault();
      // Holding the key down stops at the text.
      else if (e.key === 'Backspace' && input.value === '' && !e.repeat) remove(current.length - 1);
      else if (atStart && e.key === (rtl() ? 'ArrowRight' : 'ArrowLeft') && current.length) {
        e.preventDefault();
        focusTag(current.length - 1);
      }
      return;
    }
    const at = buttons().indexOf(e.target as HTMLButtonElement);
    if (at < 0) return;
    const back = rtl() ? 'ArrowRight' : 'ArrowLeft';
    const on = rtl() ? 'ArrowLeft' : 'ArrowRight';
    const to = { [back]: Math.max(at - 1, 0), [on]: at + 1, Home: 0, End: current.length }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      focusTag(to);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      moveTo = e.key === 'Delete' ? at : Math.max(at - 1, 0);
      remove(at);
      settle();
    } else if (e.key.length === 1 && e.key !== ' ') input.focus();
  };
  let moveTo: number | undefined;
  const settle = () => {
    // The app that owns the value may draw later.
    requestAnimationFrame(() => {
      if (moveTo !== undefined) focusTag(moveTo);
      moveTo = undefined;
    });
  };
  const rtl = () => getComputedStyle(root).direction === 'rtl';

  /** Screen keyboards send no key, so a separator is also looked for in the text. */
  const onInput = (e: Event) => {
    marked = new Set();
    mark();
    if ((e as InputEvent).isComposing || !(e as InputEvent).inputType || locked()) return;
    const text = input.value;
    if (separators().some((one) => text.endsWith(one))) addTyped();
  };
  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (locked() || !(/[\n\r\t]/.test(text) || separators().some((one) => text.includes(one)))) return;
    e.preventDefault();
    const from = input.selectionStart ?? input.value.length;
    take(input.value.slice(0, from) + text + input.value.slice(input.selectionEnd ?? from));
  };
  const onLeave = (e: FocusEvent) => {
    if (state.addOnBlur !== false && e.target === input && !keepsFocus(e) && !root.contains(e.relatedTarget as Node | null) && !locked()) addTyped();
  };
  /** Focus stays in the text: leaving it would add the tag and draw the pressed button away before its click. */
  const onDown = (e: MouseEvent) => {
    if ((e.target as Element).closest('button')) e.preventDefault();
  };
  const onClick = (e: MouseEvent) => {
    const button = (e.target as Element).closest('button');
    if (button === clear) {
      write('');
      commit([]);
      return input.focus();
    }
    const at = button ? buttons().indexOf(button) : -1;
    if (at >= 0) {
      const inside = root.contains(activeIn(root));
      remove(at);
      // Not on a touch that only took a tag away: it would open the keyboard.
      if (inside) input.focus();
    } else if (e.target === root || e.target === list) input.focus();
  };

  root.addEventListener('keydown', onKey);
  root.addEventListener('focusout', onLeave);
  root.addEventListener('mousedown', onDown);
  root.addEventListener('click', onClick);
  input.addEventListener('input', onInput);
  input.addEventListener('paste', onPaste);
  const stopReset = onReset(root, () => store.form, () => {
    if (input.value !== '') write('');
    const next = state.defaultValue ?? [];
    if (same(next, current)) return;
    current = next;
    state.onChange?.([...next]);
    if (state.value === undefined) draw(false);
  });
  const watch = new MutationObserver(() => {
    dress();
    draw(false);
  });
  watch.observe(input, { attributes: true, attributeFilter: ['name', 'disabled'] });
  watch.observe(store, { attributes: true, attributeFilter: ['required'] });
  dress();
  draw(false);

  return {
    update(next) {
      const relabel = next.messages !== state.messages;
      state = next;
      if (next.value !== undefined) current = next.value;
      if (relabel) lockedNow = undefined;
      dress();
      draw(true);
    },
    destroy() {
      watch.disconnect();
      stopReset();
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('focusout', onLeave);
      root.removeEventListener('mousedown', onDown);
      root.removeEventListener('click', onClick);
      input.removeEventListener('input', onInput);
      input.removeEventListener('paste', onPaste);
      for (const el of [list, store, clear, status]) el.remove();
    },
  };
}
