import { Component, signal } from '@angular/core';
import {
  Card,
  CardContent,
  Column,
  Columns,
  Combobox,
  DatePicker,
  Field,
  Heading,
  NumberInput,
  Select,
  Stack,
  TagsInput,
  Text,
} from '@flowact/ui-angular';

const STATES = ['Planned', 'At work', 'Done'].map((value) => ({ value, label: value }));
const PEOPLE = ['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((value) => ({
  value,
  label: value,
}));

/** The facts of a record at its side. Press one and change it where it stands. */
@Component({
  selector: 'app-properties-panel',
  imports: [
    Card,
    CardContent,
    Column,
    Columns,
    Combobox,
    DatePicker,
    Field,
    Heading,
    NumberInput,
    Select,
    Stack,
    TagsInput,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 5 }" [gap]="5">
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <div fsStack [gap]="3">
          <h3 fsHeading [size]="3">Install the glass</h3>
          <p fsText>
            Twenty-four panes, from the west side to the east. Each bay is checked
            before the next one starts.
          </p>
          <p fsText role="status" tone="muted" size="sm">
            {{ status() }}, {{ who() ?? 'nobody' }}, {{ hours() ?? 0 }} hours{{
              due() ? ', due on ' + due()! : ', no day yet'
            }}
          </p>
        </div>
      </div>
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsCard>
          <div fsCardContent>
            <div fsStack [gap]="3">
              <fs-field label="State" orientation="horizontal">
                <fs-select size="sm" [items]="STATES" [(value)]="status" />
              </fs-field>
              <fs-field label="Person" orientation="horizontal">
                <fs-combobox
                  size="sm"
                  [items]="PEOPLE"
                  placeholder="Nobody"
                  clearable
                  [(value)]="who"
                />
              </fs-field>
              <fs-field label="Due" orientation="horizontal">
                <fs-date-picker size="sm" [(value)]="due" />
              </fs-field>
              <fs-field label="Hours" orientation="horizontal">
                <fs-number-input size="sm" [min]="0" [(value)]="hours" />
              </fs-field>
              <fs-field label="Labels" orientation="horizontal">
                <fs-tags-input size="sm" [(value)]="labels" />
              </fs-field>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PropertiesPanel {
  protected readonly STATES = STATES;
  protected readonly PEOPLE = PEOPLE;
  protected readonly status = signal<string | null>('At work');
  protected readonly who = signal<string | null>('Kenji Arai');
  protected readonly due = signal<string | null>('2027-01-28');
  protected readonly hours = signal<number | null>(48);
  protected readonly labels = signal<readonly string[]>(['glass', 'roof']);
}
