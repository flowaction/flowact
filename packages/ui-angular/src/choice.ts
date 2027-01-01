import { useMessages } from '@flowact/angular/in-language';
import { mountCheck, type Attrs, type CheckboxGroupMessages, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type SwitchIcons } from '@flowact/ui';
import { adoptWith, CHECKBOX_GROUP_MESSAGES, CHOICE_STYLE, choiceClass, choicesClass, groupAttrs, idList, ownName, mountClose, mountMinus, mountSvg } from '@flowact/ui/internal';
import { afterNextRender, afterRenderEffect, booleanAttribute, computed, DestroyRef, Directive, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Checkbox as CheckboxRoot, CheckboxGroup as CheckboxGroupRoot } from '@ui-sdk/angular/checkbox';
import { Radio, RadioGroup as RadioGroupRoot } from '@ui-sdk/angular/radio';
import { Switch as SwitchRoot } from '@ui-sdk/angular/switch';
import { FsAttrs } from './attrs.ts';
import { FormValue, NONE } from './form-control.ts';
import { host, maybe, nextId } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, given } from './part.ts';

/** The inputs a form control takes. */
@Directive()
abstract class FormInputs extends FormValue {
  readonly name = input<string>();
  readonly form = input<string>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly label = input<string>();
  readonly description = input<string>();
  readonly size = input<ChoiceSize>();
  readonly variant = input<ChoiceVariant>();
  /** ARIA attributes, and an `id`, for the control or the group. */
  readonly aria = input<Attrs>({});
}

/** A control with its label and description. Content between the tags is a label with more than text. */
@Directive()
abstract class ChoiceInputs extends FormInputs {
  readonly value = input<string>();
  readonly checked = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly defaultChecked = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  readonly checkedChange = output<boolean>();
  protected readonly on = this.filled(this.checked, () => false);
  private readonly text = viewChild.required<ElementRef<HTMLLabelElement>>('text');
  private readonly control = viewChild.required('control', { read: ElementRef<HTMLElement> });
  private readonly made = nextId();
  /** Content between the tags is only seen once it is on the page. */
  private readonly rich = signal(false);
  protected readonly named = computed(() => this.label() !== undefined || this.rich());
  protected readonly id = computed(() => (this.aria()['id'] as string | undefined) ?? this.made);
  // A control alone is no row: it stands on the line by itself, as if the host were not there.
  protected readonly css = computed(() => (this.named() ? choiceClass(this.variant()) : ''));
  protected readonly attrs = computed<Attrs>(() => ({
    ...this.marked(this.aria()),
    'data-size': this.size(),
    ...(this.named() && { ...ownName(this.id(), this.aria()), 'aria-describedby': idList(this.aria()['aria-describedby'] as string | undefined, this.description() && `${this.id()}-desc`) }),
  }));

  constructor() {
    super();
    const element = host();
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      adoptWith(...CHOICE_STYLE)(element);
      // A field writes the whole description list and only knows ids that are fixed in the template, so the control's own
      // goes back in front whenever the field writes.
      const control = this.control().nativeElement;
      const describe = () => {
        const own = `${this.id()}-desc`;
        const ids = control.getAttribute('aria-describedby') ?? '';
        if (this.description() && !ids.split(' ').includes(own)) control.setAttribute('aria-describedby', `${own} ${ids}`.trim());
      };
      const watch = new MutationObserver(describe);
      watch.observe(control, { attributes: true, attributeFilter: ['aria-describedby'] });
      destroyed.onDestroy(() => watch.disconnect());
      describe();
      this.rich.set(this.text().nativeElement.childElementCount > 0 || this.text().nativeElement.textContent.trim() !== '');
    });
    // A field around the control gives it an id of its own, so the label follows that one.
    afterRenderEffect(() => {
      if (!this.named()) return;
      const control = this.control().nativeElement;
      control.id ||= this.id();
      this.text().nativeElement.htmlFor = control.id;
    });
  }
}

