'use client';

import { createForm, type FormHandle, type FormOptions, type FormRows } from '@flowact/ui';
import { useMemo, useState, useSyncExternalStore } from 'react';

/** What was changed and visited in a Form, its rows of repeated fields, and a reset. Give it to the Form as `form`. */
export function useForm<Rows extends FormRows = {}>(options?: FormOptions<Rows>): FormHandle<Rows> {
  const [store] = useState(() => createForm(options));
  const status = useSyncExternalStore(store.subscribe, store.read, store.read);
  return useMemo(() => ({ ...store, ...status }), [store, status]);
}
