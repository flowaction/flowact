/**
 * A company as a tree, its people as a table, and the work they are booked on as a timeline with a load for each
 * person. A press on a unit narrows the table and the timeline to it. Giving somebody another team moves them in all
 * three, and moving a booking to somebody else moves the load.
 */
import { afterNextRender, Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { Graph, GraphNode, Grid, GridCell, TimelineView } from '@flowact/angular';
import type { Id } from '@flowact/data';
import {
  Avatar, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, Empty, EmptyTitle, Heading, HoverCard, Resizable, ResizableHandle, ResizablePanel, SearchInput, Stack, Stat, StatLabel, StatValue, Switch, Text, Trigger,
} from '@flowact/ui-angular';
import {
  calendar, columnsOf, everyone, FIELDS, homeOf, inLanesOf, isOver, lanesOf, layout, LOAD, loads, now, pathOf, people, queryOf, ROOT, SIZE, TEXT, title, TREE, undo, UNITS, units, unitText, within, work, type Unit,
} from '../screens/staffing-data.ts';

// `fs-search-input` has no box of its own for a class, so the div around it sets its width.
@Component({
  selector: 'main[demoStaffing]',
  imports: [
    Avatar, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, Empty, EmptyTitle, Graph, GraphNode, Grid, GridCell, Heading, HoverCard, Resizable, ResizableHandle, ResizablePanel, SearchInput, Stack, Stat, StatLabel, StatValue, Switch, Text, TimelineView, Trigger,
  ],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <div fsStack [gap]="1">
        <h1 fsHeading [size]="1">Staffing</h1>
        <nav fsBreadcrumb label="Units above">
          <ol fsBreadcrumbList>
            @for (one of path(); track one.id) {
              <li fsBreadcrumbItem>
                @if ($last) {<span aria-current="page">{{ one.name }}</span>} @else {<button type="button" class="work-open" (click)="unit.set(one.id)">{{ one.name }}</button>}
              </li>
            }
          </ol>
        </nav>
      </div>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>People</dt><dd fsStatValue id="staffing-people">{{ stats().people }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Full weeks</dt><dd fsStatValue>{{ stats().weeks }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Booked too much</dt><dd fsStatValue id="staffing-over">{{ stats().over }}</dd></dl>
      </div>
    </div>
    <div fsStack direction="row" [gap]="3" align="center" wrap>
      <div class="work-search"><fs-search-input [aria]="{ 'aria-label': 'Search people' }" placeholder="Search people" [(value)]="search" /></div>
      <fs-switch [(checked)]="overOnly">Booked too much only</fs-switch>
      <span class="work-space"></span>
      <button fsButton [disabled]="!canUndo()" (press)="undo()">Undo</button>
    </div>
    <div class="screen-fill staffing-body">
      <fs-graph [selection]="[unit()]" (selectionChange)="show($event.ids)" (open)="show([$event.id])" [store]="units" [fields]="tree" [nodeSize]="nodeSize" [layout]="layout" [nodeText]="unitText" locale="en-US" label="Units of the company">
        <ng-template fsGraphNode let-one>
          <div class="staffing-unit">
            <span>{{ one.name }}</span>
            <span fsText size="xs" tone="muted">{{ counts().get(one.id) }}</span>
          </div>
        </ng-template>
      </fs-graph>
      <div fsResizable orientation="vertical">
        <div fsResizablePanel [defaultSize]="50" [minSize]="25">
          <div class="staffing-top">
            @if (shown().length) {
              <fs-grid [source]="people" [columns]="columns()" [query]="query()" [rowHeight]="34" zone="UTC" locale="en-US" label="People">
                <ng-template fsGridCell="name" let-name let-person="record">
                  <button type="button" class="work-open" [fsTrigger]="card"><div fsStack direction="row" [gap]="2" align="center"><fs-avatar [name]="name" size="sm" />{{ name }}</div></button>
                  <fs-hover-card #card>
                    <div fsStack direction="row" [gap]="3" align="center">
                      <fs-avatar [name]="person.name" size="lg" />
                      <div fsStack [gap]="1">
                        <h3 fsHeading [size]="4">{{ person.name }}</h3>
                        <p fsText size="sm" tone="muted">{{ homeOf(person) }}</p>
                        <p fsText size="sm">{{ person.office }}, works {{ person.share * 100 }}% of a week</p>
                      </div>
                    </div>
                  </fs-hover-card>
                </ng-template>
                <ng-template fsGridCell="load" let-share><span fsBadge size="sm" [tone]="share > 1.001 ? 'danger' : undefined">{{ percent(share) }}</span></ng-template>
              </fs-grid>
            } @else {
              <div fsEmpty><div fsEmptyTitle>Nobody matches</div><button fsButton (press)="search.set(''); overOnly.set(false)">Clear the filters</button></div>
            }
          </div>
        </div>
        <div fsResizableHandle label="Height of the bookings" grip></div>
        <div fsResizablePanel [defaultSize]="50" [minSize]="25">
          <fs-timeline-view [store]="work" [fields]="fields" [title]="title" [lanes]="lanes()" [load]="loadOf" [calendar]="calendar" [filter]="inLanes()" preset="month" [date]="now()" [now]="now" zone="UTC" locale="en-US" label="Bookings by person" [messages]="text" />
        </div>
      </div>
    </div>
  `,
})
export class Staffing {
  readonly people = people;
  readonly work = work;
  readonly units = units;
  readonly tree = TREE;
  readonly nodeSize = SIZE;
  readonly layout = layout;
  readonly unitText = unitText;
  readonly fields = FIELDS;
  readonly loadOf = LOAD;
  readonly calendar = calendar;
  readonly title = title;
  readonly now = now;
  readonly homeOf = homeOf;
  readonly undo = undo;
  readonly text = TEXT;

  readonly unit = signal<string>(ROOT);
  readonly search = signal('');
  readonly overOnly = signal(false);
  private readonly version = signal(0);
  private readonly graph = viewChild.required<Graph<Unit>>(Graph);

  readonly path = computed(() => pathOf(this.unit()));
  readonly canUndo = computed(() => (this.version(), people.canUndo || work.canUndo));
  private readonly all = computed(() => (this.version(), everyone()));
  private readonly load = computed(() => (this.version(), loads()));
  readonly stats = computed(() => {
    const inUnit = this.all().filter((person) => within(person.unit, this.unit()));
    return { people: inUnit.length, weeks: Math.round(inUnit.reduce((sum, person) => sum + person.share, 0) * 10) / 10, over: inUnit.filter((person) => isOver(person, this.load())).length };
  });
  /** What each unit says under its name. */
  readonly counts = computed(() => new Map(UNITS.map(({ id }) => {
    const of = this.all().filter((person) => within(person.unit, id));
    const busy = of.filter((person) => isOver(person, this.load())).length;
    return [id, busy ? `${of.length}, ${busy} over` : `${of.length}`];
  })));

  readonly query = computed(() => queryOf(this.unit(), this.search(), this.overOnly(), this.load()));
  readonly shown = computed(() => this.all().filter(this.query().filter));
  readonly lanes = computed(() => lanesOf(this.shown()));
  readonly inLanes = computed(() => inLanesOf(this.shown()));
  readonly columns = computed(() => columnsOf(this.load()));

  constructor() {
    // Neither store is reactive, so what the screen shows of them is read again on every change.
    const changed = () => this.version.update((n) => n + 1);
    const destroyed = inject(DestroyRef);
    destroyed.onDestroy(people.subscribe(changed));
    destroyed.onDestroy(work.subscribe(changed));
    // The panel around it has its size a frame later.
    afterNextRender(() => requestAnimationFrame(() => this.graph().engine?.fit()));
  }

  readonly percent = (share: number) => `${Math.round(share * 100)}%`;

  /** A press, Space or Ctrl/Cmd+Enter on a unit. The unit shown stays picked, so the new id is the other one. */
  show(ids: readonly Id[]): void {
    const next = ids.find((id) => id !== this.unit());
    if (next !== undefined) this.unit.set(String(next));
  }
}
