import type { ScrollAreaProps } from '@flowact/ui';
import { mountScrollArea, scrollAxes, scrollViewAttrs } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { ScrollArea as ScrollRoot, ScrollAreaContent, ScrollAreaCorner, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '@ui-sdk/angular/scroll-area';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

/** A box that scrolls, with scrollbars of the theme. Give it a height, or a `max-height`. */
@Component({
  selector: 'fs-scroll-area',
  imports: [ScrollRoot, ScrollAreaViewport, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaCorner, FsAttrs, FsMount],
  template: `<div uiScrollArea class="fs-scroll" [type]="kind()" [scrollHideDelay]="hideDelay()" [stickToEnd]="stickToEnd()" [attr.data-fade]="fade() ? '' : null">
    <div *uiScrollAreaViewport class="fs-scroll-view" [fsAttrs]="view()" (scroll)="scrolled.emit($event)">
      <div *uiScrollAreaContent><div [fsMount]="adopt"><ng-content /></div></div>
    </div>
    @for (one of bars(); track one) {
      <div uiScrollAreaScrollbar [orientation]="one" class="fs-scroll-bar"><div uiScrollAreaThumb class="fs-scroll-thumb"></div></div>
    }
    @if (bars().length > 1) {<div uiScrollAreaCorner></div>}
  </div>`,
})
export class ScrollArea {
  readonly axis = input<NonNullable<ScrollAreaProps['axis']>>();
  readonly scrollbars = input<ScrollAreaProps['scrollbars']>();
  readonly hideDelay = input<number>();
  readonly stickToEnd = input(false, { transform: booleanAttribute });
  readonly fade = input(false, { transform: booleanAttribute });
  readonly label = input<string>();
  /** The `currentTarget` is the element that scrolls. Not `scroll`, which the browser fires on that element itself. */
  readonly scrolled = output<Event>();
  protected readonly kind = computed(() => {
    const kind = this.scrollbars();
    return kind === 'native' ? undefined : kind;
  });
  protected readonly bars = computed(() => scrollAxes(given({ axis: this.axis(), scrollbars: this.scrollbars() })));
  protected readonly view = computed(() => scrollViewAttrs({ label: this.label() }));
  protected readonly adopt = mountScrollArea;
}
