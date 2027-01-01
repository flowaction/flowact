import type { ClipboardOptions, CopyState, ElementSize, OpenActions } from '@flowact/ui';
import { createCopier, listenShortcut, openActions, sizeRef } from '@flowact/ui/internal';
import { announce, matchesShortcut } from '@ui-sdk/core';
import { onDestroy, onMount } from 'svelte';
import { fromStore, writable } from 'svelte/store';

/** Runs `run` when the keys, such as `mod+s`, are pressed anywhere on the page. `false` turns it off. For a component's script. */
export function useShortcut(keys: string | false | undefined | (() => string | false | undefined), run: () => void): void {
  onMount(() => listenShortcut(() => (typeof keys === 'function' ? keys() : keys), matchesShortcut, run));
}

/** Copies text and says how the last copy went, on screen by `state` and to a screen reader by itself. It is reactive: read `clipboard.state` where it is used. */
export function useClipboard(options: ClipboardOptions = {}): { readonly state: CopyState; copy(text: string): Promise<boolean> } {
  const now = fromStore(writable<CopyState>('idle'));
  const copier = createCopier(() => options, (state) => (now.current = state), announce);
  onDestroy(copier.stop);
  return {
    get state() {
      return now.current;
    },
    copy: (text) => copier.copy(text),
  };
}

/** The size of the element with `{@attach box.ref}`, undefined until it is on the page. It is reactive: read `box.size` where it is used. */
export function useElementSize(): { readonly size: ElementSize | undefined; ref(el: Element): () => void } {
  const now = fromStore(writable<ElementSize | undefined>());
  return {
    get size() {
      return now.current;
    },
    ref: sizeRef((size) => (now.current = size)),
  };
}

/** Whether something is open, and what opens and closes it. It is reactive, and `bind:open={menu.open}` ties it to a component. */
export function useOpen(initial = false): { open: boolean } & OpenActions {
  const now = fromStore(writable(initial));
  return {
    get open() {
      return now.current;
    },
    set open(open) {
      now.current = open;
    },
    ...openActions(
      () => now.current,
      (open) => (now.current = open),
    ),
  };
}
