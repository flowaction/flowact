import { Component, computed, signal } from '@angular/core';
import { DatePicker, type DateRange, Field, Stack, Text } from '@flowact/ui-angular';

const TODAY = Date.UTC(2027, 0, 20);
const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const back = (days: number): DateRange => ({
  start: iso(TODAY - (days - 1) * DAY),
  end: iso(TODAY),
});
const PRESETS = [
  { label: 'Today', value: back(1) },
  { label: 'Last 7 days', value: back(7) },
  { label: 'Last 30 days', value: back(30) },
  { label: 'This month', value: { start: '2027-01-01', end: '2027-01-31' } },
  { label: 'Last year', value: { start: '2026-01-01', end: '2026-12-31' } },
];

/** The days people ask for most, one press away, and a calendar for the rest. */
@Component({
  selector: 'app-date-range',
  imports: [DatePicker, Field, Stack, Text],
  template: `
    <div fsStack [gap]="2" style="max-inline-size: 420px; margin-inline: auto">
      <fs-field label="Days of the report">
        <fs-date-picker range [presets]="PRESETS" [(value)]="range" />
      </fs-field>
      <p fsText tone="muted" size="sm" role="status">
        {{
          days()
            ? '' + days() + ' ' + (days() === 1 ? 'day' : 'days')
            : 'Choose the first and the last day'
        }}
      </p>
    </div>
  `,
})
export class DateRangePresets {
  protected readonly PRESETS = PRESETS;
  protected readonly range = signal<DateRange | null>(back(7));
  protected readonly days = computed(() =>
    this.range()?.start && this.range()!.end
      ? (Date.parse(this.range()!.end!) - Date.parse(this.range()!.start!)) / DAY + 1
      : 0
  );
}
