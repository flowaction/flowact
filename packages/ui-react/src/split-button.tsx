'use client';

import { useMessages } from '@flowact/react/language';
import { mountChevron, type SplitButtonProps } from '@flowact/ui';
import { mountSplit, SPLIT_BUTTON_MESSAGES, SPLIT_CLASS } from '@flowact/ui/internal';
import type { ComponentPropsWithRef } from 'react';
import { Button, IconButton } from './button.tsx';
import { takesRef } from './compat.ts';
import { classes } from './dialog.tsx';
import { DropdownMenu } from './menu.tsx';

/** One action, and a menu of its other ways beside it. Attributes go to the action, `className` to the group. */
export const SplitButton = /* @__PURE__ */ takesRef(function SplitButton({
  items,
  onSelect,
  menuDisabled,
  messages: said,
  side,
  align,
  sideOffset,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...button
}: SplitButtonProps & { onPress?: () => void } & Omit<ComponentPropsWithRef<'button'>, keyof SplitButtonProps>) {
  const messages = useMessages('splitButton', said);
  const { variant, size, tone, disabled, loading } = button;
  const menu = { side, align: align ?? 'end', sideOffset, open, defaultOpen, onOpenChange, onSelect };
  return (
    <div role="group" className={classes(SPLIT_CLASS.group, className)} ref={mountSplit}>
      <Button {...button} />
      <DropdownMenu
        items={items}
        {...(Object.fromEntries(Object.entries(menu).filter(([, value]) => value !== undefined)) as object)}
        trigger={
          <IconButton {...(variant && { variant })} {...(size && { size })} {...(tone && { tone })} label={messages?.more ?? SPLIT_BUTTON_MESSAGES.more} className={SPLIT_CLASS.more} disabled={disabled === true || loading === true || menuDisabled === true}>
            <span className="fs-icon fs-icon-slot" ref={mountChevron} />
          </IconButton>
        }
      />
    </div>
  );
});
