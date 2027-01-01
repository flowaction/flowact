'use client';

import { useMessages } from '@flowact/react/language';
import type { SkipLinkProps } from '@flowact/ui';
import { mountSkipLink, skip, SKIP_LINK_CLASS, SKIP_LINK_MESSAGES, skipLinkAttrs } from '@flowact/ui/internal';
import type { ComponentPropsWithoutRef } from 'react';

/** The first thing in the page: seen once it has focus, it takes the keyboard to `target`. */
export function SkipLink({ target, messages: said, className, children, onClick, ...rest }: SkipLinkProps & Omit<ComponentPropsWithoutRef<'a'>, 'target' | 'href'>) {
  const messages = useMessages('skipLink', said);
  return (
    <a
      {...rest}
      {...skipLinkAttrs(target)}
      className={className ? `${SKIP_LINK_CLASS} ${className}` : SKIP_LINK_CLASS}
      ref={mountSkipLink}
      onClick={(event) => {
        onClick?.(event);
        if (!event.isDefaultPrevented()) skip(event.nativeEvent, target);
      }}
    >
      {children ?? messages?.skip ?? SKIP_LINK_MESSAGES.skip}
    </a>
  );
}
