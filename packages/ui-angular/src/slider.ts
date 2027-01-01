import { useLocale, useMessages } from '@flowact/angular/in-language';
import type { Attrs, SliderMark, SliderMessages, SliderProps, SliderValue as Value } from '@flowact/ui';
import { adoptWith, inputAttrs, SLIDER_CSS, sliderEntries, sliderMarks, submitAs, thumbLabel, thumbsOf, thumbText } from '@flowact/ui/internal';
import { Component, computed, input, output } from '@angular/core';
import { Slider as UiSlider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from '@ui-sdk/angular/slider';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted } from './form-control.ts';
import { given } from './part.ts';

const NAMES = ['aria-label', 'aria-labelledby', 'aria-describedby'];

/** A number, or a list of them for a range. */
@Component({
  selector: 'fs-slider',
  imports: [UiSlider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue, FsAttrs],
  template: `<div
    uiSlider
    class="fs-slider"
    [fsAttrs]="attrs()"
    [value]="$any(now())"
    [defaultValue]="$any(first())"
    (valueChange)="report(value, valueChange, $any($event))"
    (valueCommit)="changeEnd.emit($any($event).value)"
    [min]="min()"
    [max]="max()"
    [step]="step()"
    [largeStep]="largeStep()"
    [minStepsBetweenThumbs]="minStepsBetween()"
    [orientation]="orientation()"
    [format]="format()"
    [locale]="region()"
    [name]="name()"
    [form]="form()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
  >
    @if (valueLabel() === 'text') {<output uiSliderValue #shown="uiSliderValue" class="fs-slider-value">{{ shown.state().text }}</output>}
    <div uiSliderControl class="fs-slider-control">
      <div uiSliderTrack class="fs-slider-track">
        <div uiSliderIndicator class="fs-slider-fill"></div>
        @for (mark of drawn(); track mark.key) {<span class="fs-slider-mark" aria-hidden="true" [style.--at]="mark.at">@if (mark.label !== undefined) {<span>{{ mark.label }}</span>}</span>}
        @for (index of thumbs(); track index) {
          <div uiSliderThumb class="fs-slider-thumb" [index]="index" [aria-label]="label(index)" [aria-labelledby]="named('aria-labelledby')" [aria-describedby]="named('aria-describedby')">@if (bubble()) {<output uiSliderValue #over="uiSliderValue" class="fs-slider-bubble" aria-hidden="true">{{ part(over.state().text, index) }}</output>}</div>
        }
      </div>
    </div>
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class Slider<V extends Value = number> extends FormControlInputs {
  readonly value = input<V>();
  readonly defaultValue = input<V>();
  /** The value while a thumb moves. */
  readonly valueChange = output<V>();
  /** The value once the drag or the key ends. */
  readonly changeEnd = output<V>();
  readonly min = input(undefined, { transform: maybeNumber });
  readonly max = input(undefined, { transform: maybeNumber });
  readonly step = input(undefined, { transform: maybeNumber });
  readonly largeStep = input(undefined, { transform: maybeNumber });
  readonly minStepsBetween = input(undefined, { transform: maybeNumber });
  readonly orientation = input<'horizontal' | 'vertical'>();
  readonly marks = input<readonly (number | SliderMark)[]>();
  readonly valueLabel = input<SliderProps['valueLabel']>();
  readonly format = input<SliderProps['format']>();
  readonly locale = input<string>();
  protected readonly region = useLocale(() => this.locale());
  readonly thumbLabels = input<readonly string[]>();
  readonly size = input<'sm' | 'md'>();
  readonly messages = input<Partial<SliderMessages>>();
  protected readonly told = useMessages('slider', () => this.messages());
  protected readonly now = this.filled<Value | undefined>(this.value, () => this.defaultValue() ?? this.min() ?? 0);
  protected readonly first = computed(() => this.defaultValue() ?? (this.value() === undefined ? (this.min() ?? 0) : undefined));
  /** One list per count, so a drag does not draw the thumbs again. */
  protected readonly thumbs = computed(() => thumbsOf(this.now() ?? this.defaultValue()), { equal: (a, b) => a.length === b.length });
  protected readonly drawn = computed(() => sliderMarks(given({ marks: this.marks(), min: this.min(), max: this.max() })));
  protected readonly bubble = computed(() => this.valueLabel() === 'thumb' || this.valueLabel() === 'always');
  protected readonly part = thumbText;
  /** The name of a slider with one thumb is that of its thumb. */
  protected readonly attrs = computed<Attrs>(() => ({
    ...Object.fromEntries(Object.entries(this.marked(this.aria())).filter(([name]) => this.thumbs().length > 1 || !NAMES.includes(name))),
    ...inputAttrs({ size: this.size() === 'sm' ? 'sm' : undefined }),
    'data-value': this.valueLabel(),
  }));

  constructor() {
    super();
    mounted((el) => (adoptWith(SLIDER_CSS)(el), submitAs(el, sliderEntries)));
  }

  protected named(name: string): string | undefined {
    return this.thumbs().length > 1 ? undefined : (this.aria()[name] as string | undefined);
  }

  protected label(index: number): string | undefined {
    return thumbLabel(given({ thumbLabels: this.thumbLabels(), messages: this.told() }), index, this.thumbs().length) ?? this.named('aria-label');
  }
}
