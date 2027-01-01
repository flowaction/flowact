import { buttonAttrs, CLASS, pressButton, type ButtonProps, type ButtonSize, type ButtonVariant } from '@flowact/ui';
import { mountButton } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { drawAttrs } from './part.ts';

/**
 * On the native button, so `form`, `name`, `class` and every ARIA attribute are the element's own. `label` makes it
 * an icon button and names it. `press` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `(click)`.
 */
@Component({
  selector: 'button[fsButton]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />@if (loading()) {<span class="fs-spinner" aria-hidden="true"></span>}`,
  host: { '(click)': 'click($event)', '[class]': 'css' },
})
export class Button {
  readonly variant = input<ButtonVariant>();
  readonly size = input<ButtonSize>();
  readonly tone = input<'danger'>();
  readonly type = input<'button' | 'submit' | 'reset'>();
  readonly label = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly press = output<void>();
  protected readonly css: string = CLASS.button;

  constructor() {
    const element = drawAttrs(() => buttonAttrs(this.props()));
    afterNextRender(() => mountButton(element));
  }

  private props(): ButtonProps & { label?: string } {
    // exactOptionalPropertyTypes: an input nobody set is left out rather than passed as undefined.
    const [variant, size, tone, type, label] = [this.variant(), this.size(), this.tone(), this.type(), this.label()];
    return { ...(variant && { variant }), ...(size && { size }), ...(tone && { tone }), ...(type && { type }), ...(label !== undefined && { label }), disabled: this.disabled(), loading: this.loading() };
  }

  protected click(event: Event): void {
    pressButton(event, this.props(), () => this.press.emit());
  }
}
