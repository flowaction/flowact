/**
 * Vue content the wrappers render into elements an engine owns, as Teleport children of the wrapper
 * component, so provide/inject, global components, and directives work. The Teleport key follows
 * the element, so a recycled cell or card keeps its component instance. Changes render in Vue's
 * scheduler microtask, before the browser paints.
 */
import { Teleport, h, shallowReactive, type VNode, type VNodeChild } from 'vue';

/**
 * The user's record type. A component built from runtime props cannot take a type parameter through
 * `h()` or templates, and record callbacks are contravariant, so `unknown` would reject typed columns.
 */
export type AnyRecord = any;

export interface Teleports {
  /** Renders `render()` into `el` from the next flush on, replacing what `el` showed. */
  set(el: HTMLElement, render: () => VNodeChild): void;
  delete(el: HTMLElement): void;
  clear(): void;
  nodes(): VNode[];
}

interface Entry {
  readonly render: () => VNodeChild;
  readonly key: number;
}

export function createTeleports(): Teleports {
  const entries = shallowReactive(new Map<HTMLElement, Entry>());
  const keys = new WeakMap<HTMLElement, number>();
  let nextKey = 0;
  return {
    set(el, render) {
      let key = keys.get(el);
      if (key === undefined) keys.set(el, (key = nextKey++));
      entries.set(el, { render, key });
    },
    delete: (el) => void entries.delete(el),
    clear: () => entries.clear(),
    nodes: () => [...entries].map(([el, { render, key }]) => h(Teleport, { to: el, key }, [render()])),
  };
}
