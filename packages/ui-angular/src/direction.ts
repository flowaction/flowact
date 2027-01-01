import type { Dir } from '@flowact/ui';
import { adoptWith, DIRECTION_CSS, pageDir, watchPageDir } from '@flowact/ui/internal';
import { afterNextRender, computed, DestroyRef, Directive, ElementRef, inject, input, signal, type Signal } from '@angular/core';
import { adopts } from './part.ts';

/** Sets the writing direction of a part of the page, popups included. */
@Directive({ selector: '[fsDirection]', host: { class: 'fs-direction', '[attr.dir]': 'dir() ?? null' } })
export class Direction {
  readonly dir = input<Dir>();
  private readonly around = inject(Direction, { optional: true, skipSelf: true });
  /** The direction inside, when this or one around it names one. */
  readonly current: Signal<Dir | undefined> = computed(() => this.dir() ?? this.around?.current());

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    adopts(element, adoptWith(DIRECTION_CSS));
  }
}

/** The direction of the nearest `Direction` that names one, else the page's. Call it where `inject` works. */
export function useDirection(): Signal<Dir> {
  const around = inject(Direction, { optional: true });
  // The server knows no page, so the first draw says `ltr` on both sides.
  const page = signal<Dir>('ltr');
  let stop = () => {};
  afterNextRender(() => {
    page.set(pageDir());
    stop = watchPageDir(() => page.set(pageDir()));
  });
  inject(DestroyRef).onDestroy(() => stop());
  return computed(() => around?.current() ?? page());
}
