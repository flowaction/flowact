/**
 * The `?tooltip` flag the Gantt, Scheduler and Timeline view pages share. `?tooltip` draws a description box in the
 * view's own popover and counts the views it makes, updates and destroys. `?tooltip=own` draws nothing in that box and
 * only records its anchor, as an app that opens its own kit's box instead does, so a test sees the empty box stay
 * hidden. The wrapper pages render the same text through their own prop, slot, snippet or template.
 */
import type { TooltipView } from '@flowact/dom';

export interface TooltipLog {
  made: number;
  updates: number;
  destroyed: number;
  /** The text of the last draw, so a test reads what the box was last asked to show. */
  last: string;
  /** The class of the element the box stands beside, the part of the contract an own-kit app uses. */
  anchor: string;
}

export const newTooltipLog = (): TooltipLog => ({ made: 0, updates: 0, destroyed: 0, last: '', anchor: '' });

/** A `tooltip` factory that writes `text(ctx)` into the box, or, with `own`, leaves the box empty. */
export function tooltipDemo<C extends { readonly anchor: HTMLElement }>(log: TooltipLog, own: boolean, text: (ctx: C) => string): (box: HTMLElement, ctx: C) => TooltipView<C> {
  return (box, ctx) => {
    log.made++;
    const write = (c: C): void => {
      log.updates++;
      log.last = text(c);
      log.anchor = c.anchor.className;
      if (!own && box.textContent !== log.last) box.textContent = log.last;
    };
    write(ctx);
    return {
      update: write,
      destroy: () => {
        log.destroyed++;
        box.textContent = '';
      },
    };
  };
}
