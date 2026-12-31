import { Component, computed, signal } from '@angular/core';
import {
  Column,
  Columns,
  RadioGroup,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const MODES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const COLORS = [
  { value: '#1d4ed8', label: 'Blue' },
  { value: '#15803d', label: 'Green' },
  { value: '#b4235a', label: 'Red' },
];
const SIZES = [
  { value: 'sm', label: 'Tight' },
  { value: 'md', label: 'Usual' },
];

/** Light or dark, the colour, and how tight it stands, tried on a small page at once. */
@Component({
  selector: 'app-appearance-settings',
  imports: [Column, Columns, RadioGroup, Stack, Text, ToggleGroup],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="4">
          <fs-radio-group
            label="Colours"
            [items]="MODES"
            [(value)]="mode"
            orientation="horizontal"
          />
          <div fsStack [gap]="2">
            <p fsText weight="medium">Main colour</p>
            <div
              fsStack
              direction="row"
              [gap]="3"
              role="radiogroup"
              aria-label="Main colour"
            >
              @for (row of COLORS; track row.value) {
                <label
                  style="display: flex; gap: 6px; align-items: center; cursor: pointer"
                >
                  <input
                    type="radio"
                    name="main-colour"
                    [value]="row.value"
                    [checked]="color() === row.value"
                    (change)="color.set(row.value)"
                    style="inline-size: 18px; block-size: 18px"
                    [style.accent-color]="row.value"
                  />
                  {{ row.label }}
                </label>
              }
            </div>
          </div>
          <div fsStack [gap]="2" align="start">
            <p fsText weight="medium">How tight</p>
            <fs-toggle-group
              label="How tight"
              [items]="SIZES"
              [value]="[size()]"
              (valueChange)="howTight($event)"
              variant="segmented"
              [emptiable]="false"
            />
          </div>
        </div>
      </div>
      <div fsColumn>
        <section
          aria-label="How it looks"
          [attr.data-theme]="mode()"
          style="border: 1px solid var(--fs-border); border-radius: 10px"
          [style.color-scheme]="mode()"
          [style.padding.px]="size() === 'sm' ? 12 : 20"
          [style.background]="dark() ? '#14181d' : '#ffffff'"
          [style.color]="dark() ? '#e8edf2' : '#1c2329'"
        >
          <div style="display: grid" [style.gap.px]="size() === 'sm' ? 8 : 14">
            <strong>Greenhouse retrofit</strong>
            @for (
              name of ['Install the glass', 'Connect the heating'];
              track name;
              let i = $index
            ) {
              <div style="display: grid; gap: 5px">
                <span>{{ name }}</span>
                <span
                  style="block-size: 6px; border-radius: 3px"
                  [style.background]="dark() ? '#2c343d' : '#e3e9ee'"
                >
                  <span
                    style="display: block; block-size: 6px; border-radius: 3px"
                    [style.inline-size]="i ? '35%' : '70%'"
                    [style.background]="color()"
                  ></span>
                </span>
              </div>
            }
            <span
              style="justify-self: start; border-radius: 6px; color: #fff; font-weight: 600"
              [style.padding]="size() === 'sm' ? '4px 10px' : '8px 14px'"
              [style.background]="color()"
            >
              New task
            </span>
          </div>
        </section>
      </div>
    </div>
  `,
})
export class AppearanceSettings {
  protected readonly MODES = MODES;
  protected readonly COLORS = COLORS;
  protected readonly SIZES = SIZES;
  protected readonly mode = signal('light');
  protected readonly color = signal('#1d4ed8');
  protected readonly size = signal<'sm' | 'md'>('md');
  protected readonly dark = computed(() => this.mode() === 'dark');
  protected readonly howTight = ([next]: string[]) => {
    if (next) this.size.set(next as 'sm');
  };
}
