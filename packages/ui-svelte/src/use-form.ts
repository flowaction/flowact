import type { FormHandle, FormOptions, FormRows } from '@flowact/ui';
import { createForm } from '@flowact/ui/internal';
import { createSubscriber } from 'svelte/reactivity';

/** What was changed and visited in a Form, its rows of repeated fields, and a reset. Give it to the Form as `form`. It is reactive: read `form.dirty` where it is used. */
export function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows> {
  const store = createForm(options);
  const seen = createSubscriber(store.subscribe);
  const now = () => (seen(), store.read());
  return {
    ...store,
    get dirty() {
      return now().dirty;
    },
    get changed() {
      return now().changed;
    },
    get visited() {
      return now().visited;
    },
    get rows() {
      return now().rows;
    },
  };
}
