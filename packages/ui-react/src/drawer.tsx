'use client';

import { useMessages } from '@flowact/react/language';
import type { DrawerProps } from '@flowact/ui';
import { closeAttrs, DIALOG_CLASS as WINDOW, DRAWER_CLASS as CLASS, DRAWER_MESSAGES, drawerAttrs, handleMoves, mountClose, mountDrawer, openDetails } from '@flowact/ui/internal';
import { createDrawerController, Drawer as DrawerRoot, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerHandle, DrawerTitle, DrawerTrigger } from '@ui-sdk/react/drawer';
import { useState } from 'react';
import { takesRef } from './compat.ts';
import { classes, type OverlayAttributes, type OverlayContent, shown, type TriggerProps } from './dialog.tsx';

interface Slots extends TriggerProps, OverlayAttributes {
  children?: OverlayContent;
  /** The row of buttons, which stays in place while the content scrolls. */
  footer?: OverlayContent;
}

/** A Sheet that is dragged: shut, or from one size to the next. */
export const Drawer = /* @__PURE__ */ takesRef(function Drawer({
  trigger,
  children,
  footer,
  title,
  hideTitle,
  description,
  side,
  size,
  snapPoints,
  snapPoint,
  defaultSnapPoint,
  onSnapPointChange,
  modalAbove,
  handle,
  closeButton,
  closeOnOutsidePress,
  dismissible,
  onDismissAttempt,
  modal,
  initialFocus,
  finalFocus,
  messages: said,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...rest
}: DrawerProps & Slots) {
  const messages = useMessages('drawer', said);
  const [controller] = useState(createDrawerController);
  const close = () => void controller.close();
  const root = { open, defaultOpen, side: side ?? 'bottom', snapPoints: snapPoints && [...snapPoints], snapPoint, defaultSnapPoint, modalAbove, modal, closeOnOutsidePress, dismissible, controller };
  return (
    <DrawerRoot {...(root as object)} onOpenChange={(next, details) => onOpenChange?.(next, openDetails(details))} onSnapPointChange={(next) => onSnapPointChange?.(next as never)} onDismissAttempt={() => onDismissAttempt?.()}>
      {trigger && <DrawerTrigger render={trigger} />}
      <DrawerBackdrop className={CLASS.backdrop} />
      <DrawerContent {...(rest as object)} {...drawerAttrs({ size, snapPoints })} {...({ initialFocus, finalFocus } as object)} className={classes(CLASS.drawer, className)}>
        {handle !== false && (handleMoves(snapPoints) ? <DrawerHandle className={CLASS.handle} aria-label={messages?.resize ?? DRAWER_MESSAGES.resize} /> : <div className={CLASS.handle} aria-hidden="true" />)}
        <div className={WINDOW.head}>
          <DrawerTitle className={classes(WINDOW.title, hideTitle ? WINDOW.hidden : undefined)}>{title}</DrawerTitle>
          {description !== undefined && <DrawerDescription className={WINDOW.description}>{description}</DrawerDescription>}
        </div>
        <div className={WINDOW.body} ref={mountDrawer}>
          {shown(children, close)}
        </div>
        <div className={WINDOW.foot}>{shown(footer, close)}</div>
        {closeButton && (
          <DrawerClose {...closeAttrs(messages)} className={WINDOW.close} type="button">
            <span className="fs-icon-slot" ref={mountClose} />
          </DrawerClose>
        )}
      </DrawerContent>
    </DrawerRoot>
  );
});
