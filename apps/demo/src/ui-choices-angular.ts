/** UI kit choices, Angular: the sections of ui-choices-react.tsx. */
import { Accordion, AccordionItem, Avatar, AvatarGroup, Button, Checkbox, CheckboxGroup, Collapsible, RadioGroup, Switch, TabNav, TabPanel, Tabs, Toggle, ToggleGroup } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal, type WritableSignal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { ALIGN, COUNT_WORDS, DAYS, MANY_TABS, MOON, PAGES, PEOPLE, QUESTIONS, SPEEDS, SUN, TABS, VIEWS, WORDS } from './ui-choices-setup.ts';

@Component({
  selector: 'fs-ui-choices',
  imports: [Accordion, AccordionItem, Avatar, AvatarGroup, Button, Checkbox, CheckboxGroup, Collapsible, RadioGroup, Switch, TabNav, TabPanel, Tabs, Toggle, ToggleGroup],
  template: `<main class="ui-choices">
    <section id="checkbox">
      <h2>Checkbox</h2>
      <fs-checkbox label="Newsletter" description="Once a month" [checked]="news()" (checkedChange)="set('news', news, $event)" />
      <fs-checkbox label="Some files" [indeterminate]="mixed()" [defaultChecked]="false" (checkedChange)="files($event)" />
      <fs-checkbox label="Managed by your team" defaultChecked readOnly />
      <fs-checkbox label="Always on" defaultChecked disabled />
      <fs-checkbox label="Small" size="sm" defaultChecked />
      <fs-checkbox label="Wrong" [aria]="{ 'aria-invalid': 'true' }" />
      <fs-checkbox>I accept the <a href="#terms">terms</a></fs-checkbox>
      <fs-checkbox class="bare" [aria]="{ 'aria-label': 'No text beside it', id: 'bare' }" />
      <fs-checkbox variant="card" label="Card" description="The whole box presses it" defaultChecked />
    </section>
    <section id="checkbox-group">
      <h2>CheckboxGroup</h2>
      <fs-checkbox-group label="Working days" description="Choose any" [items]="DAYS" selectAll [value]="days()" (valueChange)="set('days', days, $event)" />
      <fs-checkbox-group label="Days off" [items]="DAYS" disabled [defaultValue]="['tue']" />
      <fs-checkbox-group label="French days" [items]="DAYS.slice(0, 2)" selectAll [messages]="WORDS" size="sm" readOnly [defaultValue]="['tue']" />
    </section>
    <section id="radio">
      <h2>RadioGroup</h2>
      <fs-radio-group label="Shipping speed" [items]="SPEEDS" [value]="speed()" (valueChange)="set('speed', speed, $event)" />
      <fs-radio-group label="Across" [items]="DAYS" orientation="horizontal" defaultValue="tue" size="sm" />
      <fs-radio-group label="Read only" [items]="DAYS" orientation="horizontal" defaultValue="mon" readOnly />
      <fs-radio-group label="All off" [items]="DAYS" orientation="horizontal" defaultValue="mon" disabled />
      <fs-radio-group [aria]="{ 'aria-label': 'Speed cards' }" variant="card" [items]="SPEEDS" defaultValue="express" class="ui-wide" />
    </section>
    <section id="switch">
      <h2>Switch</h2>
      <fs-switch label="Dark mode" description="With icons of its own" [icons]="{ on: MOON, off: SUN }" [checked]="dark()" (checkedChange)="set('dark', dark, $event)" />
      <fs-switch label="Marks" icons defaultChecked />
      <fs-switch label="Backups" [loading]="saving()" [defaultChecked]="false" (checkedChange)="saving.set(true)" />
      <fs-switch label="Locked on" defaultChecked readOnly />
      <fs-switch label="Off for you" disabled />
      <fs-switch label="Small switch" size="sm" defaultChecked />
      <fs-switch [aria]="{ 'aria-label': 'Bare switch' }" />
      <fs-switch variant="card" label="Card switch" description="The whole box presses it" icons />
    </section>
    <form id="form" (submit)="send($event)">
      <h2>In a form</h2>
      <fs-checkbox label="Terms" name="terms" required />
      <fs-checkbox-group label="Form days" name="days" [items]="DAYS" [defaultValue]="['mon']" />
      <fs-radio-group label="Form speed" name="speed" [items]="SPEEDS" />
      <fs-switch label="Updates" name="updates" value="yes" defaultChecked />
      <button fsButton type="submit">Send</button>
      <button fsButton type="reset">Reset</button>
    </form>
    <section id="toggle">
      <h2>Toggle</h2>
      <fs-toggle label="Star" [pressed]="starred()" (pressedChange)="set('star', starred, $event)"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="SUN" /></svg></fs-toggle>
      <fs-toggle variant="outline" size="sm" defaultPressed>Bold</fs-toggle>
      <fs-toggle size="lg" disabled>Off</fs-toggle>
      <fs-toggle-group label="View" [items]="VIEWS" [value]="view()" [emptiable]="false" variant="segmented" (valueChange)="set('view', view, $event)" />
      <fs-toggle-group label="Alignment" [items]="ALIGN" iconOnly [defaultValue]="['start']" />
      <fs-toggle-group label="Several" [items]="ALIGN" multiple [spacing]="2" size="sm" />
      <fs-toggle-group label="Ghosts" [items]="VIEWS" variant="ghost" [spacing]="1" [loop]="false" />
      <fs-toggle-group label="Down" [items]="VIEWS" orientation="vertical" />
      <fs-toggle-group label="All off" [items]="VIEWS" disabled size="lg" />
    </section>
    <section id="tabs">
      <h2>Tabs</h2>
      <fs-tabs label="Mail" [items]="TABS" [value]="tab()" (valueChange)="set('tab', tab, $event)" keepMounted>
        <input *fsTabPanel="'inbox'" aria-label="Reply" placeholder="Stays when you leave" />
        <ng-template fsTabPanel="drafts">No drafts.</ng-template>
        <ng-template fsTabPanel="sent">Sent mail.</ng-template>
      </fs-tabs>
      <fs-tabs label="Manual" [items]="TABS" activation="manual" variant="underline" [loop]="false">
        @for (one of TABS; track one.value) {<ng-template [fsTabPanel]="one.value">{{ one.label }} panel</ng-template>}
      </fs-tabs>
      <fs-tabs label="Side" [items]="TABS" orientation="vertical" variant="underline" size="sm" defaultValue="drafts">
        @for (one of TABS; track one.value) {<ng-template [fsTabPanel]="one.value">{{ one.label }} beside</ng-template>}
      </fs-tabs>
      <div class="ui-narrow">
        <fs-tabs label="Weeks" [items]="MANY_TABS" variant="pill" defaultValue="w9">
          @for (one of MANY_TABS; track one.value) {<ng-template [fsTabPanel]="one.value">{{ one.label }} plan</ng-template>}
        </fs-tabs>
      </div>
      <fs-tab-nav label="Pages" [items]="PAGES" [value]="page()" variant="underline" (navigate)="go($event)" />
    </section>
    <section id="accordion">
      <h2>Accordion</h2>
      <fs-accordion class="ui-wide" [value]="open()" (valueChange)="set('open', open, $event)">
        @for (one of QUESTIONS; track one.value) {<ng-template fsAccordionItem [value]="one.value" [label]="one.label" [disabled]="one.disabled ?? false">{{ one.text }}</ng-template>}
      </fs-accordion>
      <fs-accordion multiple variant="box" [headingLevel]="4" icon="plus" iconPosition="start" [defaultValue]="['ship', 'return']" hiddenUntilFound>
        @for (one of QUESTIONS; track one.value) {<ng-template fsAccordionItem [value]="one.value" [label]="'Box: ' + one.label" [disabled]="one.disabled ?? false">{{ one.text }}</ng-template>}
      </fs-accordion>
      <fs-accordion variant="card" [collapsible]="false" keepMounted [defaultValue]="['ship']">
        @for (one of QUESTIONS; track one.value) {<ng-template fsAccordionItem [value]="one.value" [label]="'Card: ' + one.label" [disabled]="one.disabled ?? false">{{ one.text }}</ng-template>}
      </fs-accordion>
    </section>
    <section id="collapsible">
      <h2>Collapsible</h2>
      <fs-collapsible label="Details" [open]="shown()" (openChange)="set('details', shown, $event)">Two linen shirts.</fs-collapsible>
      <fs-collapsible label="Starts open" defaultOpen icon="plus" keepMounted><input aria-label="Note" /></fs-collapsible>
      <fs-collapsible label="Cannot open" disabled iconPosition="start">Never seen.</fs-collapsible>
    </section>
    <section id="avatar">
      <h2>Avatar</h2>
      <div>
        @for (one of PEOPLE; track one.name) {<fs-avatar [name]="one.name" [src]="one.src" [status]="one.status" />}
      </div>
      <div>
        @for (size of SIZES; track size) {<fs-avatar [name]="'Size ' + size" [size]="size" status="online" />}
        <fs-avatar name="Beside its name" decorative initials="BN" />
        <fs-avatar name="Sunny" [delay]="100"><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="SUN" /></svg></fs-avatar>
      </div>
      <fs-avatar-group label="Team" [items]="PEOPLE" [max]="3" />
      <fs-avatar-group label="French team" [items]="PEOPLE" [max]="2" [total]="40" size="lg" [messages]="COUNT_WORDS" />
    </section>
  </main>`,
})
class PageComponent {
  readonly ALIGN = ALIGN;
  readonly COUNT_WORDS = COUNT_WORDS;
  readonly DAYS = DAYS;
  readonly MANY_TABS = MANY_TABS;
  readonly MOON = MOON;
  readonly PAGES = PAGES;
  readonly PEOPLE = PEOPLE;
  readonly QUESTIONS = QUESTIONS;
  readonly SIZES = ['xs', 'sm', 'md', 'lg'] as const;
  readonly SPEEDS = SPEEDS;
  readonly SUN = SUN;
  readonly TABS = TABS;
  readonly VIEWS = VIEWS;
  readonly WORDS = WORDS;
  readonly news = signal(false);
  readonly mixed = signal(true);
  readonly days = signal<readonly string[]>(['mon']);
  readonly speed = signal<string | null>(null);
  readonly dark = signal(false);
  readonly saving = signal(false);
  readonly starred = signal(false);
  readonly view = signal<readonly string[]>(['week']);
  readonly tab = signal<string | null>('inbox');
  readonly page = signal<string | null>('home');
  readonly open = signal<readonly string[]>(['ship']);
  readonly shown = signal(false);

  set<T>(name: string, target: WritableSignal<T>, next: T): void {
    change(name, Array.isArray(next) ? next.join('+') : String(next));
    target.set(next);
  }

  files(next: boolean): void {
    change('files', String(next));
    this.mixed.set(false);
  }

  go({ value, event }: { value: string; event: MouseEvent }): void {
    event.preventDefault();
    this.set('page', this.page, value);
  }

  send(event: Event): void {
    event.preventDefault();
    change('form', new URLSearchParams(new FormData(event.currentTarget as HTMLFormElement) as never).toString());
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
