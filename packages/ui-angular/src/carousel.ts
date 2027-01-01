import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, CarouselMessages, CarouselProps, Gap } from '@flowact/ui';
import { ARROW_CLASS, ARROW_LOOK, adoptWith, CAROUSEL_MESSAGES, CAROUSEL_STYLE, carouselAttrs, carouselClass, carouselRow, mountNext, mountPause, mountPlay, mountPrevious } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChild, Directive, inject, input, output, TemplateRef } from '@angular/core';
import { Carousel as Root, CarouselContent, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPlayToggle, CarouselPrevious, CarouselViewport } from '@ui-sdk/angular/carousel';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, given } from './part.ts';

/** Draws one slide: `<ng-template fsCarouselSlide let-item let-index="index">`. */
@Directive({ selector: 'ng-template[fsCarouselSlide]' })
export class CarouselSlide {
  readonly content = inject<TemplateRef<unknown>>(TemplateRef);
}

@Component({
  selector: 'fs-carousel',
  imports: [Root, CarouselContent, CarouselIndicator, CarouselIndicatorGroup, CarouselItem, CarouselNext, CarouselPlayToggle, CarouselPrevious, CarouselViewport, FsAttrs, FsMount, NgTemplateOutlet],
  template: `<div uiCarousel [class]="css()" [fsAttrs]="attrs()" [attr.aria-label]="label()" [attr.aria-roledescription]="texts().carousel" [orientation]="orientation()" [align]="align()" [slidesPerPage]="step()" [loop]="loop()" [drag]="drag()" [defaultPlaying]="autoplay()" [interval]="interval()" [page]="page()" [defaultPage]="defaultPage()" (pageChange)="pageChange.emit($event)">
    <div class="fs-carousel-stage">
      @if (autoplay()) {
        <button type="button" uiCarouselPlayToggle #play="uiCarouselPlayToggle" class="fs-btn fs-carousel-play" [fsAttrs]="look">@if (play.state().playing) {<span class="fs-icon" [fsMount]="pauseIcon"></span>} @else {<span class="fs-icon" [fsMount]="playIcon"></span>}<span class="fs-sr">{{ play.state().playing ? texts().pause : texts().play }}</span></button>
      }
      @if (arrows() !== 'none') {
        <button type="button" uiCarouselPrevious [class]="arrowClass" [fsAttrs]="look" [attr.aria-label]="texts().previous"><span [fsMount]="previousIcon"></span></button>
      }
      <div *uiCarouselViewport class="fs-carousel-view">
        <div *uiCarouselContent class="fs-carousel-row" [fsAttrs]="row()">
          @for (item of items(); track $index) {
            <div uiCarouselItem class="fs-carousel-slide" [attr.aria-roledescription]="texts().slide" [attr.aria-label]="name(item, $index)">@if (slide(); as own) {<ng-container [ngTemplateOutlet]="own.content" [ngTemplateOutletContext]="{ $implicit: item, index: $index }" />}</div>
          }
        </div>
      </div>
      @if (arrows() !== 'none') {
        <button type="button" uiCarouselNext class="is-next {{ arrowClass }}" [fsAttrs]="look" [attr.aria-label]="texts().next"><span [fsMount]="nextIcon"></span></button>
      }
    </div>
    @if (dots()) {
      <div uiCarouselIndicatorGroup #group="uiCarouselIndicatorGroup" class="fs-carousel-dots" [attr.aria-label]="texts().pages">
        @for (one of pages(group.state().pageCount); track one) {
          <button type="button" uiCarouselIndicator [page]="one" class="fs-carousel-dot" [attr.aria-label]="texts().page(one)"></button>
        }
      </div>
    }
  </div>`,
  host: { '[style.display]': `'block'`, '[style.width]': `'100%'`, '[style.min-width]': `'0'` },
})
export class Carousel<T> {
  readonly items = input.required<readonly T[]>();
  readonly label = input.required<string>();
  readonly itemLabel = input<(item: T, index: number) => string>();
  /** With `[(page)]`. Left out, the component keeps the page, from `defaultPage`. */
  readonly page = input<number>();
  readonly defaultPage = input<number>();
  readonly perView = input<CarouselProps['perView']>();
  readonly step = input<number | 'auto'>(1);
  readonly align = input<'start' | 'center' | 'end'>('start');
  readonly gap = input<Gap>();
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly loop = input(false, { transform: booleanAttribute });
  readonly autoplay = input(false, { transform: booleanAttribute });
  readonly interval = input(5000);
  readonly arrows = input<'inside' | 'outside' | 'none'>('inside');
  readonly dots = input(true, { transform: booleanAttribute });
  readonly drag = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<CarouselMessages>>();
  protected readonly told = useMessages('carousel', () => this.messages());
  /** More attributes for the carousel element. */
  readonly aria = input<Attrs>({});
  readonly pageChange = output<number>();
  protected readonly slide = contentChild(CarouselSlide);
  protected readonly texts = computed(() => ({ ...CAROUSEL_MESSAGES, ...this.told() }));
  protected readonly css = computed(() => carouselClass(this.orientation()));
  protected readonly attrs = computed<Attrs>(() => ({ ...this.aria(), ...carouselAttrs({ arrows: this.arrows() }) }));
  protected readonly row = computed(() => carouselRow(given({ perView: this.perView(), gap: this.gap() })));
  protected readonly look: Attrs = ARROW_LOOK;
  protected readonly arrowClass: string = ARROW_CLASS;
  protected readonly previousIcon: (el: Element) => void = mountPrevious;
  protected readonly nextIcon: (el: Element) => void = mountNext;
  protected readonly playIcon: (el: Element) => void = mountPlay;
  protected readonly pauseIcon: (el: Element) => void = mountPause;

  constructor() {
    const element = host();
    adopts(element, adoptWith(...CAROUSEL_STYLE));
  }

  protected name(item: T, index: number): string {
    return this.itemLabel()?.(item, index) ?? this.texts().position(index + 1, this.items().length);
  }

  protected pages(count: number | null): number[] {
    return Array.from({ length: count ?? 0 }, (_, index) => index + 1);
  }
}
