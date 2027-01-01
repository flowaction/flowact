import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, FieldSize, InputClearMessages, PasswordInputMessages, PasswordInputProps, TextareaProps } from '@flowact/ui';
import { adoptWith, fitRows, INNER_BUTTON, INPUT_CLASS, INPUT_CLEAR_MESSAGES, INPUT_CSS, INPUT_GROUP_CSS, inputAttrs, mountClear, mountEye, PASSWORD_INPUT_MESSAGES, textareaAttrs } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, Component, computed, DestroyRef, Directive, effect, inject, input, numberAttribute, output, signal } from '@angular/core';
import { Input as UiInput, InputClear as UiInputClear, InputGroup as UiInputGroup } from '@ui-sdk/angular/input';
import { PasswordInput as UiPasswordInput, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/angular/password-input';
import { Textarea as UiTextarea } from '@ui-sdk/angular/textarea';
import { FsAttrs } from './attrs.ts';
import { FormValue } from './form-control.ts';
import { host } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, drawAttrs, given } from './part.ts';

const box = adoptWith(INPUT_CSS);
const group = adoptWith(INPUT_GROUP_CSS);
const maybe = (value: unknown): boolean | undefined => (value === undefined ? undefined : booleanAttribute(value));
const rows = (value: unknown): number | undefined => (value === undefined ? undefined : numberAttribute(value));

/**
 * On a native text element `formControlName`, `[formControl]` and `[(ngModel)]` use Angular's own value accessor, which tells
 * the directives beside it nothing. `[formField]` holds the value as it does in the components.
 */
@Directive()
abstract class NativeText extends FormValue {
  private readonly text = host();
  /** Angular's marks on the element, the one place its accessor leaves them. */
  private readonly failed = signal(false);
  protected override readonly wrong = computed(() => this.failed() || (this.invalid() && this.touched() !== false));

  protected follow(native: UiInput | UiTextarea): void {
    native.valueChange.subscribe((value) => this.hold(native.value, value));
  }

  ngAfterViewChecked(): void {
    this.failed.set(this.text.matches('.ng-invalid.ng-touched'));
  }
}

/** On the native input, so `type`, `name`, `placeholder` and every other attribute are the element's own. */
@Directive({
  selector: 'input[fsInput]',
  hostDirectives: [{ directive: UiInput, inputs: ['value', 'defaultValue', 'disabled', 'readOnly', 'required'], outputs: ['valueChange'] }],
  host: { class: 'fs-field fs-input' },
})
export class Input extends NativeText {
  readonly size = input<FieldSize>();

  constructor() {
    super();
    this.follow(inject(UiInput));
    const element = drawAttrs(() => inputAttrs({ size: this.size(), invalid: this.wrong() }));
    adopts(element, box);
  }
}

@Directive({
  selector: 'textarea[fsTextarea]',
  hostDirectives: [{ directive: UiTextarea, inputs: ['value', 'defaultValue', 'disabled', 'readOnly', 'required', 'autoResize'], outputs: ['valueChange'] }],
  host: { class: 'fs-field fs-input fs-textarea' },
})
export class Textarea extends NativeText {
  readonly autoResize = input(false, { transform: booleanAttribute });
  readonly minRows = input(undefined, { transform: rows });
  readonly maxRows = input(undefined, { transform: rows });
  readonly resize = input<TextareaProps['resize']>();

  constructor() {
    super();
    this.follow(inject(UiTextarea));
    const element = drawAttrs(() => textareaAttrs(given({ autoResize: this.autoResize(), resize: this.resize(), invalid: this.wrong() })));
    effect(() => fitRows(element, given({ minRows: this.minRows(), maxRows: this.maxRows() })));
    adopts(element, box);
  }
}

@Directive({ selector: '[fsInputGroup]', hostDirectives: [UiInputGroup], host: { class: 'fs-field fs-input-group', role: 'group' } })
export class InputGroup {
  readonly size = input<FieldSize>();

  constructor() {
    const destroy = inject(DestroyRef);
    const element = drawAttrs(() => inputAttrs({ size: this.size() }));
    afterNextRender(() => {
      group(element);
      if (element.isConnected) return;
      // Angular makes what is inside a closed dialog before it is on the page. The library looks for the input only then
      // and when a child comes or goes, so it is given one once the group has a size.
      const seen = new ResizeObserver(() => {
        if (!element.isConnected) return;
        seen.disconnect();
        element.appendChild(element.ownerDocument.createComment('')).remove();
      });
      seen.observe(element);
      destroy.onDestroy(() => seen.disconnect());
    });
  }
}

@Component({
  selector: 'button[fsInputClear]',
  imports: [FsMount],
  hostDirectives: [UiInputClear],
  template: `<span class="fs-select-chev" [fsMount]="cross"></span>`,
  host: { class: 'fs-btn', 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': '' },
})
export class InputClear {
  readonly messages = input<Partial<InputClearMessages>>();
  protected readonly told = useMessages('inputClear', () => this.messages());
  protected readonly cross = mountClear;

  constructor() {
    drawAttrs(() => ({ 'aria-label': this.told()?.clear ?? INPUT_CLEAR_MESSAGES.clear }));
  }
}

/** `aria` reaches the input itself, with any other native attribute in it, an `id` too. */
@Component({
  selector: 'fs-password-input',
  imports: [UiPasswordInput, PasswordInputControl, PasswordInputToggle, FsAttrs, FsMount],
  template: `<div
    uiPasswordInput
    [class]="css.group + ' fs-password'"
    [fsAttrs]="look()"
    [value]="now()"
    [defaultValue]="defaultValue()"
    (valueChange)="report(value, valueChange, $event)"
    [visible]="visible()"
    [defaultVisible]="defaultVisible()"
    (visibleChange)="visibleChange.emit($event)"
    [autoComplete]="autoComplete()"
    [name]="name()"
    [required]="required()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
  >
    <input uiPasswordInputControl [class]="css.bare" [fsAttrs]="attrs()" />
    <button uiPasswordInputToggle type="button" [class]="css.button" [fsAttrs]="button" [attr.aria-label]="told()?.show ?? show"><span class="fs-select-chev" [fsMount]="eye"></span></button>
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class PasswordInput extends FormValue {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
  readonly visible = input(undefined, { transform: maybe });
  readonly defaultVisible = input(undefined, { transform: maybe });
  readonly visibleChange = output<boolean>();
  readonly autoComplete = input<NonNullable<PasswordInputProps['autoComplete']>>('current-password');
  readonly name = input<string>();
  readonly placeholder = input<string>();
  readonly aria = input<Attrs>({});
  readonly size = input<FieldSize>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<PasswordInputMessages>>();
  protected readonly told = useMessages('passwordInput', () => this.messages());
  protected readonly now = this.filled(this.value, () => '');
  /** Template only. */
  protected readonly css: Readonly<Record<string, string>> = INPUT_CLASS;
  protected readonly button = INNER_BUTTON;
  protected readonly show: string = PASSWORD_INPUT_MESSAGES.show;
  protected readonly eye = mountEye;

  protected look(): Attrs {
    return inputAttrs({ size: this.size() });
  }

  protected attrs(): Attrs {
    return { placeholder: this.placeholder(), ...inputAttrs({ invalid: this.wrong() }), ...this.aria() };
  }
}
