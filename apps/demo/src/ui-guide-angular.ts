/** UI kit guide, Angular: the sections of ui-guide-react.tsx. */
import { Button, Checkbox, Collapsible, Field, FloatingPanel, Form, FsMount, Input, NumberInput, Select, TableOfContents, Tour, Trigger, useClipboard, useElementSize, useForm, useOpen, useShortcut, type FormValues } from '@flowact/ui-angular';
import { Component, signal, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { CHAPTERS, LINES, ORDER, PLACE, placed, saved, SIZES, STEPS } from './ui-guide-setup.ts';

@Component({
  selector: 'fs-ui-guide',
  imports: [Button, Checkbox, Collapsible, Field, FloatingPanel, Form, FsMount, Input, NumberInput, Select, TableOfContents, Tour, Trigger],
  template: `<main class="ui-inputs">
    <section id="form">
      <h2>Form state</h2>
      <form fsForm [form]="form" [schema]="ORDER" [onSubmit]="save" aria-label="Order">
        <fs-field label="Customer" name="customer"><input fsInput defaultValue="Ana" /></fs-field>
        <fs-checkbox name="rush" label="Rush" />
        @for (row of form.rows().lines; track row.key; let at = $index) {
          <fieldset [attr.aria-label]="'Line ' + (at + 1)">
            <fs-field label="Title" [name]="'lines.' + at + '.title'"><input fsInput [defaultValue]="row.value.title" /></fs-field>
            <fs-field label="Size" [name]="'lines.' + at + '.size'"><fs-select [items]="SIZES" [defaultValue]="row.value.size" /></fs-field>
            <fs-field label="Count" [name]="'lines.' + at + '.count'"><fs-number-input [defaultValue]="row.value.count" /></fs-field>
            <button fsButton (press)="form.move('lines', at, at - 1)" [disabled]="at === 0">Up</button>
            <button fsButton (press)="form.remove('lines', at)">Remove</button>
          </fieldset>
        }
        <button fsButton (press)="form.add('lines', { title: '', size: 's', count: null })">Add a line</button>
        <output data-of="dirty">{{ form.dirty() ? 'Not saved' : 'Saved' }}</output>
        <output data-of="changed">{{ form.changed().join(' ') }}</output>
        <output data-of="visited">{{ form.visited().join(' ') }}</output>
        <button fsButton type="submit" variant="primary">Save</button>
        <button fsButton type="reset">Reset</button>
      </form>
    </section>
    <section id="tour">
      <h2>Tour</h2>
      <button fsButton id="new-order" (press)="touring.set(true)">Show me around</button>
      <fs-tour [steps]="STEPS" [open]="touring()" (openChange)="touring.set($event)" (stepChange)="change('step', '' + $event)" (finish)="change('tour', 'finished')" />
    </section>
    <section id="panel">
      <h2>Floating panel</h2>
      <button fsButton [fsTrigger]="notes">Notes</button>
      <fs-floating-panel #notes title="Notes" [defaultPlace]="PLACE" (placeChangeEnd)="placed($event)"><input fsInput aria-label="Note" /></fs-floating-panel>
    </section>
    <section id="helpers">
      <h2>Helpers</h2>
      <fs-collapsible label="More" [(open)]="more.open">Everything else</fs-collapsible>
      <input fsInput aria-label="Remark" />
      <button fsButton (press)="clipboard.copy('A-1042')">Copy the number</button>
      <output data-of="copied">{{ clipboard.state() }}</output>
      <button fsButton (press)="wide.toggle()">Wider</button>
      <div [fsMount]="box.ref" [style.width.px]="wide.open() ? 320 : 200" [style.height.px]="20"></div>
      <output data-of="size">{{ box.size() ? box.size()!.width + ' by ' + box.size()!.height : 'no size' }}</output>
    </section>
    <section id="contents">
      <h2>Table of contents</h2>
      <fs-table-of-contents target="#article" (navigate)="change('went', $event.id)" />
      <div id="article">
        @for (one of CHAPTERS; track one.title) {
          <div [style.min-height.px]="700">
            <h2 [attr.id]="one.id">{{ one.title }}</h2>
            @for (part of one.parts ?? []; track part) {<h3>{{ part }}</h3>}
          </div>
        }
      </div>
      <p id="far">The end</p>
    </section>
  </main>`,
})
class PageComponent {
  readonly ORDER = ORDER;
  readonly SIZES = SIZES;
  readonly CHAPTERS = CHAPTERS;
  readonly PLACE = PLACE;
  readonly STEPS = STEPS;
  readonly change = change;
  readonly placed = placed;
  readonly touring = signal(false);
  readonly form = useForm({ rows: { lines: LINES } });
  readonly more = useOpen();
  readonly clipboard = useClipboard({ messages: { copied: 'Order number copied' } });
  readonly box = useElementSize();
  readonly wide = useOpen();
  readonly save = (values: FormValues): void => {
    saved(values);
    this.form.keep();
  };

  constructor() {
    useShortcut('n', this.more.toggle);
    useShortcut(() => this.more.open() && 'mod+j', this.more.hide);
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
