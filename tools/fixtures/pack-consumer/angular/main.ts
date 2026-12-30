// Angular consumer for tools/check-pack.mjs: a Grid and a Kanban board, compiled ahead of time by ngc against the
// packed `@flowact/angular` declarations.
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Grid, GridCell, Kanban, KanbanCard } from '@flowact/angular';
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { evenKeys, type ColumnDef as BoardColumnDef } from '@flowact/kanban';

interface Item {
  readonly id: number;
  readonly name: string;
  readonly team: string;
}

interface Task {
  readonly id: number;
  readonly title: string;
  readonly status: string;
  readonly order: string;
}
const ORDER = evenKeys(20);

@Component({
  selector: 'app-root',
  imports: [Grid, GridCell, Kanban, KanbanCard],
  template: `
    <div style="height: 600px">
      <fs-grid [source]="store" [columns]="columns" label="Items">
        <ng-template fsGridCell="name" let-value let-record="record"><span [attr.data-index]="record.id">{{ value }}</span></ng-template>
      </fs-grid>
    </div>
    <div style="height: 400px">
      <fs-kanban [store]="tasks" column="status" [columns]="board" rank="order" [cardHeight]="40" label="Tasks">
        <ng-template fsKanbanCard let-record><span [attr.data-card]="record.id">{{ record.title }}</span></ng-template>
      </fs-kanban>
    </div>
  `,
})
class App {
  readonly store = createStore<Item>({
    getId: (r) => r.id,
    records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
  });
  readonly columns: readonly ColumnDef<Item>[] = [
    { id: 'name', header: 'Name', value: (r) => r.name },
    { id: 'team', header: 'Team', value: (r) => r.team },
  ];
  readonly tasks = createStore<Task>({
    getId: (r) => r.id,
    records: ORDER.map((order, id) => ({ id, title: `task ${id}`, status: id % 2 ? 'done' : 'todo', order })),
  });
  readonly board: readonly BoardColumnDef[] = [
    { id: 'todo', label: 'To do' },
    { id: 'done', label: 'Done' },
  ];
}

void bootstrapApplication(App);
