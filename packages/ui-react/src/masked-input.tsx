'use client';

import { maskText, type MaskedInputProps } from '@flowact/ui';
import { maskAttrs, mountMask } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useCallback, useRef } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { Input } from './input.tsx';
import { useMount } from './use-mount.ts';

/** `onChange` gets the text as it shows. `unmaskText` leaves out what the field wrote. */
export const MaskedInput = /* @__PURE__ */ takesRef(function MaskedInput({ mask, value, defaultValue, ref, ...rest }: MaskedInputProps & { onChange?: (value: string) => void } & Omit<ComponentPropsWithRef<'input'>, keyof MaskedInputProps | 'onChange'>) {
  const latest = useRef(mask);
  latest.current = mask;
  const mount = useCallback((el: HTMLElement) => mountMask(el as HTMLInputElement, () => latest.current), []);
  const shaped = (text: string | undefined) => (text === undefined ? undefined : maskText(text, mask));
  return <Input {...given(maskAttrs(mask))} {...rest} {...given({ value: shaped(value), defaultValue: shaped(defaultValue) })} ref={useMount(mount, ref as never) as never} />;
});
