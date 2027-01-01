'use client';

import { useMessages } from '@flowact/react/language';
import type { AvatarGroupProps, AvatarProps } from '@flowact/ui';
import { AVATAR_STYLE, avatarAttrs, avatarGroup, initialsOf } from '@flowact/ui/internal';
import { Avatar as AvatarRoot, AvatarFallback, AvatarImage } from '@ui-sdk/react/avatar';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native<Tag extends 'span' | 'div', P> = Omit<ComponentPropsWithRef<Tag>, keyof P> & { [data: `data-${string}`]: unknown };

/** Children stand in for the initials, an icon for instance. */
export const Avatar = /* @__PURE__ */ takesRef(function Avatar({ name, src, initials, size, status, decorative, delay, messages: said, className, ref, children, ...rest }: AvatarProps & Native<'span', AvatarProps>) {
  const messages = useMessages('avatar', said);
  return (
    <span {...rest} {...avatarAttrs({ name, decorative: decorative === true, ...(size && { size }), ...(status && { status }), ...(messages && { messages }) })} className={className ? `fs-avatar ${className}` : 'fs-avatar'} ref={useAdopt(AVATAR_STYLE, ref as never)}>
      <AvatarRoot className="fs-avatar-in">
        {src && <AvatarImage src={src} alt="" />}
        <AvatarFallback {...(delay !== undefined && { delay })}>{children ?? initials ?? initialsOf(name)}</AvatarFallback>
      </AvatarRoot>
      {status && <span className="fs-avatar-dot" data-status={status} />}
    </span>
  );
});

export const AvatarGroup = /* @__PURE__ */ takesRef(function AvatarGroup({ items, max, total, size, label, messages: said, className, ref, ...rest }: AvatarGroupProps & Omit<Native<'div', AvatarGroupProps>, 'children'>) {
  const messages = useMessages('avatarGroup', said);
  const { shown, rest: left, more } = avatarGroup({ items, ...(max !== undefined && { max }), ...(total !== undefined && { total }), ...(messages && { messages }) });
  const look = { ...(size && { size }), ...(messages && { messages }) };
  return (
    <div role="group" aria-label={label} {...rest} className={className ? `fs-avatars ${className}` : 'fs-avatars'} ref={useAdopt(AVATAR_STYLE, ref as never)}>
      {shown.map((item, index) => (
        <Avatar key={index} {...item} {...look} />
      ))}
      {left > 0 && (
        <span className="fs-avatar is-more" data-size={size === 'md' ? undefined : size} role="img" aria-label={more}>
          +{left}
        </span>
      )}
    </div>
  );
});
