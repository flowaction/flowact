/** Select and Combobox, Angular: the rows of ui-select-setup.ts, then a form, a server search and a list that grows. */
import { Button, Combobox, Dialog, type SelectItem, type ListStatus, Select, Trigger } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { mountPage } from './ui-basics-setup.ts';
import { type Case, citySearch, COMBOBOXES, COUNTRIES, LONG, note, PEOPLE, PLAIN, saveTag, SELECTS, submitted } from './ui-select-setup.ts';

@Component({
  selector: 'fs-ui-select',
  imports: [Button, Combobox, Dialog, Select, Trigger],
  template: `<main class="ui-basics">
    <section id="selects">
      @for (one of selects; track one.name) {
        @let p = one.props;
        <div class="ui-cell"><small>{{ one.name }}</small>
          <fs-select [aria-label]="one.name" [items]="p['items']" [multiple]="p['multiple']" [value]="$any(held()[one.name])" [defaultValue]="p['defaultValue']" [placeholder]="p['placeholder']" [size]="p['size']"
            [disabled]="p['disabled']" [readOnly]="p['readOnly']" [invalid]="p['invalid']" [clearable]="p['clearable']" [labelFor]="p['labelFor']" [maxLabels]="p['maxLabels']" [alignItemWithTrigger]="p['alignItemWithTrigger']"
            [messages]="p['messages']" (valueChange)="set(one, $event)" />
        </div>
      }
    </section>
    <section id="comboboxes">
      @for (one of comboboxes; track one.name) {
        @let p = one.props;
        <div class="ui-cell"><small>{{ one.name }}</small>
          <fs-combobox [aria-label]="one.name" [items]="p['items']" [multiple]="p['multiple']" [value]="$any(held()[one.name])" [defaultValue]="p['defaultValue']" [placeholder]="p['placeholder']" [size]="p['size']"
            [disabled]="p['disabled']" [readOnly]="p['readOnly']" [invalid]="p['invalid']" [clearable]="p['clearable']" [labelFor]="p['labelFor']" [maxSelected]="p['maxSelected']" [keepQuery]="p['keepQuery']"
            [freeText]="p['freeText']" [filter]="p['filter']" [messages]="p['messages']" (valueChange)="set(one, $event)" />
        </div>
      }
    </section>
    <section id="server">
      <fs-combobox aria-label="City" [items]="found().items" [status]="found().status" [filter]="false" [value]="city()" clearable (search)="look($event)" (valueChange)="note('City', $event); city.set($event)" />
      <fs-combobox aria-label="Tags" [multiple]="true" [items]="tags()" [value]="chosen()" (valueChange)="note('Tags', $event); chosen.set($event)" [onCreate]="create" />
      <button fsButton [fsTrigger]="assign">Open dialog</button>
      <fs-dialog #assign title="Assign"><fs-combobox aria-label="Dialog search" [items]="long" (valueChange)="note('Dialog search', $event)" /></fs-dialog>
    </section>
    <form id="form" class="ui-basics" (submit)="submitted($event)">
      <label for="form-status">Form status</label>
      <fs-select id="form-status" class="form-status" [aria]="{ 'data-kind': 'status' }" name="status" [items]="plain" required clearable autoComplete="off" />
      <label for="form-country">Form country</label>
      <fs-combobox id="form-country" name="country" [items]="countries" defaultValue="kr" required clearable />
      <fs-select aria-label="Form labels" name="labels" [multiple]="true" [items]="plain" [defaultValue]="['todo', 'done']" />
      <fs-combobox aria-label="Form people" name="people" [multiple]="true" [items]="people" [defaultValue]="['ines']" />
      <button fsButton type="submit">Send</button>
      <button fsButton type="reset">Reset</button>
    </form>
    <fs-select aria-label="Outside" name="outside" form="form" [items]="plain" defaultValue="done" />
  </main>`,
})
export class PageComponent {
  // Angular has no spread, so every row binds every option. A row that leaves one out gives undefined.
  readonly selects = SELECTS as readonly Case<Record<string, any>>[];
  readonly comboboxes = COMBOBOXES as readonly Case<Record<string, any>>[];
  readonly plain = PLAIN;
  readonly long = LONG;
  readonly countries = COUNTRIES;
  readonly people = PEOPLE;
  readonly note = note;
  readonly submitted = submitted;
  readonly held = signal<Record<string, unknown>>(Object.fromEntries([...SELECTS, ...COMBOBOXES].map((one) => [one.name, one.held])));

  readonly found = signal<{ items: readonly SelectItem[]; status: ListStatus }>({ items: [], status: 'idle' });
  readonly city = signal<string | null>(null);
  readonly tags = signal(PLAIN);
  readonly chosen = signal<string[]>([]);
  private readonly search = citySearch((items, status) => this.found.set({ items, status }));

  set(one: Case<object>, value: unknown): void {
    note(one.name, value);
    if (one.held !== undefined && !one.frozen) this.held.update((all) => ({ ...all, [one.name]: value }));
  }

  look(text: string): void {
    note('search', text);
    this.search(text);
  }

  readonly create = async (text: string): Promise<void> => {
    const item = await saveTag(text);
    this.tags.update((all) => [...all, item]);
    this.chosen.update((all) => [...all, item.value]);
  };
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
