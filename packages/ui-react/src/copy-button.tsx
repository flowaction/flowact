'use client';

import { useMessages } from '@flowact/react/language';
import { CLASS, type CopyButtonProps, type CopyState } from '@flowact/ui';
import { COPY_BUTTON_STYLE, copyView, createCopier, mountCopy } from '@flowact/ui/internal';
import { announce } from '@ui-sdk/core';
import { type ComponentPropsWithRef, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'button'>, keyof CopyButtonProps | 'children' | 'onCopy' | 'type'>;

export const CopyButton = /* @__PURE__ */ takesRef(function CopyButton({ value, variant, size, disabled, showLabel, messages: said, onCopy, className, onClick, ref, ...rest }: CopyButtonProps & { /** False where the browser refused. */ onCopy?: (done: boolean) => void } & Native) {
  const messages = useMessages('copyButton', said);
  const [state, draw] = useState<CopyState>('idle');
  const latest = useRef({ value, messages, onCopy });
  useEffect(() => {
    latest.current = { value, messages, onCopy };
  });
  const [copier] = useState(() => createCopier(() => latest.current, draw, announce, (done) => latest.current.onCopy?.(done)));
  useEffect(() => () => copier.stop(), [copier]);
  const { attrs, mark, text } = copyView({ variant, size, disabled, showLabel, messages }, state);
  return (
    <button
      {...rest}
      {...attrs}
      className={className ? `${CLASS.button} ${className}` : CLASS.button}
      ref={useAdopt(COPY_BUTTON_STYLE, ref as never)}
      onClick={(event) => {
        onClick?.(event);
        void copier.press(event.currentTarget);
      }}
    >
      <span className={mark} ref={mountCopy} />
      {text}
    </button>
  );
});
