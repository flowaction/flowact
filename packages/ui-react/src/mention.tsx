'use client';

import type { MentionEvents, MentionProps } from '@flowact/ui';
import { MENTION_CLASS, mountMention, type MentionHandle, type MentionState } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useEffect, useRef } from 'react';
import { Textarea } from './input.tsx';

type Native = Omit<ComponentPropsWithRef<'textarea'>, keyof MentionProps | keyof MentionEvents | 'onChange'>;

/** `className` goes to the box, every other native attribute to the textarea. */
export function Mention({ items, trigger, loading, messages, onSearch, onMention, className, ...rest }: MentionProps & MentionEvents & { onChange?: (value: string) => void } & Native) {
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
}
