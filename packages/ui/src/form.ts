// The whole Form, free of any framework: it listens to a native form, checks it, and hands each Field its errors.
import { activeIn } from '@flowact/dom/internal';
import { asList, controlError, hubOf, type FormEntry, type FormErrors, type Mounted } from './field.ts';
import type { FormLink } from './form-state.ts';
import { keepsFocus } from './submit.ts';
import { adoptWith } from './style.ts';

/** Zod, Valibot, ArkType and others all have this. Source: https://standardschema.dev (MIT), the part a form needs. */
export interface StandardSchema<Input = unknown, Output = Input> {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => StandardResult<Output> | Promise<StandardResult<Output>>;
    readonly types?: { readonly input: Input; readonly output: Output } | undefined;
  };
}
export type StandardResult<Output> = { readonly value: Output; readonly issues?: undefined } | { readonly issues: readonly StandardIssue[] };
export interface StandardIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined;
}

export type FormValues = Record<string, unknown>;

export interface FormSubmit {
  /** Everything the form holds, the pressed button's name and value with it. */
  readonly data: FormData;
  readonly form: HTMLFormElement;
}

export interface FormProps<Output = FormValues> {
  /** Checks the values and turns them into what `onSubmit` gets. */
  schema?: StandardSchema<unknown, Output>;
  /** Errors from the server by field name. Each goes away once its field is edited. */
  errors?: FormErrors;
  /** When a field is first checked. After that, and after a refused submit, it is checked on every change. */
  validateOn?: 'submit' | 'blur' | 'change';
  /**
   * Runs once every check passed. While the promise it returns is open the form is busy and refuses another submit.
   * Errors it returns go to their fields, and one under a name no field has shows at the top of the form. Without it the browser sends the form as usual.
   * When it throws or its promise fails, the form is no longer busy and says nothing: catch the failure and return an error.
   */
  onSubmit?: (values: Output, submit: FormSubmit) => FormErrors | void | Promise<FormErrors | void>;
  onBusyChange?: (busy: boolean) => void;
  /** What `useForm` gave: it then knows which fields were changed and visited, and the rows of a repeated part. */
  form?: FormLink;
}

export const FORM_CLASS = { form: 'fs-form', errors: 'fs-form-errors' } as const;
export const FORM_CSS =
  '.fs-form{display:grid;gap:20px;min-width:0;margin:0}.fs-form > .fs-btn{justify-self:start}' +
  '.fs-form-errors{padding:10px 12px;border:1px solid var(--fs-danger);border-radius:var(--fs-radius-field);background:var(--fs-danger-subtle);color:var(--fs-on-danger-subtle);font-size:13px;line-height:1.45;outline:none}.fs-form-errors:focus-visible{box-shadow:var(--fs-focus-ring)}.fs-form-errors > ul{margin:0;padding-inline-start:16px}' +
  // A busy submit button, as Button draws `loading`, for one nobody handed the state to.
  '.fs-form[aria-busy="true"] .fs-btn[type="submit"]:not(:has(> .fs-spinner)){color:transparent;cursor:progress}.fs-form[aria-busy="true"] .fs-btn[type="submit"]:not(:has(> .fs-spinner))::after{content:"";position:absolute;width:12px;height:12px;border:2px solid var(--_fg);border-inline-end-color:transparent;border-radius:50%;animation:fs-form-busy 800ms linear infinite}' +
  '@keyframes fs-form-busy{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.fs-form .fs-btn::after{animation-duration:3s!important}}';

/** A Select or a Combobox that takes several. */
const SEVERAL = '[data-multiple],.fs-combo-root:has(.fs-combo-chips)';

/** The names of a form as an object: `address.city` nests. A name several boxes share, or of a control that takes several values, is a list, empty ones too. */
export function formValues(form: HTMLFormElement, data: FormData = new FormData(form)): FormValues {
  const out: FormValues = {};
  const many = new Set<string>();
  const seen = new Set<string>();
  for (const el of form.elements) {
    const { name, type } = el as HTMLInputElement;
    if (!name || type === 'radio' || type === 'submit' || type === 'button') continue;
    if (seen.has(name) || (el as HTMLSelectElement).multiple === true || el.closest(SEVERAL)) many.add(name);
    seen.add(name);
  }
  // An empty one leaves no element with its name. Its Field knows it.
  for (const entry of hubOf(form).entries) {
    const name = entry.root.querySelector(SEVERAL) && entry.name();
    if (name) many.add(name);
  }
  for (const name of new Set([...many, ...data.keys()])) {
    const all = data.getAll(name);
    const value = many.has(name) || all.length > 1 ? all : all[0];
    const path = name.split('.');
    if (path.includes('__proto__')) continue;
    let at = out as Record<string, unknown>;
    path.forEach((key, i) => {
      if (i === path.length - 1) at[key] = value;
      else at = (typeof at[key] === 'object' && at[key] !== null ? at[key] : (at[key] = /^\d+$/.test(path[i + 1] as string) ? [] : {})) as Record<string, unknown>;
    });
  }
  return out;
}

