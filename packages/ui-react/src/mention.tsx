'use client';

import { useMessages } from '@flowact/react/language';
import type { MentionEvents, MentionProps } from '@flowact/ui';
import { MENTION_CLASS, mountMention, type MentionHandle, type MentionState } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useEffect, useRef } from 'react';
import { takesRef } from './compat.ts';
import { Textarea } from './input.tsx';

type Native = Omit<ComponentPropsWithRef<'textarea'>, keyof MentionProps | keyof MentionEvents | 'onChange'>;

/** `className` goes to the box, every other native attribute to the textarea. */
export const Mention = /* @__PURE__ */ takesRef(function Mention({ items, trigger, loading, messages: said, onSearch, onMention, className, ...rest }: MentionProps & MentionEvents & { onChange?: (value: string) => void } & Native) {
  const messages = useMessages('mention', said);
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<MentionHandle>(undefined);
  const state = { items, trigger, loading, messages, onSearch, onMention } as MentionState;
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    handle.current = mountMention(root.current as HTMLElement, latest.current);
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update(latest.current));
  return (
    <div className={className ? `${MENTION_CLASS} ${className}` : MENTION_CLASS} ref={root}>
      <Textarea {...rest} />
    </div>
  );
});
