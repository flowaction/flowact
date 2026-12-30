/**
 * The plans of five projects on one store: a Gantt, a board by team, a table and a calendar in tabs, and the load of the
 * teams under them. One filter reaches every tab, one record is open beside them, and one undo takes back an edit
 * wherever it was made.
 */
import { afterNextRender, afterRenderEffect, Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { Gantt, Grid, GridCell, Kanban, KanbanCard, Scheduler, TimelineView } from '@flowact/angular';
import type { Id } from '@flowact/data';
import type { Minute } from '@flowact/scheduling';
import {
  Badge, Button, CommandDialog, Field, FieldGroup, Heading, Input, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatValue, Text, toast, ToggleGroup, Trigger,
} from '@flowact/ui-angular';
import {
  BY_START, calendar, CALENDAR_GROUPS, CALENDAR_VIEWS, columnFilters, COLUMNS_BY_TEAM, day, DAY, edit, EVENTS, eventsOf, fields, GANTT_COLUMNS, giveTeam, GROUP, isLate, LANES, LOAD, LOAD_FIELDS, LOAD_TEXT, nameOf, PROJECT_ITEMS, projectColor, PROJECTS,
  scheduler, showing, span, SPAN_TEXT, store, summary, TABLE_COLUMNS, TEAM_COLUMN, TEAM_ITEMS, teamOf, title, TODAY, today, VIEWS, ZOOM, ZOOMS, type Plan,
} from '../screens/plans-data.ts';
import { RecordPanel } from './record-panel.ts';

/** What the screen shows of the store. */
const read = () => ({ ...summary(), canUndo: store.canUndo, canRedo: store.canRedo });

const write = (id: Id, change: Partial<Plan>) => void (edit(id, change) || toast.danger('That change does not fit the plan'));

// `fs-search-input` has no box of its own for a class, so the div around it sets its width.
@Component({
  selector: 'main[demoPlans]',
  imports: [
    Badge, Button, CommandDialog, Field, FieldGroup, Gantt, Grid, GridCell, Heading, Input, Kanban, KanbanCard, NumberInput, RecordPanel, Resizable, ResizableHandle, ResizablePanel, Scheduler, SearchInput, Select, Stack, Stat, StatLabel, StatValue, Text, TimelineView, ToggleGroup, Trigger,
  ],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <div fsStack direction="row" [gap]="3" align="center">
        <h1 fsHeading [size]="1">Plans</h1>
        <button fsButton [fsTrigger]="goTo">Go to</button>
        <fs-command-dialog #goTo label="Go to a task" shortcut="mod+k" [items]="now().entries" [onSelect]="show" />
      </div>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>Last finish</dt><dd fsStatValue id="plans-end">{{ now().end }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Later than planned</dt><dd fsStatValue id="plans-late">{{ now().late }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Double booked</dt><dd fsStatValue id="plans-clash">{{ now().clashes.size }}</dd></dl>
        <dl fsStat><dt fsStatLabel>No team yet</dt><dd fsStatValue id="plans-open">{{ now().unassigned }}</dd></dl>
      </div>
    </div>
    <div fsStack direction="row" [gap]="2" align="center" wrap>
      <fs-toggle-group label="View" [items]="views" [(value)]="view" variant="segmented" [emptiable]="false" />
      <div class="work-search"><fs-search-input [aria]="{ 'aria-label': 'Search tasks' }" placeholder="Search tasks" [(value)]="search" /></div>
      <fs-select aria-label="Project" [items]="projectItems" placeholder="Every project" clearable [(value)]="project" />
      <fs-select aria-label="Team" [items]="teamItems" placeholder="Every team" clearable [(value)]="team" />
      <span class="work-space"></span>
      @if (view()[0] === 'gantt') {
        <fs-toggle-group label="Zoom" [items]="zooms" [(value)]="zoom" variant="segmented" [emptiable]="false" />
      }
      <button fsButton [disabled]="!now().canUndo" (press)="store.undo()">Undo</button>
      <button fsButton [disabled]="!now().canRedo" (press)="store.redo()">Redo</button>
    </div>
    <div class="screen-fill work-body">
      <div class="work-views">
        <div fsResizable orientation="vertical">
          <div fsResizablePanel [defaultSize]="64" [minSize]="25">
            <div class="plans-view" [hidden]="view()[0] !== 'gantt'">
              <fs-gantt (open)="openRecord($event)" [store]="store" [fields]="fields" [calendar]="calendar" [scheduler]="scheduler" [columns]="ganttColumns" [groupBy]="group" [gridWidth]="gridWidth" [rowHeight]="28" [zoom]="zoom()[0]" [zoomLevels]="zoomLevels" (zoomChange)="zoom.set([$event])" [hideNonWorking]="true" [barColor]="projectColor" [today]="todayMinute" zone="UTC" locale="en-US" label="Schedule" [messages]="spanText">
                <ng-template fsGridCell="name" let-record="record"><button type="button" class="work-open" (click)="open.set(record.id)">{{ record.name }}</button></ng-template>
              </fs-gantt>
            </div>
            <div class="plans-view" [hidden]="view()[0] !== 'board'">
              <fs-kanban (open)="openRecord($event)" [store]="store" [column]="teamColumn" [columns]="columnsByTeam" rank="rank" [sort]="byStart" [filter]="shown()" [cardHeight]="92" [columnWidth]="232" label="Tasks by team">
                <ng-template fsKanbanCard let-plan>
                  <div class="plans-card" [style.border-inline-start-color]="projectColor(plan)">
                    <strong>{{ plan.name }}</strong>
                    <p fsText size="sm" tone="muted">{{ projectName(plan) }}</p>
                    <div fsStack direction="row" [gap]="2" align="center">
                      <p fsText size="sm">{{ span(plan) }}</p>
                      @if (now().clashes.has(plan.id)) {
                        <span fsBadge tone="danger" size="sm">Double booked</span>
                      } @else if (isLate(plan)) {
                        <span fsBadge tone="warning" size="sm">Late</span>
                      }
                    </div>
                  </div>
                </ng-template>
              </fs-kanban>
            </div>
            <div class="plans-view" [hidden]="view()[0] !== 'table'">
              <fs-grid (open)="openRecord($event)" [source]="store" [columns]="tableColumns" [query]="query()" [rowHeight]="32" zone="UTC" locale="en-US" label="Tasks">
                <ng-template fsGridCell="name" let-record="record"><button type="button" class="work-open" (click)="open.set(record.id)">{{ record.name }}</button></ng-template>
                <ng-template fsGridCell="late" let-value>
                  @if (value) {<span fsBadge tone="warning" size="sm">{{ value }} days later</span>}
                </ng-template>
              </fs-grid>
            </div>
            <div class="plans-view" [hidden]="view()[0] !== 'calendar'">
              <fs-scheduler (open)="openRecord($event)" [store]="store" [fields]="events()" [writer]="writer" [groups]="calendarGroups" [title]="title" [views]="calendarViews" view="month" [(date)]="month" [now]="today" [calendar]="calendar" zone="UTC" locale="en-US" label="Calendar" />
            </div>
          </div>
          <div fsResizableHandle label="Height of the team load" grip></div>
          <div fsResizablePanel [defaultSize]="36" [minSize]="15">
            <fs-timeline-view (open)="openRecord($event)" [store]="store" [fields]="loadFields" [title]="title" [lanes]="lanes" [load]="load" [calendar]="calendar" [toolbar]="false" preset="month" [date]="today()" [now]="today" zone="UTC" locale="en-US" [undated]="false" [itemColor]="projectColor" label="Team load" [messages]="loadText" />
          </div>
        </div>
      </div>
      <!-- The open record. Every field writes at once, so the views behind it follow while it is open. -->
      <demo-record-panel [title]="current()?.name" [note]="projectName(current())" (closed)="open.set(null)">
        @if (current(); as one) {
          <!-- Made again for another task, as the name field keeps what was typed. -->
          @for (plan of [one]; track plan.id) {
            <div fsFieldGroup>
              <div fsStack direction="row" [gap]="2" wrap>
                <span fsBadge>{{ span(plan) }}</span>
                @if (isLate(plan)) {<span fsBadge tone="warning">Planned for {{ day(plan.plannedEnd) }}</span>}
                @if (now().clashes.has(plan.id)) {<span fsBadge tone="danger">Double booked</span>}
              </div>
              <fs-field label="Name"><input fsInput #name [defaultValue]="plan.name" (blur)="rename(plan, name.value)" /></fs-field>
              @if (plan.kind === 'task') {
                <fs-field label="Team"><fs-select [items]="teamItems" placeholder="No team yet" clearable [value]="teamOf(plan)" (valueChange)="give(plan, $event)" /></fs-field>
                <fs-field label="Working days"><fs-number-input [min]="1" [max]="60" [value]="plan.duration / minutesPerDay" (valueChange)="$event && write(plan.id, { duration: $event * minutesPerDay })" /></fs-field>
                <fs-field label="Done, %"><fs-number-input [min]="0" [max]="100" [step]="5" [value]="percent(plan)" (valueChange)="$event !== null && write(plan.id, { progress: $event / 100 })" /></fs-field>
              }
              @if (before(plan); as names) {<p fsText size="sm" tone="muted">Starts after: {{ names }}</p>}
            </div>
          }
        }
      </demo-record-panel>
    </div>
  `,
})
export class Plans {
  readonly store = store;
  readonly fields = fields;
  readonly calendar = calendar;
  readonly scheduler = scheduler;
  readonly ganttColumns = GANTT_COLUMNS;
  readonly tableColumns = TABLE_COLUMNS;
  readonly group = GROUP;
  readonly zoomLevels = ZOOM;
  readonly zooms = ZOOMS;
  readonly views = VIEWS;
  readonly spanText = SPAN_TEXT;
  readonly teamColumn = TEAM_COLUMN;
  readonly columnsByTeam = COLUMNS_BY_TEAM;
  readonly byStart = BY_START;
  readonly writer = EVENTS;
  readonly calendarGroups = CALENDAR_GROUPS;
  readonly calendarViews = CALENDAR_VIEWS;
  readonly lanes = LANES;
  readonly load = LOAD;
  readonly loadFields = LOAD_FIELDS;
  readonly loadText = LOAD_TEXT;
  readonly projectItems = PROJECT_ITEMS;
  readonly teamItems = TEAM_ITEMS;
  readonly todayMinute = TODAY;
  readonly minutesPerDay = DAY;
  readonly today = today;
  readonly title = title;
  readonly projectColor = projectColor;
  readonly isLate = isLate;
  readonly teamOf = teamOf;
  readonly span = span;
  readonly day = day;
  readonly write = write;
  /** A phone shows the task names; the other columns scroll. */
  readonly gridWidth = innerWidth < 720 ? 170 : 404;

  readonly view = signal(['gantt']);
  readonly zoom = signal(['week']);
  readonly search = signal('');
  readonly project = signal<string | null>(null);
  readonly team = signal<string | null>(null);
  readonly open = signal<Id | null>(null);
  readonly month = signal(today());
  readonly now = signal(read());
  private readonly gantt = viewChild.required<Gantt<Plan>>(Gantt);

  readonly current = computed(() => {
    const id = this.open();
    this.now();
    return id === null ? undefined : store.get(id);
  });

  private readonly narrowed = computed(() => ({ search: this.search(), project: this.project(), team: this.team() }));
  readonly shown = computed(() => showing(this.narrowed()));
  readonly query = computed(() => ({ filter: this.shown(), groupBy: GROUP }));
  readonly events = computed(() => eventsOf(this.shown()));

  constructor() {
    // The store is not reactive, so what the screen shows of it is read again on every change.
    inject(DestroyRef).onDestroy(store.subscribe(() => this.now.set(read())));
    // The Gantt filters by its columns.
    afterRenderEffect(() => {
      const [filters, gantt] = [columnFilters(this.narrowed()), this.gantt().engine];
      gantt?.setColumnState({ ...gantt.getColumnState(), filters });
    });
    // Two weeks back, so the late tasks are on screen beside today.
    afterNextRender(() => this.gantt().engine?.scrollToTime((TODAY - 16 * 1440) as Minute));
  }

  readonly show = (id: string) => this.open.set(id);
  readonly projectName = (plan: Plan | undefined) => nameOf(PROJECTS, plan?.project ?? null);
  readonly percent = (plan: Plan) => Math.round(plan.progress * 100);
  readonly before = (plan: Plan) => (plan.preds ?? []).map(({ source }) => store.get(source)?.name).filter(Boolean).join(', ');

  rename(plan: Plan, typed: string): void {
    const name = typed.trim();
    if (name && typed !== plan.name) write(plan.id, { name });
  }

  /** The event is typed for a Select with `multiple` as well, so a string is asked for. */
  give(plan: Plan, team: unknown): void {
    giveTeam(plan.id, typeof team === 'string' ? team : null);
  }

  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  openRecord({ id, event }: { readonly id: Id; readonly event: Event }): void {
    event.preventDefault();
    this.open.set(id);
  }
}
