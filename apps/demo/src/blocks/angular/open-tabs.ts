import { Component, computed, signal } from '@angular/core';
import {
  Button,
  DropdownMenu,
  Empty,
  EmptyActions,
  EmptyTitle,
  Heading,
  Stack,
  Tabs,
  Textarea,
  Trigger,
  type MenuEntry,
} from '@flowact/ui-angular';

const ALL = [
  { id: 'glass', name: 'Install the glass', text: 'Six days, from January 21.' },
  { id: 'heating', name: 'Connect the heating', text: 'Waits for the valve.' },
  { id: 'lights', name: 'Hang the lights', text: 'After the glass.' },
  { id: 'check', name: 'Final check', text: 'With Clara, on February 5.' },
];

/** Several records open at once, each in a tab that keeps its text and can be closed. */
@Component({
  selector: 'app-open-tabs',
  imports: [
    Button,
    DropdownMenu,
    Empty,
    EmptyActions,
    EmptyTitle,
    Heading,
    Stack,
    Tabs,
    Textarea,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center">
        <div style="flex: 1; min-inline-size: 0; overflow-x: auto">
          @if (here()) {
            <fs-tabs label="Open tasks" [items]="openTasksItems()" [(value)]="at" />
          }
        </div>
        <button fsButton size="sm" [disabled]="!rest().length" [fsTrigger]="menu">
          Open
        </button>
        <fs-dropdown-menu
          #menu
          align="end"
          [items]="items()"
          (select)="show($event.value)"
        />
      </div>
      @if (here()) {
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="2" align="center">
            <h3 fsHeading [size]="4" style="flex: 1">{{ here()!.name }}</h3>
            <button fsButton size="sm" variant="ghost" (press)="close(at())">
              Close the tab
            </button>
          </div>
          <textarea
            fsTextarea
            [attr.aria-label]="'Text of ' + here()!.name"
            rows="4"
            [value]="texts()[at()]!"
            (valueChange)="textOf($event)"
          ></textarea>
        </div>
      } @else {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>Nothing is open</div>
          <div fsEmptyActions>
            <button fsButton (press)="show('glass')">Open Install the glass</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class OpenTabs {
  protected readonly open = signal<readonly string[]>(['glass', 'heating', 'lights']);
  protected readonly at = signal('heating');
  protected readonly texts = signal<Readonly<Record<string, string>>>(
    Object.fromEntries(ALL.map(({ id, text }) => [id, text]))
  );
  protected readonly here = computed(() => ALL.find(({ id }) => id === this.at()));
  protected readonly rest = computed(() =>
    ALL.filter(({ id }) => !this.open().includes(id))
  );
  protected readonly close = (id: string) => {
    const openBefore = this.open();
    const left = openBefore.filter((one) => one !== id);
    this.open.set(left);
    if (id === this.at())
      this.at.set(left[Math.min(openBefore.indexOf(id), left.length - 1)] ?? '');
  };
  protected readonly show = (id: string) => {
    this.open.set(this.open().includes(id) ? this.open() : [...this.open(), id]);
    this.at.set(id);
  };
  protected readonly openTasksItems = computed(() =>
    this.open().map((id) => ({
      value: id,
      label: ALL.find((one) => one.id === id)!.name,
    }))
  );
  protected readonly items = computed<readonly MenuEntry[]>(() =>
    this.rest().map(({ id, name }) => ({ value: id, label: name }))
  );
  protected readonly textOf = (next: string) => {
    this.texts.set({ ...this.texts(), [this.at()]: next });
  };
}
