import { buttonAttrs, CLASS, type ToastApi, type ToastMessages, type ToastPosition } from '@flowact/ui';
import { mountClose, mountToast, TOAST_CLASS, TOAST_MESSAGES, toastApi, toastIcon, toastIconClass, toastRegionClass, toastSide, toastTone, type LibraryToaster } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { createToaster as createQueue, Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast as queue } from '@ui-sdk/vue/toast';
import { defineComponent, h, type PropType, type VNode } from 'vue';

/** What a toast can say: text, or what `h` gives. */
export type ToastContent = string | VNode;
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

const ACTION = buttonAttrs({ size: 'xs' });
const CLOSE = buttonAttrs({ size: 'xs', variant: 'ghost' });
type Item = Parameters<typeof toastTone>[0] extends infer T ? { type: T; action?: unknown; dismissible?: boolean } : never;

/** Where toasts show. Place it once, near the root of the app. */
export const Toaster = /* @__PURE__ */ defineComponent({
  name: 'FsToaster',
  props: {
    toaster: { type: Function as unknown as PropType<ToastApi<ToastContent>>, default: undefined },
    position: String as PropType<ToastPosition>,
    limit: { type: Number, default: 3 },
    expanded: Boolean,
    /** The key that moves focus to the newest toast and back; null for none. */
    shortcut: { type: [String, Boolean] as PropType<string | false>, default: undefined },
    messages: Object as PropType<Partial<ToastMessages>>,
  },
  setup: (props) => () => {
    const texts = { ...TOAST_MESSAGES, ...useMessages('toast', props.messages) };
    return h(
      ToastRegion as never,
      {
        'aria-label': texts.region,
        class: toastRegionClass(props.position),
        toaster: queues.get(props.toaster ?? toast) ?? queue,
        ...toastSide(props.position),
        maxVisible: props.limit,
        expanded: props.expanded,
        ...(props.shortcut !== undefined && { shortcut: props.shortcut || null }),
        pendingAnnouncement: texts.pending,
      },
      {
        default: ({ toast: item }: { toast: Item }) => {
          const tone = toastTone(item.type);
          return h(Toast as never, { class: TOAST_CLASS, 'data-tone': tone }, () => [
            tone ? h('span', { key: tone, class: toastIconClass(tone), 'aria-hidden': 'true', ref: (el: unknown) => toastIcon(tone)(el as Element | null) }) : null,
            h('div', { class: 'fs-toast-text', ref: (el: unknown) => mountToast(el as Element | null) }, [h(ToastTitle as never, { class: 'fs-toast-title' }), h(ToastDescription as never, { class: 'fs-toast-desc' })]),
            item.action ? h(ToastAction as never, { class: CLASS.button, ...ACTION }) : null,
            item.dismissible === false
              ? null
              : h(ToastClose as never, { class: `${CLASS.button} fs-toast-close`, ...CLOSE, 'data-icon': '', 'aria-label': texts.close }, () => h('span', { ref: (el: unknown) => mountClose(el as Element | null) })),
          ]);
        },
      } as never,
    );
  },
});
