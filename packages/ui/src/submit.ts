// What a control sends with its form, where that is not what its native input holds: nothing while it is empty, and one
// entry per value. The library's inputs send an empty text, an empty file, or two numbers in one text.
import { activeIn } from '@flowact/dom/internal';

/** Two of these controls under one name each take out only what their own input put in. */
export function submitAs(root: HTMLElement, values: (input: HTMLInputElement) => readonly string[] | undefined): () => void {
  // The form may be elsewhere on the page, by id. `formdata` bubbles.
  const page = root.getRootNode();
  const onData = (event: Event) => {
    const { formData } = event as FormDataEvent;
    // Svelte and Angular put the library's hidden input right after the root.
    const after = root.nextElementSibling;
    for (const input of [...root.querySelectorAll<HTMLInputElement>('input[name]'), ...(after?.matches('input[type="hidden"][name]') ? [after as HTMLInputElement] : [])]) {
      if (input.form !== event.target || input.name === '' || input.matches(':disabled')) continue;
      const next = values(input);
      if (!next) continue;
      const all = [...formData];
      const at = all.findIndex(([name, one]) => name === input.name && (typeof one === 'string' ? one === input.value : one.size === 0 && one.name === ''));
      if (at < 0) continue;
      all.splice(at, 1, ...next.map((one): [string, string] => [input.name, one]));
      // All of it again, so every entry stays in the order of the page.
      for (const [name] of all) formData.delete(name);
      formData.delete(input.name);
      for (const [name, one] of all) formData.append(name, one);
    }
  };
  page.addEventListener('formdata', onData);
  return () => page.removeEventListener('formdata', onData);
}

/** An input with nothing in it sends nothing. */
export const submitFilled = (root: HTMLElement): (() => void) =>
  submitAs(root, (input) => ((input.type === 'file' ? input.files?.length === 0 : input.value === '') ? [] : undefined));

/** Whether a `focusout` came from the window losing focus: the control still has it, and gets it back with the window. */
export const keepsFocus = (event: FocusEvent): boolean => {
  const el = event.target as Element;
  return event.relatedTarget === null && activeIn(el) === el;
};

/** Runs after a form this control belongs to was reset. */
export function onReset(root: HTMLElement, form: () => HTMLFormElement | null | undefined, run: () => void): () => void {
  const page = root.getRootNode();
  const listen = (event: Event) => {
    if (event.target !== form()) return;
    // The native inputs change after the event, and a listener may still stop it.
    setTimeout(() => !event.defaultPrevented && run());
  };
  page.addEventListener('reset', listen);
  return () => page.removeEventListener('reset', listen);
}

/** Holds what the browser checks and sends for a control that has no native input of its own. Not seen, not reached by Tab. */
export function createStore(root: HTMLElement, multiple: boolean, focus: () => void): HTMLSelectElement {
  const store = root.ownerDocument.createElement('select');
  store.multiple = multiple;
  store.className = 'fs-store';
  store.tabIndex = -1;
  store.setAttribute('aria-hidden', 'true');
  // The browser takes focus here for a missing required value.
  store.focus = focus;
  store.addEventListener('focus', focus);
  root.append(store);
  return store;
}
export function fillStore(store: HTMLSelectElement, values: readonly string[]): void {
  store.replaceChildren(
    ...values.map((value) => {
      const option = store.ownerDocument.createElement('option');
      option.value = value;
      // The default too, or a reset of the form would leave none chosen.
      option.defaultSelected = option.selected = true;
      return option;
    }),
  );
}

export const STORE_CSS =
  '.fs-store{position:absolute;inset-block-end:0;inset-inline-start:0;width:1px;height:1px;margin:0;padding:0;border:0;opacity:0;pointer-events:none;appearance:none}' +
  '.fs-unseen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';
