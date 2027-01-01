import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, CloseMessages, OverlayAlign, OverlayAnchor, OverlaySide, TooltipProps } from '@flowact/ui';
import { closeAttrs, mountClose, mountPopover, placement, POPOVER_CLASS, tooltipType } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, numberAttribute, type Signal, viewChild } from '@angular/core';
import { createPopoverController, Popover as PopoverRoot, PopoverArrow, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle } from '@ui-sdk/angular/popover';
import { Tooltip as TooltipRoot, TooltipArrow, TooltipContent, TooltipShortcut } from '@ui-sdk/angular/tooltip';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { FocusOverlay, Overlay } from './overlay.ts';
import { given } from './part.ts';

/** A small task beside its trigger. Without a `title`, name it: `[aria]="{ 'aria-label': 'Filters' }"`. */
@Component({
  selector: 'fs-popover',
  imports: [PopoverRoot, PopoverContent, PopoverArrow, PopoverTitle, PopoverDescription, PopoverClose, FsMount, FsAttrs],
  template: `<ng-container uiPopover [open]="open()" [defaultOpen]="defaultOpen()" [modal]="modal()" [controller]="$any(controller)" (beforeOpenChange)="why($event)" (openChange)="openChange.emit($event)">
    <div *uiPopoverContent="$any(place())" [class]="css.popover" [fsAttrs]="aria()" [attr.data-width]="width()">
      @if (arrow()) {<div uiPopoverArrow [class]="css.arrow"></div>}
      <div [class]="css.body" [fsMount]="adopt">
        @if (title() !== undefined) {<h2 uiPopoverTitle [class]="css.title">{{ title() }}</h2>}
        @if (description() !== undefined) {<p uiPopoverDescription [class]="css.description">{{ description() }}</p>}
        <ng-content />
      </div>
      @if (closeButton()) {
        <button uiPopoverClose type="button" [class]="css.close" [fsAttrs]="closing()"><span class="fs-icon-slot" [fsMount]="cross"></span></button>
      }
    </div>
  </ng-container>`,
  host: { '[attr.title]': 'null', '[style.display]': `'contents'` },
})
export class Popover extends FocusOverlay {
  readonly title = input<string>();
  readonly description = input<string>();
  readonly side = input<OverlaySide>();
  readonly align = input<OverlayAlign>();
  readonly sideOffset = input<number>();
  readonly arrow = input(false, { transform: booleanAttribute });
  readonly anchor = input<OverlayAnchor>();
  readonly width = input<'trigger'>();
  readonly modal = input(false, { transform: booleanAttribute });
  readonly closeButton = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<CloseMessages>>();
  protected readonly told = useMessages('close', () => this.messages());
  readonly aria = input<Attrs>({});
  /** @internal */
  readonly root: Signal<unknown> = viewChild(PopoverRoot);
  protected readonly place = computed(() => ({
    ...placement(given({ side: this.side(), align: this.align(), sideOffset: this.sideOffset(), arrow: this.arrow() })),
    anchor: this.anchor(),
    initialFocus: this.initialFocus(),
    finalFocus: this.finalFocus(),
  }));
  protected readonly closing = computed(() => ({ ...closeAttrs(this.told()), 'data-size': 'xs' }));
  protected readonly css: Readonly<Record<string, string>> = POPOVER_CLASS;
  protected readonly controller: object = createPopoverController();
  protected readonly adopt = mountPopover;
  protected readonly cross = mountClose;

  /** For a button of the app's own inside. */
  close(): void {
    (this.controller as { close: () => unknown }).close();
  }
}

/** A few words about its trigger, on hover and on keyboard focus: `<button fsButton [fsTrigger]="tip">` and `<fs-tooltip #tip text="Save" />`. */
@Component({
  selector: 'fs-tooltip',
  imports: [TooltipRoot, TooltipContent, TooltipArrow, TooltipShortcut, FsMount],
  template: `<ng-container uiTooltip [open]="open()" [defaultOpen]="defaultOpen()" [type]="kind()" [delay]="delay()" [closeDelay]="closeDelay()" [shortcut]="shortcut()" (openChange)="openChange.emit($event)">
    <div *uiTooltipContent="$any(place())" [class]="css.tooltip">
      @if (arrow()) {<div uiTooltipArrow [class]="css.arrow"></div>}
      <span [fsMount]="adopt">{{ text() }}</span>
      @if (shortcut() !== undefined) {<span uiTooltipShortcut [class]="css.shortcut"></span>}
    </div>
  </ng-container>`,
  host: { '[style.display]': `'contents'` },
})
export class Tooltip extends Overlay {
  readonly text = input.required<string>();
  readonly purpose = input<TooltipProps['purpose']>();
  readonly side = input<OverlaySide>();
  readonly align = input<OverlayAlign>();
  readonly sideOffset = input<number>();
  readonly delay = input(undefined, { transform: numberAttribute });
  readonly closeDelay = input(undefined, { transform: numberAttribute });
  readonly arrow = input(false, { transform: booleanAttribute });
  readonly shortcut = input<string>();
  /** @internal */
  readonly root: Signal<unknown> = viewChild(TooltipRoot);
  protected readonly kind = computed(() => tooltipType(this.purpose()));
  protected readonly place = computed(() => placement(given({ side: this.side(), align: this.align(), sideOffset: this.sideOffset(), arrow: this.arrow() })));
  protected readonly css: Readonly<Record<string, string>> = POPOVER_CLASS;
  protected readonly adopt = mountPopover;
}
