import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import {
  Button,
  Combobox,
  Heading,
  NumberInput,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  VisuallyHidden,
} from '@flowact/ui-angular';
import type { Predecessor } from '@flowact/scheduling';
import { DAY, dayText, isTask, makePlan } from './plan.ts';

const KINDS = [
  { value: 'FS', label: 'starts after it ends' },
  { value: 'SS', label: 'starts with it' },
  { value: 'FF', label: 'ends with it' },
];
const ID = 'lights';

/** What a task waits for, how long after, and the date that follows. The plan moves with it. */
@Component({
  selector: 'app-dependency-editor',
  imports: [
    Button,
    Combobox,
    Heading,
    NumberInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    VisuallyHidden,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack [gap]="1">
        <h3 fsHeading [size]="3">{{ task().name }}</h3>
        <p fsText tone="muted" role="status">
          {{ dayText(task().start) }} to {{ dayText(task().end) }}
        </p>
      </div>
      @if (links().length) {
        <div fsTableScroll label="Waits for">
          <table fsTable>
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead>Waits for</th>
                <th fsTableHead>How</th>
                <th fsTableHead>Days between</th>
                <th fsTableHead><span fsVisuallyHidden>Remove</span></th>
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (link of links(); track $index; let i = $index) {
                @let name = live().get(link.source)!.name;
                <tr fsTableRow>
                  <td fsTableCell>{{ name }}</td>
                  <td fsTableCell>
                    <fs-select
                      aria-label="How it waits for {{ name }}"
                      size="sm"
                      [items]="KINDS"
                      [value]="link.type ?? 'FS'"
                      (valueChange)="howItWaits(i, $event)"
                    />
                  </td>
                  <td fsTableCell>
                    <div style="inline-size: 96px">
                      <fs-number-input
                        size="sm"
                        [min]="-5"
                        [max]="20"
                        [value]="(link.lag ?? 0) / DAY"
                        (valueChange)="change(i, { lag: ($event ?? 0) * DAY })"
                        [aria]="{ 'aria-label': 'Days after ' + name }"
                      />
                    </div>
                  </td>
                  <td fsTableCell align="end">
                    <button
                      fsButton
                      size="sm"
                      variant="ghost"
                      label="Do not wait for {{ name }}"
                      (press)="write(links().filter((one) => one !== link))"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p fsText tone="muted">It waits for nothing and can start with the project.</p>
      }
      <div fsStack direction="row" [gap]="2" wrap>
        <fs-combobox
          aria-label="Wait for another task"
          placeholder="Wait for another task"
          [items]="free()"
          [value]="null"
          (valueChange)="waitForAnother($event)"
        />
        <button fsButton [disabled]="!live().canUndo" (press)="store.undo()">
          Undo
        </button>
      </div>
    </div>
  `,
})
export class DependencyEditor {
  protected readonly dayText = dayText;
  protected readonly KINDS = KINDS;
  protected readonly DAY = DAY;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  private readonly version = signal(0);
  protected readonly task = computed(() => this.live().get(ID)!);
  protected readonly links = computed(() => this.task().preds ?? []);
  protected readonly free = computed(() =>
    this.live()
      .ids()
      .map((id) => this.live().get(id)!)
      .filter(
        (one) =>
          isTask(one) &&
          one.id !== ID &&
          one.id !== 'check' &&
          !this.links().some(({ source }) => source === one.id)
      )
      .map((one) => ({ value: one.id, label: one.name }))
  );
  protected readonly write = (preds: readonly Predecessor[]) => {
    this.store.transact((draft) => draft.update(ID, { preds }));
  };
  protected readonly change = (at: number, next: Partial<Predecessor>) =>
    this.write(this.links().map((one, i) => (i === at ? { ...one, ...next } : one)));
  // The store as it is now: what reads it here is drawn again when it changes.
  protected readonly live = () => (this.version(), this.store);
  protected readonly howItWaits = (i: number, type: string | null) =>
    type && this.change(i, { type: type as NonNullable<Predecessor['type']> });
  protected readonly waitForAnother = (source: string | null) =>
    source && this.write([...this.links(), { source }]);

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => this.version.update((now) => now + 1))
    );
  }
}
