import { Component, signal } from '@angular/core';
import { Button, DatePicker, Dialog, Field, FieldGroup, Form, Input, Trigger, type FormValues } from 'flowact/angular';

@Component({
  selector: 'app-root',
  imports: [Button, DatePicker, Dialog, Field, FieldGroup, Form, Input, Trigger],
  template: `
    <button fsButton variant="primary" [fsTrigger]="dialog">New task</button>
    <fs-dialog #dialog title="New task" [(open)]="open">
      <form fsForm [onSubmit]="add">
        <div fsFieldGroup>
          <fs-field label="Name" name="name" required><input fsInput /></fs-field>
          <fs-field label="Due" name="due" required><fs-date-picker /></fs-field>
          <button fsButton type="submit" variant="primary">Add</button>
        </div>
      </form>
    </fs-dialog>
    <ul>
      @for (task of tasks(); track task) {<li>{{ task }}</li>}
    </ul>
  `,
})
export class App {
  protected readonly open = signal(false);
  protected readonly tasks = signal<string[]>([]);
  protected readonly add = ({ name, due }: FormValues) => {
    this.tasks.update((tasks) => [...tasks, `${name}, due ${due}`]);
    this.open.set(false);
  };
}
