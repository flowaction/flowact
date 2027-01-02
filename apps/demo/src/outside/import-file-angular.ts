import { Grid } from '@flowact/angular';
import { Alert, AlertDescription, AlertTitle, Button, Checkbox, FileUpload, Progress, RadioGroup, Select, Stack, Stepper, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-angular';
import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, viewChild } from '@angular/core';
import { ALL_ROWS, answers, asks, columnItems, counted, type FileImport as Flow, found, ready, rowHeights, ROWS_WITH_PROBLEMS, samples, STEPS, titleOf } from './import-file.ts';
import './import-file.css';

@Component({
  selector: 'app-file-import',
  imports: [Alert, AlertDescription, AlertTitle, Button, Checkbox, FileUpload, Grid, Progress, RadioGroup, Select, Stack, Stepper, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text],
  template: `
    <section class="import-file" aria-label="Import a file">
      @if (now().step !== 'done') {<fs-stepper label="Import" [items]="STEPS" [value]="now().step" [clickable]="false" size="sm" />}
      <h2 #title tabindex="-1">{{ titleOf(now()) }}</h2>
      @if (now().refused) {<div fsAlert tone="danger"><div fsAlertTitle>{{ now().refused }}</div></div>}
      @if (now().step === 'file') {
        <fs-file-upload aria-label="File to import" accept=".xlsx,.csv,.tsv,.txt" [list]="false" description="Excel (.xlsx) or CSV, up to 32 MB. Nothing is saved yet." [value]="none" (valueChange)="flow().choose($event[0])" />
      } @else if (now().step === 'columns') {
        @if (sheets().length > 1) {<fs-select aria-label="Sheet" [items]="sheets()" [value]="now().sheet || null" [messages]="{ placeholder: 'Another sheet' }" (valueChange)="$event && flow().chooseSheet($event)" />}
        <div fsTableScroll label="Fields and their columns">
          <table fsTable size="sm">
            <thead fsTableHeader><tr fsTableRow><th fsTableHead>Field</th><th fsTableHead>Column of the file</th><th fsTableHead>In the first rows</th></tr></thead>
            <tbody fsTableBody>
              @for (field of fields(); track field.key) {
                <tr fsTableRow>
                  <td fsTableCell><strong>{{ field.label }}</strong>{{ field.required ? ' (needed)' : '' }}</td>
                  <td fsTableCell><fs-select aria-label="Column for {{ field.label }}" size="sm" [items]="field.items" [value]="field.column" (valueChange)="flow().setColumn(field.key, $event ? +$event : null)" /></td>
                  <td fsTableCell>{{ field.samples }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @for (question of questions(); track question.key) {
          <fs-radio-group [label]="question.asks" description="Row {{ question.row }} can be read in more than one way." [items]="question.answers" [value]="now().readings[question.key] ?? null" (valueChange)="flow().answer(question.key, $any($event))" />
        }
        @if (now().table!.encoding?.startsWith('windows')) {<p fsText tone="muted" size="sm">This file does not say how its letters are written. If some look wrong, save it as CSV UTF-8 and choose it again.</p>}
        @if (now().missing.length) {<div fsAlert tone="warning"><div fsAlertTitle>Before the rows can be checked</div><div fsAlertDescription>{{ now().missing.join('. ') }}.</div></div>}
      } @else if (now().step === 'rows') {
        <div class="import-line">
          <p fsText role="status">{{ found(now()) }}</p>
          <fs-switch label="Only rows with problems" [checked]="now().onlyWrong" (checkedChange)="flow().setOnlyWrong($event)" />
        </div>
        <div class="import-rows"><fs-grid [source]="now().rows!" [columns]="now().columns" [query]="now().onlyWrong ? ROWS_WITH_PROBLEMS : ALL_ROWS" [rowHeights]="rowHeights" [cellSelection]="true" label="Rows of the file" /></div>
        @if (now().wrong) {<fs-checkbox label="Also import the {{ counted(now().wrong, 'row') }} with problems" description="The cells with problems stay empty." [checked]="now().withWrong" (checkedChange)="flow().setWithWrong($event)" />}
      }
      @if (now().busy; as busy) {<fs-progress [label]="busy.label" [value]="busy.done" />}
      @if (now().step !== 'file') {
        <div fsStack direction="row" [gap]="2" justify="end" wrap>
          @if (now().step !== 'done') {<button fsButton (press)="flow().back()">Back</button>}
          @if (now().step === 'columns') {<button fsButton variant="primary" [disabled]="now().missing.length > 0 || !!now().busy" (press)="flow().check()">Check the rows</button>}
          @if (now().step === 'rows') {<button fsButton variant="primary" [disabled]="!count()" (press)="flow().save()">Import {{ counted(count(), 'row') }}</button>}
          @if (now().canUndo) {<button fsButton (press)="flow().undo()">Undo</button>}
          @if (now().step === 'done') {<button fsButton (press)="flow().choose(undefined)">Import another file</button>}
        </div>
      }
    </section>`,
})
export class FileImport {
  /** Comes from `createFileImport`. Make it once. */
  readonly flow = input.required<Flow>();
  protected readonly now = linkedSignal(() => this.flow().state);
  protected readonly count = computed(() => ready(this.now()));
  protected readonly sheets = computed(() => (this.now().table?.sheets ?? []).map((name) => ({ value: name, label: name })));
  protected readonly fields = computed(() => this.flow().fields.map(({ key, label, required }) => ({ key, label, required, items: columnItems(this.now(), key), column: String(this.now().match[key] ?? ''), samples: samples(this.now(), key) })));
  protected readonly questions = computed(() => this.now().questions.map((question) => ({ ...question, asks: asks(this.flow(), question), answers: answers(this.flow(), question) })));
  protected readonly found = found;
  protected readonly none: readonly File[] = [];
  protected readonly ALL_ROWS = ALL_ROWS;
  protected readonly ROWS_WITH_PROBLEMS = ROWS_WITH_PROBLEMS;
  protected readonly rowHeights = rowHeights;
  protected readonly STEPS = STEPS;
  protected readonly counted = counted;
  protected readonly titleOf = titleOf;
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  constructor() {
    const injector = inject(Injector);
    effect((stop) => {
      const flow = this.flow();
      stop(flow.subscribe(() => {
        const moved = titleOf(this.now()) !== titleOf(flow.state);
        this.now.set(flow.state);
        if (moved) afterNextRender(() => this.title().nativeElement.focus(), { injector });
      }));
    });
  }
}
