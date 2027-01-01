'use client';

import { useMessages } from '@flowact/react/language';
import type { FieldProps, FieldSetProps } from '@flowact/ui';
import { asList, FIELD_CLASS, FIELD_START, fieldError, FORM_FIELD_CSS, LABEL_CSS, mountAlert, mountField, type Mounted } from '@flowact/ui/internal';
import { Field as LibField, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet as LibSet } from '@ui-sdk/react/field';
import { Label as LibLabel } from '@ui-sdk/react/label';
import { type ComponentPropsWithRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

const LABEL = [LABEL_CSS];
const SET = [FORM_FIELD_CSS];
const join = (own: string, extra: string | undefined) => (extra ? `${own} ${extra}` : own);
type Text = { label?: ReactNode; description?: ReactNode };

/** The label of a control outside a Field, by `htmlFor` or around it. Inside a Field, give the Field its `label`. */
export const Label = /* @__PURE__ */ takesRef(function Label({ required, className, ref, ...rest }: { required?: boolean } & ComponentPropsWithRef<'label'>) {
  return <LibLabel {...(required && { 'data-required': '' })} {...(rest as object)} className={join('fs-label', className)} ref={useAdopt(LABEL, ref as never)} />;
});

export const Field = /* @__PURE__ */ takesRef(function Field({ label, description, error, name, required, disabled, invalid, orientation, count, messages: said, className, children, ref, ...rest }: Omit<FieldProps, 'label' | 'description'> & Text & Omit<ComponentPropsWithRef<'div'>, keyof FieldProps>) {
  const messages = useMessages('field', said);
  const [found, show] = useState(FIELD_START);
  const root = useRef<HTMLDivElement | null>(null);
  const mounted = useRef<Mounted>(undefined);
  const latest = useRef<Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'>>({});
  useEffect(() => {
    latest.current = { ...(name !== undefined && { name }), ...(required !== undefined && { required }), ...(count !== undefined && { count }), ...(messages && { messages }) };
    mounted.current?.update();
  });
  useEffect(() => {
    mounted.current = mountField(root.current as HTMLElement, () => latest.current, show);
    return () => mounted.current?.stop();
  }, []);
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
      return undefined;
    },
    [ref],
  );
  const own = asList(error);
  const errors = own.length ? own : found.errors;
  const wrong = errors.length > 0 || invalid === true;
  return (
    <LibField {...(rest as object)} {...(name !== undefined && { name })} disabled={disabled === true} {...(wrong && { invalid: true })} data-orientation={orientation === 'vertical' ? undefined : orientation} className={join(FIELD_CLASS.root, className)} ref={hold}>
      {label !== undefined && <FieldLabel className={FIELD_CLASS.label}>{label}</FieldLabel>}
      {children}
      {description !== undefined && <FieldDescription className={FIELD_CLASS.help}>{description}</FieldDescription>}
      {count === true && <FieldDescription className={FIELD_CLASS.count}>{found.count}</FieldDescription>}
      {errors.length > 0 ? (
        <FieldError key="own" match className={FIELD_CLASS.error}>
          <span ref={mountAlert} />
          {errors.length === 1 ? (
            <span>{errors[0]}</span>
          ) : (
            <ul>
              {errors.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
          )}
        </FieldError>
      ) : (
        invalid !== true && (
          <FieldError key="browser" className={FIELD_CLASS.error}>
            {(state) => {
              // Read first: the library draws this again when the browser's message changes.
              const message = state.message;
              return (
                <>
                  <span ref={mountAlert} />
                  <span>{fieldError(root.current, messages) ?? message}</span>
                </>
              );
            }}
          </FieldError>
        )
      )}
    </LibField>
  );
});

export const FieldSet = /* @__PURE__ */ takesRef(function FieldSet({ legend, description, disabled, className, children, ref, ...rest }: Omit<FieldSetProps, 'legend' | 'description'> & { legend: ReactNode; description?: ReactNode } & Omit<ComponentPropsWithRef<'fieldset'>, keyof FieldSetProps>) {
  return (
    <LibSet {...(rest as object)} disabled={disabled === true} className={join(FIELD_CLASS.set, className)} ref={useAdopt(SET, ref as never)}>
      <FieldLegend className={FIELD_CLASS.legend}>{legend}</FieldLegend>
      {description !== undefined && <FieldDescription className={FIELD_CLASS.help}>{description}</FieldDescription>}
      {children}
    </LibSet>
  );
});
