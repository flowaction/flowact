import type { FormErrors, FormLink, FormProps, FormValues, StandardSchema } from '@flowact/ui';
import { FORM_START, mountForm, type Mounted } from '@flowact/ui/internal';
import { afterNextRender, afterRenderEffect, Component, DestroyRef, ElementRef, inject, input, output, signal } from '@angular/core';
import { given } from './part.ts';

/**
 * On the native form. `onSubmit` is an input and not an event, since the form waits for the promise it returns and
 * hands the errors it returns to their fields.
 */
@Component({
  selector: 'form[fsForm]',
  template: `@if (state().rest.length > 0) {
      <div class="fs-form-errors" role="alert" tabindex="-1">
        @if (state().rest.length === 1) {
          {{ state().rest[0] }}
        } @else {
          <ul>
            @for (one of state().rest; track one) {
              <li>{{ one }}</li>
            }
          </ul>
        }
      </div>
    }
    <ng-content />`,
  host: { class: 'fs-form' },
})
export class Form<Output = FormValues> {
  readonly schema = input<StandardSchema<unknown, Output>>();
  readonly errors = input<FormErrors>();
  readonly validateOn = input<FormProps['validateOn']>();
  readonly onSubmit = input<FormProps<Output>['onSubmit']>();
  /** What `useForm` gave: it then knows which fields were changed and visited, and the rows of a repeated part. */
  readonly form = input<FormLink>();
  readonly busyChange = output<boolean>();
  protected readonly state = signal(FORM_START);

  constructor() {
    const form = inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;
    const read = (): FormProps<Output> =>
      given({ schema: this.schema(), errors: this.errors(), validateOn: this.validateOn(), onSubmit: this.onSubmit(), form: this.form(), onBusyChange: (busy: boolean) => this.busyChange.emit(busy) }) as FormProps<Output>;
    let mounted: Mounted | undefined;
    afterNextRender(() => (mounted = mountForm<Output>(form, read, (state) => this.state.set(state))));
    afterRenderEffect(() => {
      this.errors();
      mounted?.update();
    });
    inject(DestroyRef).onDestroy(() => mounted?.stop());
  }
}
