'use client';

import { useMessages } from '@flowact/react/language';
import type { PopoverProps, TooltipProps } from '@flowact/ui';
import { closeAttrs, mountClose, mountPopover, openDetails, placement, POPOVER_CLASS as CLASS, tooltipType } from '@flowact/ui/internal';
import { createPopoverController, Popover as PopoverRoot, PopoverArrow, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import { Tooltip as TooltipRoot, TooltipArrow, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/react/tooltip';
import { type ComponentPropsWithRef, type ReactElement, useState } from 'react';
import { takesRef } from './compat.ts';
import { classes, type OverlayAttributes, type OverlayContent, shown, type TriggerProps } from './dialog.tsx';

/** A popover without a title on screen needs its name some other way. */
type Named = { title: string } | { title?: undefined; 'aria-label': string } | { title?: undefined; 'aria-labelledby': string };

/** A small task beside its trigger. */
export const Popover = /* @__PURE__ */ takesRef(function Popover({
  trigger,
  children,
  title,
  description,
  side,
  align,
  sideOffset,
  arrow,
  anchor,
  width,
  modal,
  closeButton,
  initialFocus,
  finalFocus,
  messages: said,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...rest
}: PopoverProps & Named & TriggerProps & OverlayAttributes & { children?: OverlayContent }) {
  const messages = useMessages('close', said);
  const [controller] = useState(createPopoverController);
  const root = { open, defaultOpen, modal, controller, onOpenChange: (next: boolean, details: { reason: string }) => onOpenChange?.(next, openDetails(details)) };
  const place = { ...placement({ ...(side && { side }), ...(align && { align }), ...(sideOffset !== undefined && { sideOffset }), arrow }), anchor, initialFocus, finalFocus };
  return (
    <PopoverRoot {...(root as object)}>
      {trigger && <PopoverTrigger render={trigger} />}
      <PopoverContent {...(rest as object)} {...(place as object)} data-width={width} className={classes(CLASS.popover, className)}>
        {arrow && <PopoverArrow className={CLASS.arrow} />}
        <div className={CLASS.body} ref={mountPopover}>
          {title !== undefined && <PopoverTitle className={CLASS.title}>{title}</PopoverTitle>}
          {description !== undefined && <PopoverDescription className={CLASS.description}>{description}</PopoverDescription>}
          {shown(children, () => void controller.close())}
        </div>
        {closeButton && (
          <PopoverClose {...closeAttrs(messages)} data-size="xs" className={CLASS.close} type="button">
            <span className="fs-icon-slot" ref={mountClose} />
          </PopoverClose>
        )}
      </PopoverContent>
    </PopoverRoot>
  );
});

/**
 * A few words about its trigger, on hover and on keyboard focus. Attributes go to the trigger, so a tooltip can be the
 * `trigger` of another overlay: `<Dialog trigger={<Tooltip text="Share" trigger={<IconButton …/>} />}>`.
 */
export const Tooltip = /* @__PURE__ */ takesRef(function Tooltip({
  trigger,
  text,
  purpose,
  side,
  align,
  sideOffset,
  delay,
  closeDelay,
  arrow,
  shortcut,
  open,
  defaultOpen,
  onOpenChange,
  ...rest
}: TooltipProps & { trigger: ReactElement } & ComponentPropsWithRef<'button'>) {
  const root = { type: tooltipType(purpose), delay, closeDelay, shortcut, open, defaultOpen, onOpenChange: (next: boolean) => onOpenChange?.(next) };
  const place = placement({ ...(side && { side }), ...(align && { align }), ...(sideOffset !== undefined && { sideOffset }), arrow });
  return (
    <TooltipRoot {...(root as object)}>
      <TooltipTrigger {...(rest as object)} render={trigger} />
      <TooltipContent {...(place as object)} className={CLASS.tooltip}>
        {arrow && <TooltipArrow className={CLASS.arrow} />}
        <span ref={mountPopover}>{text}</span>
        {shortcut !== undefined && <TooltipShortcut className={CLASS.shortcut} />}
      </TooltipContent>
    </TooltipRoot>
  );
});
