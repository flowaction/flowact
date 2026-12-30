/** Project schedule: numbers that follow the plan, a Gantt that reschedules, and a dialog that adds a task to it. */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Gantt } from '@flowact/angular';
import { Button, Dialog, Field, FieldGroup, Form, type FormValues, Heading, Input, NumberInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, toast, ToggleGroup, Trigger } from '@flowact/ui-angular';
import { addTask, calendar, columns, fields, scheduler, store, summary, ZOOMS } from '../screens/project-data.ts';

@Component({
  selector: 'main[demoProject]',
  imports: [Button, Dialog, Field, FieldGroup, Form, Gantt, Heading, Input, NumberInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, ToggleGroup, Trigger],
  // `align` and `title` are bound, as plain attributes stay on the element and the browser acts on them: centered text, and a tooltip over the whole dialog.
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <h1 fsHeading [size]="1">Lakeside house</h1>
      <div fsStack direction="row" [gap]="2" align="center">
        <fs-toggle-group label="Zoom" [items]="zooms" [(value)]="zoom" variant="segmented" [emptiable]="false" />
        <button fsButton variant="primary" [fsTrigger]="dialog">Add task</button>
        <fs-dialog #dialog title="Add a task" [(open)]="adding">
          <!-- Without the condition the form would outlive the dialog and open again with the last answers. -->
          @if (adding()) {
            <form fsForm [onSubmit]="add">
              <div fsFieldGroup>
                <fs-field label="Name" name="name" required><input fsInput /></fs-field>
                <fs-field label="Working days" name="days" required><fs-number-input [min]="1" [max]="60" [defaultValue]="2" /></fs-field>
                <fs-field label="Starts after" name="previous"><fs-select [items]="choices()" placeholder="Nothing" clearable /></fs-field>
                <button fsButton type="submit" variant="primary">Add</button>
              </div>
            </form>
          }
        </fs-dialog>
      </div>
    </div>
    <div fsStack direction="row" [gap]="8" wrap>
      <dl fsStat><dt fsStatLabel>Ends</dt><dd fsStatValue id="project-end">{{ plan().end }}</dd></dl>
      <dl fsStat><dt fsStatLabel>Done</dt><dd fsStatValue>{{ plan().done }}<span fsStatUnit>%</span></dd></dl>
      <dl fsStat><dt fsStatLabel>Work</dt><dd fsStatValue>{{ plan().days }}<span fsStatUnit>days</span></dd></dl>
    </div>
    <div class="screen-fill">
      <fs-gantt [store]="store" [fields]="fields" [calendar]="calendar" [scheduler]="scheduler" [columns]="columns" treeColumn="name" [gridWidth]="280" [zoom]="zoom()[0]" label="Lakeside house" />
    </div>
  `,
})
export class Project {
  readonly store = store;
  readonly fields = fields;
  readonly calendar = calendar;
  readonly scheduler = scheduler;
  readonly columns = columns;
  readonly zooms = ZOOMS;
  readonly zoom = signal(['day']);
  readonly adding = signal(false);
  private readonly version = signal(store.version);
  readonly plan = computed(() => (this.version(), summary()));
  readonly choices = computed(() => this.plan().tasks.map((task) => ({ value: task.id, label: task.name })));

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => this.version.set(store.version)));
  }

  readonly add = ({ name, days, previous }: FormValues) => {
    addTask(String(name), Number(days), previous ? String(previous) : undefined);
    this.adding.set(false);
    toast.success(`${String(name)} added`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  };
}
