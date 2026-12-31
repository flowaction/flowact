/** Every control of the UI kit in Angular's reactive, template-driven and signal forms, for test/ui-forms.test.mjs. */
import { Button, Calendar, Checkbox, CheckboxGroup, ColorPicker, Combobox, DatePicker, DateTimePicker, Field, FileUpload, Input, InputClear, InputGroup, MaskedInput, Mention, MonthPicker, NativeSelect, NumberInput, OtpInput, PasswordInput, RadioGroup, Rating, SearchInput, Select, Slider, Switch, TagsInput, Textarea, TimePicker, ToggleGroup, TreeSelect } from '@flowact/ui-angular';
import { Component, computed, inject, provideZonelessChangeDetection, signal, type WritableSignal } from '@angular/core';
import { FormBuilder, FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, FormField, required } from '@angular/forms/signals';
import { createApplication } from '@angular/platform-browser';

const ITEMS = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
const SET = {
  text: 'two', area: 'area', find: 'word', secret: 'pass', count: 7, code: '1234', tags: ['x', 'y'], native: 'b', one: 'b', many: ['b'], near: 'b', several: ['b'], box: true, boxes: ['b'], radio: 'b', on: true,
  level: 40, span: [20, 60], stars: 3, color: '#00ff00', files: [new File(['b'], 'b.txt')], view: ['b'], day: '2026-03-04', days: { start: '2026-03-04', end: '2026-03-06' }, page: '2026-03-04', time: '10:30', moment: '2026-03-04T10:30', month: '2026-03', shape: '12-3', say: 'hello', place: ['b'], places: ['b'],
};
type Values = typeof SET;
type Name = keyof Values;
const NAMES = Object.keys(SET) as Name[];

