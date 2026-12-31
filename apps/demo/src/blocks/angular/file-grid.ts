import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  Empty,
  EmptyActions,
  EmptyTitle,
  NativeSelect,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const FILES = [
  { name: 'Roof, east side.pdf', size: 2.4, kind: 'PDF' },
  { name: 'West bay.jpg', size: 4.1, kind: 'JPG' },
  { name: 'Costs.xlsx', size: 0.3, kind: 'XLSX' },
  { name: 'Permit 4410.pdf', size: 0.8, kind: 'PDF' },
  { name: 'Pump.jpg', size: 3.2, kind: 'JPG' },
  { name: 'Offer, glass.pdf', size: 0.5, kind: 'PDF' },
];
const TONE = { PDF: 'danger', JPG: 'info', XLSX: 'success' } as Readonly<
  Record<string, 'danger' | 'info' | 'success'>
>;
const SORTS = [
  { value: 'name', label: 'By name' },
  { value: 'size', label: 'Largest first' },
];

/** Files as tiles, to choose several and do one thing with them. */
@Component({
  selector: 'app-file-grid',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    Checkbox,
    Empty,
    EmptyActions,
    EmptyTitle,
    NativeSelect,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <p fsText role="status" size="sm" tone="muted" style="margin-inline-end: auto">
          {{
            chosen().length
              ? '' + chosen().length + ' chosen, ' + size().toFixed(1) + ' MB'
              : '' + files().length + ' files'
          }}
        </p>
        <button
          fsButton
          size="sm"
          [disabled]="!chosen().length"
          (press)="toast('' + chosen().length + ' files on their way')"
        >
          Download
        </button>
        <button fsButton size="sm" [disabled]="!chosen().length" (press)="remove()">
          Remove
        </button>
        <div style="inline-size: 140px">
          <fs-native-select
            size="sm"
            [items]="SORTS"
            [(value)]="sort"
            [aria]="{ 'aria-label': 'Order of the files' }"
          />
        </div>
      </div>
      <ul
        style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none"
      >
        @for (row of shown(); track row.name) {
          @let on = chosen().includes(row.name);
          <li>
            <div fsCard [style.outline]="on ? '2px solid var(--fs-primary)' : null">
              <div fsCardContent>
                <div fsStack [gap]="3">
                  <div
                    style="display: grid; place-items: center; block-size: 72px; border-radius: 6px; background: var(--fs-item-active-bg)"
                  >
                    <span fsBadge [tone]="TONE[row.kind]!">{{ row.kind }}</span>
                  </div>
                  <fs-checkbox
                    [label]="row.name"
                    [checked]="on"
                    (checkedChange)="onChange(row.name, $event)"
                  />
                  <p fsText size="sm" tone="muted">{{ row.size }} MB</p>
                </div>
              </div>
            </div>
          </li>
        }
      </ul>
      @if (!files().length) {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>No files left</div>
          <div fsEmptyActions>
            <button fsButton (press)="files.set(FILES)">Bring them back</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class FileGrid {
  protected readonly toast = toast;
  protected readonly SORTS = SORTS;
  protected readonly TONE = TONE;
  protected readonly FILES = FILES;
  protected readonly files = signal(FILES);
  protected readonly chosen = signal<readonly string[]>(['West bay.jpg']);
  protected readonly sort = signal('name');
  protected readonly shown = computed(() =>
    [...this.files()].sort((a, b) =>
      this.sort() === 'name' ? a.name.localeCompare(b.name) : b.size - a.size
    )
  );
  protected readonly size = computed(() =>
    this.files()
      .filter(({ name }) => this.chosen().includes(name))
      .reduce((sum, one) => sum + one.size, 0)
  );
  protected readonly remove = () => {
    const chosenBefore = this.chosen();
    const filesBefore = this.files();
    this.files.set(filesBefore.filter(({ name }) => !chosenBefore.includes(name)));
    this.chosen.set([]);
    toast(`${chosenBefore.length} removed`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.files.set(filesBefore);
        },
      },
    });
  };
  protected readonly onChange = (name: string, next: boolean) => {
    this.chosen.set(
      next ? [...this.chosen(), name] : this.chosen().filter((one) => one !== name)
    );
  };
}
