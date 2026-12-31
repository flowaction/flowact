import { Component, inject, DestroyRef, signal } from '@angular/core';
import { Button, ColorModeSwitch, DatePicker, Dialog, Field, FieldGroup, Form, Gantt, Grid, Input, Select, Trigger, type FormValues } from 'flowact/angular';
import { addTask, calendar, fields, ganttColumns, gridColumns, store, TEAMS } from './plan';

@Component({
  selector: 'app-root',
  imports: [Button, ColorModeSwitch, DatePicker, Dialog, Field, FieldGroup, Form, Gantt, Grid, Input, Select, Trigger],
  template: `
    <main>
      <header>
        <h1>Shop refit</h1>
        <button fsButton [disabled]="!canUndo()" (press)="store.undo()">Undo</button>
        <button fsButton [disabled]="!canRedo()" (press)="store.redo()">Redo</button>
        <button fsButton variant="primary" [fsTrigger]="dialog">New task</button>
        <fs-dialog #dialog title="New task" [(open)]="adding">
          <form fsForm [onSubmit]="add">
            <div fsFieldGroup>
              <fs-field label="Name" name="name" required><input fsInput /></fs-field>
              <fs-field label="Team" name="team" required><fs-select [items]="teams" defaultValue="Design" /></fs-field>
              <fs-field label="Date" name="date" required><fs-date-picker /></fs-field>
              <button fsButton type="submit" variant="primary">Add</button>
            </div>
          </form>
        </fs-dialog>
        <fs-color-mode-switch aria-label="Color mode" />
      </header>
      <div class="view"><fs-gantt [store]="store" [fields]="fields" [calendar]="calendar" [columns]="ganttColumns" [gridWidth]="200" label="Plan" /></div>
      <div class="view"><fs-grid [source]="store" [columns]="gridColumns" label="Tasks" /></div>
    </main>
  `,
})
export class App {
  protected readonly store = store;
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly ganttColumns = ganttColumns;
  protected readonly gridColumns = gridColumns;
  protected readonly teams = TEAMS.map((team) => ({ value: team, label: team }));
  protected readonly adding = signal(false);
  protected readonly canUndo = signal(false);
  protected readonly canRedo = signal(false);
  protected readonly add = ({ name, team, date }: FormValues) => {
    addTask(String(name), String(team), String(date));
    this.adding.set(false);
  };

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => {
      this.canUndo.set(store.canUndo);
      this.canRedo.set(store.canRedo);
    }));
  }
}
