/**
 * A week on ten machines: a timeline with a lane and a load for each machine, the orders with their steps as a tree, and
 * the machines as a diagram of what feeds what. A step moved to another machine changes the load, the warnings, the
 * order's end and the hours in the diagram in one undo step.
 */
import { afterNextRender, Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { Graph, GraphNode, Grid, GridCell, TimelineView } from '@flowact/angular';
import type { Id } from '@flowact/data';
import {
  Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, Field, FieldGroup, Heading, NumberInput, Progress, Resizable, ResizableHandle, ResizablePanel, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, toast, ToggleGroup,
} from '@flowact/ui-angular';
import {
  calendar, color, columnsOf, DAY, dayName, FIELDS, give, hours, isStep, KINDS, label, LANES, layout, LOAD, machineOf, MACHINES, machineText, now, PLANT, plant, PRESETS, queryOf, setMinutes, SIZE, store, summary, takes, TEXT, time, title, today, wall, WEEK_WORK, type Clash, type Machine, type Step,
} from '../screens/factory-data.ts';
import { RecordPanel } from './record-panel.ts';

/** What the screen shows of the store. */
const read = () => ({ ...summary(), canUndo: store.canUndo, canRedo: store.canRedo });

const TONES: Readonly<Record<string, 'danger' | 'success' | undefined>> = { Late: 'danger', 'On time': 'success' };

@Component({
  selector: 'main[demoFactory]',
  imports: [
    Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, Field, FieldGroup, Graph, GraphNode, Grid, GridCell, Heading, NumberInput, Progress, RecordPanel, Resizable, ResizableHandle, ResizablePanel, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, TimelineView, ToggleGroup,
  ],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <h1 fsHeading [size]="1">Factory</h1>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>Booked twice</dt><dd fsStatValue id="factory-clash">{{ week().clash.length }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Out of order</dt><dd fsStatValue id="factory-early">{{ week().early.length }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Late orders</dt><dd fsStatValue id="factory-late">{{ week().late.size }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Machine time used</dt><dd fsStatValue id="factory-used">{{ week().used }}<span fsStatUnit>%</span></dd></dl>
      </div>
    </div>
    @if (week().clash[0]; as first) {
      <div fsAlert tone="warning" id="factory-alert">
        <div fsAlertTitle>{{ first.machine.name }} has two steps at once</div>
        <div fsAlertDescription>{{ clashText(first) }}</div>
        <div fsAlertActions>
          <button fsButton size="sm" (press)="show(first.step)">Show</button>
          @if (first.free; as free) {<button fsButton size="sm" variant="primary" (press)="resolve(first.step, free)">Move to {{ free.name }}</button>}
        </div>
      </div>
    }
    <div fsStack direction="row" [gap]="2" align="center" wrap>
      <button fsButton aria-label="Earlier" (press)="day.set(day() - jump())">‹</button>
      <button fsButton (press)="day.set(today)">Today</button>
      <button fsButton aria-label="Later" (press)="day.set(day() + jump())">›</button>
      <p fsText id="factory-day">{{ dayName(day()) }}</p>
      <fs-toggle-group label="Range" [items]="presets" [(value)]="range" variant="segmented" [emptiable]="false" />
      <fs-switch [(checked)]="lateOnly">Late orders only</fs-switch>
      <span class="work-space"></span>
      <button fsButton [disabled]="!week().canUndo" (press)="store.undo()">Undo</button>
      <button fsButton [disabled]="!week().canRedo" (press)="store.redo()">Redo</button>
    </div>
    <div class="screen-fill work-body factory-body">
      <div class="work-views">
        <div fsResizable orientation="vertical">
          <div fsResizablePanel [defaultSize]="58" [minSize]="25">
            <fs-timeline-view (open)="openRecord($event)" [store]="store" [fields]="fields" [title]="title" [lanes]="lanes" [load]="load" [calendar]="calendar" [hideNonWorking]="true" [defaultDuration]="takes" [itemColor]="color" [filter]="isStep" [toolbar]="false" [preset]="preset()" [date]="date()" [now]="now" zone="UTC" locale="en-US" hourCycle="h23" label="Steps by machine" [messages]="text" />
          </div>
          <div fsResizableHandle label="Height of the orders" grip></div>
          <div fsResizablePanel [defaultSize]="42" [minSize]="15">
            <div class="factory-under">
              <fs-grid (open)="openRecord($event)" [source]="store" [columns]="columns()" [query]="query()" treeColumn="name" [rowHeight]="30" zone="UTC" locale="en-US" label="Orders and their steps">
                <ng-template fsGridCell="name" let-name let-record="record">
                  @if (isStep(record)) {<button type="button" class="work-open" (click)="open.set(record.id)">{{ name }}</button>} @else {{{ name }}}
                </ng-template>
                <ng-template fsGridCell="state" let-state>
                  @if (state) {<span fsBadge size="sm" [tone]="tones[state]">{{ state }}</span>}
                </ng-template>
              </fs-grid>
              <fs-graph [store]="plant" [fields]="plantFields" [nodeSize]="nodeSize" [layout]="layout" [nodeText]="machineText" locale="en-US" label="What feeds what">
                <ng-template fsGraphNode let-m>
                  <div class="factory-node" [attr.data-machine]="m.id">
                    <span>{{ m.name }}</span>
                    <fs-progress [label]="m.name + ', time used'" [value]="share(m)" size="sm" hideLabel [tone]="twice(m) ? 'danger' : undefined" />
                  </div>
                </ng-template>
              </fs-graph>
            </div>
          </div>
        </div>
      </div>
      <demo-record-panel [title]="kind()" [note]="note()" (closed)="open.set(null)">
        @if (step(); as step) {
          <div fsFieldGroup>
            <span fsBadge>{{ times(step) }}</span>
            @if (step.start !== undefined) {
              <fs-field label="Machine"><fs-select [items]="sameKind()" [value]="machineOf(step)?.id ?? null" (valueChange)="pick(step, $event)" /></fs-field>
            }
            <fs-field label="Minutes"><fs-number-input [min]="15" [max]="960" [step]="15" [value]="step.minutes" (valueChange)="last(step, $event)" /></fs-field>
            <div fsStack [gap]="2">
              <p fsText size="sm" tone="muted">Steps of this order</p>
              @for (one of week().orders.get(step.order)!.steps; track one.id) {
                <div fsStack direction="row" justify="between" [gap]="2">
                  <button type="button" class="work-open" [attr.aria-current]="one.id === step.id ? 'step' : null" (click)="open.set(one.id)">{{ kinds[one.kind] }}</button>
                  <p fsText size="sm" tone="muted">{{ one.start === undefined ? hours(one.minutes) : time(one.start) }}</p>
                </div>
              }
            </div>
          </div>
        }
      </demo-record-panel>
    </div>
  `,
})
export class Factory {
  readonly store = store;
  readonly fields = FIELDS;
  readonly lanes = LANES;
  readonly load = LOAD;
  readonly calendar = calendar;
  readonly text = TEXT;
  readonly presets = PRESETS;
  readonly plant = plant;
  readonly plantFields = PLANT;
  readonly nodeSize = SIZE;
  readonly layout = layout;
  readonly machineText = machineText;
  readonly kinds = KINDS;
  readonly tones = TONES;
  readonly title = title;
  readonly takes = takes;
  readonly color = color;
  readonly now = now;
  readonly today = today;
  readonly dayName = dayName;
  readonly time = time;
  readonly hours = hours;
  readonly isStep = isStep;
  readonly machineOf = machineOf;

  readonly day = signal(today);
  readonly range = signal(['day']);
  readonly lateOnly = signal(false);
  readonly open = signal<Id | null>(null);
  readonly week = signal(read());
  private readonly graph = viewChild.required<Graph<Machine>>(Graph);

  readonly preset = computed(() => this.range()[0] as 'day' | 'week');
  readonly jump = computed(() => (this.preset() === 'day' ? DAY : 7 * DAY));
  readonly date = computed(() => wall(this.day()));

  // A row of an order shows its steps, so a new query each version draws them again.
  readonly query = computed(() => queryOf(this.week().late, this.lateOnly()));
  readonly columns = computed(() => columnsOf(this.week()));

  readonly step = computed(() => {
    const id = this.open();
    this.week();
    const record = id === null ? undefined : store.get(id);
    return record && isStep(record) ? record : undefined;
  });
  readonly kind = computed(() => {
    const step = this.step();
    return step && KINDS[step.kind];
  });
  readonly note = computed(() => {
    const step = this.step();
    return step ? label(step) : '';
  });
  readonly sameKind = computed(() => MACHINES.filter((m) => m.kind === this.step()?.kind).map((m) => ({ value: m.id, label: m.name })));

  constructor() {
    // The store is not reactive, so what the screen shows of it is read again on every change.
    inject(DestroyRef).onDestroy(store.subscribe(() => this.week.set(read())));
    // The panel around it has its size a frame later.
    afterNextRender(() => requestAnimationFrame(() => this.graph().engine?.fit()));
  }

  readonly share = (m: Machine) => Math.round((this.week().load.get(m.id)! / WEEK_WORK) * 100);
  readonly twice = (m: Machine) => this.week().clash.some((c) => c.machine === m);
  readonly times = (step: Step) => (step.start === undefined ? 'Not planned yet' : `${time(step.start)} to ${time(step.end!)}`);
  readonly clashText = ({ step, other }: Clash) => `${label(step)} starts ${time(step.start!)}, while ${label(other)} runs until ${time(other.end!)}.`;

  show(step: Step): void {
    this.day.set(Math.floor(step.start! / DAY) * DAY);
    this.range.set(['day']);
    this.open.set(step.id);
  }

  resolve(step: Step, free: Machine): void {
    give(step, free.id);
    toast.success(`Moved to ${free.name}`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  }

  /** The event is typed for a Select with `multiple` as well, so a string is asked for. */
  pick(step: Step, id: unknown): void {
    if (typeof id === 'string') give(step, id);
  }

  last(step: Step, m: number | null): void {
    if (m) setMinutes(step, m);
  }

  /** A double click or Ctrl/Cmd+Enter opens a step here. On an order the table does what it does by itself. */
  openRecord({ id, event }: { readonly id: Id; readonly event: Event }): void {
    const job = store.get(id);
    if (!job || !isStep(job)) return;
    event.preventDefault();
    this.open.set(id);
  }
}
