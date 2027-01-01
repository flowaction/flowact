// What the shell components need of the page: its width, its keys and whether a press on a link is a plain one.

import { activeIn, rootOf } from '@flowact/dom/internal';

/** Calls `changed` with whether the window is narrower than `below` px, now and when it turns. 0 is never. Gives the way to stop. */
export function watchNarrow(below: number, changed: (narrow: boolean) => void): () => void {
  if (below <= 0) {
    changed(false);
    return () => {};
  }
  const query = matchMedia(`(width < ${below}px)`);
  const tell = () => changed(query.matches);
  tell();
  query.addEventListener('change', tell);
  return () => query.removeEventListener('change', tell);
}

/** Whether a press writes a character where the focus is. */
function writes(event: KeyboardEvent): boolean {
  if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return false;
  return (event.composedPath()[0] as Partial<Element>).matches?.(':read-write,select') === true;
}

/** Runs `run` when the keys of a shortcut are pressed anywhere on the page, unless what has focus used them or a person is typing them. `keys` is read on every press. */
export function listenShortcut(keys: () => string | false | undefined, matches: (event: KeyboardEvent, shortcut: string) => boolean, run: () => void): () => void {
  const press = (event: KeyboardEvent) => {
    const shortcut = keys();
    if (!shortcut || event.defaultPrevented || event.repeat || event.isComposing || writes(event) || !matches(event, shortcut)) return;
    event.preventDefault();
    run();
  };
  document.addEventListener('keydown', press);
  return () => document.removeEventListener('keydown', press);
}

/** False for a press that opens a new tab or window, which is the browser's. */
export function plainPress(event: Event): boolean {
  const { button = 0, metaKey, ctrlKey, shiftKey, altKey } = event as MouseEvent;
  return button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey;
}

const STOPS = ':is(input,button,select,textarea,a[href],[tabindex]):not(:disabled,[tabindex="-1"],[aria-hidden="true"],[type="hidden"])';
/** Sends `focus()` of the element around a control on to the control, `to` or else its first Tab stop: that element is what a ref holds. Gives the way to stop. */
export function focusInside(root: HTMLElement, to = (options?: FocusOptions) => root.querySelector<HTMLElement>(STOPS)?.focus(options)): () => void {
  root.focus = to;
  return () => void Reflect.deleteProperty(root, 'focus');
}

/** What a Field calls with its name, by the input that holds the value of a control made of several. */
export const FIELD_NAMES = new WeakMap<Element, (name: string | undefined) => void>();

/**
 * What has the focus, asked in the tree of `el` and then in the trees around it, with the element that stands for `el`
 * there: `el` itself or the host it is drawn in. Null when nothing on the page has it.
 */
export function focusAround(el: Element): readonly [now: Element | null, at: Element] {
  let at = el;
  for (;;) {
    const now = activeIn(at);
    const { host } = rootOf(at) as Partial<ShadowRoot>;
    if (now || !host) return [now, at];
    at = host;
  }
}
