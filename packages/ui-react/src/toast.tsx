'use client';

import { useMessages } from '@flowact/react/language';
import { buttonAttrs, CLASS, type ToastApi, type ToasterProps } from '@flowact/ui';
import { mountClose, mountToast, TOAST_CLASS, TOAST_MESSAGES, toastApi, toastIcon, toastIconClass, toastRegionClass, toastSide, toastTone, type LibraryToaster } from '@flowact/ui/internal';
import { createToaster as createQueue, Toast, ToastAction, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast as queue } from '@ui-sdk/react/toast';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type Queue = typeof queue;
const queues = new WeakMap<object, Queue>();
function wrap(of: Queue): ToastApi<ReactNode> {
  const api = toastApi(of as unknown as LibraryToaster<ReactNode>);
  queues.set(api, of);
  return api;
}

/** Shows a toast from any code. A `Toaster` on the page draws it. */
export const toast: ToastApi<ReactNode> = /* @__PURE__ */ wrap(queue);
/** A second queue with its own `Toaster`. `duration` is how long its toasts show, 5000 ms unless given. */
export const createToaster = (options: { duration?: number } = {}): ToastApi<ReactNode> => wrap(createQueue(options) as Queue);

const ACTION = buttonAttrs({ size: 'xs' });
const CLOSE = buttonAttrs({ size: 'xs', variant: 'ghost' });

/** Where toasts show. Place it once, near the root of the app. */
export function Toaster({ toaster = toast, position, limit, expanded, shortcut, messages: said, className, ...native }: ToasterProps & { toaster?: ToastApi<ReactNode> } & Omit<ComponentPropsWithoutRef<'section'>, 'children'>) {
  const messages = useMessages('toast', said);
  const texts = { ...TOAST_MESSAGES, ...messages };
  const cls = toastRegionClass(position);
  return (
    <ToastRegion
      aria-label={texts.region}
      {...(native as object)}
      className={className ? `${cls} ${className}` : cls}
      toaster={queues.get(toaster) ?? queue}
      {...toastSide(position)}
      maxVisible={limit ?? 3}
      expanded={expanded ?? false}
      {...(shortcut !== undefined && { shortcut: shortcut || null })}
      pendingAnnouncement={texts.pending}
    >
      {(item) => {
        const tone = toastTone(item.type);
        return (
          <Toast className={TOAST_CLASS} data-tone={tone}>
            {tone && <span key={tone} className={toastIconClass(tone)} aria-hidden="true" ref={toastIcon(tone)} />}
            <div className="fs-toast-text" ref={mountToast}>
              <ToastTitle className="fs-toast-title" />
              <ToastDescription className="fs-toast-desc" />
            </div>
            {item.action && <ToastAction className={CLASS.button} {...(ACTION as object)} />}
            {item.dismissible !== false && (
              <ToastClose className={`${CLASS.button} fs-toast-close`} {...(CLOSE as object)} data-icon="" aria-label={texts.close}>
                <span ref={mountClose} />
              </ToastClose>
            )}
          </Toast>
        );
      }}
    </ToastRegion>
  );
}