@Component({
  selector: 'fs-checkbox',
  imports: [CheckboxRoot, FsAttrs, FsMount],
  template: `<button type="button" uiCheckbox #control class="fs-check" [fsAttrs]="attrs()" [checked]="indeterminate() ? 'indeterminate' : holds() ? (held() ?? defaultChecked() === true) : on()" [defaultChecked]="holds() ? defaultChecked() === true : defaultChecked()" (checkedChange)="change($event === true)" [parent]="parent()" [name]="name()" [value]="value()" [form]="form()" [required]="required()" [disabled]="disabled()" [readOnly]="readOnly()"><span class="fs-check-on" [fsMount]="check"></span><span class="fs-check-mixed" [fsMount]="minus"></span></button>
    <span class="fs-choice-text"><label #text class="fs-choice-label" [id]="id() + '-label'"><ng-content>{{ label() }}</ng-content></label>@if (description()) {<span class="fs-choice-desc" [id]="id() + '-desc'">{{ description() }}</span>}</span>`,
  host: { '[class]': 'css()', '[style.display]': `named() ? null : 'contents'` },
})
export class Checkbox extends ChoiceInputs {
  /** Shows that only a part is chosen, whatever `checked` says. A press asks for checked; the app takes this off. */
  readonly indeterminate = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  /** The checkbox of a group that follows the others. `CheckboxGroup` sets it for `selectAll`. */
  readonly parent = input<boolean | undefined, boolean | '' | undefined>(undefined, { transform: maybe });
  protected readonly check = mountCheck;
  protected readonly minus = mountMinus;
  /** The library keeps the last value it was given, so a checkbox that starts mixed and holds its own value would stay mixed. */
  protected readonly holds = computed(() => this.on() === undefined && this.indeterminate() !== undefined);
  protected readonly held = signal<boolean | undefined>(undefined);

  protected change(next: boolean): void {
    if (this.holds()) this.held.set(next);
    this.report(this.checked, this.checkedChange, next);
  }
}

@Component({
  selector: 'fs-switch',
  imports: [SwitchRoot, FsAttrs, FsMount],
  template: `<button type="button" uiSwitch #control class="fs-switch" [fsAttrs]="attrs()" [attr.aria-busy]="loading() || null" [checked]="on()" [defaultChecked]="defaultChecked()" (checkedChange)="report(checked, checkedChange, $event)" [name]="name()" [value]="value()" [form]="form()" [required]="required()" [disabled]="disabled()" [readOnly]="readOnly() || loading()"><i>@if (loading()) {<span class="fs-spinner" aria-hidden="true"></span>} @else if (drawn(); as icons) {<span class="fs-switch-on" [fsMount]="icons.on"></span><span class="fs-switch-off" [fsMount]="icons.off"></span>}</i></button>
    <span class="fs-choice-text"><label #text class="fs-choice-label" [id]="id() + '-label'"><ng-content>{{ label() }}</ng-content></label>@if (description()) {<span class="fs-choice-desc" [id]="id() + '-desc'">{{ description() }}</span>}</span>`,
  host: { '[class]': 'css()', '[style.display]': `named() ? null : 'contents'` },
})
export class Switch extends ChoiceInputs {
  /** True draws a check and a cross in the thumb. */
  readonly icons = input<boolean | SwitchIcons, boolean | '' | SwitchIcons>(false, { transform: (value) => (typeof value === 'object' ? value : booleanAttribute(value)) });
  readonly loading = input(false, { transform: booleanAttribute });
  protected readonly drawn = computed(() => {
    const icons = this.icons();
    if (typeof icons === 'object') return { on: mountSvg(icons.on), off: mountSvg(icons.off) };
    return icons ? { on: mountCheck, off: mountClose } : null;
  });
}

