import { useMessages } from '@flowact/angular/in-language';
import type { RatingMessages } from '@flowact/ui';
import { adoptWith, inputAttrs, RATING_CSS, ratingNames, STAR } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output } from '@angular/core';
import { Rating as UiRating, RatingItem } from '@ui-sdk/angular/rating';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted } from './form-control.ts';
import { ItemIcon, type IconSource } from './item-icon.ts';

@Component({
  selector: 'fs-rating',
  imports: [UiRating, RatingItem, FsAttrs, ItemIcon],
  template: `<div
    uiRating
    #rating="uiRating"
    class="fs-rating"
    [fsAttrs]="attrs()"
    [value]="now()"
    [defaultValue]="defaultValue()"
    (valueChange)="report(value, valueChange, $event)"
    [max]="max()"
    [step]="step()"
    [deselectable]="clearable()"
    [getValueLabel]="score()"
    [name]="name()"
    [form]="form()"
    [required]="required()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
  >
    @for (index of rating.items(); track index) {<span uiRatingItem class="fs-rating-star" [index]="index"><span class="fs-icon fs-rating-off"><fs-item-icon [icon]="icon()" /></span><span class="fs-icon fs-rating-on"><fs-item-icon [icon]="icon()" /></span></span>}
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class Rating extends FormControlInputs {
  /** Null while nobody rated. */
  readonly value = input<number | null>();
  readonly defaultValue = input<number | null>();
  readonly valueChange = output<number | null>();
  /** SVG path data, trusted markup, or a template, instead of the star. */
  readonly icon = input<IconSource>(STAR);
  readonly max = input(5, { transform: (value: unknown) => maybeNumber(value) ?? 5 });
  readonly step = input(1, { transform: (value: unknown) => maybeNumber(value) ?? 1 });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly size = input<'sm' | 'md' | 'lg'>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<RatingMessages>>();
  protected readonly told = useMessages('rating', () => this.messages());
  protected readonly now = this.filled(this.value, () => null);
  private readonly names = computed(() => ratingNames({ messages: this.told(), readOnly: this.readOnly() }, this.aria()));
  protected readonly score = computed(() => this.names().score);
  protected readonly attrs = computed(() => ({ ...this.marked(this.names().rest), ...inputAttrs({ size: this.size() }) }));

  constructor() {
    super();
    mounted((el) => (adoptWith(RATING_CSS)(el), () => {}));
  }
}
