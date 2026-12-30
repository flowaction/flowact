import { afterNextRender, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Angular has no ref callback: this hands the element it sits on to one of the kit's mount functions
 * (`adoptUiStyle`, `mountChevron`, `mountCheck`) once it is rendered.
 */
@Directive({ selector: '[fsMount]' })
export class FsMount {
  readonly fsMount = input.required<(el: Element) => void>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => this.fsMount()(element));
  }
}
