import { Component, computed, signal } from '@angular/core';
import { Button, Stack, Text } from '@flowact/ui-angular';
import { Grid } from '@flowact/angular';
import { createStore, type RowQuery } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { euros } from './orders.ts';

interface Cost {
  readonly id: string;
  readonly name: string;
  readonly parent?: string;
  readonly plan?: number;
  readonly spent?: number;
}
const COSTS: readonly Cost[] = [
  { id: 'prepare', name: 'Prepare' },
  { id: 'survey', name: 'Site survey', parent: 'prepare', plan: 900, spent: 860 },
  {
    id: 'frames',
    name: 'Remove old frames',
    parent: 'prepare',
    plan: 2400,
    spent: 2750,
  },
  { id: 'build', name: 'Build' },
  { id: 'glass', name: 'Glass', parent: 'build', plan: 12_600, spent: 12_600 },
  { id: 'work', name: 'Work on the glass', parent: 'build', plan: 5200, spent: 1300 },
  { id: 'heating', name: 'Heating', parent: 'build', plan: 7400, spent: 5100 },
  { id: 'open', name: 'Hand over' },
  { id: 'check', name: 'Final check', parent: 'open', plan: 600, spent: 0 },
];
const PARTS = COSTS.filter((one) => !one.parent).map(({ id }) => id);
const sum = (cost: Cost, key: 'plan' | 'spent'): number =>
  cost[key] ??
  COSTS.filter(({ parent }) => parent === cost.id).reduce(
    (all, one) => all + sum(one, key),
    0
  );
const left = (cost: Cost) => sum(cost, 'plan') - sum(cost, 'spent');
const store = createStore<Cost>({ getId: (one) => one.id, records: COSTS });
const number = (
  id: string,
  header: string,
  value: (cost: Cost) => number
): ColumnDef<Cost> => ({
  id,
  header,
  width: 130,
  align: 'end',
  type: 'number',
  value,
  format: (is) => euros(Number(is)),
});
const columns: ColumnDef<Cost>[] = [
  { id: 'name', header: 'Part', width: 240, value: (one) => one.name },
  number('plan', 'Planned', (one) => sum(one, 'plan')),
  number('spent', 'Spent', (one) => sum(one, 'spent')),
  number('left', 'Left', left),
];

/** Rows inside rows: fold a part of the work, and its line keeps the sum. */
@Component({
  selector: 'app-tree-table',
  imports: [Button, Grid, Stack, Text],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <button fsButton size="sm" (press)="openAll()">Open all</button>
        <button fsButton size="sm" (press)="foldAll()">Fold all</button>
        <p fsText tone="muted" size="sm" style="margin-inline-start: auto">
          {{ euros(total) }} left in all
        </p>
      </div>
      <div style="height: 330px">
        <fs-grid
          [source]="store"
          [columns]="columns"
          [query]="query()"
          (queryChange)="closed.set($event.collapsed)"
          treeColumn="name"
          [rowHeight]="38"
          label="Costs"
        />
      </div>
    </div>
  `,
})
export class TreeTable {
  protected readonly euros = euros;
  protected readonly store = store;
  protected readonly columns = columns;
  protected readonly closed = signal<RowQuery<Cost>['collapsed']>(new Set(['prepare']));
  protected readonly query = computed(() => ({
    parent: (one: Cost) => one.parent,
    ...(this.closed() && { collapsed: this.closed()! }),
  }));
  protected readonly total = PARTS.reduce((all, id) => all + left(store.get(id)!), 0);
  protected readonly openAll = () => {
    this.closed.set(new Set());
  };
  protected readonly foldAll = () => {
    this.closed.set(new Set(PARTS));
  };
}
