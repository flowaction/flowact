'use client';

import { useMessages } from '@flowact/react/language';
import type { MessageScrollerProps } from '@flowact/ui';
import { CHAT_CLASS, MESSAGE_SCROLLER_MESSAGES, mountMessageScroller, type Mounted } from '@flowact/ui/internal';
import { announce } from '@ui-sdk/core';
import { createScrollAreaController, ScrollArea, ScrollAreaScrollToEnd, ScrollAreaViewport } from '@ui-sdk/react/scroll-area';
import { type ComponentPropsWithRef, useCallback, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';

type Native = Omit<ComponentPropsWithRef<'div'>, keyof MessageScrollerProps> & { [data: `data-${string}`]: unknown };

/** Fills its parent, so give that one a height. */
export const MessageScroller = /* @__PURE__ */ takesRef(function MessageScroller({ follow, onReachStart, messages: said, className, children, ref, ...rest }: MessageScrollerProps & Native) {
  const messages = useMessages('messageScroller', said);
  const [controller] = useState(createScrollAreaController);
  const root = useRef<HTMLDivElement | null>(null);
  const mounted = useRef<Mounted>(undefined);
  const props = { ...(follow !== undefined && { follow }), ...(onReachStart && { onReachStart }), ...(messages && { messages }) };
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
    mounted.current?.update();
  });
  useEffect(() => {
    mounted.current = mountMessageScroller(root.current as HTMLElement, controller, announce, () => latest.current);
    return () => mounted.current?.stop();
  }, [controller]);
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
      return undefined;
    },
    [ref],
  );
  return (
    <ScrollArea {...(rest as object)} stickToEnd={follow !== false} controller={controller} className={className ? `${CHAT_CLASS.root} ${className}` : CHAT_CLASS.root} ref={hold}>
      <ScrollAreaViewport className={CHAT_CLASS.view} role="region" aria-label={messages?.label ?? MESSAGE_SCROLLER_MESSAGES.label}>
        <div className={CHAT_CLASS.rows} role="log" aria-live="off">
          {children}
        </div>
      </ScrollAreaViewport>
      <ScrollAreaScrollToEnd className={CHAT_CLASS.end} data-variant="outline" data-size="sm" />
    </ScrollArea>
  );
});
