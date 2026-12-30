/**
 * Service visits given to technicians: the visits nobody has beside a timeline with a lane for each technician, the
 * load under every lane, and the same records as a table. A visit dropped on a lane gets its technician and its times
 * in one edit, so one undo puts it back in the list.
 */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Grid, GridCell, TimelineView } from '@flowact/angular';
import type { Id } from '@flowact/data';
import {
  Avatar, Badge, Button, Empty, EmptyTitle, Field, FieldGroup, Heading, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, ToggleGroup,
} from '@flowact/ui-angular';
import {
  AREA_ITEMS, calendar, color, COLUMNS, DAY, dayName, FIELDS, give, isLate, lanesOf, LOAD, now, PRESETS, queryOf, release, setMinutes, store, summary, takes, TECHNICIAN_ITEMS, TEXT, time, title, today, wall, whoOf, type Visit,
} from '../screens/dispatch-data.ts';
import { RecordPanel } from './record-panel.ts';

// `fs-search-input` has no box of its own for a class, so the div around it sets its width.
@Component({
  selector: 'main[demoDispatch]',
  imports: [
    Avatar, Badge, Button, Empty, EmptyTitle, Field, FieldGroup, Grid, GridCell, Heading, NumberInput, RecordPanel, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, TimelineView, ToggleGroup,
  ],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <h1 fsHeading [size]="1">Dispatch</h1>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>Nobody yet</dt><dd fsStatValue id="dispatch-waiting">{{ visits().waiting }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Urgent among them</dt><dd fsStatValue>{{ visits().urgent }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Free this day</dt><dd fsStatValue id="dispatch-free">{{ visits().free }}<span fsStatUnit>h</span></dd></dl>
        <dl fsStat><dt fsStatLabel>Later than promised</dt><dd fsStatValue id="dispatch-late">{{ visits().late }}</dd></dl>
      </div>
    </div>
    <div fsStack direction="row" [gap]="2" align="center" wrap>
      <button fsButton aria-label="Earlier" (press)="day.set(day() - step())">‹</button>
      <button fsButton (press)="day.set(today)">Today</button>
      <button fsButton aria-label="Later" (press)="day.set(day() + step())">›</button>
      <p fsText id="dispatch-day">{{ dayName(day()) }}</p>
      <fs-toggle-group label="Range" [items]="presets" [(value)]="range" variant="segmented" [emptiable]="false" />
      <fs-select aria-label="Area" [items]="areas" placeholder="Every area" clearable [(value)]="region" />
      <span class="work-space"></span>
      <button fsButton [disabled]="!visits().canUndo" (press)="store.undo()">Undo</button>
      <button fsButton [disabled]="!visits().canRedo" (press)="store.redo()">Redo</button>
    </div>
    <div class="screen-fill work-body">
      <div class="work-views">
        <div fsResizable orientation="vertical">
          <div fsResizablePanel [defaultSize]="62" [minSize]="25">
            <fs-timeline-view (open)="openRecord($event)" [store]="store" [fields]="fields" [title]="title" [lanes]="lanes()" [load]="load" [calendar]="calendar" [hideNonWorking]="true" [defaultDuration]="takes" [itemColor]="color" [filter]="inArea()" [toolbar]="false" [preset]="preset()" [date]="date()" [now]="now" zone="UTC" locale="en-US" hourCycle="h23" label="Visits by technician" [messages]="text" />
          </div>
          <div fsResizableHandle label="Height of the table" grip></div>
          <div fsResizablePanel [defaultSize]="38" [minSize]="15">
            <div class="work-table">
              <div fsStack direction="row" [gap]="3" align="center" wrap>
                <div class="work-search"><fs-search-input [aria]="{ 'aria-label': 'Search visits' }" placeholder="Search visits" [(value)]="search" /></div>
                <fs-switch [(checked)]="lateOnly">Late only</fs-switch>
              </div>
              @if (found()) {
                <fs-grid (open)="openRecord($event)" [source]="store" [columns]="columns" [query]="query()" [rowHeight]="34" zone="UTC" locale="en-US" label="Visits">
                  <ng-template fsGridCell="name" let-record="record"><button type="button" class="work-open" (click)="open.set(record.id)">{{ record.name }}</button></ng-template>
                  <ng-template fsGridCell="who" let-name>
                    @if (name) {
                      <div fsStack direction="row" [gap]="2" align="center"><fs-avatar [name]="name" size="sm" />{{ name }}</div>
                    } @else {
                      <span fsBadge tone="warning" size="sm">Nobody yet</span>
                    }
                  </ng-template>
                  <ng-template fsGridCell="marks" let-record="record">
                    @if (record.urgent) {<span fsBadge tone="danger" size="sm">Urgent</span>}&ngsp;@if (isLate(record)) {<span fsBadge tone="warning" size="sm">Late</span>}
                  </ng-template>
                </fs-grid>
              } @else {
                <div fsEmpty><div fsEmptyTitle>No visit matches</div><button fsButton (press)="search.set(''); lateOnly.set(false)">Clear the filters</button></div>
              }
            </div>
          </div>
        </div>
      </div>
      <demo-record-panel [title]="current()?.name" [note]="note()" (closed)="open.set(null)">
        @if (current(); as visit) {
          <div fsFieldGroup>
            <div fsStack direction="row" [gap]="2" wrap>
              <span fsBadge>{{ times(visit) }}</span>
              @if (visit.urgent) {<span fsBadge tone="danger">Urgent</span>}
              @if (isLate(visit)) {<span fsBadge tone="warning">Promised by {{ time(visit.due) }}</span>}
            </div>
            @if (whoOf(visit); as who) {
              <div fsStack direction="row" [gap]="2" align="center"><fs-avatar [name]="who.name" /><p fsText>{{ who.name }}</p></div>
              <fs-field label="Technician"><fs-select [items]="technicians" [value]="who.id" (valueChange)="give(visit, $event)" /></fs-field>
            }
            <fs-field label="Minutes"><fs-number-input [min]="15" [max]="480" [step]="15" [value]="visit.minutes" (valueChange)="last(visit, $event)" /></fs-field>
            @if (visit.start !== undefined) {<button fsButton (press)="release(visit.id)">Take off the schedule</button>}
          </div>
        }
      </demo-record-panel>
    </div>
  `,
})
export class Dispatch {
  readonly store = store;
  readonly fields = FIELDS;
  readonly load = LOAD;
  readonly calendar = calendar;
  readonly columns = COLUMNS;
  readonly text = TEXT;
  readonly presets = PRESETS;
  readonly areas = AREA_ITEMS;
  readonly technicians = TECHNICIAN_ITEMS;
  readonly title = title;
  readonly takes = takes;
  readonly color = color;
  readonly now = now;
  readonly today = today;
  readonly dayName = dayName;
  readonly time = time;
  readonly isLate = isLate;
  readonly whoOf = whoOf;
  readonly release = release;

  readonly day = signal(today);
  readonly range = signal(['day']);
  readonly region = signal<string | null>(null);
  readonly search = signal('');
  readonly lateOnly = signal(false);
  readonly open = signal<Id | null>(null);
  private readonly version = signal(store.version);

  readonly preset = computed(() => this.range()[0] as 'day' | 'week');
  readonly step = computed(() => (this.preset() === 'day' ? DAY : 7 * DAY));
  readonly date = computed(() => wall(this.day()));
  readonly visits = computed(() => (this.version(), { ...summary(this.day()), canUndo: store.canUndo, canRedo: store.canRedo }));
  readonly current = computed(() => {
    const id = this.open();
    this.version();
    return id === null ? undefined : store.get(id);
  });
  readonly note = computed(() => {
    const visit = this.current();
    return visit ? `${visit.site}, ${visit.area}` : '';
  });

  readonly lanes = computed(() => lanesOf(this.region()));
  readonly inArea = computed(() => {
    const region = this.region();
    return region ? (visit: Visit) => visit.area === region : undefined;
  });
  readonly query = computed(() => queryOf(this.region(), this.search(), this.lateOnly()));
  readonly found = computed(() => this.visits().visits.some(this.query().filter));

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => this.version.set(store.version)));
  }

  readonly times = (visit: Visit) => (visit.start === undefined ? 'No time yet' : `${time(visit.start)} to ${time(visit.end!)}`);

  /** The event is typed for a Select with `multiple` as well, so a string is asked for. */
  give(visit: Visit, id: unknown): void {
    if (typeof id === 'string') give(visit.id, id);
  }

  last(visit: Visit, m: number | null): void {
    if (m) setMinutes(visit.id, m);
  }

  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  openRecord({ id, event }: { readonly id: Id; readonly event: Event }): void {
    event.preventDefault();
    this.open.set(id);
  }
}
