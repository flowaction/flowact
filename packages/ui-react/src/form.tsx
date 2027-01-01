'use client';

import type { FormProps, FormValues } from '@flowact/ui';
import { FORM_CLASS, FORM_START, mountForm, type Mounted } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useCallback, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';

export const Form = /* @__PURE__ */ takesRef(function Form<Output = FormValues>({ schema, errors, validateOn, onSubmit, onBusyChange, form, className, children, ref, ...rest }: FormProps<Output> & Omit<ComponentPropsWithRef<'form'>, keyof FormProps>) {
  const [state, show] = useState(FORM_START);
  const root = useRef<HTMLFormElement | null>(null);
  const mounted = useRef<Mounted>(undefined);
  const props: FormProps<Output> = { ...(schema && { schema }), ...(errors && { errors }), ...(validateOn && { validateOn }), ...(onSubmit && { onSubmit }), ...(onBusyChange && { onBusyChange }), ...(form && { form }) };
  const latest = useRef(props);
  // Before the form is mounted, so it starts with the props of this render.
  useEffect(() => {
    latest.current = props;
    mounted.current?.update();
  });
  useEffect(() => {
    mounted.current = mountForm(root.current as HTMLFormElement, () => latest.current, show);
    return () => mounted.current?.stop();
  }, []);
  const hold = useCallback(
    (el: HTMLFormElement | null) => {
      root.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
      return undefined;
    },
    [ref],
  );
  return (
    <form {...rest} className={className ? `${FORM_CLASS.form} ${className}` : FORM_CLASS.form} ref={hold}>
      {state.rest.length > 0 && (
        <div className={FORM_CLASS.errors} role="alert" tabIndex={-1}>
          {state.rest.length === 1 ? (
            state.rest[0]
          ) : (
            <ul>
              {state.rest.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {children}
    </form>
  );
});
