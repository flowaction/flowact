import { Component, computed, signal } from '@angular/core';
import {
  Button,
  DatePicker,
  type DateRange,
  Dialog,
  Field,
  RadioGroup,
  Stack,
  Switch,
  Text,
  toast,
  ToggleGroup,
  Trigger,
} from '@flowact/ui-angular';

const FORMATS = [
  { value: 'pdf', label: 'PDF', description: 'To print or to send' },
  { value: 'xlsx', label: 'Excel', description: 'Rows and dates to work on' },
];
const SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'a3', label: 'A3' },
];
const WEEKS = { a4: 4, a3: 8 };
const days = (range: DateRange | null) =>
  range?.start && range.end
    ? (Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 + 1
    : 0;

/** What goes on paper: which dates, which size, and how many pages that makes. */
@Component({
  selector: 'app-plan-export',
  imports: [
    Button,
    DatePicker,
    Dialog,
    Field,
    RadioGroup,
    Stack,
    Switch,
    Text,
    ToggleGroup,
    Trigger,
  ],
  template: `
    <div fsStack align="center">
      <button fsButton variant="primary" [fsTrigger]="dialog">Export the plan</button>
      <fs-dialog #dialog title="Export the plan" [(open)]="open">
        @if (open()) {
          <div fsStack [gap]="4">
            <fs-radio-group
              label="Format"
              [items]="FORMATS"
              [(value)]="format"
              variant="card"
            />
            <fs-field label="Dates">
              <fs-date-picker range [(value)]="range" />
            </fs-field>
            @if (format() === 'pdf') {
              <div fsStack direction="row" [gap]="4" align="center" wrap>
                <fs-toggle-group
                  label="Paper"
                  [items]="SIZES"
                  [value]="[size()]"
                  (valueChange)="paper($event)"
                  variant="segmented"
                  [emptiable]="false"
                />
                <fs-switch label="Draw the links" [(checked)]="links" />
              </div>
            }
            <div
              fsStack
              direction="row"
              [gap]="3"
              align="center"
              justify="between"
              wrap
            >
              <p fsText role="status" tone="muted">
                {{ weeks() ? '' + weeks() + ' weeks. ' + what() : 'Choose the dates' }}
              </p>
              <button
                fsButton
                variant="primary"
                [disabled]="!weeks()"
                (press)="makeTheFile()"
              >
                Make the file
              </button>
            </div>
          </div>
        }
      </fs-dialog>
    </div>
  `,
})
export class PlanExport {
  protected readonly FORMATS = FORMATS;
  protected readonly SIZES = SIZES;
  protected readonly format = signal('pdf');
  protected readonly size = signal('a4');
  protected readonly range = signal<DateRange | null>({
    start: '2027-01-11',
    end: '2027-03-14',
  });
  protected readonly links = signal(true);
  protected readonly open = signal(false);
  protected readonly weeks = computed(() => Math.ceil(days(this.range()) / 7));
  protected readonly pages = computed(() =>
    Math.max(1, Math.ceil(this.weeks() / WEEKS[this.size() as 'a4']))
  );
  protected readonly what = computed(() =>
    this.format() === 'pdf'
      ? `${this.pages()} ${this.pages() === 1 ? 'page' : 'pages'} of ${this.size().toUpperCase()}`
      : 'One sheet, 9 tasks'
  );
  protected readonly paper = ([next]: string[]) => {
    if (next) this.size.set(next);
  };
  protected readonly makeTheFile = () => {
    const whatBefore = this.what();
    this.open.set(false);
    toast.success(`Made: ${whatBefore}`);
  };
}
