import type { Attrs } from '@flowact/ui';
import { Directive, input } from '@angular/core';
import { drawAttrs } from './part.ts';

/** Angular has no attribute spread: puts what the core says on the element and takes off what it stops saying. */
@Directive({ selector: '[fsAttrs]' })
export class FsAttrs {
  readonly fsAttrs = input.required<Attrs>();

  constructor() {
    drawAttrs(() => this.fsAttrs());
  }
}
