import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  Input,
  Separator,
  Stack,
  toast,
} from '@flowact/ui-angular';

const PARTS = [
  {
    name: 'Who',
    fields: [
      ['name', 'Name', 'Clara Mendes'],
      ['mail', 'Email', 'clara@example.com'],
    ],
  },
  {
    name: 'Where',
    fields: [
      ['street', 'Street', 'Rua das Flores 12'],
      ['city', 'City', 'Lisbon'],
    ],
  },
  {
    name: 'When',
    fields: [
      ['day', 'Day', 'January 28'],
      ['time', 'Time', 'In the morning'],
    ],
  },
] as const;

/** The last look before it goes out: every answer, and a way back to the one that is wrong. */
@Component({
  selector: 'app-review-send',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Checkbox,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Heading,
    Input,
    Separator,
    Stack,
  ],
  template: `
    <div fsCard style="max-inline-size: 540px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Is this right?</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          @for (row of PARTS; track row.name) {
            <div fsStack [gap]="3">
              <div fsStack direction="row" [gap]="2" align="center" justify="between">
                <h4 fsHeading [size]="4">{{ row.name }}</h4>
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  (press)="part.set(part() === row.name ? undefined : row.name)"
                  [attr.aria-label]="
                    part() === row.name ? 'Done with ' + row.name : 'Change ' + row.name
                  "
                >
                  {{ part() === row.name ? 'Done' : 'Change' }}
                </button>
              </div>
              <dl fsDataList>
                @for (each of row.fields; track each[0]) {
                  <div fsDataListItem>
                    <dt fsDataListLabel>{{ each[1] }}</dt>
                    <dd fsDataListValue>
                      @if (part() === row.name) {
                        <input
                          fsInput
                          [attr.aria-label]="each[1]"
                          size="sm"
                          [value]="said()[each[0]]!"
                          (valueChange)="onChange(each[0], $event)"
                        />
                      } @else {
                        {{ said()[each[0]] || 'Missing' }}
                      }
                    </dd>
                  </div>
                }
              </dl>
            </div>
            <div fsSeparator></div>
          }
          <fs-checkbox label="Everything above is right" [(checked)]="ok" />
          <button
            fsButton
            variant="primary"
            [disabled]="!ok() || gaps() || !!part()"
            (press)="toast.success('Your request is on its way')"
          >
            Send the request
          </button>
        </div>
      </div>
    </div>
  `,
})
export class ReviewSend {
  protected readonly PARTS = PARTS;
  protected readonly toast = toast;
  protected readonly said = signal<Readonly<Record<string, string>>>(
    Object.fromEntries(
      PARTS.flatMap(({ fields }) => fields.map(([id, , text]) => [id, text]))
    )
  );
  protected readonly part = signal<string | undefined>(undefined);
  protected readonly ok = signal(false);
  protected readonly gaps = computed(() =>
    PARTS.some(({ fields }) => fields.some(([id]) => !this.said()[id]!.trim()))
  );
  protected readonly onChange = (
    id: 'time' | 'day' | 'name' | 'street' | 'city' | 'mail',
    text: string
  ) => {
    this.said.set({ ...this.said(), [id]: text });
  };
}
