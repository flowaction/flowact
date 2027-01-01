import { useMessages } from '@flowact/angular/in-language';
import { mountCheck, type Attrs, type StepItem as Item, type StepperMessages } from '@flowact/ui';
import { adoptWith, buttonLook, mountAlert, stepClass, stepNote, stepNumber, STEPPER_MESSAGES, STEPPER_STYLE, stepperAttrs, stepperClass } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChildren, Directive, inject, input, output, TemplateRef } from '@angular/core';
import { Stepper as Root, StepperDescription, StepperIndicator, StepperItem, StepperList, StepperNext, StepperPanel, StepperPrevious, StepperSeparator, StepperTitle, StepperTrigger } from '@ui-sdk/angular/stepper';
import { FsAttrs } from './attrs.ts';
import { host, type IconSource, ItemIcon } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { adopts, given } from './part.ts';

/** `icon` is SVG path data or trusted markup as text, or a template. */
export type StepItem = Item<IconSource>;

/** The content of one step, as a template: `<ng-template fsStepPanel="address">`. */
@Directive({ selector: '[fsStepPanel]' })
export class StepPanel {
  readonly value = input.required<string>({ alias: 'fsStepPanel' });
  readonly content = inject<TemplateRef<unknown>>(TemplateRef);
}

// The mark comes twice: a step that cannot be pressed has no button, and a template names its elements.
@Component({
  selector: 'fs-stepper',
  imports: [Root, StepperDescription, StepperIndicator, StepperItem, StepperList, StepperNext, StepperPanel, StepperPrevious, StepperSeparator, StepperTitle, StepperTrigger, FsAttrs, FsMount, ItemIcon, NgTemplateOutlet],
  template: `<ng-template #inside let-item let-index="index"><span class="fs-step-number">@if (item.loading) {<span class="fs-spinner"></span>} @else if (item.invalid) {<span [fsMount]="alert"></span>} @else if (item.icon) {<fs-item-icon [icon]="item.icon" />} @else {{{ index + 1 }}}</span>@if (!item.invalid && !item.loading) {<span class="fs-step-done" [fsMount]="check"></span>}</ng-template>
  <div uiStepper [class]="css()" [fsAttrs]="attrs()" [orientation]="orientation()" [linear]="linear()" [loop]="loop()" [value]="value()" [defaultValue]="defaultValue()" (valueChange)="pick($event)">
    <ol uiStepperList class="fs-steps">
      @for (item of items(); track item.value; let last = $last) {
        <li uiStepperItem #step="uiStepperItem" [value]="item.value" [completed]="item.completed ?? false" [disabled]="item.disabled ?? false" [class]="stepCss(item)">
          <div class="fs-step-main">
            @if (clickable()) {
              <button type="button" uiStepperTrigger class="fs-step-press"><span uiStepperIndicator class="fs-step-mark"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="{ $implicit: item, index: $index }" /></span></button>
            } @else {
              <span class="fs-step-press" [attr.aria-current]="step.state().status === 'current' ? 'step' : null"><span uiStepperIndicator class="fs-step-mark"><ng-container [ngTemplateOutlet]="inside" [ngTemplateOutletContext]="{ $implicit: item, index: $index }" /></span></span>
            }
            <div class="fs-step-text">
              <div uiStepperTitle class="fs-step-title">@if (number(item, $index, clickable()); as number) {<span class="fs-sr">{{ number }}</span>}{{ item.label }}</div>
              <div uiStepperDescription class="fs-step-note">@if (note(item).spoken; as spoken) {<span class="fs-sr">{{ spoken }}. </span>} @else {<span class="fs-step-done fs-sr">{{ texts().completed }}. </span>}{{ note(item).text }}</div>
            </div>
          </div>
          @if (!last) {<div uiStepperSeparator class="fs-step-line"></div>}
        </li>
      }
    </ol>
    @for (panel of panels(); track panel) {
      <ng-template uiStepperPanel [value]="panel.value()" [keepMounted]="keepMounted()"><div class="fs-step-panel"><ng-container [ngTemplateOutlet]="panel.content" /></div></ng-template>
    }
    @if (controls()) {
      <div class="fs-step-foot"><button type="button" uiStepperPrevious class="fs-btn" [fsAttrs]="quiet">{{ texts().previous }}</button><button type="button" uiStepperNext class="fs-btn" [fsAttrs]="strong">{{ texts().next }}</button></div>
    }
  </div>`,
  host: { '[style.display]': `'block'`, '[style.min-width]': `'0'` },
})
export class Stepper {
  readonly items = input.required<readonly StepItem[]>();
  readonly label = input.required<string>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string>();
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly linear = input(true, { transform: booleanAttribute });
  readonly clickable = input(true, { transform: booleanAttribute });
  readonly loop = input(true, { transform: booleanAttribute });
  readonly size = input<'sm' | 'md' | 'lg'>();
  readonly labelPlacement = input<'end' | 'bottom'>();
  readonly controls = input(false, { transform: booleanAttribute });
  readonly keepMounted = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<StepperMessages>>();
  protected readonly told = useMessages('stepper', () => this.messages());
  readonly valueChange = output<string>();
  protected readonly panels = contentChildren(StepPanel);
  protected readonly texts = computed(() => ({ ...STEPPER_MESSAGES, ...this.told() }));
  protected readonly css = computed(() => stepperClass({ orientation: this.orientation(), ...given({ labelPlacement: this.labelPlacement() }) }));
  protected readonly attrs = computed<Attrs>(() => stepperAttrs({ label: this.label(), ...given({ size: this.size() }) }));
  protected readonly quiet: Attrs = buttonLook({ variant: 'outline' });
  protected readonly strong: Attrs = buttonLook({ variant: 'primary' });
  protected readonly check: (el: Element) => void = mountCheck;
  protected readonly alert: (el: Element) => void = mountAlert;
  protected readonly stepCss: (item: StepItem) => string = stepClass;

  constructor() {
    const element = host();
    adopts(element, adoptWith(...STEPPER_STYLE));
  }

  protected readonly number = stepNumber;

  protected note(item: StepItem): ReturnType<typeof stepNote> {
    return stepNote(item, this.told());
  }

  protected pick(value: string | null): void {
    if (value !== null) this.valueChange.emit(value);
  }
}
