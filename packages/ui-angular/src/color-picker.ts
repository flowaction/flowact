import { useMessages } from '@flowact/angular/in-language';
import { mountChevron, type ColorPickerFormat, type ColorPickerMessages, type ColorSwatch, type FieldSize } from '@flowact/ui';
import { adoptWith, COLOR_PICKER_CSS, COLOR_PICKER_MESSAGES, colorFormat, INNER_BUTTON, inputAttrs, mountClear, mountColor, mountPipette, NO_COLOR, swatchList, type ColorHandle } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { ColorPicker as UiColorPicker, ColorPickerArea, ColorPickerAreaThumb, ColorPickerEyeDropper, ColorPickerInput, ColorPickerSlider, ColorPickerSliderThumb, ColorPickerSwatch, ColorPickerSwatches, ColorPickerSwatchItem } from '@ui-sdk/angular/color-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/angular/popover';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, mounted } from './form-control.ts';
import { FsMount } from './mount.ts';

@Component({
  selector: 'fs-color-picker',
  imports: [UiColorPicker, ColorPickerArea, ColorPickerAreaThumb, ColorPickerEyeDropper, ColorPickerInput, ColorPickerSlider, ColorPickerSliderThumb, ColorPickerSwatch, ColorPickerSwatches, ColorPickerSwatchItem, Popover, PopoverContent, PopoverTrigger, FsAttrs, FsMount, NgTemplateOutlet],
  template: `<div
    uiColorPicker
    #picker="uiColorPicker"
    class="fs-color"
    space="hsv"
    [fsAttrs]="marked(aria())"
    [value]="current() ?? start"
    [format]="written()"
    (beforeValueChange)="change($event)"
    (valueCommit)="changeEnd.emit($event.value)"
    [name]="name()"
    [form]="form()"
    [required]="required()"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
  >
    <ng-template #parts>
      <div uiColorPickerArea class="fs-color-area"><div uiColorPickerAreaThumb class="fs-color-thumb" [attr.aria-label]="words().area"></div></div>
      <div uiColorPickerSlider channel="hue" class="fs-color-track"><div uiColorPickerSliderThumb class="fs-color-thumb" [attr.aria-label]="words().hue"></div></div>
      @if (alpha()) {<div uiColorPickerSlider channel="alpha" class="fs-color-track"><div uiColorPickerSliderThumb class="fs-color-thumb" [attr.aria-label]="words().alpha"></div></div>}
      <div class="fs-color-row">
        <input uiColorPickerInput class="fs-field fs-input" data-size="sm" [attr.aria-label]="words().text" />
        @if (eyeDropper()) {<button type="button" uiColorPickerEyeDropper class="fs-btn" data-variant="outline" data-size="sm" data-icon="" [attr.aria-label]="words().eyeDropper"><span class="fs-select-chev" [fsMount]="pipette"></span></button>}
      </div>
      @if (presets().length > 0) {
        <div uiColorPickerSwatches class="fs-color-swatches" [attr.aria-label]="words().swatches">@for (one of presets(); track one.value) {<button type="button" uiColorPickerSwatchItem class="fs-color-swatch" [value]="one.value" [attr.aria-label]="one.label"></button>}</div>
      }
    </ng-template>
    @if (inline()) {<div class="fs-color-panel" [class.is-none]="none()"><ng-container [ngTemplateOutlet]="parts" /></div>} @else {
      <ng-container uiPopover>
        <div class="fs-field fs-color-field" [fsAttrs]="look()">
          <button type="button" uiPopoverTrigger class="fs-color-open" [disabled]="picker.state().disabled" [attr.aria-label]="words().color + ': ' + text()"><span uiColorPickerSwatch class="fs-color-chip" [class.is-none]="none()" aria-hidden="true"></span><span [class.fs-color-none]="none()">{{ text() }}</span></button>
          @if (clearable() && !none() && !picker.state().disabled && !picker.state().readOnly) {<button type="button" class="fs-btn" [fsAttrs]="small" [attr.aria-label]="words().clear" (click)="clear()"><span class="fs-select-chev" [fsMount]="cross"></span></button>}
          <span class="fs-select-chev" [fsMount]="chevron"></span>
        </div>
        <ng-template uiPopoverContent align="start" [sideOffset]="6"><div class="fs-pop fs-color-panel" [class.is-none]="none()" [attr.aria-label]="words().color"><ng-container [ngTemplateOutlet]="parts" /></div></ng-template>
      </ng-container>
    }
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class ColorPicker extends FormControlInputs {
  /** Any CSS color. Null for none. */
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>(null);
  /** The color while it is dragged or typed. Null once it was taken away. */
  readonly valueChange = output<string | null>();
  /** The color once the drag, the key or the press ends. */
  readonly changeEnd = output<string | null>();
  readonly format = input<ColorPickerFormat>();
  readonly alpha = input(false, { transform: booleanAttribute });
  readonly swatches = input<readonly (string | ColorSwatch)[]>();
  readonly inline = input(false, { transform: booleanAttribute });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly eyeDropper = input(true, { transform: booleanAttribute });
  readonly placeholder = input<string>();
  readonly size = input<FieldSize>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<ColorPickerMessages>>();
  protected readonly told = useMessages('colorPicker', () => this.messages());
  private readonly now = this.filled(this.value, () => null);
  /** Undefined until it changes, so the default shows. */
  private readonly kept = signal<string | null | undefined>(undefined);
  protected readonly current = computed(() => {
    const [value, kept] = [this.now(), this.kept()];
    return value !== undefined ? value : kept !== undefined ? kept : this.defaultValue();
  });
  protected readonly none = computed(() => this.current() === null);
  protected readonly words = computed<ColorPickerMessages>(() => ({ ...COLOR_PICKER_MESSAGES, ...this.told() }));
  protected readonly text = computed(() => this.current() ?? this.placeholder() ?? this.words().placeholder);
  protected readonly written = computed(() => colorFormat(this.format()));
  protected readonly presets = computed(() => swatchList(this.swatches()));
  protected readonly look = computed(() => inputAttrs({ size: this.size(), invalid: this.wrong() }));
  protected readonly start: string = NO_COLOR;
  protected readonly small = INNER_BUTTON;
  protected readonly pipette = mountPipette;
  protected readonly cross = mountClear;
  protected readonly chevron = mountChevron;

  constructor() {
    super();
    let handle: ColorHandle | undefined;
    const read = () => ({ value: this.current(), required: this.required(), disabled: this.disabled(), form: this.form() });
    mounted((el) => {
      const root = el.firstElementChild as HTMLElement;
      adoptWith(COLOR_PICKER_CSS)(root);
      const own = (handle = mountColor(root, () => untracked(read), () => this.put(this.defaultValue())));
      return () => own.stop();
    });
    effect(() => {
      read();
      untracked(() => handle?.update());
    });
  }

  protected change({ value, reason }: { value: string; reason: string }): void {
    if (reason !== 'reset') this.put(value);
  }
  protected clear(): void {
    this.put(null);
    this.changeEnd.emit(null);
  }
  private put(value: string | null): void {
    this.kept.set(value);
    this.report(this.value, this.valueChange, value);
  }
}
