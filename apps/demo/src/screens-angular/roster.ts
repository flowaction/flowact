/**
 * A week of shifts: people as rows and days as columns, the hours of every person and role as a pivot, and the people
 * planned against the people needed as a chart. All three read one store, so a shift given to somebody changes the
 * hours, the chart and the counts at the top in one step.
 */
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Grid, Plot, Scheduler } from '@flowact/angular';
import { gridPivot } from '@flowact/grid';
import {
  AlertDialog, Avatar, Badge, Button, Field, FieldGroup, Heading, NumberInput, Popover, Resizable, ResizableHandle, ResizablePanel, Stack, Stat, StatLabel, StatUnit, StatValue, Text, toast, ToggleGroup, Trigger,
} from '@flowact/ui-angular';
import {
  AXES, chartRows, COLUMNS, dayName, DAYS, FIELDS, GROUPS, HOURS_TEXT, MONDAY, NEEDED, now, PICK, PIVOT, REST, roleName, ROWS, SERIES, store, summary, TEXT, tightText, title, VIEWS, withNeeded, WORKED, WRITER,
} from '../screens/roster-data.ts';

@Component({
  selector: 'main[demoRoster]',
  imports: [
    AlertDialog, Avatar, Badge, Button, Field, FieldGroup, Grid, Heading, NumberInput, Plot, Popover, Resizable, ResizableHandle, ResizablePanel, Scheduler, Stack, Stat, StatLabel, StatUnit, StatValue, Text, ToggleGroup, Trigger,
  ],
  template: `
    <ng-content />
    <div fsStack direction="row" justify="between" align="center" [gap]="4" wrap>
      <div fsStack direction="row" [gap]="3" align="center">
        <h1 fsHeading [size]="1">Roster</h1>
        @if (published() === null) {
          <span fsBadge>Draft</span>
        } @else if (published() === version()) {
          <span fsBadge tone="success">Published</span>
        } @else {
          <span fsBadge tone="warning">Changed since it was published</span>
        }
      </div>
      <div fsStack direction="row" [gap]="6" align="center" wrap class="work-stats">
        <dl fsStat><dt fsStatLabel>Nobody yet</dt><dd fsStatValue id="roster-open">{{ week().open }}</dd></dl>
        <dl fsStat><dt fsStatLabel>People missing</dt><dd fsStatValue id="roster-short">{{ week().short }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Rests too short</dt><dd fsStatValue id="roster-tight">{{ week().tight.length }}</dd></dl>
        <dl fsStat><dt fsStatLabel>Planned</dt><dd fsStatValue id="roster-hours">{{ week().hours }}<span fsStatUnit>h</span></dd></dl>
      </div>
    </div>
    <div fsStack direction="row" [gap]="2" align="center" wrap>
      <p fsText>Drag a shift to another person or day. Double click one to change its hours.</p>
      <span class="work-space"></span>
      @if (week().tight.length) {
        <button fsButton id="roster-rests" [fsTrigger]="rests">{{ week().tight.length }} short rests</button>
        <fs-popover #rests [title]="restsTitle" closeButton>
          <div fsStack [gap]="3">
            @for (one of week().tight; track one.after.id) {
              <div fsStack direction="row" [gap]="2" align="center">
                <fs-avatar [name]="one.person.name" size="sm" />
                <p fsText size="sm">{{ tightText(one) }}</p>
              </div>
            }
          </div>
        </fs-popover>
      }
      <button fsButton [disabled]="!week().canUndo" (press)="store.undo()">Undo</button>
      <button fsButton [disabled]="!week().canRedo" (press)="store.redo()">Redo</button>
      <button fsButton variant="primary" [disabled]="published() === version()" [fsTrigger]="publishing">Publish</button>
      <fs-alert-dialog #publishing title="Publish this week?" [description]="week().warnings || 'Every shift has somebody and nobody is missing.'" [messages]="{ confirm: week().warnings ? 'Publish anyway' : 'Publish' }" [onConfirm]="publish" />
    </div>
    <div class="screen-fill roster-body">
      <div fsResizable orientation="vertical">
        <div fsResizablePanel [defaultSize]="60" [minSize]="25">
          <fs-scheduler [store]="store" [fields]="fields" [writer]="writer" [title]="title" [resources]="rows" [groups]="groups" [views]="views" view="resource-week" [date]="monday" [now]="now" [weekStart]="1" zone="UTC" locale="en-US" hourCycle="h23" label="Shifts by person" [messages]="text" />
        </div>
        <div fsResizableHandle label="Height of the hours" grip></div>
        <div fsResizablePanel [defaultSize]="40" [minSize]="15">
          <div class="roster-under">
            <fs-grid [source]="store" [columns]="columns" [query]="worked" [pivot]="pivot" [pivotEngine]="pivotEngine" [rowHeight]="30" [messages]="hoursText" zone="UTC" locale="en-US" label="Hours by role and person" />
            <div class="roster-chart">
              <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
                <fs-toggle-group label="Role" [items]="roles" [(value)]="picked" variant="segmented" size="sm" [emptiable]="false" />
                @if (role()) {
                  <button fsButton size="sm" [fsTrigger]="people">People needed</button>
                  <fs-popover #people [title]="roleName(role()) + ', people needed'" closeButton>
                    <div fsFieldGroup>
                      @for (day of dayNames; track day) {
                        <fs-field [label]="day"><fs-number-input [min]="0" [max]="20" [value]="needed()[role()]![$index]!" (valueChange)="need($index, $event)" /></fs-field>
                      }
                    </div>
                  </fs-popover>
                }
              </div>
              <fs-plot [dataset]="days()" [series]="series" [x]="dayX" [y]="peopleY" label="People planned and needed by day" locale="en-US" />
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class Roster {
  readonly store = store;
  readonly fields = FIELDS;
  readonly writer = WRITER;
  readonly title = title;
  readonly rows = ROWS;
  readonly groups = GROUPS;
  readonly views = VIEWS;
  readonly monday = MONDAY;
  readonly now = now;
  readonly text = TEXT;
  readonly columns = COLUMNS;
  readonly worked = WORKED;
  readonly pivot = PIVOT;
  readonly pivotEngine = gridPivot;
  readonly hoursText = HOURS_TEXT;
  readonly roles = PICK;
  readonly series = SERIES;
  readonly dayX = AXES.x;
  readonly peopleY = AXES.y;
  readonly dayNames = DAYS.map((d) => dayName(d));
  readonly restsTitle = `Rests under ${REST} hours`;
  readonly roleName = roleName;
  readonly tightText = tightText;

  readonly picked = signal(['']);
  readonly role = computed(() => this.picked()[0] ?? '');
  readonly needed = signal(NEEDED);
  readonly published = signal<number | null>(null);
  readonly version = signal(store.version);

  readonly week = computed(() => (this.version(), { ...summary(this.needed()), canUndo: store.canUndo, canRedo: store.canRedo }));
  readonly days = computed(() => (this.version(), chartRows(this.needed(), this.role())));

  constructor() {
    inject(DestroyRef).onDestroy(store.subscribe(() => this.version.set(store.version)));
  }

  need(day: number, n: number | null): void {
    const role = this.role();
    if (n !== null) this.needed.update((old) => withNeeded(old, role, day, n));
  }

  readonly publish = () => {
    this.published.set(store.version);
    toast.success('Roster published');
  };
}
