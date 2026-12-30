/**
 * React content the wrappers render into elements an engine owns. Each element gets one portal; the
 * portal key follows the element, so a recycled cell or card keeps its component instance. Changes
 * re-render in a microtask, before the browser paints, so no blank frame shows.
 */
import { useState, type ReactNode, type ReactPortal } from 'react';
import { createPortal, flushSync } from 'react-dom';

export interface Portals {
  /** Renders `render()` into `el` from the next flush on, replacing what `el` showed. */
  set(el: HTMLElement, render: () => ReactNode): void;
  delete(el: HTMLElement): void;
  /** Re-renders every portal in the next flush. */
  refresh(): void;
  /** Drops every portal without a flush, for an unmount. */
  clear(): void;
  /** Called after each flush. */
  afterFlush(run: () => void): void;
  /** Runs a pending flush now. Not inside a React render or effect, where React cannot flush. */
  flush(): void;
  nodes(): ReactPortal[];
}

export function usePortals(): Portals {
  const [, setVersion] = useState(0);
  const [portals] = useState((): Portals => {
    const entries = new Map<HTMLElement, () => ReactNode>();
    const keys = new WeakMap<HTMLElement, string>();
    let nextKey = 0;
    let queued = false;
    let after: (() => void)[] = [];
    const flush = (): void => {
      queued = false;
      flushSync(() => setVersion((v) => v + 1));
      const run = after;
      after = [];
      for (const f of run) f();
    };
    const schedule = (): void => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => queued && flush());
    };
    return {
      set(el, render) {
        if (!keys.has(el)) keys.set(el, String(nextKey++));
        entries.set(el, render);
        schedule();
      },
      delete(el) {
        if (entries.delete(el)) schedule();
      },
      refresh: schedule,
      clear() {
        entries.clear();
        after = [];
      },
      afterFlush(run) {
        after.push(run);
        schedule();
      },
      flush: () => queued && flush(),
      nodes: () => [...entries].map(([el, render]) => createPortal(render(), el, keys.get(el))),
    };
  });
  return portals;
}
