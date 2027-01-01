import type { ToastApi } from '@flowact/ui';
import { toastApi, type LibraryToaster } from '@flowact/ui/internal';
import { createToaster as createQueue, toast as queue } from '@ui-sdk/svelte/toast';
import type { Snippet } from 'svelte';

/** What a toast can say: text, or a snippet. */
export type ToastContent = string | Snippet;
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
/** For `Toaster`: the library's queue behind a toast function. */
export const queueOf = (api: object | undefined): object => queues.get(api ?? toast) ?? queue;
