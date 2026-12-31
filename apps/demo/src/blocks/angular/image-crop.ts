import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  Slider,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const SHAPES = [
  { value: 'round', label: 'Person' },
  { value: 'wide', label: 'Header' },
];
const PICTURE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#a9d3e8"/><circle cx="310" cy="70" r="34" fill="#ffe08a"/><path d="M0 220 120 120 230 220 300 160 400 230V300H0Z" fill="#5f9a74"/><path d="M130 250V170l60-44 60 44v80Z" fill="#fff"/><path d="M175 250v-50h30v50" fill="#7b5a3c"/></svg>')}")`;
const START = { x: 48, y: 65, zoom: 1.6 };

/** Cut a picture to the shape it is for: move it, bring it closer, and see it in its place. */
@Component({
  selector: 'app-image-crop',
  imports: [Button, Column, Columns, Slider, Stack, Text, ToggleGroup],
  template: `
    <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="4">
          <div
            (pointerdown)="thePartThat($event)"
            (pointermove)="onPointerMove($event)"
            (pointerup)="onPointerUp()"
            role="img"
            aria-label="The part that stays"
            style="background-repeat: no-repeat; margin-inline: auto; inline-size: 100%; border: 1px solid var(--fs-border); touch-action: none; cursor: grab"
            [style.background-image]="PICTURE"
            [style.background-size]="
              '' + at().zoom * (shape() === 'round' ? 134 : 100) + '%'
            "
            [style.background-position]="'' + at().x + '% ' + at().y + '%'"
            [style.aspect-ratio]="ratio()"
            [style.max-inline-size]="shape() === 'round' ? 260 : 'none'"
            [style.border-radius]="shape() === 'round' ? '50%' : 8"
          ></div>
          <p fsText size="sm" tone="muted" style="text-align: center">
            Drag the picture, or use the sliders.
          </p>
        </div>
      </div>
      <div fsColumn>
        <div fsStack [gap]="4">
          <div fsStack align="start">
            <fs-toggle-group
              label="What for"
              [items]="SHAPES"
              [value]="[shape()]"
              (valueChange)="whatFor($event)"
              variant="segmented"
              [emptiable]="false"
            />
          </div>
          <div fsStack [gap]="1">
            <p fsText size="sm">Closer</p>
            <fs-slider
              [min]="1.2"
              [max]="3"
              [step]="0.1"
              [value]="at().zoom"
              (valueChange)="closer($event)"
              [aria]="{ 'aria-label': 'Closer' }"
            />
          </div>
          <div fsStack [gap]="1">
            <p fsText size="sm">Left and right</p>
            <fs-slider
              [value]="leftAndRightValue()"
              (valueChange)="leftAndRight($event)"
              [aria]="{ 'aria-label': 'Left and right' }"
            />
          </div>
          <div fsStack [gap]="1">
            <p fsText size="sm">Up and down</p>
            <fs-slider
              [value]="upAndDownValue()"
              (valueChange)="upAndDown($event)"
              [aria]="{ 'aria-label': 'Up and down' }"
            />
          </div>
          <div fsStack direction="row" [gap]="2" align="center" justify="end">
            <p
              fsText
              role="status"
              size="sm"
              tone="muted"
              style="margin-inline-end: auto"
            >
              {{ at() === kept() ? 'Kept' : 'Not kept yet' }}
            </p>
            <button
              fsButton
              variant="ghost"
              [disabled]="at() === kept()"
              (press)="at.set(kept())"
            >
              Undo
            </button>
            <button
              fsButton
              variant="primary"
              [disabled]="at() === kept()"
              (press)="kept.set(at())"
            >
              Keep it
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ImageCrop {
  protected readonly PICTURE = PICTURE;
  protected readonly SHAPES = SHAPES;
  protected readonly shape = signal('round');
  protected readonly at = signal(START);
  protected readonly kept = signal(START);
  private from: { x: number; y: number } | undefined = undefined;
  protected readonly ratio = computed(() => (this.shape() === 'round' ? '1' : '3 / 1'));
  protected readonly picture = ({ x, y, zoom }: typeof START) => ({
    backgroundImage: PICTURE,
    backgroundSize: `${zoom * (this.shape() === 'round' ? 134 : 100)}%`,
    backgroundPosition: `${x}% ${y}%`,
    backgroundRepeat: 'no-repeat',
  });
  protected readonly hold = (is: number) => Math.min(100, Math.max(0, is));
  protected readonly thePartThat = (event: PointerEvent) => {
    (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
    this.from = { x: event.clientX, y: event.clientY };
  };
  protected readonly onPointerMove = (event: PointerEvent) => {
    if (!this.from) return;
    const { x, y } = this.from;
    this.from = { x: event.clientX, y: event.clientY };
    this.at.set({
      ...this.at(),
      x: this.hold(this.at().x - (event.clientX - x) / 2),
      y: this.hold(this.at().y - (event.clientY - y) / 2),
    });
  };
  protected readonly onPointerUp = () => {
    this.from = undefined;
  };
  protected readonly whatFor = ([next]: string[]) => {
    if (next) this.shape.set(next);
  };
  protected readonly closer = (zoom: number) => {
    this.at.set({ ...this.at(), zoom });
  };
  protected readonly leftAndRightValue = computed(() => Math.round(this.at().x));
  protected readonly leftAndRight = (x: number) => {
    this.at.set({ ...this.at(), x });
  };
  protected readonly upAndDownValue = computed(() => Math.round(this.at().y));
  protected readonly upAndDown = (y: number) => {
    this.at.set({ ...this.at(), y });
  };
}
