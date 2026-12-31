import { Component, computed, input, output, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  Column,
  Columns,
  Heading,
  SearchInput,
  Stack,
  Text,
} from '@flowact/ui-angular';

const ALL = [
  'Order',
  'Customer',
  'State',
  'Region',
  'Sum',
  'Day',
  'Paid',
  'Sent by',
  'Weight',
  'Note',
];
const FIRST = ['Order', 'Customer', 'Sum'];

@Component({
  selector: 'app-side',
  imports: [Button, Card, CardContent, Checkbox, Heading, SearchInput, Stack, Text],
  host: { style: 'display: contents' },
  template: `
    <div fsCard size="sm">
      <div fsCardContent>
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="2" align="center" justify="between">
            <h3 fsHeading [size]="4">{{ title() }}</h3>
            <p fsText size="sm" tone="muted" role="status">
              {{
                chosen().length
                  ? '' + chosen().length + ' of ' + items().length
                  : items().length
              }}
            </p>
          </div>
          <fs-search-input
            size="sm"
            placeholder="Search"
            [(value)]="word"
            [aria]="{ 'aria-label': 'Search in ' + title() }"
          />
          <fs-checkbox
            label="All of them"
            [checked]="every()"
            [indeterminate]="!every() && chosen().length > 0"
            [disabled]="!shown().length"
            (checkedChange)="ticked.set(every() ? [] : shown())"
          />
          <ul
            fsStack
            [attr.aria-label]="title()"
            [gap]="2"
            style="margin: 0; padding: 0; list-style: none; block-size: 190px; overflow: auto"
          >
            @if (shown().length) {
              @for (one of shown(); track one) {
                <li>
                  <fs-checkbox
                    [label]="one"
                    [checked]="ticked().includes(one)"
                    (checkedChange)="onChange(one, $event)"
                  />
                </li>
              }
            } @else {
              <li fsText tone="muted" size="sm">Nothing here</li>
            }
          </ul>
          <button
            fsButton
            size="sm"
            [disabled]="!chosen().length"
            (press)="move.emit(chosen()); ticked.set([])"
          >
            {{ does() }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class Side {
  readonly title = input.required<string>();
  readonly items = input.required<readonly string[]>();
  readonly does = input.required<string>();
  readonly move = output<readonly string[]>();
  protected readonly word = signal('');
  protected readonly ticked = signal<readonly string[]>([]);
  protected readonly shown = computed(() =>
    this.items().filter((one) =>
      one.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly chosen = computed(() =>
    this.shown().filter((one) => this.ticked().includes(one))
  );
  protected readonly every = computed(
    () => this.shown().length > 0 && this.chosen().length === this.shown().length
  );
  protected readonly onChange = (one: string, on: boolean) => {
    this.ticked.set(
      on ? [...this.ticked(), one] : this.ticked().filter((is) => is !== one)
    );
  };
}

/** Two lists, and what you tick moves from one to the other. */
@Component({
  selector: 'app-transfer-list',
  imports: [Column, Columns, Side],
  template: `
    <div
      fsColumns
      [columns]="{ base: 1, sm: 2 }"
      [gap]="4"
      style="max-inline-size: 680px; margin-inline: auto"
    >
      <div fsColumn>
        <app-side
          title="Left out"
          [items]="leftOutItems()"
          does="Put in the export"
          (move)="leftOut($event)"
        />
      </div>
      <div fsColumn>
        <app-side
          title="In the export"
          [items]="inside()"
          does="Leave out"
          (move)="inTheExport($event)"
        />
      </div>
    </div>
  `,
})
export class TransferList {
  protected readonly inside = signal<readonly string[]>(FIRST);
  protected readonly leftOutItems = computed(() =>
    ALL.filter((one) => !this.inside().includes(one))
  );
  protected readonly leftOut = (items: readonly string[]) => {
    this.inside.set([...this.inside(), ...items]);
  };
  protected readonly inTheExport = (items: readonly string[]) => {
    this.inside.set(this.inside().filter((one) => !items.includes(one)));
  };
}
