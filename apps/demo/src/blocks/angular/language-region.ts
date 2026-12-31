import { Component, computed, signal } from '@angular/core';
import {
  Calendar,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Column,
  Columns,
  Combobox,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  RadioGroup,
  Stack,
} from '@flowact/ui-angular';

const LANGUAGES = [
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'pt-PT', label: 'Portuguese' },
  { value: 'de-DE', label: 'German' },
  { value: 'ja-JP', label: 'Japanese' },
];
const ZONES = ['Europe/Lisbon', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo'].map(
  (value) => ({ value, label: value.split('/')[1]!.replace('_', ' ') })
);
const DAYS = [
  { value: '1', label: 'Monday' },
  { value: '0', label: 'Sunday' },
];
const AT = Date.UTC(2027, 0, 19, 13, 30);

/** Language, time zone, and the first day of the week, with a line that shows the result. */
@Component({
  selector: 'app-language-region',
  imports: [
    Calendar,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Column,
    Columns,
    Combobox,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    RadioGroup,
    Stack,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 2 }" [gap]="5">
      <div fsColumn>
        <div fsStack [gap]="4">
          <fs-field label="Language">
            <fs-combobox [items]="LANGUAGES" [(value)]="language" />
          </fs-field>
          <fs-field label="Time zone" description="The hours of the plan follow it">
            <fs-combobox [items]="ZONES" [(value)]="zone" />
          </fs-field>
          <fs-radio-group
            label="The week starts on"
            [items]="DAYS"
            [(value)]="first"
            orientation="horizontal"
          />
        </div>
      </div>
      <div fsColumn>
        <div fsCard>
          <div fsCardHeader><h3 fsCardTitle>So it looks</h3></div>
          <div fsCardContent>
            <div fsStack [gap]="4">
              <dl fsDataList divided size="sm">
                @for (row of lines(); track row[0]) {
                  <div fsDataListItem>
                    <dt fsDataListLabel>{{ row[0] }}</dt>
                    <dd fsDataListValue>{{ row[1] }}</dd>
                  </div>
                }
              </dl>
              @for (key of ['' + locale() + ' ' + first()]; track key) {
                <fs-calendar
                  [locale]="locale()"
                  [weekStart]="weekStartOf()"
                  defaultValue="2027-01-19"
                  [aria]="{ 'aria-label': 'A month' }"
                />
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class LanguageRegion {
  protected readonly LANGUAGES = LANGUAGES;
  protected readonly ZONES = ZONES;
  protected readonly DAYS = DAYS;
  protected readonly language = signal<string | null>('en-GB');
  protected readonly zone = signal<string | null>('Europe/Lisbon');
  protected readonly first = signal('1');
  protected readonly locale = computed(() => this.language() ?? 'en-GB');
  protected readonly lines = computed(() => [
    [
      'Date',
      new Intl.DateTimeFormat(this.locale(), {
        dateStyle: 'full',
        timeZone: this.zone() ?? 'UTC',
      }).format(AT),
    ],
    [
      'Time',
      new Intl.DateTimeFormat(this.locale(), {
        timeStyle: 'short',
        timeZone: this.zone() ?? 'UTC',
      }).format(AT),
    ],
    [
      'Number',
      new Intl.NumberFormat(this.locale(), { minimumFractionDigits: 2 }).format(
        12600.5
      ),
    ],
    [
      'Money',
      new Intl.NumberFormat(this.locale(), {
        style: 'currency',
        currency: 'EUR',
      }).format(12600.5),
    ],
  ]);
  protected readonly weekStartOf = computed(() => Number(this.first()));
}
