import type { IndicatorProps, Tone } from '@flowact/ui';
import { adoptWith, INDICATOR_STYLE, indicatorView } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { adopts, given } from './part.ts';

/** What is between the tags is what the mark sits on. */
@Component({
  selector: 'fs-indicator',
  imports: [FsAttrs],
  template: `<ng-content />@if (view().shown) {<span class="fs-indicator-mark" [fsAttrs]="view().attrs" aria-hidden="true">{{ view().text }}</span><span class="fs-sr">{{ label() }}</span>}`,
  host: { class: 'fs-indicator' },
})
export class Indicator {
  readonly label = input.required<string>();
  readonly count = input<number | string>();
  readonly max = input<number>();
  readonly showZero = input(false, { transform: booleanAttribute });
  readonly tone = input<Tone>();
  readonly size = input<'sm' | 'md'>();
  readonly placement = input<IndicatorProps['placement']>();
  readonly shape = input<'square' | 'circle'>();
  readonly visible = input(true, { transform: booleanAttribute });
  protected readonly view = computed(() => indicatorView({ ...given({ count: this.count(), max: this.max(), tone: this.tone(), size: this.size(), placement: this.placement(), shape: this.shape() }), showZero: this.showZero(), visible: this.visible() }));

  constructor() {
    const element = host();
    adopts(element, adoptWith(...INDICATOR_STYLE));
  }
}
