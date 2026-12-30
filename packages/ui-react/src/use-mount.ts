'use client';

import { type Ref, useCallback } from 'react';

/** Runs `mount` on the element and what it returned when the element leaves, beside the app's own ref. `mount` has to stay the same function. */
export const useMount = (mount: (el: HTMLElement) => () => void, ref?: Ref<never>) =>
  useCallback(
    (el: HTMLElement) => {
      const stop = mount(el);
      const off = typeof ref === 'function' ? (ref as (el: HTMLElement | null) => void | (() => void))(el) : undefined;
      if (ref && typeof ref === 'object') (ref as { current: HTMLElement | null }).current = el;
      return () => {
        stop();
        if (typeof off === 'function') off();
        else if (typeof ref === 'function') (ref as (el: null) => void)(null);
        else if (ref) (ref as { current: HTMLElement | null }).current = null;
      };
    },
    [mount, ref],
  );
