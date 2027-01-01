import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import {
  Button,
  Dialog,
  Field,
  Form,
  Input,
  Select,
  Stack,
  Text,
  Trigger,
  type FormValues,
  type ListEntry,
} from '@flowact/ui-angular';
import { Gantt, Grid } from '@flowact/angular';
import {
  type GanttFields,
  type PlanOptions,
  planRestore,
  planSpans,
  planTable,
} from '@flowact/gantt';
import {
  at,
  calendar,
  columns,
  DAY,
  fields,
  lanes,
  makePlan,
  type Task,
} from './plan.ts';

const TODAY = at(1, 19, 8);
const plan: PlanOptions<Task> = {
  fields: { ...fields, assignments: 'who' },
  getId: (one) => one.id,
  calendar,
  resources: { records: lanes.records },
  zone: 'UTC',
  locale: 'en-US',
};
/** A plan, the versions you keep of it, and two days of glass and one more task since the first. */
const start = () => {
  const { store, scheduler } = makePlan();
  const now = () => store.ids().map((id) => store.get(id)!);
  const kept = new Map([['As agreed', now()]]);
  store.transact((draft) => draft.update('glass', { duration: 8 * DAY }));
  kept.set('More glass', now());
  store.transact(
    (draft) => (
      draft.update('lights', { name: 'Hang the new lights' }),
      draft.remove('heating')
    )
  );
  const dates = new Map(
    [...kept].map(([name, records]) => [name, planSpans(records, plan)])
  );
  const both: GanttFields<Task> = {
    ...plan.fields,
    baselines: (one) =>
      [...dates].flatMap(([key, spans]) => {
        const was = spans.get(one.id);
        return was ? [{ key, start: was.start, end: was.end }] : [];
      }),
  };
  const keep = (name: string) => {
    kept.set(name, now());
    dates.set(name, planSpans(now(), plan));
  };
  return { store, scheduler, now, kept, both, keep };
};

/** Kept versions of a plan: what changed since one, and a way back to all of it or to the tasks you choose. */
@Component({
  selector: 'app-plan-versions',
  imports: [
    Button,
    Dialog,
    Field,
    Form,
    Gantt,
    Grid,
    Input,
    Select,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <fs-select
          aria-label="Compare with"
          [items]="compareWithItems()"
          [value]="name()"
          (valueChange)="compareWith($event)"
        />
        <button fsButton [fsTrigger]="dialog">Keep this version</button>
        <fs-dialog #dialog title="Keep the plan as it is" size="sm" [(open)]="naming">
          @if (naming()) {
            <form fsForm [onSubmit]="submit">
              <div fsStack [gap]="4">
                <fs-field label="Name" name="name" required><input fsInput /></fs-field>
                <button fsButton type="submit" variant="primary">Keep it</button>
              </div>
            </form>
          }
        </fs-dialog>
        <button
          fsButton
          [disabled]="!chosen().length"
          (press)="
            back(
              table()
                .rows.filter((row) => chosen().includes(row.id))
                .map((row) => row.task)
            )
          "
        >
          Put back the chosen
        </button>
        <button fsButton [disabled]="!table().rows.length" (press)="back()">
          Put back all
        </button>
      </div>
      <p fsText role="status" size="sm" tone="muted">
        {{
          said() ||
            '' +
              table().changes.length +
              ' ' +
              (table().changes.length === 1 ? 'task is' : 'tasks are') +
              ' not as in ' +
              name()
        }}
      </p>
      <div style="height: 330px">
        <fs-gantt
          [store]="store"
          [fields]="both"
          [scheduler]="scheduler"
          [calendar]="calendar"
          [columns]="columns"
          treeColumn="name"
          [gridWidth]="180"
          zoom="week"
          [baselines]="[{ key: name(), name: name() }]"
          [now]="() => TODAY"
          zone="UTC"
          locale="en-US"
          label="The plan over a version"
        />
      </div>
      <div style="height: 260px">
        <fs-grid
          [source]="table().source"
          [query]="table().query"
          [columns]="table().columns"
          [checkboxSelection]="true"
          [selection]="chosen()"
          (selectionChange)="choose($event)"
          label="What changed"
          locale="en-US"
        />
      </div>
    </div>
  `,
})
export class PlanVersions {
  protected readonly calendar = calendar;
  protected readonly columns = columns;
  protected readonly TODAY = TODAY;
  private readonly made = start();
  protected readonly store = this.made.store;
  protected readonly scheduler = this.made.scheduler;
  protected readonly now = this.made.now;
  protected readonly kept = this.made.kept;
  protected readonly both = this.made.both;
  protected readonly keep = this.made.keep;
  protected readonly names = signal<readonly string[]>([...this.kept.keys()]);
  protected readonly name = signal('As agreed');
  protected readonly records = signal<readonly Task[]>(this.now());
  protected readonly chosen = signal<readonly (string | number)[]>([]);
  protected readonly naming = signal(false);
  protected readonly said = signal('');
  protected readonly table = computed(() =>
    planTable(this.kept.get(this.name())!, this.records(), plan)
  );
  protected readonly back = (ids?: readonly (string | number)[]) => {
    const done = planRestore(this.store, this.kept.get(this.name())!, {
      ...plan,
      ...(ids && { ids }),
    });
    this.said.set(
      [done.text, ...(done.ok ? done.left.map(({ text }) => text) : [])].join('. ')
    );
  };
  protected readonly choose = ({
    ids,
  }: {
    readonly ids?: readonly (string | number)[] | undefined;
  }) => {
    this.chosen.set(ids ?? []);
  };
  protected readonly compareWithItems = computed<readonly ListEntry[]>(() =>
    this.names().map((one) => ({ value: one, label: one }))
  );
  protected readonly compareWith = (next: string | null) => {
    if (next) {
      this.name.set(next);
      this.chosen.set([]);
      this.said.set('');
    }
  };
  protected readonly submit = (values: FormValues) => {
    const made = String(values['name']);
    this.keep(made);
    this.names.set([...this.kept.keys()]);
    this.name.set(made);
    this.said.set('');
    this.naming.set(false);
  };

  constructor() {
    inject(DestroyRef).onDestroy(
      this.store.subscribe(() => {
        this.records.set(this.now());
        this.chosen.set([]);
        this.said.set('');
      })
    );
  }
}