@Directive()
abstract class GroupInputs extends FormInputs {
  readonly items = input.required<readonly ChoiceItem[]>();
  protected readonly id = nextId();
  protected readonly attrs = computed<Attrs>(() => ({ ...this.marked(this.aria()), ...groupAttrs(this.id, given({ label: this.label(), description: this.description() }), this.aria()) }));

  constructor() {
    super();
    const element = host();
    adopts(element, adoptWith(...CHOICE_STYLE));
  }
}

@Component({
  selector: 'fs-radio-group',
  imports: [RadioGroupRoot, Radio, FsAttrs],
  template: `<div uiRadioGroup [class]="css()" [fsAttrs]="attrs()" [value]="now()" [defaultValue]="defaultValue()" (valueChange)="pick($event)" [name]="name()" [form]="form()" [required]="required()" [disabled]="disabled()" [readOnly]="readOnly()">
    @if (label()) {<span class="fs-label" [id]="id + '-label'">{{ label() }}</span>}
    @if (description()) {<span class="fs-help" [id]="id + '-desc'">{{ description() }}</span>}
    @for (item of items(); track item.value; let index = $index) {
      <span [class]="row()"><button type="button" uiRadio class="fs-radio" [value]="item.value" [disabled]="item.disabled ?? false" [attr.data-size]="size()" [attr.id]="id + '-' + index" [attr.aria-describedby]="item.description ? id + '-' + index + '-desc' : null"></button><span class="fs-choice-text"><label class="fs-choice-label" [attr.for]="id + '-' + index">{{ item.label }}</label>@if (item.description) {<span class="fs-choice-desc" [id]="id + '-' + index + '-desc'">{{ item.description }}</span>}</span></span>
    }
  </div>`,
  host: { '[style.display]': `'block'` },
})
export class RadioGroup extends GroupInputs {
  readonly orientation = input<'vertical' | 'horizontal'>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly valueChange = output<string>();
  protected readonly now = this.filled(this.value, () => null);
  protected readonly css = computed(() => choicesClass(this.orientation()));
  protected readonly row = computed(() => choiceClass(this.variant()));

  protected pick(value: string | null): void {
    if (value !== null) this.report(this.value, this.valueChange, value);
  }
}

@Component({
  selector: 'fs-checkbox-group',
  imports: [CheckboxGroupRoot, Checkbox, FsAttrs],
  template: `<div uiCheckboxGroup [class]="css" [fsAttrs]="attrs()" [allValues]="all()" [value]="$any(now())" [defaultValue]="$any(defaultValue())" (valueChange)="report(value, valueChange, $event)" [name]="name()" [form]="form()" [required]="required()" [disabled]="disabled()" [readOnly]="readOnly()">
    @if (label()) {<span class="fs-label" [id]="id + '-label'">{{ label() }}</span>}
    @if (description()) {<span class="fs-help" [id]="id + '-desc'">{{ description() }}</span>}
    @if (selectAll()) {<fs-checkbox parent [label]="allLabel()" [size]="size()" [variant]="variant()" />}
    @for (item of items(); track item.value) {
      <fs-checkbox [class.fs-choices-nested]="selectAll()" [value]="item.value" [label]="item.label" [description]="item.description" [disabled]="item.disabled ?? false" [size]="size()" [variant]="variant()" />
    }
  </div>`,
  host: { '[style.display]': `'block'` },
})
export class CheckboxGroup extends GroupInputs {
  protected readonly css: string = choicesClass();
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  /** A first checkbox that follows the others and sets them all. */
  readonly selectAll = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<CheckboxGroupMessages>>();
  protected readonly told = useMessages('checkboxGroup', () => this.messages());
  readonly valueChange = output<string[]>();
  protected readonly now = this.filled(this.value, () => NONE);
  protected readonly all = computed(() => this.items().map((item) => item.value));
  protected readonly allLabel = computed(() => this.told()?.selectAll ?? CHECKBOX_GROUP_MESSAGES.selectAll);
}
