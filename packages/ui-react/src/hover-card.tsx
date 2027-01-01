'use client';

import type { HoverCardProps } from '@flowact/ui';
import { mountPopover, placement, POPOVER_CLASS as CLASS } from '@flowact/ui/internal';
import { HoverCard as HoverCardRoot, HoverCardArrow, HoverCardContent, HoverCardTrigger } from '@ui-sdk/react/hover-card';
import type { ReactElement, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { classes, type OverlayAttributes } from './dialog.tsx';

/** A preview of what a link points to. `trigger` is that link. */
export const HoverCard = /* @__PURE__ */ takesRef(function HoverCard({ trigger, children, side, align, sideOffset, delay, closeDelay, arrow, disabled, open, defaultOpen, onOpenChange, className, ...rest }: HoverCardProps & OverlayAttributes & { trigger: ReactElement; children?: ReactNode }) {
  const root = { open, defaultOpen, delay, closeDelay, disabled, onOpenChange: (next: boolean) => onOpenChange?.(next) };
  const place = placement({ ...(side && { side }), ...(align && { align }), ...(sideOffset !== undefined && { sideOffset }), arrow });
  return (
    <HoverCardRoot {...(root as object)}>
      <HoverCardTrigger render={trigger} />
      <HoverCardContent {...(rest as object)} {...(place as object)} className={classes(CLASS.popover, className)}>
        {arrow && <HoverCardArrow className={CLASS.arrow} />}
        <div className={CLASS.body} ref={mountPopover}>
          {children}
        </div>
      </HoverCardContent>
    </HoverCardRoot>
  );
});