@Component({
  selector: 'fs-ui-forms',
  imports: [MaskedInput, Mention, TreeSelect, ReactiveFormsModule, FormsModule, FormField, Button, Calendar, Checkbox, CheckboxGroup, ColorPicker, Combobox, DatePicker, DateTimePicker, Field, FileUpload, Input, InputClear, InputGroup, MonthPicker, NativeSelect, NumberInput, OtpInput, PasswordInput, RadioGroup, Rating, SearchInput, Select, Slider, Switch, TagsInput, Textarea, TimePicker, ToggleGroup],
  template: `<main class="ui-fields">
    <div class="ui-row">
      <button fsButton (press)="group.setValue($any(set))">Set all</button>
      <button fsButton (press)="group.reset()">Empty all</button>
      <button fsButton (press)="group.reset($any(set))">Reset to values</button>
      <button fsButton (press)="group.enabled ? group.disable() : group.enable()">Disable</button>
      <button fsButton (press)="group.markAllAsTouched()">Touch all</button>
      <button fsButton type="reset" form="all">Native reset</button>
    </div>
    <form [formGroup]="group" id="all" style="display:grid;gap:16px;max-width:480px">
      <div data-of="text" fsInputGroup><input fsInput aria-label="Text" formControlName="text" (valueChange)="told('text')" /><button fsInputClear></button></div>
      <textarea data-of="area" fsTextarea aria-label="Area" formControlName="area" (valueChange)="told('area')"></textarea>
      <fs-search-input data-of="find" [aria]="{ 'aria-label': 'Find' }" formControlName="find" (valueChange)="told('find')" />
      <fs-password-input data-of="secret" [aria]="{ 'aria-label': 'Secret' }" formControlName="secret" (valueChange)="told('secret')" />
      <fs-number-input data-of="count" [aria]="{ 'aria-label': 'Count' }" formControlName="count" (valueChange)="told('count')" />
      <fs-otp-input data-of="code" [length]="4" [aria]="{ 'aria-label': 'Code' }" formControlName="code" (valueChange)="told('code')" />
      <fs-tags-input data-of="tags" [aria]="{ 'aria-label': 'Tags' }" formControlName="tags" (valueChange)="told('tags')" />
      <fs-native-select data-of="native" [items]="items" placeholder="None" [aria]="{ 'aria-label': 'Native' }" formControlName="native" (valueChange)="told('native')" />
      <fs-select data-of="one" [items]="items" placeholder="None" aria-label="One" formControlName="one" (valueChange)="told('one')" />
      <fs-select data-of="many" [items]="items" placeholder="None" [multiple]="true" aria-label="Many" formControlName="many" (valueChange)="told('many')" />
      <fs-combobox data-of="near" [items]="items" aria-label="Near" formControlName="near" (valueChange)="told('near')" />
      <fs-combobox data-of="several" [items]="items" [multiple]="true" aria-label="Several" formControlName="several" (valueChange)="told('several')" />
      <fs-checkbox data-of="box" label="Box" formControlName="box" (checkedChange)="told('box')" />
      <fs-checkbox-group data-of="boxes" [items]="items" label="Boxes" formControlName="boxes" (valueChange)="told('boxes')" />
      <fs-radio-group data-of="radio" [items]="items" label="Radio" formControlName="radio" (valueChange)="told('radio')" />
      <fs-switch data-of="on" label="On" formControlName="on" (checkedChange)="told('on')" />
      <fs-slider data-of="level" [aria]="{ 'aria-label': 'Level' }" formControlName="level" (valueChange)="told('level')" />
      <fs-slider data-of="span" [defaultValue]="[0, 100]" [thumbLabels]="['From', 'To']" formControlName="span" (valueChange)="told('span')" />
      <fs-rating data-of="stars" [aria]="{ 'aria-label': 'Stars' }" formControlName="stars" (valueChange)="told('stars')" />
      <fs-color-picker data-of="color" clearable [swatches]="['#ff0000']" formControlName="color" (valueChange)="told('color')" />
      <fs-file-upload data-of="files" formControlName="files" (valueChange)="told('files')" />
      <fs-toggle-group data-of="view" [items]="items" label="View" formControlName="view" (valueChange)="told('view')" />
      <fs-date-picker data-of="day" locale="en-US" [aria]="{ 'aria-label': 'Day' }" formControlName="day" (valueChange)="told('day')" />
      <fs-date-picker data-of="days" range locale="en-US" [aria]="{ 'aria-label': 'Days' }" formControlName="days" (valueChange)="told('days')" />
      <fs-calendar data-of="page" locale="en-US" [aria]="{ 'aria-label': 'Page' }" formControlName="page" (valueChange)="told('page')" />
      <fs-time-picker data-of="time" locale="en-US" [aria]="{ 'aria-label': 'Time' }" formControlName="time" (valueChange)="told('time')" />
      <fs-date-time-picker data-of="moment" locale="en-US" [aria]="{ 'aria-label': 'Moment' }" formControlName="moment" (valueChange)="told('moment')" />
      <fs-month-picker data-of="month" locale="en-US" [aria]="{ 'aria-label': 'Month' }" formControlName="month" (valueChange)="told('month')" />
      <input data-of="shape" fsInput fsMaskedInput="00-0" aria-label="Shape" formControlName="shape" (valueChange)="told('shape')" />
      <fs-mention data-of="say" [items]="items" [aria]="{ 'aria-label': 'Say' }" formControlName="say" (valueChange)="told('say')" />
      <fs-tree-select data-of="place" [items]="items" [aria]="{ 'aria-label': 'Place' }" formControlName="place" (valueChange)="told('place')" />
      <fs-tree-select data-of="places" multiple [items]="items" [aria]="{ 'aria-label': 'Places' }" formControlName="places" (valueChange)="told('places')" />
    </form>
    <section id="model" class="ui-row">
      <input fsInput aria-label="Model text" [(ngModel)]="text" />
      <fs-select [items]="items" aria-label="Model one" [(ngModel)]="one" />
      <button fsButton (press)="one.set('a'); text.set('set')">Set model</button>
      <output id="model-held">{{ text() }} {{ one() }}</output>
    </section>
    <section id="alone" class="ui-row">
      <fs-field label="Alone" [error]="alone.touched && alone.hasError('required') ? 'Pick one' : undefined"><fs-select [items]="items" clearable [formControl]="alone" /></fs-field>
      <fs-number-input [aria]="{ 'aria-label': 'Late' }" [formControl]="late" />
      <output id="late-held">{{ late.value }}</output>
    </section>
    <section id="signals" class="ui-row">
      <input fsInput aria-label="Signal text" [formField]="fields.text" />
      <fs-select [items]="items" aria-label="Signal one" [formField]="fields.one" />
      <fs-checkbox label="Signal box" [formField]="fields.box" />
      <fs-number-input [aria]="{ 'aria-label': 'Signal count' }" [formField]="fields.count" />
      <fs-tags-input [aria]="{ 'aria-label': 'Signal tags' }" [formField]="fields.tags" />
      <fs-date-picker locale="en-US" [aria]="{ 'aria-label': 'Signal day' }" [formField]="fields.day" />
      <button fsButton (press)="model.set({ text: 'set', one: 'b', box: true, count: 5, tags: ['z'], day: '2026-03-04' })">Set signals</button>
      <output id="signals-held">{{ signals() }}</output>
    </section>
    <output id="held" hidden>{{ held() }}</output>
  </main>`,
})
export class PageComponent {
  readonly items = ITEMS;
  readonly set = SET;
  readonly group = inject(FormBuilder).group(Object.fromEntries(NAMES.map((name) => [name, new FormControl<unknown>(null, Validators.required)])));
  readonly text = signal('one');
  readonly one = signal<string | null>(null);
  readonly alone = new FormControl<string | null>(null, Validators.required);
  readonly late = new FormControl<number | null>(1, { updateOn: 'blur' });
  readonly model = signal<{ text: string; one: string | null; box: boolean; count: number | null; tags: readonly string[]; day: string | null }>({ text: '', one: null, box: false, count: null, tags: [], day: null });
  readonly fields = form(this.model, (path) => required(path.text));
  readonly signals = computed(() => JSON.stringify({ ...this.model(), touched: this.fields.text().touched() }));
  private readonly news = signal<Partial<Record<Name, number>>>({});
  private readonly heard = signal<Partial<Record<Name, number>>>({});
  private readonly turns = signal(0);

  constructor() {
    for (const name of NAMES) this.group.get(name)!.valueChanges.subscribe(() => this.count(this.heard, name));
    this.group.events.subscribe(() => this.turns.update((n) => n + 1));
  }

  /** What the form holds, which controls it calls touched and dirty, and how often each control and the form reported. */
  readonly held = computed(() => {
    this.turns();
    const of = <T>(read: (name: Name) => T) => Object.fromEntries(NAMES.map((name) => [name, read(name)]));
    return JSON.stringify({
      value: of((name) => (name === 'files' ? (this.group.get(name)!.value as File[] | null)?.map((file) => file.name) ?? null : this.group.get(name)!.value)),
      touched: of((name) => this.group.get(name)!.touched),
      dirty: of((name) => this.group.get(name)!.dirty),
      told: this.news(),
      heard: this.heard(),
    });
  });

  told(name: Name): void {
    this.count(this.news, name);
  }

  private count(of: WritableSignal<Partial<Record<Name, number>>>, name: Name): void {
    of.update((counts) => ({ ...counts, [name]: (counts[name] ?? 0) + 1 }));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
