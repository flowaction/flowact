import type { FormActions, FormOptions, FormRows, FormStatus } from '@flowact/ui';
import { createForm } from '@flowact/ui/internal';
import { computed, signal, type Signal } from '@angular/core';

/** What `useForm` gives: the state as signals, and what changes it. */
export type FormSignals<Rows extends FormRows = FormRows> = { readonly [Name in keyof FormStatus<Rows>]: Signal<FormStatus<Rows>[Name]> } & FormActions<Rows>;

/** What was changed and visited in a Form, its rows of repeated fields, and a reset. Give it to the Form as `form`. */
export function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormSignals<Rows> {
  const store = createForm(options);
  const state = signal(store.read());
  store.subscribe(() => state.set(store.read()));
  return { ...store, dirty: computed(() => state().dirty), changed: computed(() => state().changed), visited: computed(() => state().visited), rows: computed(() => state().rows) };
}
