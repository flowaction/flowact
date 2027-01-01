import { useMessages } from '@flowact/angular/in-language';
import type { MessageScrollerMessages } from '@flowact/ui';
import { CHAT_CLASS, MESSAGE_SCROLLER_MESSAGES, mountMessageScroller, type Mounted, type ScrollApi } from '@flowact/ui/internal';
import { afterNextRender, afterRenderEffect, booleanAttribute, Component, DestroyRef, inject, input, output } from '@angular/core';
import { announce } from '@ui-sdk/core';
import { createScrollAreaController, ScrollArea, ScrollAreaScrollToEnd, ScrollAreaViewport } from '@ui-sdk/angular/scroll-area';
import { host } from './item-icon.ts';
import { given } from './part.ts';

/** Fills its parent, so give that one a height. */
@Component({
  selector: 'fs-message-scroller',
  imports: [ScrollArea, ScrollAreaScrollToEnd, ScrollAreaViewport],
  template: `<div uiScrollArea [class]="css.root" [stickToEnd]="follow()" [controller]="$any(controller)">
    <div uiScrollAreaViewport [class]="css.view" role="region" [attr.aria-label]="told()?.label ?? label"><div [class]="css.rows" role="log" aria-live="off"><ng-content /></div></div>
    <button type="button" uiScrollAreaScrollToEnd [class]="css.end" data-variant="outline" data-size="sm"></button>
  </div>`,
  host: { '[style.display]': `'block'`, '[style.height]': `'100%'`, '[style.min-height]': `'0'` },
})
export class MessageScroller {
  readonly follow = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<MessageScrollerMessages>>();
  protected readonly told = useMessages('messageScroller', () => this.messages());
  readonly reachStart = output<void>();
  protected readonly controller: ScrollApi = createScrollAreaController();
  protected readonly css: Readonly<Record<keyof typeof CHAT_CLASS, string>> = CHAT_CLASS;
  protected readonly label: string = MESSAGE_SCROLLER_MESSAGES.label;

  constructor() {
    const element = host();
    let mounted: Mounted | undefined;
    afterNextRender(
      () => (mounted = mountMessageScroller(element.firstElementChild as HTMLElement, this.controller, announce, () => ({ ...given({ follow: this.follow(), messages: this.told() }), onReachStart: () => this.reachStart.emit() }))),
    );
    afterRenderEffect(() => {
      this.told();
      mounted?.update();
    });
    inject(DestroyRef).onDestroy(() => mounted?.stop());
  }
}
