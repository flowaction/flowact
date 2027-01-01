import type { FormHandle, FormOptions, FormRows } from '@flowact/ui';
import { createForm } from '@flowact/ui/internal';
import { shallowReactive } from 'vue';

/** What was changed and visited in a Form, its rows of repeated fields, and a reset. Give it to the Form as `form`. It is reactive: read `form.dirty` where it is used. */
export function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows> {
  const store = createForm(options);
  const state = shallowReactive({ ...store, ...store.read() });
  store.subscribe(() => Object.assign(state, store.read()));
  return state;
}
