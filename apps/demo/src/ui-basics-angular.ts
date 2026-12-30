/** Basic UI kit, Angular: the sections of ui-basics-setup.ts drawn with @flowact/ui-angular. */
import { Button, Dialog, Select } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, freshItems, ITEMS, LONG_ITEMS, mountPage, OTHER_ITEMS, OTHER_MESSAGES, PRESET_NAMES, setPreset } from './ui-basics-setup.ts';

@Component({
  selector: 'fs-ui-basics',
  imports: [Button, Dialog, Select],
  template: `<main class="ui-basics">
    <section id="controls">
      @for (name of presets; track name) {
        <button fsButton variant="ghost" (press)="preset(name)">{{ name }}</button>
      }
      <button fsButton variant="primary" (press)="outer.set(true)">Open dialog</button>
      <button fsButton [loading]="busy()" (press)="busy.set(true)">Save all</button>
      <fs-select [items]="items" [value]="page()" placeholder="Choose status" [aria]="{ 'aria-label': 'Page status' }" (valueChange)="set(page, 'page', $event)" />
    </section>

    <section id="live">
      <button fsButton (press)="liveItems.set(other)">Change options</button>
      <button fsButton (press)="liveOff.set(true)">Disable</button>
      <button fsButton (press)="liveThere.set(false)">Unmount</button>
      @if (liveThere()) {
        <fs-select [items]="liveItems()" [value]="live()" [disabled]="liveOff()" [aria]="{ 'aria-label': 'Live status' }" (valueChange)="set(live, 'live', $event)" />
      }
    </section>

    <section id="fresh">
      <fs-select [items]="fresh()" [value]="freshValue()" [aria]="{ 'aria-label': 'Fresh status' }" (valueChange)="set(freshValue, 'fresh', $event)" />
    </section>

    <section id="frozen">
      <fs-select [items]="items" value="todo" [messages]="messages" [aria]="{ 'aria-label': 'Frozen status' }" (valueChange)="note('frozen', $event)" />
    </section>

    <section id="narrow">
      <fs-select [items]="long" [value]="narrow()" [messages]="messages" [aria]="{ 'aria-label': 'Narrow status' }" (valueChange)="set(narrow, 'narrow', $event)" />
    </section>

    <section id="clipped">
      <fs-select [items]="items" [value]="clipped()" [aria]="{ 'aria-label': 'Clipped status' }" (valueChange)="set(clipped, 'clipped', $event)" />
    </section>

    <section id="gone">
      @if (opener()) {
        <button fsButton (press)="vanish()">Open and vanish</button>
      }
    </section>

    <fs-dialog [open]="outer()" title="New task" (openChange)="outer.set($event)">
      <div class="ui-stack">
        <fs-select [items]="items" [value]="dialogValue()" placeholder="Choose status" [aria]="{ 'aria-label': 'Dialog status' }" (valueChange)="set(dialogValue, 'dialog', $event)" />
        <button fsButton (press)="inner.set(true)">Open inner</button>
        <button fsButton variant="primary" (press)="outer.set(false)">Done</button>
      </div>
    </fs-dialog>

    <fs-dialog [open]="inner()" title="Inner task" (openChange)="inner.set($event)">
      <div class="ui-stack">
        <fs-select [items]="items" [value]="innerValue()" placeholder="Choose status" [aria]="{ 'aria-label': 'Inner status' }" (valueChange)="set(innerValue, 'inner', $event)" />
        <button fsButton (press)="inner.set(false)">Close inner</button>
      </div>
    </fs-dialog>
  </main>`,
})
export class PageComponent {
  readonly presets = PRESET_NAMES;
  readonly items = ITEMS;
  readonly other = OTHER_ITEMS;
  readonly long = LONG_ITEMS;
  readonly messages = OTHER_MESSAGES;
  readonly preset = setPreset;

  readonly page = signal<string | null>(null);
  readonly live = signal<string | null>(null);
  readonly liveItems = signal(ITEMS);
  readonly liveOff = signal(false);
  readonly liveThere = signal(true);
  readonly fresh = signal(freshItems());
  readonly freshValue = signal<string | null>(null);
  readonly narrow = signal<string | null>(null);
  readonly clipped = signal<string | null>(null);
  readonly dialogValue = signal<string | null>(null);
  readonly innerValue = signal<string | null>(null);
  readonly outer = signal(false);
  readonly inner = signal(false);
  readonly opener = signal(true);
  readonly busy = signal(false);

  note(label: string, value: string | null): void {
    change(label, value);
    // Equal content, new identity, on every change the page sees.
    this.fresh.set(freshItems());
  }

  set(target: { set: (value: string | null) => void }, label: string, value: string | null): void {
    this.note(label, value);
    target.set(value);
  }

  vanish(): void {
    this.opener.set(false);
    this.outer.set(true);
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
