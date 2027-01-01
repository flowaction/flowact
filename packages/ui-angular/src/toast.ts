import { useMessages } from '@flowact/angular/in-language';
import { buttonAttrs, CLASS, type Attrs, type ToastApi, type ToastMessages, type ToastPosition, type ToastTone } from '@flowact/ui';
import { mountClose, mountToast, TOAST_CLASS, TOAST_MESSAGES, toastApi, toastIcon, toastIconClass, toastRegionClass, toastSide, toastTone, type LibraryToaster } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, type TemplateRef } from '@angular/core';
import { createToaster as createQueue, Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast as queue } from '@ui-sdk/angular/toast';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';

/** What a toast can say: text, or a template. */
export type ToastContent = string | TemplateRef<unknown>;
type Queue = typeof queue;
const queues = new WeakMap<object, Queue>();
function wrap(of: Queue): ToastApi<ToastContent> {
  const api = toastApi(of as unknown as LibraryToaster<ToastContent>);
  queues.set(api, of);
  return api;
}

/** Shows a toast from any code. A `Toaster` on the page draws it. */
export const toast: ToastApi<ToastContent> = /* @__PURE__ */ wrap(queue);
/** A second queue with its own `Toaster`. `duration` is how long its toasts show, 5000 ms unless given. */
export const createToaster = (options: { duration?: number } = {}): ToastApi<ToastContent> => wrap(createQueue(options) as Queue);

/** Where toasts show. Place it once, near the root of the app. */
@Component({
  selector: 'fs-toaster',
  imports: [Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, FsAttrs, FsMount],
  template: `<section
    uiToastRegion
    #region="uiToastRegion"
    [attr.aria-label]="region.state().toasts.length ? texts().region : null"
    [class]="cls()"
    [toaster]="$any(shown())"
    [side]="side().side"
    [align]="side().align"
    [maxVisible]="limit()"
    [expanded]="expanded()"
    [shortcut]="$any(shortcut() || null)"
    [pendingAnnouncement]="texts().pending"
  >
    @for (item of region.state().toasts; track item.toast.id) {
      <li [uiToast]="item.toast" [class]="toastClass" [attr.data-tone]="toneOf(item.toast)[0] ?? null">
        <!-- A list of one, so another tone draws another icon. -->
        @for (tone of toneOf(item.toast); track tone) {
          <span [class]="iconClass(tone)" aria-hidden="true" [fsMount]="icon(tone)"></span>
        }
        <div class="fs-toast-text" [fsMount]="adopt">
          <div uiToastTitle class="fs-toast-title"></div>
          <div uiToastDescription class="fs-toast-desc"></div>
        </div>
        @if (item.toast.action; as action) {
          @if (action.href !== undefined) {
            <a uiToastAction [href]="action.href" [class]="button" [fsAttrs]="actionLook"></a>
          } @else {
            <button type="button" uiToastAction [class]="button" [fsAttrs]="actionLook"></button>
          }
        }
        @if (item.toast.dismissible !== false) {
          <button type="button" uiToastClose [class]="button + ' fs-toast-close'" [fsAttrs]="closeLook" [attr.aria-label]="texts().close"><span [fsMount]="closeIcon"></span></button>
        }
      </li>
    }
  </section>`,
  host: { '[style.display]': `'contents'` },
})
export class Toaster {
  readonly toaster = input<ToastApi<ToastContent>>(toast);
  readonly position = input<ToastPosition>();
  readonly limit = input(3);
  readonly expanded = input(false, { transform: booleanAttribute });
  /** The key that moves focus to the newest toast and back; null for none. */
  readonly shortcut = input<string | false>('F6');
  readonly messages = input<Partial<ToastMessages>>();
  protected readonly told = useMessages('toast', () => this.messages());
  protected readonly texts = computed(() => ({ ...TOAST_MESSAGES, ...this.told() }));
  protected readonly shown = computed<object>(() => queues.get(this.toaster()) ?? queue);
  protected readonly side = computed(() => toastSide(this.position()));
  protected readonly cls = computed<string>(() => toastRegionClass(this.position()));
  protected readonly toastClass: string = TOAST_CLASS;
  protected readonly button: string = CLASS.button;
  protected readonly actionLook: Attrs = buttonAttrs({ size: 'xs' });
  protected readonly closeLook: Attrs = { ...buttonAttrs({ size: 'xs', variant: 'ghost' }), 'data-icon': true };
  protected readonly adopt: (el: Element) => void = mountToast;
  protected readonly closeIcon: (el: Element) => void = mountClose;
  protected readonly icon: (tone: ToastTone) => (el: Element) => void = toastIcon;
  protected readonly iconClass: (tone: ToastTone) => string = toastIconClass;

  protected toneOf(item: { type: Parameters<typeof toastTone>[0] }): readonly ToastTone[] {
    const tone = toastTone(item.type);
    return tone ? [tone] : [];
  }
}
