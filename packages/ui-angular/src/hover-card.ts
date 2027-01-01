import type { Attrs, OverlayAlign, OverlaySide } from '@flowact/ui';
import { mountPopover, placement, POPOVER_CLASS } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, type Signal, viewChild } from '@angular/core';
import { HoverCard as HoverCardRoot, HoverCardArrow, HoverCardContent } from '@ui-sdk/angular/hover-card';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { Overlay } from './overlay.ts';
import { given } from './part.ts';

/** A preview of what a link points to: `<a href="/kim" [fsTrigger]="card">` and `<fs-hover-card #card>`. */
@Component({
  selector: 'fs-hover-card',
  imports: [HoverCardRoot, HoverCardContent, HoverCardArrow, FsAttrs, FsMount],
  template: `<ng-container uiHoverCard [open]="open()" [defaultOpen]="defaultOpen()" [delay]="delay()" [closeDelay]="closeDelay()" [disabled]="disabled()" (openChange)="openChange.emit($event)">
    <div *uiHoverCardContent="$any(place())" [class]="css.popover" [fsAttrs]="aria()">
      @if (arrow()) {<div uiHoverCardArrow [class]="css.arrow"></div>}
      <div [class]="css.body" [fsMount]="adopt"><ng-content /></div>
    </div>
  </ng-container>`,
  host: { '[style.display]': `'contents'` },
})
export class HoverCard extends Overlay {
  readonly side = input<OverlaySide>();
  readonly align = input<OverlayAlign>();
  readonly sideOffset = input<number>();
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly arrow = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly aria = input<Attrs>({});
  /** @internal */
  readonly root: Signal<unknown> = viewChild(HoverCardRoot);
  protected readonly place = computed(() => placement(given({ side: this.side(), align: this.align(), sideOffset: this.sideOffset(), arrow: this.arrow() })));
  protected readonly css: Readonly<Record<string, string>> = POPOVER_CLASS;
  protected readonly adopt = mountPopover;
}
