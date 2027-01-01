/** UI kit inputs, Angular: the sections of ui-inputs-react.tsx. */
import { Button, ColorPicker, Field, FileUpload, Form, NumberInput, OtpInput, Rating, Slider, TagsInput, type RejectedFile } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal, type WritableSignal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { COLOR_WORDS, EARLY_LATE, EURO, FILES, FILE_WORDS, HEART, HEX, KEPT, PERCENT, QUARTERS, RANGE_WORDS, SCORE_WORDS, SIZES, STEP_WORDS, SWATCHES, TAG_WORDS, degrees, names, noDraft, refuse, sent, fileStatus, tidy } from './ui-inputs-setup.ts';

@Component({
  selector: 'fs-ui-inputs',
  imports: [Button, ColorPicker, Field, FileUpload, Form, NumberInput, OtpInput, Rating, Slider, TagsInput],
  template: `<main class="ui-inputs">
    <section id="number">
      <h2>NumberInput</h2>
      <fs-number-input [aria]="{ 'aria-label': 'Guests' }" [value]="guests()" (valueChange)="set('guests', guests, $event)" (changeEnd)="note('guests-end', $event)" [min]="0" [max]="12" />
      <fs-number-input [aria]="{ 'aria-label': 'Price' }" [format]="EURO" locale="de-DE" [step]="0.5" [defaultValue]="1234.5" />
      <fs-number-input [aria]="{ 'aria-label': 'Discount' }" [format]="PERCENT" [step]="0.05" [min]="0" [max]="1" [defaultValue]="0.25" wheel />
      <fs-number-input [aria]="{ 'aria-label': 'Weight' }" prefix="about" suffix="kg" [largeStep]="5" placeholder="0" size="sm" />
      <fs-number-input [aria]="{ 'aria-label': 'Copies' }" stepper="sides" size="lg" [defaultValue]="1" [messages]="STEP_WORDS" />
      <fs-number-input [aria]="{ 'aria-label': 'Year' }" stepper="none" [format]="{ useGrouping: false }" [defaultValue]="2026" />
      <fs-number-input [aria]="{ 'aria-label': 'Cost' }" [format]="EURO" [max]="50" [defaultValue]="20" (valueChange)="note('cost', $event)" (changeEnd)="note('cost-end', $event)" />
      <fs-number-input [aria]="{ 'aria-label': 'Wrong number' }" invalid [defaultValue]="3" />
      <fs-number-input [aria]="{ 'aria-label': 'Fixed number' }" readOnly [defaultValue]="7" />
      <fs-number-input [aria]="{ 'aria-label': 'Number off' }" disabled [defaultValue]="7" />
    </section>
    <section id="slider">
      <h2>Slider</h2>
      <fs-slider [aria]="{ 'aria-label': 'Volume' }" [value]="volume()" (valueChange)="set('volume', volume, $event)" (changeEnd)="note('volume-end', $event)" valueLabel="text" />
      <fs-slider [aria]="{ 'aria-label': 'Budget' }" [value]="budget()" (valueChange)="set('budget', budget, $event)" (changeEnd)="note('budget-end', $event)" valueLabel="text" [format]="EURO" locale="en-US" [step]="5" [minStepsBetween]="2" />
      <fs-slider [aria]="{ 'aria-label': 'Warmth' }" [min]="10" [max]="30" [step]="0.5" [largeStep]="5" [defaultValue]="21" [format]="degrees" valueLabel="always" />
      <fs-slider [aria]="{ 'aria-label': 'Tank' }" [marks]="SIZES" [step]="10" [defaultValue]="50" valueLabel="thumb" />
      <fs-slider [aria]="{ 'aria-label': 'Hours' }" [max]="24" [defaultValue]="[8, 18]" [thumbLabels]="EARLY_LATE" size="sm" />
      <fs-slider [aria]="{ 'aria-label': 'Dates' }" [defaultValue]="[10, 40, 90]" [messages]="RANGE_WORDS" [marks]="QUARTERS" />
      <fs-slider [aria]="{ 'aria-label': 'Depth' }" orientation="vertical" [marks]="SIZES" [defaultValue]="30" />
      <fs-slider [aria]="{ 'aria-label': 'Fixed slider' }" readOnly [defaultValue]="30" />
      <fs-slider [aria]="{ 'aria-label': 'Slider off' }" disabled [defaultValue]="30" />
    </section>
    <section id="otp">
      <h2>OtpInput</h2>
      <fs-otp-input [aria]="{ 'aria-label': 'Code' }" [value]="code()" (valueChange)="set('code', code, $event)" (complete)="note('code-full', $event)" />
      <fs-otp-input [aria]="{ 'aria-label': 'Grouped code' }" [groups]="[3, 3]" placeholder="0" defaultValue="123" />
      <fs-otp-input [aria]="{ 'aria-label': 'Ticket' }" [groups]="[2, 4]" separator="/" pattern="alphanumeric" size="lg" />
      <fs-otp-input [aria]="{ 'aria-label': 'Pin' }" [length]="4" masked defaultValue="12" size="sm" autoComplete="off" />
      <fs-otp-input [aria]="{ 'aria-label': 'Letters' }" [length]="4" pattern="letters" />
      <fs-otp-input [aria]="{ 'aria-label': 'Hex' }" [length]="4" [pattern]="HEX" invalid defaultValue="ff" />
      <fs-otp-input [aria]="{ 'aria-label': 'Fixed code' }" [length]="4" readOnly defaultValue="1234" />
      <fs-otp-input [aria]="{ 'aria-label': 'Code off' }" [length]="4" disabled />
    </section>
    <section id="rating">
      <h2>Rating</h2>
      <fs-rating [aria]="{ 'aria-label': 'Score' }" [value]="score()" (valueChange)="set('score', score, $event)" clearable />
      <fs-rating [aria]="{ 'aria-label': 'Half steps' }" [step]="0.5" [defaultValue]="3.5" size="lg" />
      <fs-rating [aria]="{ 'aria-label': 'Average' }" readOnly [step]="0.1" [defaultValue]="4.2" size="sm" />
      <fs-rating [aria]="{ 'aria-label': 'Hearts' }" [icon]="HEART" [max]="3" [defaultValue]="2" [messages]="SCORE_WORDS" />
      <fs-rating [aria]="{ 'aria-label': 'Rating off' }" disabled [defaultValue]="2" />
    </section>
    <section id="tags">
      <h2>TagsInput</h2>
      <fs-tags-input [aria]="{ 'aria-label': 'Skills' }" [value]="skills()" (valueChange)="set('skills', skills, $event)" clearable placeholder="Add a skill" />
      <fs-tags-input [aria]="{ 'aria-label': 'Three at most' }" [max]="3" [separators]="[';', ' ']" placeholder="Up to three" />
      <fs-tags-input [aria]="{ 'aria-label': 'Letters only' }" [validate]="tidy" duplicates [addOnBlur]="false" size="sm" />
      <fs-tags-input [aria]="{ 'aria-label': 'French tags' }" [defaultValue]="['un', 'deux']" [messages]="TAG_WORDS" clearable size="lg" />
      <fs-tags-input [aria]="{ 'aria-label': 'Wrong tags' }" invalid />
      <fs-tags-input [aria]="{ 'aria-label': 'Fixed tags' }" readOnly [defaultValue]="['kept']" />
      <fs-tags-input [aria]="{ 'aria-label': 'Tags off' }" disabled [defaultValue]="['kept']" />
    </section>
    <section id="files">
      <h2>FileUpload</h2>
      <fs-file-upload [aria]="{ 'aria-label': 'Attachments' }" [value]="files()" (valueChange)="set('files', files, $event)" (reject)="refused($event)" multiple [maxFiles]="6" accept="image/*,.pdf,.txt,.csv" [maxSize]="100000" [minSize]="1" [validate]="noDraft" [fileStatus]="fileStatus" description="Pictures and texts, up to 100 kB" />
      <fs-file-upload [aria]="{ 'aria-label': 'Picture' }" variant="button" [accept]="['image/*']" capture="user" description="One picture" />
      <fs-file-upload [aria]="{ 'aria-label': 'Folder' }" variant="button" directory [list]="false" />
      <fs-file-upload [aria]="{ 'aria-label': 'French file' }" [messages]="FILE_WORDS" [preview]="false" />
      <fs-file-upload [aria]="{ 'aria-label': 'Files off' }" variant="button" disabled />
    </section>
    <section id="color">
      <h2>ColorPicker</h2>
      <fs-color-picker [aria]="{ 'aria-label': 'Accent' }" [value]="accent()" (valueChange)="set('accent', accent, $event)" (changeEnd)="note('accent-end', $event)" [swatches]="SWATCHES" clearable />
      <fs-color-picker [aria]="{ 'aria-label': 'Shadow' }" alpha format="rgb" defaultValue="rgb(0 0 0 / 0.4)" size="sm" />
      <fs-color-picker [aria]="{ 'aria-label': 'No color yet' }" placeholder="Pick one" size="lg" format="hsl" [eyeDropper]="false" />
      <fs-color-picker [aria]="{ 'aria-label': 'French color' }" [messages]="COLOR_WORDS" invalid />
      <fs-color-picker [aria]="{ 'aria-label': 'Fixed color' }" readOnly defaultValue="#30a46c" />
      <fs-color-picker [aria]="{ 'aria-label': 'Color off' }" disabled defaultValue="#30a46c" />
      <fs-color-picker [aria]="{ 'aria-label': 'Open color' }" inline alpha format="oklch" defaultValue="#8e4ec6" [swatches]="SWATCHES" />
    </section>
    <section id="kept">
      <h2>An app that refuses every change</h2>
      <fs-number-input [aria]="{ 'aria-label': 'Kept number' }" [value]="KEPT.number" (valueChange)="refuse($event)" />
      <fs-slider [aria]="{ 'aria-label': 'Kept slider' }" [value]="KEPT.slider" (valueChange)="refuse($event)" />
      <fs-otp-input [aria]="{ 'aria-label': 'Kept code' }" [value]="KEPT.code" (valueChange)="refuse($event)" />
      <fs-rating [aria]="{ 'aria-label': 'Kept score' }" [value]="KEPT.score" (valueChange)="refuse($event)" />
      <fs-tags-input [aria]="{ 'aria-label': 'Kept tags' }" [value]="KEPT.tags" (valueChange)="refuse($event)" />
      <fs-color-picker [aria]="{ 'aria-label': 'Kept color' }" [value]="KEPT.color" (valueChange)="refuse($event)" [swatches]="SWATCHES" />
    </section>
    <section id="form">
      <h2>In a form</h2>
      <form fsForm [onSubmit]="sent" aria-label="Everything">
        <fs-field label="Seats" name="seats" required description="All of these work in a form."><fs-number-input [min]="1" /></fs-field>
        <fs-field label="Between" name="between"><fs-slider [defaultValue]="[20, 80]" /></fs-field>
        <fs-field label="Login code" name="login" required><fs-otp-input [length]="4" /></fs-field>
        <fs-field label="Topics" name="topics" required><fs-tags-input [defaultValue]="['news']" /></fs-field>
        <fs-field label="Resume" name="resume" required><fs-file-upload variant="button" /></fs-field>
        <fs-field label="Paint" name="paint" required><fs-color-picker clearable /></fs-field>
        <fs-field label="Stars" name="stars" required><fs-rating /></fs-field>
        <fs-field label="Off in a field" name="off" disabled><fs-tags-input [defaultValue]="['kept']" /></fs-field>
        <fs-field label="Color off in a field" disabled><fs-color-picker defaultValue="#30a46c" clearable /></fs-field>
        <button fsButton type="submit" variant="primary">Send</button>
        <button fsButton type="reset">Reset</button>
      </form>
    </section>
  </main>`,
})
class PageComponent {
  readonly COLOR_WORDS = COLOR_WORDS;
  readonly EARLY_LATE = EARLY_LATE;
  readonly EURO = EURO;
  readonly FILE_WORDS = FILE_WORDS;
  readonly HEART = HEART;
  readonly HEX = HEX;
  readonly KEPT = KEPT;
  readonly PERCENT = PERCENT;
  readonly QUARTERS = QUARTERS;
  readonly RANGE_WORDS = RANGE_WORDS;
  readonly SCORE_WORDS = SCORE_WORDS;
  readonly SIZES = SIZES;
  readonly STEP_WORDS = STEP_WORDS;
  readonly SWATCHES = SWATCHES;
  readonly TAG_WORDS = TAG_WORDS;
  readonly degrees = degrees;
  readonly noDraft = noDraft;
  readonly refuse = refuse;
  readonly sent = sent;
  readonly fileStatus = fileStatus;
  readonly tidy = tidy;
  readonly guests = signal<number | null>(2);
  readonly volume = signal<number>(40);
  readonly budget = signal<readonly number[]>([20, 60]);
  readonly code = signal<string>('');
  readonly score = signal<number | null>(null);
  readonly skills = signal<readonly string[]>(['type', 'color']);
  readonly files = signal<readonly File[]>(FILES);
  readonly accent = signal<string | null>('#0091ff');

  note(name: string, next: unknown): void {
    change(name, Array.isArray(next) ? next.map((one: unknown) => (one instanceof File ? one.name : String(one))).join('+') : String(next));
  }

  set<T>(name: string, target: WritableSignal<T>, next: T): void {
    this.note(name, next);
    target.set(next);
  }

  refused(next: readonly RejectedFile[]): void {
    change('refused', next.map((one) => one.reasons.join(' ')).join('+'));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
