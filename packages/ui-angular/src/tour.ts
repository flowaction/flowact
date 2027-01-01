import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, TourMessages, TourStep } from '@flowact/ui';
import { closeAttrs, mountClose, mountPopover, mountTour, openDetails, placement, POPOVER_CLASS, TOUR_CLASS, tourStays, tourView } from '@flowact/ui/internal';
import { afterRenderEffect, Component, computed, input, linkedSignal, numberAttribute, output, signal, untracked } from '@angular/core';
import { Popover as PopoverRoot, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle } from '@ui-sdk/angular/popover';
import { FsAttrs } from './attrs.ts';
import { Button } from './button.ts';
import { maybeNumber } from './form-control.ts';
import { FsMount } from './mount.ts';
import { maybe } from './overlay.ts';
import { given } from './part.ts';

/** Leads through a screen, one part at a time. */
@Component({
  selector: 'fs-tour',
  imports: [PopoverRoot, PopoverContent, PopoverTitle, PopoverDescription, PopoverClose, Button, FsMount, FsAttrs],
  template: `<ng-container uiPopover [open]="shown()" [modal]="true" (beforeOpenChange)="ask($event)">
    <div *uiPopoverContent="$any(place())" [class]="css.popover" [fsAttrs]="aria()">
      <div [class]="css.body" [fsMount]="adopt">
        <h2 uiPopoverTitle [class]="css.title">{{ view().step?.title }}</h2>
        @if (view().step?.description !== undefined) {<p uiPopoverDescription [class]="css.description">{{ view().step?.description }}</p>}
        <div [class]="css.foot">
          <span [fsMount]="lit"></span>
          <span [class]="css.progress">{{ view().progress }}</span>
          @if (!view().first) {<button fsButton size="sm" (press)="go(view().at - 1)">{{ view().words.previous }}</button>}
          <button fsButton size="sm" variant="primary" (press)="next()">{{ view().last ? view().words.done : view().words.next }}</button>
        </div>
      </div>
      <button uiPopoverClose type="button" [class]="css.close" [fsAttrs]="closing()"><span class="fs-icon-slot" [fsMount]="cross"></span></button>
    </div>
  </ng-container>`,
  host: { '[style.display]': `'contents'` },
})
export class Tour {
  readonly steps = input.required<readonly TourStep[]>();
  /** The step on screen, from 0, when the app holds it. */
  readonly step = input(undefined, { transform: maybeNumber });
  readonly defaultStep = input(0, { transform: numberAttribute });
  readonly stepChange = output<number>();
  /** Runs when the last step is done, before it closes. Leaving early only closes it. */
  readonly finish = output<void>();
  readonly open = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly defaultOpen = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly openChange = output<boolean>();
  readonly messages = input<Partial<TourMessages>>();
  protected readonly told = useMessages('tour', () => this.messages());
  /** Attributes of the popover itself. */
  readonly aria = input<Attrs>({});
  private readonly ownOpen = linkedSignal(() => this.defaultOpen() ?? false);
  private readonly ownStep = linkedSignal(() => this.defaultStep());
  private readonly handle = signal<ReturnType<typeof mountTour> | undefined>(undefined);
  protected readonly shown = computed(() => (this.open() ?? this.ownOpen()) && this.steps().length > 0);
  /** Template only. Typed wide, so the library's types stay out of the published declarations. */
  protected readonly view = computed(() => tourView(this.steps(), this.step() ?? this.ownStep(), this.told()));
  protected readonly place = computed(() => ({ ...placement(given({ side: this.view().step?.side, align: this.view().step?.align, sideOffset: 12 })), anchor: this.view().anchor }));
  protected readonly closing = computed(() => ({ ...closeAttrs(this.view().words), 'data-size': 'xs' }));
  protected readonly css: Readonly<Record<string, string>> = { ...POPOVER_CLASS, ...TOUR_CLASS, popover: `${POPOVER_CLASS.popover} ${TOUR_CLASS.root}` };
  protected readonly adopt = mountPopover;
  protected readonly cross = mountClose;
  protected readonly lit = (el: HTMLElement) => {
    const handle = mountTour(el);
    this.handle.set(handle);
    return () => {
      handle.stop();
      this.handle.set(undefined);
      // Opened again, it starts over.
      this.ownStep.set(untracked(this.defaultStep));
    };
  };

  constructor() {
    // After the render, so the Back button of the first step is gone by then.
    afterRenderEffect(() => {
      const step = this.view().step;
      const handle = this.handle();
      untracked(() => handle?.update(step));
    });
  }

  protected ask(change: { readonly value: boolean; readonly reason: string; cancel: () => void }): void {
    if (tourStays(change.value, openDetails(change))) change.cancel();
    else this.change(change.value);
  }

  protected go(next: number): void {
    this.ownStep.set(next);
    this.stepChange.emit(next);
  }

  protected next(): void {
    if (!this.view().last) return this.go(this.view().at + 1);
    this.finish.emit();
    this.change(false);
  }

  private change(next: boolean): void {
    this.ownOpen.set(next);
    this.openChange.emit(next);
  }
}
