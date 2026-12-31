import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Checkbox,
  Heading,
  Progress,
  ScrollArea,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const ROOMS = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: `Room ${i + 1}`,
  panes: 2 + ((i * 5) % 4),
}));

/** Actions that wait at the lower edge while the page scrolls, and say what they count. */
@Component({
  selector: 'app-bottom-actions',
  imports: [Button, Checkbox, Heading, Progress, ScrollArea, Stack, Text],
  template: `
    <div
      style="display: grid; grid-template-rows: minmax(0, 1fr) auto; block-size: 380px; max-inline-size: 520px; margin-inline: auto; border: 1px solid var(--fs-border); border-radius: 10px; overflow: hidden"
    >
      <fs-scroll-area label="Rooms">
        <div fsStack [gap]="3" style="padding: 16px">
          <h3 fsHeading [size]="4">Which rooms are measured?</h3>
          @for (row of ROOMS; track row.id) {
            <fs-checkbox
              label="{{ row.name }}, {{ row.panes }} panes"
              [checked]="done().includes(row.id)"
              (checkedChange)="onChange(row.id, $event)"
            />
          }
        </div>
      </fs-scroll-area>
      <div
        fsStack
        [gap]="2"
        style="padding: 12px; border-block-start: 1px solid var(--fs-border)"
      >
        <fs-progress
          label="Rooms measured"
          hideLabel
          size="sm"
          [value]="done().length"
          [max]="ROOMS.length"
        />
        <div fsStack direction="row" [gap]="2" align="center" wrap>
          <p fsText role="status" size="sm" style="margin-inline-end: auto">
            {{ done().length }} of {{ ROOMS.length }} rooms, {{ panes() }} panes
          </p>
          <button fsButton size="sm" (press)="onPress()">
            {{ done().length === ROOMS.length ? 'None' : 'All' }}
          </button>
          <button
            fsButton
            size="sm"
            variant="primary"
            [disabled]="!done().length"
            (press)="toast.success('' + panes() + ' panes are ordered')"
          >
            Order the glass
          </button>
        </div>
      </div>
    </div>
  `,
})
export class BottomActions {
  protected readonly ROOMS = ROOMS;
  protected readonly toast = toast;
  protected readonly done = signal<readonly number[]>([1, 2]);
  protected readonly panes = computed(() =>
    ROOMS.filter(({ id }) => this.done().includes(id)).reduce(
      (sum, one) => sum + one.panes,
      0
    )
  );
  protected readonly onChange = (id: number, on: boolean) => {
    this.done.set(on ? [...this.done(), id] : this.done().filter((one) => one !== id));
  };
  protected readonly onPress = () => {
    this.done.set(this.done().length === ROOMS.length ? [] : ROOMS.map(({ id }) => id));
  };
}
