/** The smallest control of one's own: an element with `contenteditable`, made part of the Field around it. */
import { connectControl } from '@flowact/ui';

export function connectBox(el: HTMLElement): () => void {
  const field = connectControl({
    el,
    read: () => el.innerText.trim(),
    write: (text) => void (el.textContent = text),
    setDisabled: (disabled) => void (el.contentEditable = String(!disabled)),
  });
  el.addEventListener('input', field.changed);
  return () => {
    el.removeEventListener('input', field.changed);
    field.destroy();
  };
}
