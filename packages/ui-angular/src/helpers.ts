import type { ClipboardOptions, CopyState, ElementSize, OpenActions } from '@flowact/ui';
import { createCopier, listenShortcut, openActions, sizeRef } from '@flowact/ui/internal';
import { afterNextRender, DestroyRef, inject, signal, type Signal, type WritableSignal } from '@angular/core';
import { announce, matchesShortcut } from '@ui-sdk/core';

/** Runs `run` when the keys, such as `mod+s`, are pressed anywhere on the page. `false` turns it off, and a signal can say so. Call it where `inject` works. */
export function useShortcut(keys: string | false | undefined | (() => string | false | undefined), run: () => void): void {
  let stop = () => {};
  afterNextRender(() => (stop = listenShortcut(() => (typeof keys === 'function' ? keys() : keys), matchesShortcut, run)));
  inject(DestroyRef).onDestroy(() => stop());
}

/** Copies text and says how the last copy went, on screen by `state` and to a screen reader by itself. Call it where `inject` works. */
export function useClipboard(options: ClipboardOptions = {}): { readonly state: Signal<CopyState>; copy(text: string): Promise<boolean> } {
  const state = signal<CopyState>('idle');
  const copier = createCopier(() => options, (next) => state.set(next), announce);
  inject(DestroyRef).onDestroy(copier.stop);
  return { state: state.asReadonly(), copy: (text) => copier.copy(text) };
}

/** The size of the element with `[fsMount]="box.ref"`, undefined until it is on the page. */
export function useElementSize(): { readonly size: Signal<ElementSize | undefined>; ref(el: Element): () => void } {
  const size = signal<ElementSize | undefined>(undefined);
  return { size: size.asReadonly(), ref: sizeRef((next) => size.set(next)) };
}

/** Whether something is open, and what opens and closes it. `[(open)]="menu.open"` ties it to a component. */
export function useOpen(initial = false): { readonly open: WritableSignal<boolean> } & OpenActions {
  const open = signal(initial);
  return { open, ...openActions(open, (next) => open.set(next)) };
}