const issuesByName = (issues: readonly StandardIssue[]): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  for (const { path = [], message } of issues) (out[path.map((key) => String(typeof key === 'object' ? key.key : key)).join('.')] ??= []).push(message);
  return out;
};

export type Checked<Output> = { readonly value: Output; readonly errors?: undefined } | { readonly errors: Record<string, string[]> };

/** The one function that runs a schema, whichever library made it. Errors come back by field name; `''` is the form as a whole. */
export function checkSchema<Output>(schema: StandardSchema<unknown, Output>, value: unknown): Checked<Output> | Promise<Checked<Output>> {
  const read = (result: StandardResult<Output>): Checked<Output> => (result.issues ? { errors: issuesByName(result.issues) } : { value: result.value });
  const result = schema['~standard'].validate(value);
  return result instanceof Promise ? result.then(read) : read(result);
}

export interface FormState {
  readonly busy: boolean;
  /** Errors no Field took: those of the form as a whole, and of names without a Field. */
  readonly rest: readonly string[];
}
export const FORM_START: FormState = { busy: false, rest: [] };

type Native = HTMLInputElement;

/** Attaches a mounted Form. `show` gets what it has to draw, only when it changed. */
export function mountForm<Output>(form: HTMLFormElement, read: () => FormProps<Output>, show: (state: FormState) => void): Mounted {
  adoptWith(FORM_CSS)(form);
  const hub = hubOf(form);
  // Set from here, so a page whose script never runs keeps the browser's own checks.
  form.noValidate = true;

  let state = FORM_START;
  let found: FormErrors = {};
  let server: Record<string, string | readonly string[] | undefined> = {};
  let lastErrors: FormErrors | undefined;
  /** A submit was refused, so every field shows what is wrong with it. */
  let tried = false;
  /** Nothing the app sent since the last submit has been looked at. */
  let fresh = true;
  const touched = new Set<FormEntry>();
  const marked = new Set<Element>();
  let run = 0;
  /** A submit waits for the schema. Another check would take its answer away, so it waits too. */
  let sending = false;
  let again = false;
  let pressed = false;
  /** Off the page. An answer that comes later has nobody to tell. */
  let gone = false;
  let waiting: FormEntry | undefined;

  const put = (next: Partial<FormState>) => {
    const to = { ...state, ...next };
    if (to.busy === state.busy && to.rest.join('\n') === state.rest.join('\n')) return;
    state = to;
    show(state);
  };

  /** The field an error belongs to: the one with its name, else with the name it is nested in (`tags.0` is `tags`). */
  const ownerOf = (path: string): FormEntry | undefined => {
    for (let name = path; name; name = name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : '') for (const entry of hub.entries) if (entry.name() === name) return entry;
    return undefined;
  };
  const entryAt = (target: EventTarget | null): FormEntry | undefined => [...hub.entries].find((entry) => entry.root.contains(target as Node));
  const byOwner = (errors: FormErrors) => {
    const out = new Map<FormEntry | undefined, string[]>();
    for (const [path, error] of Object.entries(errors)) {
      const owner = ownerOf(path);
      out.set(owner, [...(out.get(owner) ?? []), ...asList(error)]);
    }
    return out;
  };
  /** Native controls outside every Field. Nothing else would say what is wrong with them. */
  const loose = () => ([...form.elements] as Native[]).filter((el) => el.willValidate && !el.validity.valid && !entryAt(el));

  /** Hands every field what it has to show. The app's own words go before the browser's. */
  const paint = (quiet = false) => {
    const [sent, checked] = [byOwner(server), byOwner(found)];
    for (const entry of hub.entries) {
      const open = tried || touched.has(entry);
      const native = open ? entry.native() : undefined;
      const errors = sent.get(entry) ?? (open ? (checked.get(entry) ?? (native === undefined ? [] : [native])) : []);
      // The behaviour library reads each new error out politely, except right after the browser's own `invalid` event.
      // On a submit focus goes to the first error, so the others stay quiet.
      if (quiet && errors.length > 0) entry.root.dispatchEvent(new Event('invalid', { cancelable: true }));
      entry.set(errors);
    }
    const wrong = tried ? loose() : [];
    for (const el of marked) if (!wrong.includes(el as Native)) el.removeAttribute('aria-invalid'), marked.delete(el);
    for (const el of wrong) el.setAttribute('aria-invalid', 'true'), marked.add(el);
    put({
      rest: [
        ...(sent.get(undefined) ?? []),
        ...(tried ? (checked.get(undefined) ?? []) : []),
        ...wrong.map((el) => `${el.labels?.[0]?.textContent?.trim() || el.getAttribute('aria-label') || el.name}: ${controlError(el, undefined)}`),
      ],
    });
  };
  hub.paint = () => paint();

  /** Runs the schema and keeps what it found. A newer run wins over a slower older one. */
  const check = (data?: FormData): Checked<Output> | Promise<Checked<Output> | undefined> => {
    const { schema } = read();
    const values = formValues(form, data);
    const mine = ++run;
    const keep = (result: Checked<Output>) => {
      if (mine !== run) return undefined;
      found = result.errors ?? {};
      return result;
    };
    const result = schema ? checkSchema(schema, values) : { value: values as Output };
    if (result instanceof Promise) return result.then(keep);
    keep(result);
    return result;
  };
  const recheck = () => {
    if (sending) {
      again = true;
      return paint();
    }
    const result = check();
    if (result instanceof Promise) void result.then(() => paint());
    else paint();
  };

  /** To the first thing that is wrong, in page order, once the framework has drawn it. The list of the rest comes last. */
  const focusFirst = () => {
    let frames = 0;
    const go = () => {
      if (gone) return;
      const errors = form.querySelector<HTMLElement>(`.${FORM_CLASS.errors}`);
      for (const el of [...form.querySelectorAll<HTMLElement>('[aria-invalid="true"]'), ...(errors ? [errors] : [])]) {
        const to = el === errors || el.tabIndex >= 0 ? el : [...el.querySelectorAll<HTMLElement>('*')].find((one) => one.tabIndex >= 0);
        if (!to) continue;
        const before = activeIn(form);
        to.focus();
        const now = activeIn(form);
        // A hidden field takes no focus: on to the next. The pressed submit button may well have it already.
        if (form.contains(now) && (now !== before || to.contains(now))) return;
      }
      // A framework may need more than two frames to draw them.
      if (++frames < 20) requestAnimationFrame(go);
    };
    requestAnimationFrame(() => requestAnimationFrame(go));
  };
  const refuse = () => {
    tried = true;
    paint(true);
    focusFirst();
  };

  /** The buttons turned off from here. One the app turned off itself stays off. */
  const held = new Set<Element>();
  const setBusy = (busy: boolean) => {
    if (gone) return;
    if (busy) form.setAttribute('aria-busy', 'true');
    else form.removeAttribute('aria-busy');
    if (busy) {
      for (const el of form.elements) if ((el as Native).type === 'submit' && el.getAttribute('aria-disabled') !== 'true') el.setAttribute('aria-disabled', 'true'), held.add(el);
    } else {
      // A button that shows `loading` by now has the attribute from its framework.
      for (const el of held) if (el.getAttribute('aria-busy') !== 'true') el.removeAttribute('aria-disabled');
      held.clear();
    }
    put({ busy });
    read().onBusyChange?.(busy);
  };

  const clear = () => {
    run++;
    again = false;
    tried = false;
    found = {};
    server = {};
    touched.clear();
    // The field that was left for the submit button is not checked after it.
    waiting = undefined;
  };

  let pass = false;
  const onSubmit = async (event: SubmitEvent) => {
    if (event.target !== form) return;
    if (state.busy) return event.preventDefault();
    if (pass) return void (pass = false);
    const { onSubmit: send } = read();
    const data = new FormData(form, event.submitter);
    server = {};
    fresh = true;
    const native = () => [...hub.entries].some((entry) => entry.native() !== undefined) || loose().length > 0;
    const first = check(data);
    let result: Checked<Output> | undefined;
    if (first instanceof Promise) {
      event.preventDefault();
      setBusy(true);
      sending = true;
      again = false;
      try {
        result = await first;
      } finally {
        sending = false;
        setBusy(false);
      }
      if (!result || gone) return;
    } else result = first;
    if (result.errors || native()) {
      event.preventDefault();
      refuse();
      // Something was typed or left while the submit waited.
      if (again) recheck();
      return;
    }
    if (!send) {
      clear();
      paint();
      if (first instanceof Promise) {
        pass = true;
        form.requestSubmit(event.submitter);
      }
      return;
    }
    event.preventDefault();
    clear();
    paint();
    const answer = send(result.value, { data, form });
    let errors = answer as FormErrors | void;
    if (answer instanceof Promise) {
      setBusy(true);
      try {
        errors = await answer;
      } finally {
        setBusy(false);
      }
    }
    if (!gone && errors && Object.values(errors).some((one) => asList(one).length > 0)) {
      server = { ...errors };
      refuse();
    }
  };

  const onEdit = (event: Event) => {
    const entry = entryAt(event.target);
    const name = entry ? entry.name() : (event.target as Native).name;
    // What the server said was about the old value. A text for the whole form goes with any edit.
    server = Object.fromEntries(Object.entries(server).filter(([path]) => path !== '' && path !== name && !(entry && ownerOf(path) === entry)));
    if (entry && read().validateOn === 'change') touched.add(entry);
    if (tried || touched.size > 0) recheck();
    else paint();
  };
  const leave = (entry: FormEntry) => {
    touched.add(entry);
    recheck();
  };
  const onLeave = (event: FocusEvent) => {
    if (read().validateOn !== 'blur' || keepsFocus(event)) return;
    const entry = entryAt(event.target);
    if (!entry || entry.root.contains(event.relatedTarget as Node | null)) return;
    // An error that appears between press and release would push the pressed button away from the pointer.
    if (pressed) waiting = entry;
    else leave(entry);
  };
  const doc = form.ownerDocument;
  const onDown = () => void (pressed = true);
  const onUp = () => {
    pressed = false;
    // After the click the release makes, which may empty the form.
    setTimeout(() => {
      const entry = waiting;
      waiting = undefined;
      if (entry && !gone) leave(entry);
    });
  };
  const onReset = (event: Event) => {
    if (event.target !== form) return;
    const left = waiting;
    waiting = undefined;
    // The browser empties the controls after the event, and only when nothing stopped the reset.
    setTimeout(() => {
      if (gone) return;
      if (event.defaultPrevented) return left && leave(left);
      clear();
      paint();
    });
  };

  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);
  form.addEventListener('focusout', onLeave);
  form.addEventListener('reset', onReset);
  doc.addEventListener('pointerdown', onDown, true);
  doc.addEventListener('pointerup', onUp, true);
  doc.addEventListener('pointercancel', onUp, true);

  /** The rows of a repeated part moved, so what was said about a place is no longer about the same row. */
  const unlink = read().form?.attach(form, (list) => {
    const others = (errors: FormErrors) => Object.fromEntries(Object.entries(errors).filter(([path]) => path !== list && !path.startsWith(`${list}.`)));
    server = others(server);
    found = others(found);
    if (tried || touched.size > 0) recheck();
    else paint();
  });

  let started = false;
  const update = () => {
    const { errors } = read();
    if (errors !== lastErrors) {
      const changed = fresh || JSON.stringify(errors) !== JSON.stringify(lastErrors);
      lastErrors = errors;
      if (changed) {
        fresh = false;
        const before = Object.keys(server).length;
        server = { ...errors };
        if (before || Object.keys(server).length) paint();
        // Not when the page opens with them: nobody asked for focus to move yet.
        if (started && Object.values(server).some((one) => asList(one).length > 0)) focusFirst();
      }
    }
    started = true;
  };
  update();

  return {
    update,
    stop() {
      run++;
      gone = true;
      unlink?.();
      delete hub.paint;
      form.removeEventListener('submit', onSubmit);
      form.removeEventListener('input', onEdit);
      form.removeEventListener('change', onEdit);
      form.removeEventListener('focusout', onLeave);
      form.removeEventListener('reset', onReset);
      doc.removeEventListener('pointerdown', onDown, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', onUp, true);
    },
  };
}
