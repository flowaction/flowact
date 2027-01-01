import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Angular has no ref callback: this hands the element it sits on to one of the kit's mount functions
 * (`adoptUiStyle`, `mountChevron`, `mountCheck`) once it is rendered. What the function returns runs when it leaves.
 */
@Directive({ selector: '[fsMount]' })
export class FsMount {
  readonly fsMount = input.required<(el: HTMLElement) => void>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let stop: unknown;
    afterNextRender(() => (stop = this.fsMount()(element)));
    inject(DestroyRef).onDestroy(() => typeof stop === 'function' && stop());
  }
}
