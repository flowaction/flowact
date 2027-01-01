import type { ClipboardOptions, CopyState, ElementSize, OpenActions } from '@flowact/ui';
import { createCopier, listenShortcut, openActions, sizeRef } from '@flowact/ui/internal';
import { announce, matchesShortcut } from '@ui-sdk/core';
import { onBeforeUnmount, onMounted, shallowReactive, toValue, type ComponentPublicInstance, type MaybeRefOrGetter } from 'vue';

/** Runs `run` when the keys, such as `mod+s`, are pressed anywhere on the page. `false` turns it off. For a `setup` function. */
export function useShortcut(keys: MaybeRefOrGetter<string | false | undefined>, run: () => void): void {
  let stop = () => {};
  onMounted(() => (stop = listenShortcut(() => toValue(keys), matchesShortcut, run)));
  onBeforeUnmount(() => stop());
}

/** Copies text and says how the last copy went, on screen by `state` and to a screen reader by itself. It is reactive: read `clipboard.state` where it is used. */
export function useClipboard(options: ClipboardOptions = {}): { readonly state: CopyState; copy(text: string): Promise<boolean> } {
  const copier = createCopier(() => options, (state) => (now.state = state), announce);
  const now = shallowReactive({ state: 'idle' as CopyState, copy: (text: string) => copier.copy(text) });
  onBeforeUnmount(copier.stop);
  return now;
}

/** The size of the element that gets `ref`, undefined until it is on the page. It is reactive: read `box.size` where it is used. */
export function useElementSize(): { readonly size: ElementSize | undefined; ref(el: Element | ComponentPublicInstance | null): void } {
  const follow = sizeRef((size) => (now.size = size));
  const now = shallowReactive({
    size: undefined as ElementSize | undefined,
    ref: (el: Element | ComponentPublicInstance | null) => void follow(el && '$el' in el ? el.$el : el),
  });
  return now;
}

/** Whether something is open, and what opens and closes it. It is reactive, and `v-model:open="menu.open"` ties it to a component. */
export function useOpen(initial = false): { open: boolean } & OpenActions {
  const now: { open: boolean } & OpenActions = shallowReactive({
    open: initial,
    ...openActions(
      () => now.open,
      (open) => (now.open = open),
    ),
  });
  return now;
}
