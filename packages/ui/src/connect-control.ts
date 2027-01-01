// A control of another library inside a Field. The Field already names and describes what has a role it knows, so what
// is left is the value: a select nobody sees holds it, and the browser and the Form check, send and refuse that.
import { controlOf } from './field.ts';
import { FIELD_NAMES } from './page.ts';
import { adoptWith } from './style.ts';
import { createStore, fillStore, onReset, STORE_CSS } from './submit.ts';

/** A control the kit did not draw, such as a text editor. `el`, `read` and `focus` mean what they mean on a `CellEditor` of the Grid, so one object can be both. */
export interface OutsideControl {
  /** The element of the whole control, inside a Field. What takes the text has a role in it, such as `textbox`, or is it. */
  readonly el: HTMLElement;
  /** What the form sends. An empty text is no value, which a required Field refuses. */
  read(): string;
  /** Puts a value in: a reset of the form brings back the one `read` gave when the control was connected. */
  write(value: string): void;
  /** Turns the control off and on with its Field. */
  setDisabled(disabled: boolean): void;
  /** Focuses the control. Default: `el.focus()`. */
  focus?(): void;
}
export interface ConnectedControl {
  /** Call it after every change of the value. */
  changed(): void;
  /** Call it before `el` leaves the page. */
  destroy(): void;
}

const adopt = adoptWith(STORE_CSS);

/** Makes a control of another library part of the Field around it: its name, `required`, `disabled` and errors, and the value, the check and the reset of its form. */
export function connectControl(control: OutsideControl): ConnectedControl {
  const { el } = control;
  const field = el.closest<HTMLElement>('.fs-form-field');
  if (!field) throw new Error('connectControl: put the control in a Field before you connect it');
  adopt(el);
  const store = createStore(field, false, () => (control.focus ? control.focus() : el.focus()));
  store.dataset['connected'] = '';
  // Beside the control, which may be the editing element itself.
  el.after(store);
  // Only a new one: the Field watches the names in it.
  FIELD_NAMES.set(store, (name = '') => {
    if (store.name !== name) store.name = name;
  });

  const first = control.read();
  let value: string | undefined;
  const fill = (next: string) => fillStore(store, (value = next) === '' ? [] : [next]);
  fill(first);

  let off = false;
  // The behaviour library says so on the Field, also for a fieldset around it.
  const follow = () => {
    const next = field.hasAttribute('data-disabled');
    if (next === off) return;
    store.disabled = off = next;
    const target = controlOf(el);
    if (off) target?.setAttribute('aria-disabled', 'true');
    else target?.removeAttribute('aria-disabled');
    control.setDisabled(off);
  };
  follow();
  const watch = new MutationObserver(follow);
  watch.observe(field, { attributeFilter: ['data-disabled'] });
  const unreset = onReset(store, () => store.form, () => {
    control.write(first);
    fill(first);
  });

  return {
    changed() {
      const next = control.read();
      if (next === value) return;
      fill(next);
      store.dispatchEvent(new Event('input', { bubbles: true }));
    },
    destroy() {
      watch.disconnect();
      unreset();
      store.remove();
    },
  };
}
