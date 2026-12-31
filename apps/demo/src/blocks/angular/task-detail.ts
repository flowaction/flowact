import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Input,
  NumberInput,
  Select,
  Sheet,
  Slider,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';
import { Gantt } from '@flowact/angular';
import type { OpenInfo } from '@flowact/dom';
import {
  calendar,
  columns,
  DAY,
  dayText,
  fields,
  isTask,
  makePlan,
  PEOPLE,
  type Task,
} from './plan.ts';

const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

/** Opens a task of the plan in a panel, and writes what you change back to the plan. */
@Component({
  selector: 'app-task-detail',
  imports: [
    Button,
    Field,
    FieldGroup,
    Form,
    Gantt,
    Input,
    NumberInput,
    Select,
    Sheet,
    Slider,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm">Double click a bar, or press the button.</p>
        <button fsButton (press)="show(store.get('glass'))">
          Open Install the glass
        </button>
      </div>
      <div style="height: 330px">
        <fs-gantt
          [store]="store"
          [fields]="fields"
          [scheduler]="scheduler"
          [calendar]="calendar"
          [columns]="columns"
          treeColumn="name"
          [gridWidth]="180"
          (open)="greenhouseRetrofit($event)"
          zone="UTC"
          locale="en-US"
          label="Greenhouse retrofit"
        />
      </div>
      <fs-sheet
        [title]="task()?.name ?? 'Task'"
        description="{{ dayText(task()?.start) }} to {{ dayText(task()?.end) }}"
        [(open)]="open"
      >
        @if (open()) {
          @if (task()) {
            @for (key of [task()!.id]; track key) {
              <form fsForm [onSubmit]="save">
                <div fsFieldGroup>
                  <fs-field label="Name" name="name" required>
                    <input fsInput [defaultValue]="task()!.name" />
                  </fs-field>
                  <fs-field label="Working days" name="days" required>
                    <fs-number-input
                      [min]="1"
                      [max]="60"
                      [defaultValue]="(task()!.duration ?? DAY) / DAY"
                    />
                  </fs-field>
                  <fs-field label="Who" name="who">
                    <fs-select
                      [items]="WHO"
                      clearable
                      placeholder="Nobody yet"
                      [defaultValue]="defaultValueOf()"
                    />
                  </fs-field>
                  <fs-field label="Done" name="done">
                    <fs-slider
                      [step]="10"
                      [defaultValue]="shown()"
                      valueLabel="text"
                      [format]="(value) => '' + value + '%'"
                    />
                  </fs-field>
                  <button fsButton type="submit" variant="primary">Save</button>
                </div>
              </form>
            }
          }
        }
      </fs-sheet>
    </div>
  `,
})
export class TaskDetail {
  protected readonly fields = fields;
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly DAY = DAY;
  protected readonly WHO = WHO;
  protected readonly dayText = dayText;
  private readonly made = makePlan();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly open = signal(false);
  protected readonly task = signal<Task | undefined>(undefined);
  protected readonly show = (next?: Task) => {
    if (next && isTask(next)) {
      this.task.set(next);
      this.open.set(true);
    }
  };
  protected readonly save = ({ name, days, who, done }: FormValues) => {
    this.store.transact((draft) =>
      draft.update(this.task()!.id, {
        name: String(name),
        duration: Number(days) * DAY,
        progress: Number(done) / 100,
        who: who ? [{ resource: String(who) }] : [],
      })
    );
    this.open.set(false);
    toast.success(`${String(name)} saved`, {
      action: { label: 'Undo', onPress: () => void this.store.undo() },
    });
  };
  protected readonly greenhouseRetrofit = ({ id }: OpenInfo<Task>) =>
    this.show(this.store.get(id));
  protected readonly defaultValueOf = computed(
    () => String(this.task()!.who?.[0]?.resource ?? '') || null
  );
  protected readonly shown = computed(() =>
    Math.round((this.task()!.progress ?? 0) * 100)
  );
}
