import { safeHref } from './safe-href.ts';
// What a toast is, apart from how it is drawn: the options, the function plain code calls, and the rules. The queue,
// the timers, the keys and the announcements belong to the behaviour library; `toastApi` is the one place where the
// kit's names meet its names.
import { adoptUiStyle, adoptWith, mountIcon } from './style.ts';
import { SPINNER_CSS } from './parts.ts';

/** What a toast is about. The icon and the colour follow it; `danger` interrupts a screen reader, the rest wait. */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger' | 'loading';
export type ToastPosition = 'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end';

export interface ToastAction<Content = string> {
  label: Content;
  /** A returned promise keeps the toast open and the button busy until it settles. */
  onPress?: () => unknown;
  /** Makes the action a link. */
  href?: string;
}

export interface ToastOptions<Content = string> {
  /** A toast with this id that still shows is changed instead of a second one added. */
  id?: string;
  title?: Content;
  /** `undefined` in an update takes it away. */
  description?: Content | undefined;
  tone?: ToastTone;
  /**
   * How long it shows, in ms, while nothing pauses it. `Infinity` keeps it until it is closed. Default: the queue's
   * duration, and `Infinity` with an action, which nobody may lose before reading it. A loading toast always stays
   * until its tone changes or it is closed.
   */
  duration?: number;
  /** `undefined` in an update takes it away. How long the toast shows stays as it was. */
  action?: ToastAction<Content> | undefined;
  /** False takes away the close button, Escape and the swipe. `dismiss` and the time still close it. */
  dismissible?: boolean;
  /** Runs once it closes, by whichever way. */
  onDismiss?: () => void;
}

/** A text, the options, or a function of what the promise settled with that gives either. */
export type ToastMessage<Content, Value> = Content | ToastOptions<Content> | ((value: Value) => Content | ToastOptions<Content>);

export interface ToastApi<Content = string> {
  /** Shows a toast and gives its id. Callable from any code, also before a `Toaster` is on the page. */
  (title: Content, options?: ToastOptions<Content>): string;
  (options: ToastOptions<Content>): string;
  info(title: Content, options?: ToastOptions<Content>): string;
  success(title: Content, options?: ToastOptions<Content>): string;
  warning(title: Content, options?: ToastOptions<Content>): string;
  danger(title: Content, options?: ToastOptions<Content>): string;
  loading(title: Content, options?: ToastOptions<Content>): string;
  /** One toast that says loading, then success or danger. Closed while loading, it stays closed. Gives its id. */
  promise<Value>(
    promise: Promise<Value> | (() => Promise<Value>),
    messages: { loading: Content | ToastOptions<Content>; success?: ToastMessage<Content, Value>; danger?: ToastMessage<Content, unknown> },
  ): string;
  /** Changes a toast that still shows. False when it is gone. */
  update(id: string, options: ToastOptions<Content>): boolean;
  /** Closes one toast, or all of them without an id. */
  dismiss(id?: string): void;
}

/** Every word a Toaster puts on screen or in the accessibility tree by itself. */
export interface ToastMessages {
  /** Name of the region the toasts are in. */
  region: string;
  close: string;
  /** Read out when an action has been busy for a second. */
  pending: string;
}

export const TOAST_MESSAGES: ToastMessages = { region: 'Notifications', close: 'Close', pending: 'Still working' };

export interface ToasterProps {
  /** Default: `bottom-end`. Start and end follow the writing direction. */
  position?: ToastPosition;
  /** How many show at once. The rest wait, with their time stopped. Default: 3. */
  limit?: number;
  /** Shows the stack open. Otherwise it opens under the pointer and with keyboard focus in it. */
  expanded?: boolean;
  /** The key that moves focus to the newest toast and back, such as `alt+t`; `false` for none. Default: F6. */
  shortcut?: string | false;
  messages?: Partial<ToastMessages>;
}

type LibraryType = 'default' | 'info' | 'success' | 'warning' | 'error' | 'loading';
interface LibraryOptions<Content> {
  id?: string;
  title?: Content;
  description?: Content | undefined;
  type?: LibraryType;
  duration?: number;
  action?: { label: Content; onAction?: () => unknown; href?: string } | undefined;
  dismissible?: boolean;
  onDismiss?: () => void;
}
/** The part of the library's queue the kit calls. */
export interface LibraryToaster<Content> {
  (options: LibraryOptions<Content>): string;
  update(id: string, options: LibraryOptions<Content>): boolean;
  dismiss(id?: string): void;
  toasts(): readonly { readonly id: string; readonly type: LibraryType }[];
}

/** A plain object is options; anything else, a framework's own content among it, is the title. */
function isOptions(value: unknown): boolean {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype && !('$$typeof' in value) && !('__v_isVNode' in value);
}

