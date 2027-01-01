'use client';

import { buttonAttrs, CLASS, pressButton, type ButtonProps, type IconButtonProps } from '@flowact/ui';
import { BUTTON_PROPS, mountButton } from '@flowact/ui/internal';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'button'>, (typeof BUTTON_PROPS)[number]>;

/** `onPress` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `onClick`. */
export const Button = /* @__PURE__ */ takesRef(function Button({ children, className, ref, onPress, onClick, variant, size, tone, type, disabled, loading, label, ...rest }: ButtonProps & { label?: string; onPress?: () => void } & Native) {
  // exactOptionalPropertyTypes: a prop nobody set is left out rather than passed as undefined.
  const props = { ...(variant && { variant }), ...(size && { size }), ...(tone && { tone }), ...(type && { type }), ...(label !== undefined && { label }), disabled: disabled === true, loading: loading === true };
  return (
    <button
      {...rest}
      {...buttonAttrs(props)}
      className={className ? `${CLASS.button} ${className}` : CLASS.button}
      ref={useAdopt(mountButton, ref as never)}
      onClick={(event) => {
        pressButton(event, props, onPress);
        onClick?.(event);
      }}
    >
      {children}
      {props.loading && <span className="fs-spinner" aria-hidden="true" />}
    </button>
  );
});

export const IconButton = Button as (props: IconButtonProps & { onPress?: () => void } & Native) => React.JSX.Element;
