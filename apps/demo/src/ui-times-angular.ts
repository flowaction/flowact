/** UI kit times and more, Angular. */
import { Button, Calendar, ColorModeSwitch, Combobox, DatePicker, type DateRange, DateTimePicker, Dialog, Direction, Field, Form, MonthPicker, SearchInput, Select, SkipLink, SplitButton, TimePicker, VirtualScroller } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, chosen, controller, DAYS, early, lineKey, lunch, makeLines, makeOlder, MENU, MODE_BOX, MODE_GERMAN, MONTH_GERMAN, mountPage, NOW, RANGES, said, submitted, summer, TIME_GERMAN, weekend, WHO } from './ui-times-setup.ts';

@Component({
  selector: 'fs-ui-times',
  imports: [Button, Calendar, ColorModeSwitch, Combobox, DatePicker, DateTimePicker, Dialog, Direction, Field, Form, MonthPicker, SearchInput, Select, SkipLink, SplitButton, TimePicker, VirtualScroller],
  template: `<main class="ui-basics" id="content">
      <a fsSkipLink="content"></a>
      <a fsSkipLink="search">Skip to search</a>
      <form id="times" class="ui-fields" (submit)="submitted($event)">
        <section>
          <label for="start">Start</label>
          <fs-time-picker name="start" [value]="start()" (valueChange)="said('start')($event); start.set($event)" required [aria]="{ id: 'start' }" />
          <fs-time-picker value="08:00" (valueChange)="said('frozen')($event)" [aria]="{ 'aria-label': 'Frozen time' }" />
          <fs-time-picker name="office" min="09:00" max="18:00" [step]="15" [isTimeDisabled]="lunch" (valueChange)="said('office')($event)" [aria]="{ 'aria-label': 'Office hours' }" />
          <fs-time-picker min="22:00" max="06:00" [aria]="{ 'aria-label': 'Night shift' }" />
          <fs-time-picker [hourCycle]="12" defaultValue="15:45" locale="en-US" [aria]="{ 'aria-label': 'Twelve hours' }" />
          <fs-time-picker name="lap" seconds [hourCycle]="24" defaultValue="00:01:30" (valueChange)="said('lap')($event)" [aria]="{ 'aria-label': 'Lap' }" />
          <fs-time-picker picker="clock" defaultValue="07:00" [aria]="{ 'aria-label': 'Alarm' }" />
          <fs-time-picker [picker]="false" [clearable]="false" defaultValue="10:10" [aria]="{ 'aria-label': 'Typed only' }" />
          <fs-time-picker [presets]="now" max="22:00" [aria]="{ 'aria-label': 'Preset time' }" />
          <fs-time-picker locale="de-DE" [messages]="timeGerman" defaultValue="16:20" />
          <fs-time-picker size="sm" defaultValue="09:00" [aria]="{ 'aria-label': 'Small time' }" />
          <fs-time-picker size="lg" defaultValue="09:00" [aria]="{ 'aria-label': 'Large time' }" />
          <fs-time-picker name="off" disabled defaultValue="09:00" [aria]="{ 'aria-label': 'Disabled time' }" />
          <fs-time-picker name="fixed" readOnly defaultValue="09:00" [aria]="{ 'aria-label': 'Read-only time' }" />
        </section>
        <section>
          <label for="due">Due</label>
          <fs-date-time-picker name="due" [value]="due()" (valueChange)="said('due')($event); due.set($event)" required [aria]="{ id: 'due' }" />
          <fs-date-time-picker name="meeting" min="2026-12-21T09:00" max="2027-01-08T17:00" [step]="30" [isDateDisabled]="weekend" [isTimeDisabled]="early" (valueChange)="said('meeting')($event)" [weekStart]="1" weekNumbers [aria]="{ 'aria-label': 'Meeting' }" />
          <fs-date-time-picker min="2026-12-21" max="2026-12-22" (valueChange)="said('whole')($event)" [aria]="{ 'aria-label': 'Whole days' }" />
          <fs-date-time-picker defaultValue="2026-12-24T09:00:00Z" [aria]="{ 'aria-label': 'In UTC' }" />
          <fs-time-picker defaultValue="09:30 PM" [aria]="{ 'aria-label': 'With words' }" />
          <fs-date-time-picker name="logged" seconds [hourCycle]="24" defaultValue="2026-12-24T08:00:00" [aria]="{ 'aria-label': 'Logged at' }" />
          <fs-date-time-picker picker="clock" defaultValue="2026-12-24T08:00" [aria]="{ 'aria-label': 'Clock and date' }" />
          <fs-date-time-picker readOnly defaultValue="2026-12-24T08:00" [aria]="{ 'aria-label': 'Read-only date and time' }" />
          <fs-date-time-picker disabled defaultValue="2026-12-24T08:00" size="sm" [aria]="{ 'aria-label': 'Disabled date and time' }" />
          <fs-field label="Reminder" description="In a Field" required>
            <fs-date-time-picker name="reminder" />
          </fs-field>
          <fs-field label="Opens" required>
            <fs-time-picker name="opens" />
          </fs-field>
        </section>
        <section>
          <label for="month">Billing month</label>
          <fs-month-picker name="month" [value]="month()" (valueChange)="said('month')($event); month.set($event)" required [aria]="{ id: 'month' }" />
          <fs-month-picker value="2026-06" (valueChange)="said('frozen-month')($event)" [aria]="{ 'aria-label': 'Frozen month' }" />
          <fs-month-picker name="report" min="2026-03" max="2027-02" [isMonthDisabled]="summer" placeholder="Any month" (valueChange)="said('report')($event)" [aria]="{ 'aria-label': 'Report month' }" />
          <fs-month-picker locale="de-DE" [messages]="monthGerman" size="sm" />
          <fs-month-picker locale="th-TH" defaultValue="2026-12" [aria]="{ 'aria-label': 'Thai month' }" />
          <fs-month-picker size="lg" [clearable]="false" defaultValue="2026-12" [aria]="{ 'aria-label': 'Large month' }" />
          <fs-month-picker disabled defaultValue="2026-12" [aria]="{ 'aria-label': 'Disabled month' }" />
          <fs-month-picker readOnly defaultValue="2026-12" [aria]="{ 'aria-label': 'Read-only month' }" />
          <fs-field label="Expiry" required>
            <fs-month-picker name="expiry" />
          </fs-field>
          <fs-date-picker range name="trip" [presets]="ranges" max="2026-12-31" [value]="trip()" (valueChange)="said('trip')($event); pickTrip($event)" [aria]="{ 'aria-label': 'Trip' }" />
          <fs-date-picker [presets]="days" (valueChange)="said('day')($event)" [aria]="{ 'aria-label': 'Day with presets' }" />
          <button fsButton type="submit" variant="primary">
            Send
          </button>
          <button fsButton type="reset">Reset</button>
        </section>
      </form>
      <form id="periods" class="ui-fields" (submit)="submitted($event)">
        <fs-date-picker unit="week" locale="en-US" name="us" defaultValue="2026-12-30" (valueChange)="said('us')($event)" [aria]="{ 'aria-label': 'US week' }" />
        <fs-date-picker unit="week" locale="en-GB" name="iso" min="2026-12-02" max="2027-01-13" defaultValue="2026-12-30" (valueChange)="said('iso')($event)" [aria]="{ 'aria-label': 'ISO week' }" />
        <fs-calendar unit="week" locale="en-GB" name="open" defaultValue="2026-12-30" (valueChange)="said('open')($event)" [aria]="{ 'aria-label': 'Open week' }" />
        <fs-month-picker unit="quarter" name="quarter" max="2027-05" defaultValue="2026-11" (valueChange)="said('quarter')($event)" [aria]="{ 'aria-label': 'Quarter' }" />
      </form>
      <form fsForm id="fields" class="ui-fields" [onSubmit]="sendFields">
        <fs-field label="Ship by" name="ship" required><fs-date-picker /></fs-field>
        <fs-field label="Stay" name="stay" required><fs-date-picker range /></fs-field>
        <fs-field label="Doors" name="doors" required><fs-time-picker seconds /></fs-field>
        <fs-field label="Call" name="call" required><fs-date-time-picker /></fs-field>
        <fs-field label="Paid in" name="paid" required><fs-month-picker /></fs-field>
        <fs-field label="Day off" name="off" required><fs-calendar /></fs-field>
        <fs-field label="Who" name="who" required><fs-combobox [multiple]="true" [items]="who" /></fs-field>
        <fs-field label="Team" name="team"><fs-select [multiple]="true" [items]="who" /></fs-field>
        <button fsButton type="submit">Send the fields</button>
      </form>
      <section id="search" class="ui-fields">
        <fs-search-input [value]="query()" (valueChange)="change('query', $event); query.set($event)" (search)="said('search')($event)" placeholder="Find a line" [aria]="{ 'aria-label': 'Find a line' }" />
        <fs-search-input [delay]="300" size="sm" (search)="said('delayed')($event)" />
        <fs-search-input loading defaultValue="gantt" size="lg" [aria]="{ 'aria-label': 'Busy search' }" />
        <fs-search-input [clearable]="false" defaultValue="grid" [messages]="{ clear: 'Leeren' }" [aria]="{ 'aria-label': 'Plain search' }" />
      </section>
      <section id="split">
        <fs-split-button variant="primary" [items]="menu" (press)="change('press', 'save')" (select)="chosen($event.value)">
          Save
        </fs-split-button>
        <fs-split-button [items]="menu" size="sm" [messages]="{ more: 'Other ways to send' }">
          Send
        </fs-split-button>
        <fs-split-button variant="secondary" [items]="menu" size="lg" menuDisabled>
          Menu off
        </fs-split-button>
        <fs-split-button variant="primary" tone="danger" [items]="menu" side="top" align="start">
          Delete
        </fs-split-button>
        <fs-split-button variant="primary" [items]="menu" loading>
          Saving
        </fs-split-button>
        <fs-split-button [items]="menu" disabled>
          Off
        </fs-split-button>
      </section>
      <section id="mode">
        <fs-color-mode-switch (valueChange)="said('mode')($event)" />
        <fs-color-mode-switch [modes]="['light', 'dark']" [iconOnly]="false" size="sm" [messages]="modeGerman" [target]="modeBox" />
      </section>
      <section id="list">
        <button fsButton (press)="controller.scrollToIndex(5000, { align: 'start' })">Go to 5001</button>
        <button fsButton (press)="controller.scrollToIndex(9999)">Go to the end</button>
        <button fsButton (press)="keepFive()">Keep five</button>
        <button fsButton (press)="tenAbove()">Ten above</button>
        <fs-virtual-scroller label="Lines" [items]="lines()" [itemKey]="lineKey" [estimate]="40" [gap]="4" [height]="320" [controller]="controller" (endReached)="change('end', '' + lines().length)">
          <ng-template let-line let-index="index">
            <div class="ui-line">
              <b>{{ index + 1 }}</b> {{ line.text }} <button type="button">Open {{ line.id }}</button>
            </div>
          </ng-template>
        </fs-virtual-scroller>
      </section>
      <section id="rtl">
        <div fsDirection dir="rtl">
          <fs-time-picker defaultValue="09:00" [aria]="{ 'aria-label': 'RTL time' }" />
          <fs-month-picker defaultValue="2026-12" [aria]="{ 'aria-label': 'RTL month' }" />
          <fs-split-button variant="primary" [items]="menu">
            RTL split
          </fs-split-button>
        </div>
        <button fsButton (press)="open.set(true)">Open dialog</button>
      </section>
      <fs-dialog [open]="open()" (openChange)="open.set($event)" title="Plan">
        <fs-time-picker [aria]="{ 'aria-label': 'Dialog time' }" />
        <fs-month-picker [aria]="{ 'aria-label': 'Dialog month' }" />
        <fs-search-input defaultValue="plan" [aria]="{ 'aria-label': 'Dialog search' }" />
      </fs-dialog>
    </main>`,
})
export class PageComponent {
  protected readonly start = signal<string | null>('09:30');
  protected readonly due = signal<string | null>('2026-12-24T14:00');
  protected readonly month = signal<string | null>('2026-12');
  protected readonly trip = signal<DateRange | null>({ start: '2026-12-14', end: '2026-12-18' });
  protected readonly lines = signal(makeLines(10_000));
  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly change = change;
  protected readonly who = WHO;
  protected readonly sendFields = said('fields');
  protected readonly chosen = chosen;
  protected readonly controller = controller;
  protected readonly days = DAYS;
  protected readonly early = early;
  protected readonly lineKey = lineKey;
  protected readonly lunch = lunch;
  protected readonly menu = MENU;
  protected readonly modeBox = MODE_BOX;
  protected readonly modeGerman = MODE_GERMAN;
  protected readonly monthGerman = MONTH_GERMAN;
  protected readonly now = NOW;
  protected readonly ranges = RANGES;
  protected readonly said = said;
  protected readonly submitted = submitted;
  protected readonly summer = summer;
  protected readonly timeGerman = TIME_GERMAN;
  protected readonly weekend = weekend;

  protected pickTrip(value: string | DateRange | null): void {
    this.trip.set(value as DateRange | null);
  }

  protected tenAbove(): void {
    this.lines.update((now) => [...makeOlder(10), ...now]);
  }

  protected keepFive(): void {
    this.lines.update((now) => now.slice(0, 5));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
