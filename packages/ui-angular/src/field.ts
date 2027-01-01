import { useMessages } from '@flowact/angular/in-language';
import type { FieldMessages, FieldProps } from '@flowact/ui';
import { adoptWith, asList, FIELD_CLASS, FIELD_START, fieldError, FORM_FIELD_CSS, LABEL_CSS, mountAlert, mountField, type Mounted } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, afterRenderEffect, booleanAttribute, Component, computed, DestroyRef, Directive, effect, ElementRef, inject, input, signal, TemplateRef, untracked } from '@angular/core';
import { SIGNAL, signalSetFn } from '@angular/core/primitives/signals';
import { Field as UiField, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet as UiFieldSet } from '@ui-sdk/angular/field';
import { Label as UiLabel } from '@ui-sdk/angular/label';
import { FsMount } from './mount.ts';
import { adopts, drawAttrs, given } from './part.ts';

/** The label of a control outside a Field, by `for` or around it. Inside a Field, give the Field its `label`. */
@Directive({ selector: 'label[fsLabel]', hostDirectives: [UiLabel], host: { class: 'fs-label' } })
export class Label {
  readonly required = input(false, { transform: booleanAttribute });

  constructor() {
    const element = drawAttrs(() => ({ 'data-required': this.required() || undefined }));
    adopts(element, adoptWith(LABEL_CSS));
  }
}

/** `label` and `description` take a template for more than text. */
@Component({
  selector: 'fs-field',
  imports: [FieldLabel, FieldDescription, FieldError, FsMount, NgTemplateOutlet],
  // On the host, since a projected control looks for its Field from where it is written, which the inside of this template is not.
  hostDirectives: [{ directive: UiField, inputs: ['name', 'disabled'] }],
  template: `<ng-template #text let-value>@if (template(value); as more) {<ng-container [ngTemplateOutlet]="more" />} @else {{{ value }}}</ng-template>
    @if (label() !== undefined) {
      <label uiFieldLabel [class]="css.label"><ng-container [ngTemplateOutlet]="text" [ngTemplateOutletContext]="{ $implicit: label() }" /></label>
    }
    <ng-content />
    @if (description() !== undefined) {
      <p uiFieldDescription [class]="css.help"><ng-container [ngTemplateOutlet]="text" [ngTemplateOutletContext]="{ $implicit: description() }" /></p>
    }
    @if (count()) {
      <p uiFieldDescription [class]="css.count">{{ found().count }}</p>
    }
    @if (errors().length > 0) {
      <div uiFieldError [match]="true" [class]="css.error">
        <span [fsMount]="alert"></span>
        @if (errors().length === 1) {
          <span>{{ errors()[0] }}</span>
        } @else {
          <ul>
            @for (one of errors(); track one) {
              <li>{{ one }}</li>
            }
          </ul>
        }
      </div>
    } @else if (!invalid()) {
      <div uiFieldError #browser="uiFieldError" [class]="css.error">
        <span [fsMount]="alert"></span>
        <span>{{ words(browser.state) }}</span>
      </div>
    }`,
  host: { class: 'fs-form-item fs-form-field' },
})
export class Field {
  readonly label = input<string | TemplateRef<unknown>>();
  readonly description = input<string | TemplateRef<unknown>>();
  readonly error = input<string | readonly string[]>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly orientation = input<FieldProps['orientation']>();
  readonly count = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<FieldMessages>>();
  protected readonly told = useMessages('field', () => this.messages());
  protected readonly found = signal(FIELD_START);
  protected readonly errors = computed(() => {
    const own = asList(this.error());
    return own.length ? own : this.found().errors;
  });
  /** Template only. */
  protected readonly css: Readonly<Record<string, string>> = FIELD_CLASS;
  protected readonly alert = mountAlert;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const field = inject(UiField);
    drawAttrs(() => ({ 'data-orientation': this.orientation() === 'vertical' ? undefined : this.orientation() }));
    // A host directive takes its inputs from the app's template only, and this one is worked out here. This is what the
    // framework itself does to set a signal input.
    // An error that follows the browser's own `invalid` event is not read out, but only until the next timer, and Angular
    // draws after that. So the event is told once more right before the error is drawn.
    let quiet = false;
    const hush = () => {
      quiet = true;
      setTimeout(() => (quiet = false), 100);
    };
    this.element.addEventListener('invalid', hush, true);
    effect(() => {
      const wrong = this.errors().length > 0;
      signalSetFn(field.invalid[SIGNAL], wrong || this.invalid() || undefined);
      if (quiet && wrong) untracked(() => this.element.dispatchEvent(new Event('invalid', { cancelable: true })));
      quiet = false;
    });
    const read = (): Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'> => given({ name: field.name(), required: this.required(), count: this.count(), messages: this.told() });
    let mounted: Mounted | undefined;
    afterNextRender(() => (mounted = mountField(this.element, read, (state) => this.found.set(state))));
    afterRenderEffect(() => {
      read();
      mounted?.update();
    });
    inject(DestroyRef).onDestroy(() => mounted?.stop());
  }

  protected template(value: unknown): TemplateRef<unknown> | undefined {
    return value instanceof TemplateRef ? value : undefined;
  }

  protected words(state: (() => { message: string }) | void): string {
    const message = state?.().message;
    return message ? (fieldError(this.element, this.told()) ?? message) : '';
  }
}

@Component({
  selector: 'fieldset[fsFieldSet]',
  imports: [FieldLegend, FieldDescription],
  hostDirectives: [{ directive: UiFieldSet, inputs: ['disabled'] }],
  template: `<legend uiFieldLegend [class]="css.legend">{{ legend() }}</legend>
    @if (description() !== undefined) {
      <p uiFieldDescription [class]="css.help">{{ description() }}</p>
    }
    <ng-content />`,
  host: { class: 'fs-fieldset' },
})
export class FieldSet {
  readonly legend = input.required<string>();
  readonly description = input<string>();
  protected readonly css: Readonly<Record<string, string>> = FIELD_CLASS;

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    adopts(element, adoptWith(FORM_FIELD_CSS));
  }
}
