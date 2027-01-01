import type { ProgressCircleProps, Tone } from '@flowact/ui';
import { adoptWith, PROGRESS_CIRCLE_CSS, progressCircleView } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { adopts, drawAttrs, given } from './part.ts';

/** What is between the tags stands in the middle instead of the value text. */
@Component({
  selector: 'fs-progress-circle',
  imports: [FsAttrs],
  template: `<svg [fsAttrs]="view().svg"><circle class="fs-ring-track" [fsAttrs]="view().track" /><circle class="fs-ring-bar" [fsAttrs]="view().bar" /></svg><span class="fs-ring-in"><ng-content>@if (showValue()) {{{ view().text }}}</ng-content></span>`,
  host: { class: 'fs-ring' },
})
export class ProgressCircle {
  readonly label = input.required<string>();
  /** Null while the end is unknown. */
  readonly value = input<number | null>(null);
  readonly max = input<number>();
  readonly tone = input<Tone>();
  readonly size = input<ProgressCircleProps['size']>();
  readonly thickness = input<number>();
  readonly showValue = input(false, { transform: booleanAttribute });
  readonly formatValue = input<(value: number | null, max: number) => string>();
  protected readonly view = computed(() => progressCircleView({ label: this.label(), value: this.value(), ...given({ max: this.max(), tone: this.tone(), size: this.size(), thickness: this.thickness(), formatValue: this.formatValue() }) }));

  constructor() {
    const element = host();
    drawAttrs(() => this.view().root);
    adopts(element, adoptWith(PROGRESS_CIRCLE_CSS));
  }
}
