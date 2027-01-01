'use client';

import { useMessages } from '@flowact/react/language';
import type { InputClearProps, InputGroupProps, InputProps, PasswordInputProps, TextareaProps } from '@flowact/ui';
import { fitRows, INNER_BUTTON, INPUT_CLASS, INPUT_CLEAR_MESSAGES, INPUT_CSS, INPUT_GROUP_CSS, inputAttrs, mountClear, mountEye, PASSWORD_INPUT_MESSAGES, textareaAttrs } from '@flowact/ui/internal';
import { Input as LibInput, InputClear as LibClear, InputGroup as LibGroup } from '@ui-sdk/react/input';
import { PasswordInput as LibPassword, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/react/password-input';
import { Textarea as LibTextarea } from '@ui-sdk/react/textarea';
import { type ComponentPropsWithRef, useCallback, useRef, type Ref } from 'react';
import { takesRef, useLayoutEffect } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native<Tag extends 'input' | 'textarea' | 'div' | 'button', Own> = Omit<ComponentPropsWithRef<Tag>, keyof Own | 'onChange'>;
/** `onChange` gets the text, not the event. */
interface Changes {
  onChange?: (value: string) => void;
}
const BOX = [INPUT_CSS];
const GROUP = [INPUT_GROUP_CSS];
const join = (own: string, extra: string | undefined) => (extra ? `${own} ${extra}` : own);
/** The library tells an app that owns the value from one that does not by whether the prop is there. */
const given = (props: object) => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

export const Input = /* @__PURE__ */ takesRef(function Input({ size, invalid, value, defaultValue, onChange, className, ref, ...rest }: InputProps & Changes & Native<'input', InputProps>) {
  return <LibInput {...(rest as object)} {...inputAttrs({ size, invalid })} {...given({ value, defaultValue })} onValueChange={(next) => onChange?.(next)} className={join(INPUT_CLASS.input, className)} ref={useAdopt(BOX, ref as never)} />;
});

export const Textarea = /* @__PURE__ */ takesRef(function Textarea({ autoResize, minRows, maxRows, resize, invalid, value, defaultValue, onChange, className, ref, ...rest }: TextareaProps & Changes & Native<'textarea', TextareaProps>) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  const outer = useAdopt(BOX, ref as never);
  const both = useCallback(
    (el: HTMLTextAreaElement | null) => {
      own.current = el;
      return outer(el);
    },
    [outer],
  );
  useLayoutEffect(() => fitRows(own.current, given({ minRows, maxRows })), [minRows, maxRows]);
  return (
    <LibTextarea
      {...(rest as object)}
      {...textareaAttrs(given({ autoResize, resize, invalid }))}
      {...given({ value, defaultValue })}
      autoResize={autoResize === true}
      onValueChange={(next) => onChange?.(next)}
      className={join(INPUT_CLASS.textarea, className)}
      ref={both as Ref<HTMLTextAreaElement>}
    />
  );
});

export const InputGroup = /* @__PURE__ */ takesRef(function InputGroup({ size, className, ref, ...rest }: InputGroupProps & Native<'div', InputGroupProps>) {
  return <LibGroup role="group" {...(rest as object)} {...inputAttrs({ size })} className={join(INPUT_CLASS.group, className)} ref={useAdopt(GROUP, ref as never)} />;
});

export const InputClear = /* @__PURE__ */ takesRef(function InputClear({ messages: said, className, ...rest }: InputClearProps & Native<'button', InputClearProps>) {
  const messages = useMessages('inputClear', said);
  return (
    <LibClear aria-label={messages?.clear ?? INPUT_CLEAR_MESSAGES.clear} {...(rest as object)} {...INNER_BUTTON} className={join(INPUT_CLASS.button, className)}>
      <span className="fs-select-chev" ref={mountClear} />
    </LibClear>
  );
});

export const PasswordInput = /* @__PURE__ */ takesRef(function PasswordInput({ size, invalid, value, defaultValue, onChange, visible, defaultVisible, onVisibleChange, name, autoComplete, required, disabled, readOnly, messages: said, className, ref, ...rest }: PasswordInputProps & Changes & { onVisibleChange?: (visible: boolean) => void } & Native<'input', PasswordInputProps>) {
  const messages = useMessages('passwordInput', said);
  return (
    <LibPassword
      {...given({ value, defaultValue, visible, defaultVisible, name, required, disabled, readOnly })}
      {...inputAttrs({ size })}
      autoComplete={autoComplete ?? 'current-password'}
      onValueChange={(next) => onChange?.(next)}
      onVisibleChange={(next) => onVisibleChange?.(next)}
      className={join(`${INPUT_CLASS.group} fs-password`, className)}
    >
      <PasswordInputControl {...(rest as object)} {...inputAttrs({ invalid })} className={INPUT_CLASS.bare} ref={useAdopt(GROUP, ref as never) as Ref<HTMLInputElement>} />
      <PasswordInputToggle {...INNER_BUTTON} className={INPUT_CLASS.button} aria-label={messages?.show ?? PASSWORD_INPUT_MESSAGES.show}>
        <span className="fs-select-chev" ref={mountEye} />
      </PasswordInputToggle>
    </LibPassword>
  );
});
