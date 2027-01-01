'use client';

import { useMessages } from '@flowact/react/language';
import type { AlertDialogProps, DialogProps, SheetProps } from '@flowact/ui';
import { ALERT_DIALOG_MESSAGES, closeAttrs, DIALOG_CLASS as CLASS, mountClose, mountDialog, openDetails, windowAttrs } from '@flowact/ui/internal';
import { AlertDialog as AlertRoot, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@ui-sdk/react/alert-dialog';
import { createDialogController, Dialog as DialogRoot, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import { type ComponentPropsWithRef, type ReactElement, type ReactNode, useState } from 'react';
import { Button } from './button.tsx';
import { takesRef } from './compat.ts';

/** What an overlay shows. A function is handed `close`, for a button of the app's own. */
export type OverlayContent = ReactNode | ((close: () => void) => ReactNode);
/** The app's own button. The overlay puts its behaviour on it, so there is no element around it. */
export interface TriggerProps {
  trigger?: ReactElement;
}
/** Attributes of the element that opens. */
export type OverlayAttributes = Omit<ComponentPropsWithRef<'div'>, 'title' | 'children' | 'onSelect'> & { [data: `data-${string}`]: unknown };

export const classes = (own: string, extra: string | undefined): string => (extra ? `${own} ${extra}` : own);
export const shown = (content: OverlayContent, close: () => void): ReactNode => (typeof content === 'function' ? content(close) : content);

interface Slots extends TriggerProps, OverlayAttributes {
  children?: OverlayContent;
  /** The row of buttons, which stays in place while the content scrolls. */
  footer?: OverlayContent;
}

function Window({
  sheet,
  trigger,
  children,
  footer,
  title,
  hideTitle,
  description,
  size,
  side,
  closeButton,
  closeOnOutsidePress,
  modal,
  initialFocus,
  finalFocus,
  messages: said,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...rest
}: SheetProps & Slots & { sheet: boolean }) {
  const messages = useMessages('close', said);
  const [controller] = useState(createDialogController);
  const close = () => void controller.close();
  // exactOptionalPropertyTypes: the library takes undefined as not said, and its types do not say so.
  const root = { open, defaultOpen, modal, closeOnOutsidePress, controller, onOpenChange: (next: boolean, details: { reason: string }) => onOpenChange?.(next, openDetails(details)) };
  return (
    <DialogRoot {...(root as object)}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent {...(rest as object)} {...windowAttrs({ size, side })} {...({ initialFocus, finalFocus } as object)} className={classes(sheet ? CLASS.sheet : CLASS.dialog, className)}>
        <div className={CLASS.head}>
          <DialogTitle className={classes(CLASS.title, hideTitle ? CLASS.hidden : undefined)}>{title}</DialogTitle>
          {description !== undefined && <DialogDescription className={CLASS.description}>{description}</DialogDescription>}
        </div>
        <div className={CLASS.body} ref={mountDialog}>
          {shown(children, close)}
        </div>
        <div className={CLASS.foot}>{shown(footer, close)}</div>
        {/* Last, so focus on opening goes to the content first. */}
        {closeButton !== false && (
          <DialogClose {...closeAttrs(messages)} className={CLASS.close} type="button">
            <span className="fs-icon-slot" ref={mountClose} />
          </DialogClose>
        )}
      </DialogContent>
    </DialogRoot>
  );
}

/** A window over the page. `trigger` opens it without any state in the app. */
export const Dialog = /* @__PURE__ */ takesRef(function Dialog(props: DialogProps & Slots) {
  return <Window {...props} sheet={false} />;
});

/** A window held against one side of the screen. */
export const Sheet = /* @__PURE__ */ takesRef(function Sheet(props: SheetProps & Slots) {
  return <Window {...props} side={props.side ?? 'end'} sheet />;
});

/** A question that has to be answered. A press outside does not close it, and Escape is the same as cancel. */
export const AlertDialog = /* @__PURE__ */ takesRef(function AlertDialog({
  trigger,
  children,
  media,
  title,
  description,
  size,
  tone,
  onConfirm,
  initialFocus,
  finalFocus,
  messages: said,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...rest
}: AlertDialogProps & TriggerProps & OverlayAttributes & { children?: ReactNode; /** An icon or a picture above the title. */ media?: ReactNode }) {
  const messages = useMessages('alertDialog', said);
  const words = { ...ALERT_DIALOG_MESSAGES, ...messages };
  const root = { open, defaultOpen, onOpenChange: (next: boolean, details: { reason: string }) => onOpenChange?.(next, openDetails(details)) };
  return (
    <AlertRoot {...(root as object)}>
      {trigger && <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent {...(rest as object)} {...windowAttrs({ size, tone })} {...({ initialFocus, finalFocus } as object)} className={classes(CLASS.dialog, className)}>
        <div className={CLASS.head}>
          <div className={CLASS.media}>{media}</div>
          <AlertDialogTitle className={CLASS.title}>{title}</AlertDialogTitle>
          <AlertDialogDescription className={CLASS.description}>{description}</AlertDialogDescription>
        </div>
        <div className={CLASS.body} ref={mountDialog}>
          {children}
        </div>
        <div className={CLASS.foot}>
          <AlertDialogClose render={<Button>{words.cancel}</Button>} />
          <AlertDialogClose
            action={() => onConfirm?.()}
            render={(props, state) => (
              <Button {...(props as object)} variant="primary" {...(tone && { tone })} loading={state.pending}>
                {words.confirm}
              </Button>
            )}
          />
        </div>
      </AlertDialogContent>
    </AlertRoot>
  );
});
