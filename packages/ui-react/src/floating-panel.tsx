'use client';

import { useMessages } from '@flowact/react/language';
import type { FloatingPanelProps } from '@flowact/ui';
import { createFloating, type FloatingState } from '@flowact/ui/internal';
import { useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { Dialog, type OverlayAttributes, type OverlayContent, shown, type TriggerProps } from './dialog.tsx';

/** A window that leaves the page usable, moved by its head and sized by its corner. */
export const FloatingPanel = /* @__PURE__ */ takesRef(function FloatingPanel({ children, defaultPlace, onPlaceChangeEnd, resizable, minWidth, minHeight, messages: said, ...rest }: FloatingPanelProps & TriggerProps & OverlayAttributes & { children?: OverlayContent; /** The row of buttons, which stays in place while the content scrolls. */ footer?: OverlayContent }) {
  const messages = useMessages('floatingPanel', said);
  const latest = useRef<FloatingState>({});
  latest.current = { defaultPlace, onPlaceChangeEnd, resizable, minWidth, minHeight, messages };
  const [floating] = useState(() => createFloating(() => latest.current));
  return (
    <Dialog {...rest} modal={false} closeOnOutsidePress={false} {...(messages && { messages })}>
      {(close) => (
        <>
          {shown(children, close)}
          <div className="fs-float-tools" ref={floating.mount as (el: HTMLElement | null) => () => void} />
        </>
      )}
    </Dialog>
  );
});
