// Consumer app for tools/check-one.mjs: everything from the one installed package, a Grid from a subpath and
// the basic UI from the framework barrel, with no @ui-sdk anywhere in the app's dependencies.
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Grid, GridCell } from 'flowact/angular/grid';
import { Button, Dialog, Select } from 'flowact/angular';
import { createStore } from 'flowact/data';
import type { ColumnDef } from 'flowact/grid';

interface Item { readonly id: number; readonly name: string; readonly team: string }

@Component({
  selector: 'app-root',
  imports: [Grid, GridCell, Button, Select, Dialog],
  template: `
    <button fsButton variant="primary" (press)="rename()">Rename</button>
    <fs-select [items]="items" value="a" [aria]="{ 'aria-label': 'Team' }" />
    <fs-dialog [open]="true" title="Edit"><span data-fs-dialog-body>body</span></fs-dialog>
    <div style="height: 600px">
      <fs-grid [source]="store" [columns]="columns" label="Items">
        <ng-template fsGridCell="name" let-value let-record="record"><span [attr.data-index]="record.id">{{ value }}</span></ng-template>
      </fs-grid>
    </div>
  `,
})
class App {
  readonly store = createStore<Item>({
    getId: (r) => r.id,
    records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
  });
  readonly items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
  readonly columns: readonly ColumnDef<Item>[] = [
    { id: 'name', header: 'Name', value: (r) => r.name },
    { id: 'team', header: 'Team', value: (r) => r.team },
  ];
  rename(): void { document.title = 'pressed'; }
}

void bootstrapApplication(App);