/** The function and methods plain code calls, over one queue of the behaviour library. */
export function toastApi<Content>(queue: LibraryToaster<Content>): ToastApi<Content> {
  type Options = ToastOptions<Content>;
  const read = (title: Content | Options, more?: Options): Options => ({ ...(isOptions(title) ? (title as Options) : { title: title as Content }), ...more });
  const typeOf = (id: string | undefined) => queue.toasts().find((one) => one.id === id)?.type;
  const given = (options: Options, id = options.id): LibraryOptions<Content> => {
    const { tone, action, duration, ...rest } = options;
    return {
      ...rest,
      ...(tone && { type: tone === 'danger' ? 'error' : tone }),
      // Named without a value, it goes: an update keeps whatever is left out.
      ...('action' in options && { action: action && { label: action.label, ...(action.onPress && { onAction: () => action.onPress?.() }), ...(action.href !== undefined && { href: safeHref(action.href) }) } }),
      ...((tone ?? typeOf(id)) === 'loading' ? {} : duration !== undefined ? { duration } : action && { duration: Infinity }),
    };
  };
  const show = (title: Content | Options, more?: Options) => queue(given(read(title, more)));
  const toned = (tone: ToastTone) => (title: Content, options?: Options) => show(title, { ...options, tone });
  return Object.assign(show, {
    info: toned('info'),
    success: toned('success'),
    warning: toned('warning'),
    danger: toned('danger'),
    loading: toned('loading'),
    promise<Value>(promise: Promise<Value> | (() => Promise<Value>), messages: Parameters<ToastApi<Content>['promise']>[1]): string {
      const id = show(messages.loading, { tone: 'loading' });
      const settle = <V>(tone: ToastTone, message: ToastMessage<Content, V> | undefined, value: V) => {
        if (message === undefined) return queue.dismiss(id);
        const text = typeof message === 'function' ? (message as (value: V) => Content | Options)(value) : message;
        // What only belonged to the loading, such as a Cancel, goes with it.
        queue.update(id, given({ action: undefined, description: undefined, ...read(text), tone }));
      };
      // Inside `then`, so a function that throws at once ends as a failed promise too.
      Promise.resolve()
        .then(() => (typeof promise === 'function' ? promise() : promise))
        .then(
          (value) => settle('success', messages.success as ToastMessage<Content, Value> | undefined, value),
          (error: unknown) => settle('danger', messages.danger, error),
        );
      return id;
    },
    update: (id: string, options: Options) => queue.update(id, given(options, id)),
    dismiss: (id?: string) => queue.dismiss(id),
  });
}

/** The tone of a toast the queue hands back. */
export const toastTone = (type: LibraryType): ToastTone | undefined => (type === 'default' ? undefined : type === 'error' ? 'danger' : type);

/** Where the library puts the stack, which also says which way a swipe closes. */
export function toastSide(position: ToastPosition = 'bottom-end'): { side: 'top' | 'bottom'; align: 'start' | 'center' | 'end' } {
  const [side, align] = position.split('-') as ['top' | 'bottom', 'start' | 'center' | 'end'];
  return { side, align };
}

export const toastRegionClass = (position: ToastPosition = 'bottom-end'): string => `fs-toasts fs-toasts-${toastSide(position).side} fs-toasts-${toastSide(position).align}`;
export const TOAST_CLASS = 'fs-toast';

const ICONS = { info: mountIcon('info'), success: mountIcon('check'), warning: mountIcon('alert'), danger: mountIcon('alert') } as const;
/** The icon of a tone; loading draws the kit's spinner instead. One stable function per tone, for a ref. */
export const toastIcon = (tone: ToastTone | undefined): ((el: Element | null | undefined) => void) => (tone && tone !== 'loading' ? ICONS[tone] : adoptUiStyle);
/** The class of the element `toastIcon` fills. */
export const toastIconClass = (tone: ToastTone): string => (tone === 'loading' ? 'fs-spinner' : 'fs-toast-icon');

/**
 * The stack. The library measures the toasts and writes their heights and places to `--toast-*`, and says which one is
 * in front, whether the stack is open, and what enters, leaves or is swiped through its own `data-` attributes; no ARIA
 * attribute carries those. This string is the one place that reads them.
 */
