import type { Attrs, ImageProps } from '@flowact/ui';
import { adoptWith, IMAGE_CSS, imageAttrs, mountImage } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, DestroyRef, inject, input, type TemplateRef } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { drawAttrs, given } from './part.ts';

/** `placeholder` is a template that shows while the picture loads and `fallback` one for when it fails, instead of a plain box and of the `alt` text. */
@Component({
  selector: 'fs-image',
  imports: [FsAttrs, NgTemplateOutlet],
  template: `<img [fsAttrs]="aria()" [attr.srcset]="srcset()" [attr.sizes]="sizes()" [attr.loading]="loading()" [attr.width]="width()" [attr.height]="height()" [attr.src]="src()" [attr.alt]="alt()" />@if (placeholder(); as own) {<span class="fs-image-over is-loading" aria-hidden="true"><ng-container [ngTemplateOutlet]="own" /></span>} @else {<span class="fs-image-over is-loading" aria-hidden="true"></span>}<span class="fs-image-over is-failed" aria-hidden="true">@if (fallback(); as own) {<ng-container [ngTemplateOutlet]="own" />} @else {{{ alt() }}}</span>`,
  host: { class: 'fs-image' },
})
export class Image {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly fallbackSrc = input<string>();
  readonly ratio = input<ImageProps['ratio']>();
  readonly fit = input<ImageProps['fit']>();
  readonly shape = input<ImageProps['shape']>();
  readonly srcset = input<string>();
  readonly sizes = input<string>();
  readonly loading = input<'lazy' | 'eager'>();
  readonly width = input<number | string>();
  readonly height = input<number | string>();
  readonly placeholder = input<TemplateRef<unknown>>();
  readonly fallback = input<TemplateRef<unknown>>();
  /** More attributes for the `img`. */
  readonly aria = input<Attrs>({});
  protected readonly look = computed(() => imageAttrs(given({ ratio: this.ratio(), fit: this.fit(), shape: this.shape(), fallbackSrc: this.fallbackSrc() })));

  constructor() {
    const element = host();
    drawAttrs(() => this.look());
    let stop = () => {};
    afterNextRender(() => {
      adoptWith(IMAGE_CSS)(element);
      stop = mountImage(element);
    });
    inject(DestroyRef).onDestroy(() => stop());
  }
}
