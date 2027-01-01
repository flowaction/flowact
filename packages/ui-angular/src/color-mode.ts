import { useMessages } from '@flowact/angular/in-language';
import type { ColorMode, ColorModeMessages, ToggleSize } from '@flowact/ui';
import { applyColorMode, COLOR_MODE_MESSAGES, colorModeItems } from '@flowact/ui/internal';
import { afterRenderEffect, booleanAttribute, Component, computed, input, output, signal, untracked } from '@angular/core';
import { given } from './part.ts';
import { ToggleGroup } from './toggle.ts';

/** System, light or dark for the whole page. The app stores what `valueChange` says and hands it back as `value`. */
@Component({
  selector: 'fs-color-mode-switch',
  imports: [ToggleGroup],
  template: `<fs-toggle-group variant="segmented" [items]="items()" [label]="told()?.label ?? label" [size]="size()" [disabled]="disabled()" [iconOnly]="iconOnly()" [emptiable]="false" [value]="[mode() ?? 'system']" (valueChange)="pick($event)" />`,
  host: { '[style.display]': `'contents'` },
})
export class ColorModeSwitch {
  readonly value = input<ColorMode>();
  readonly defaultValue = input<ColorMode>();
  readonly modes = input<readonly ColorMode[]>();
  readonly iconOnly = input(true, { transform: booleanAttribute });
  readonly size = input<ToggleSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly target = input<HTMLElement>();
  readonly messages = input<Partial<ColorModeMessages>>();
  protected readonly told = useMessages('colorMode', () => this.messages());
  readonly valueChange = output<ColorMode>();
  private readonly own = signal<ColorMode | undefined>(undefined);
  protected readonly mode = computed(() => this.value() ?? this.own() ?? this.defaultValue());
  protected readonly items = computed(() => colorModeItems(given({ modes: this.modes(), messages: this.told() })));
  protected readonly label: string = COLOR_MODE_MESSAGES.label;

  constructor() {
    afterRenderEffect(() => {
      const [mode, target] = [this.mode(), this.target()];
      if (mode !== undefined) untracked(() => applyColorMode(mode, target));
    });
  }

  protected pick([next]: string[]): void {
    this.own.set(next as ColorMode);
    this.valueChange.emit(next as ColorMode);
  }
}