export const TOAST_CSS: string =
  '.fs-toasts{--_gap:8px;position:fixed;inset:auto;translate:none;box-sizing:border-box;width:min(360px,calc(100vw - 32px));height:var(--toast-front-height,0);margin:0;padding:0;border:0;background:none;overflow:visible;list-style:none;font-family:var(--fs-font);color:var(--fs-fg)}' +
  // Room under the pointer between the toasts of an open stack, so moving from one to the next does not close it.
  '.fs-toasts[data-expanded]{height:calc(var(--toast-stack-height,0px) + (var(--toast-count,1) - 1) * var(--_gap))}' +
  '.fs-toasts :is(ol,ul){margin:0;padding:0;list-style:none}' +
  '.fs-toasts-top{--_dir:1;inset-block-start:calc(16px + env(safe-area-inset-top,0px))}.fs-toasts-bottom{--_dir:-1;inset-block-end:calc(16px + env(safe-area-inset-bottom,0px) + var(--keyboard-inset,0px))}' +
  '.fs-toasts-start{inset-inline-start:16px}.fs-toasts-end{inset-inline-end:16px}.fs-toasts-center{inset-inline:0;margin-inline:auto}' +
  '.fs-toast{--_t:var(--fs-border-strong);--_y:calc(var(--_dir) * var(--toast-index,0) * 10px);position:absolute;inset-inline:0;z-index:calc(100 - var(--toast-index,0));box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;height:var(--toast-height);overflow:hidden;padding:12px 14px;border:var(--fs-pop-border-width) solid var(--fs-border);border-inline-start:3px solid var(--_t);border-radius:var(--fs-radius-card);background:var(--fs-pop-bg);box-shadow:var(--fs-elev-popover);font-size:13px;line-height:1.45;user-select:none;touch-action:none;outline:none;translate:var(--toast-swipe-x,0px) calc(var(--_y) + var(--toast-swipe-y,0px));scale:calc(1 - var(--toast-index,0) * .05);transition:translate 240ms var(--fs-ease),scale 240ms var(--fs-ease),opacity 240ms var(--fs-ease),height 240ms var(--fs-ease)}' +
  '.fs-toasts-top .fs-toast{inset-block-start:0}.fs-toasts-bottom .fs-toast{inset-block-end:0}' +
  '.fs-toast:not([data-front],[data-expanded]){height:var(--toast-front-height)}.fs-toast:not([data-front],[data-expanded]) > *{opacity:0}' +
  '.fs-toast[data-expanded]{--_y:calc(var(--_dir) * (var(--toast-offset,0px) + var(--toast-index,0) * var(--_gap)));scale:1}' +
  '.fs-toast[data-starting-style]{transition:none}.fs-toast[data-starting-style][data-front]{--_y:calc(var(--_dir) * -100%)}.fs-toast:is([data-starting-style],[data-ending-style]){opacity:0}.fs-toast[data-swiping]{transition:none}' +
  '.fs-toast:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  (['info', 'success', 'warning', 'danger'] as const).map((t) => `.fs-toast[data-tone="${t}"]{--_t:var(--fs-${t})}`).join('') +
  '.fs-toast-icon{display:inline-flex;flex:none;color:var(--_t);margin-block-start:1px}.fs-toast > .fs-spinner{margin-block-start:2px}' +
  '.fs-toast-text{flex:1;min-width:0;align-self:center}.fs-toast-title{font-weight:600;overflow-wrap:anywhere}.fs-toast-desc{color:var(--fs-muted-fg);overflow-wrap:anywhere}' +
  '.fs-toast .fs-btn{align-self:center}.fs-toast .fs-btn[hidden]{display:none}.fs-toast > .fs-toast-close{align-self:flex-start;margin:-3px -6px -3px 0;--_fg:var(--fs-muted-fg)}.fs-toast a.fs-btn{text-decoration:none}' +
  '@media (prefers-reduced-motion:reduce){.fs-toast{transition-property:opacity}}@media (forced-colors:active){.fs-toast:focus-visible{outline:2px solid Highlight}}' +
  SPINNER_CSS;

/** After the click a release brings, on a finger too. */
const CLICK_COMES = 60;
/**
 * A new toast moves the others, so a button can leave the pointer between press and release, and the browser then
 * clicks nothing. A release where the button stood when it was pressed clicks it all the same.
 */
function keepPress(this: Element, event: Event): void {
  const { target, pointerId, button } = event as PointerEvent;
  const pressed = (target as Element).closest<HTMLElement>('button,a');
  if (!pressed || button !== 0) return;
  const box = pressed.getBoundingClientRect();
  const page = this.ownerDocument;
  let clicked = false;
  const click = () => (clicked = true);
  const release = (up: PointerEvent) => {
    if (up.pointerId !== pointerId) return;
    page.removeEventListener('pointerup', release, true);
    page.removeEventListener('pointercancel', release, true);
    const inside = up.type === 'pointerup' && up.clientX >= box.left && up.clientX <= box.right && up.clientY >= box.top && up.clientY <= box.bottom;
    setTimeout(() => {
      pressed.removeEventListener('click', click, true);
      if (inside && !clicked && pressed.isConnected) pressed.click();
    }, CLICK_COMES);
  };
  pressed.addEventListener('click', click, true);
  page.addEventListener('pointerup', release, true);
  page.addEventListener('pointercancel', release, true);
}
const adoptToast = adoptWith(TOAST_CSS);
/** Goes on the texts of a toast. Adding the same listener again changes nothing. */
export function mountToast(el: Element | null | undefined): void {
  adoptToast(el);
  el?.closest('.fs-toast')?.addEventListener('pointerdown', keepPress);
}
