import type { Dir } from '@flowact/ui';
import { pageDir, watchPageDir } from '@flowact/ui/internal';
import { getContext, setContext } from 'svelte';
import { createSubscriber } from 'svelte/reactivity';

const KEY = Symbol('fs-direction');
const page = createSubscriber((update) => watchPageDir(update));

/** For `Direction`: what is inside reads `dir`, or what is around when it says none. */
export function shareDirection(dir: () => Dir | undefined): void {
  const around = getContext<(() => Dir | undefined) | undefined>(KEY);
  setContext(KEY, () => dir() ?? around?.());
}

/** The direction of the nearest `Direction` that names one, else the page's, as `current`. For a component's script. */
export function useDirection(): { readonly current: Dir } {
  const around = getContext<(() => Dir | undefined) | undefined>(KEY);
  return {
    get current() {
      const own = around?.();
      if (own) return own;
      page();
      return pageDir();
    },
  };
}
