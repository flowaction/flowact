import { Component } from '@angular/core';
import {
  Columns,
  Stat,
  StatChange,
  StatDescription,
  StatLabel,
  StatUnit,
  StatValue,
} from '@flowact/ui-angular';

const NUMBERS = [
  { label: 'Orders', value: '1,284', change: '12%', up: true, good: true },
  { label: 'Late', value: '18', change: '5', up: false, good: true },
  {
    label: 'Hours to pack',
    value: '6.4',
    unit: 'h',
    change: '0.8 h',
    up: true,
    good: false,
  },
  { label: 'Returned', value: '2.1', unit: '%', change: '0.3%', up: false, good: true },
];

/** Four numbers, each with what it was before. */
@Component({
  selector: 'app-kpi-row',
  imports: [Columns, Stat, StatChange, StatDescription, StatLabel, StatUnit, StatValue],
  template: `
    <div fsColumns [columns]="{ base: 2, md: 4 }" [gap]="6">
      @for (row of NUMBERS; track row.label) {
        <dl fsStat>
          <dt fsStatLabel>{{ row.label }}</dt>
          <dd fsStatValue>
            {{ row.value }}
            @if (row.unit) {
              <span fsStatUnit>{{ row.unit }}</span>
            }
          </dd>
          <dd
            fsStatChange
            [direction]="row.up ? 'up' : 'down'"
            [tone]="row.good ? 'success' : 'danger'"
          >
            {{ row.change }}
          </dd>
          <dd fsStatDescription>Compared with December</dd>
        </dl>
      }
    </div>
  `,
})
export class KpiRow {
  protected readonly NUMBERS = NUMBERS;
}
