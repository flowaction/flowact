/** UI kit entry, Angular: the sections of ui-entry-react.tsx. */
import { Banner, BannerActions, Button, Dialog, Field, Form, Input, Link, MaskedInput, Mention, SortableList, TreeSelect, Trigger, type SelectItem } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal, type WritableSignal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { FAR, findPeople, FIXED, loadFar, MENTION_WORDS, order, PEOPLE, PLACES, ROOMS, TEAM, type Room } from './ui-entry-setup.ts';
import { sent } from './ui-inputs-setup.ts';

@Component({
  selector: 'fs-ui-entry',
  imports: [Banner, BannerActions, Button, Dialog, Field, Form, Input, Link, MaskedInput, Mention, SortableList, TreeSelect, Trigger],
  template: `<main class="ui-inputs">
    <section id="banner">
      <h2>Banner</h2>
      <div fsBanner>The office is closed on Friday. <a fsLink href="#hours">Opening hours</a></div>
      <div fsBanner tone="primary" live="polite">Version 2 is out.<div fsBannerActions><button fsButton size="xs" variant="outline">Update</button><button fsButton size="xs" variant="ghost">Later</button></div></div>
      @for (tone of tones; track tone) {<div fsBanner [tone]="tone">A {{ tone }} banner</div>}
    </section>
    <section id="mask">
      <h2>MaskedInput</h2>
      <input fsInput fsMaskedInput="00-0000-0000" aria-label="Phone" [value]="phone()" (valueChange)="set('phone', phone, $event)" />
      <input fsInput fsMaskedInput="aa-000" aria-label="Plate" placeholder="AB-123" size="sm" (valueChange)="note('plate', $event)" />
      <input fsInput fsMaskedInput="(000) 000" aria-label="Fixed mask" defaultValue="555123" readOnly />
    </section>
    <section id="mention">
      <h2>Mention</h2>
      <fs-mention [aria]="{ 'aria-label': 'Note' }" [items]="PEOPLE" [value]="text()" (valueChange)="set('note', text, $event)" (mention)="note('mention', $event.value)" autoResize />
      <fs-mention [aria]="{ 'aria-label': 'Team' }" [items]="TEAM" [value]="text()" (valueChange)="set('note', text, $event)" (mention)="note('mention', $event.value)" />
      <fs-mention [aria]="{ 'aria-label': 'Searched' }" [items]="found()" [loading]="busy()" [search]="search" />
      <fs-mention [aria]="{ 'aria-label': 'Hash' }" [items]="PEOPLE" trigger="#" [messages]="MENTION_WORDS" />
      <fs-mention [aria]="{ 'aria-label': 'Mention off' }" [items]="PEOPLE" disabled defaultValue="@" />
      <button fsButton [fsTrigger]="dialog">Open the dialog</button>
      <fs-dialog #dialog title="Write"><fs-mention [aria]="{ 'aria-label': 'In a dialog' }" [items]="PEOPLE" /></fs-dialog>
    </section>
    <section id="sort">
      <h2>SortableList</h2>
      <fs-sortable-list label="Rooms" [items]="rooms()" (itemsChange)="sorted($event)"><ng-template let-room>{{ room.label }} <small>{{ room.size }} m²</small></ng-template></fs-sortable-list>
      <fs-sortable-list label="Fixed first" [items]="FIXED" (itemsChange)="note('fixed', order($event))" />
      <fs-sortable-list label="Order off" [items]="FIXED" disabled />
    </section>
    <section id="tree">
      <h2>TreeSelect</h2>
      <fs-tree-select [aria]="{ 'aria-label': 'Place' }" [items]="PLACES" [value]="place()" (valueChange)="set('place', place, $event)" clearable />
      <fs-tree-select [aria]="{ 'aria-label': 'Places' }" [items]="PLACES" multiple [value]="places()" (valueChange)="set('places', places, $event)" placeholder="Anywhere" />
      <fs-tree-select [aria]="{ 'aria-label': 'Find a place' }" [items]="PLACES" searchable (valueChange)="note('found', $event)" />
      <fs-tree-select [aria]="{ 'aria-label': 'Find places' }" [items]="PLACES" searchable multiple checkStrategy="trunk" [defaultValue]="['moon']" (valueChange)="note('founds', $event)" />
      <fs-tree-select [aria]="{ 'aria-label': 'Find far' }" [items]="far()" [loadChildren]="loadFar" searchable multiple (valueChange)="note('far', $event)" />
      <fs-tree-select [aria]="{ 'aria-label': 'Leaf only' }" [items]="PLACES" leavesOnly (valueChange)="note('leaf', $event)" size="sm" />
      <fs-tree-select [aria]="{ 'aria-label': 'Unknown' }" [items]="PLACES" [defaultValue]="['mars']" [labelFor]="mars" readOnly />
      <fs-tree-select [aria]="{ 'aria-label': 'Tree off' }" [items]="PLACES" [defaultValue]="['moon']" disabled />
    </section>
    <section id="form">
      <form fsForm [onSubmit]="sent" aria-label="Everything">
        <fs-field label="Date" name="date" required><input fsInput fsMaskedInput="0000-00-00" /></fs-field>
        <fs-field label="Message" name="message"><fs-mention [items]="PEOPLE" defaultValue="hello" /></fs-field>
        <fs-field label="Where" name="where" required><fs-tree-select [items]="PLACES" multiple /></fs-field>
        <fs-field label="Home" name="home"><fs-tree-select [items]="PLACES" [defaultValue]="['moon']" /></fs-field>
        <fs-field label="Off in a field" name="off" disabled><fs-tree-select [items]="PLACES" [defaultValue]="['moon']" /></fs-field>
        <fs-field label="Last" name="last"><input fsInput /></fs-field>
        <button fsButton type="submit" variant="primary">Send</button>
        <button fsButton type="reset">Reset</button>
      </form>
    </section>
  </main>`,
})
class PageComponent {
  readonly PEOPLE = PEOPLE;
  readonly TEAM = TEAM;
  readonly PLACES = PLACES;
  readonly FIXED = FIXED;
  readonly MENTION_WORDS = MENTION_WORDS;
  readonly order = order;
  readonly sent = sent;
  readonly tones = ['success', 'warning', 'danger', 'info'] as const;
  readonly phone = signal('0212345678');
  readonly text = signal('');
  readonly found = signal<readonly SelectItem[]>([]);
  readonly busy = signal(false);
  readonly rooms = signal(ROOMS);
  readonly place = signal<readonly string[]>(['lyon']);
  readonly far = signal(FAR);
  readonly loadFar = loadFar((next) => this.far.set(next));
  readonly places = signal<readonly string[]>([]);
  readonly mars = (value: string): string | undefined => (value === 'mars' ? 'Mars' : undefined);
  readonly search = (query: string): void => {
    change('search', query);
    this.busy.set(true);
    findPeople(query, (next) => (this.found.set(next), this.busy.set(false)));
  };

  note(name: string, next: string | readonly string[]): void {
    change(name, typeof next === 'string' ? next : next.join('+'));
  }
  set<T extends string | readonly string[]>(name: string, target: WritableSignal<T>, next: T): void {
    this.note(name, next);
    target.set(next);
  }
  sorted(next: Room[]): void {
    change('rooms', order(next));
    this.rooms.set(next);
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
