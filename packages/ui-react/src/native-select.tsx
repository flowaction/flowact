'use client';

import { mountChevron, type Item, type NativeSelectProps } from '@flowact/ui';
import { firstValue, inputAttrs, isGroup, mountNativeSelect, NATIVE_SELECT_CLASS, NATIVE_SELECT_CSS } from '@flowact/ui/internal';
import { FieldControl } from '@ui-sdk/react/field';
import { type ComponentPropsWithRef, useEffect, useRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

const CSS = [NATIVE_SELECT_CSS];
const options = (items: readonly Item[]) =>
  items.map((item) => (
    <option key={item.value} value={item.value} disabled={item.disabled ?? false}>
      {item.label}
    </option>
  ));

export const NativeSelect = /* @__PURE__ */ takesRef(function NativeSelect({ items, value, defaultValue, placeholder, size, invalid, onChange, className, ref, ...rest }: NativeSelectProps & { onChange?: (value: string) => void } & Omit<ComponentPropsWithRef<'select'>, keyof NativeSelectProps | 'onChange' | 'children' | 'multiple'>) {
  const box = useRef<HTMLSpanElement>(null);
  const props = { ...(value !== undefined && { value }), ...(defaultValue !== undefined && { defaultValue }), ...(placeholder !== undefined && { placeholder }) };
  const latest = useRef({ props, onChange });
  useEffect(() => void (latest.current = { props, onChange }));
  useEffect(
    () =>
      mountNativeSelect(
        box.current?.querySelector('select') as HTMLSelectElement,
        () => latest.current.props,
        (next) => latest.current.onChange?.(next),
      ),
    [],
  );
  const first = firstValue(props);
  const select = (
    // React warns about a value nobody listens to. The change is heard natively, a reset with it.
    <select ref={useAdopt(CSS, ref as never)} {...(value !== undefined ? { value, onChange: () => {} } : first !== undefined && { defaultValue: first })}>
      {placeholder !== undefined && (
        <option value="" disabled hidden>
          {placeholder}
        </option>
      )}
      {items.map((item) =>
        isGroup(item) ? (
          <optgroup key={item.label} label={item.label} disabled={item.disabled ?? false}>
            {options(item.items)}
          </optgroup>
        ) : (
          options([item])
        ),
      )}
    </select>
  );
  return (
    <span className={className ? `${NATIVE_SELECT_CLASS} ${className}` : NATIVE_SELECT_CLASS} {...inputAttrs({ size })} ref={box}>
      <FieldControl {...(rest as object)} {...inputAttrs({ invalid })} render={select} />
      <span ref={mountChevron} />
    </span>
  );
});
