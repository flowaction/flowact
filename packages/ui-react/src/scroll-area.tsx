'use client';

import type { ScrollAreaProps } from '@flowact/ui';
import { mountScrollArea, scrollAxes, scrollViewAttrs } from '@flowact/ui/internal';
import { ScrollArea as ScrollRoot, ScrollAreaContent, ScrollAreaCorner, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '@ui-sdk/react/scroll-area';
import type { ComponentPropsWithRef, UIEventHandler } from 'react';
import { takesRef } from './compat.ts';
import { classes } from './dialog.tsx';

/** A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`. */
export const ScrollArea = /* @__PURE__ */ takesRef(function ScrollArea({ axis, scrollbars, hideDelay, stickToEnd, fade, label, onScroll, className, children, ...rest }: ScrollAreaProps & { /** `currentTarget` is the element that scrolls. */ onScroll?: UIEventHandler<HTMLDivElement> } & Omit<ComponentPropsWithRef<'div'>, 'onScroll'> & { [data: `data-${string}`]: unknown }) {
  const props = { ...(axis && { axis }), ...(scrollbars && { scrollbars }) };
  const bars = scrollAxes(props);
  const root = { type: scrollbars === 'native' ? undefined : scrollbars, scrollHideDelay: hideDelay, stickToEnd };
  return (
    <ScrollRoot {...(rest as object)} {...(root as object)} data-fade={fade ? '' : undefined} className={classes('fs-scroll', className)}>
      <ScrollAreaViewport className="fs-scroll-view" {...scrollViewAttrs({ label })} onScroll={onScroll as never}>
        <ScrollAreaContent>
          <div ref={mountScrollArea}>{children}</div>
        </ScrollAreaContent>
      </ScrollAreaViewport>
      {bars.map((one) => (
        <ScrollAreaScrollbar key={one} orientation={one} className="fs-scroll-bar">
          <ScrollAreaThumb className="fs-scroll-thumb" />
        </ScrollAreaScrollbar>
      ))}
      {bars.length > 1 && <ScrollAreaCorner />}
    </ScrollRoot>
  );
});
