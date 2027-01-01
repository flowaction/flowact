import type { Attrs, ProgressProps, Tone } from '@flowact/ui';
import { adoptWith, PROGRESS_CSS, progressView } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

@Component({
  selector: 'fs-progress',
  imports: [FsAttrs, FsMount],
  template: `@if (view().head) {
      <div class="fs-progress-head" aria-hidden="true">
        @if (!hideLabel()) {
          <span>{{ label() }}</span>
        }
        @if (showValue()) {
          <span class="fs-progress-value">{{ view().text }}</span>
        }
      </div>
    }
    <progress class="fs-progress-bar" [fsAttrs]="bar()" [fsMount]="adopt"></progress>`,
  host: { class: 'fs-progress' },
})
export class Progress {
  readonly label = input.required<string>();
  /** Null while the end is unknown. */
  readonly value = input<number | null>(null);
  readonly max = input<number>();
  readonly tone = input<Tone>();
  readonly size = input<'sm' | 'md'>();
  readonly hideLabel = input(false, { transform: booleanAttribute });
  readonly showValue = input(false, { transform: booleanAttribute });
  readonly formatValue = input<(value: number | null, max: number) => string>();
  /** More attributes for the native `progress` element. */
  readonly aria = input<Attrs>({});
  protected readonly view = computed(() =>
    progressView({
      ...given({ max: this.max(), tone: this.tone(), size: this.size(), formatValue: this.formatValue() }),
      label: this.label(),
      value: this.value(),
      hideLabel: this.hideLabel(),
      showValue: this.showValue(),
    } as ProgressProps),
  );
  protected readonly bar = computed(() => ({ ...this.view().bar, ...this.aria() }));
  protected readonly adopt: (el: Element) => void = adoptWith(PROGRESS_CSS);
}
