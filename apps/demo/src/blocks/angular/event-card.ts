import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  NativeSelect,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';

const GUESTS = [
  { name: 'Hana Seo', says: 'yes' },
  { name: 'Kenji Arai', says: 'yes' },
  { name: 'Clara Mendes', says: 'maybe' },
];
const SAYS = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
];
const TONE = { yes: 'success', maybe: 'warning', no: 'danger' } as const;

/** What a press on a meeting shows: when, where, who comes, and your answer. */
@Component({
  selector: 'app-event-card',
  imports: [
    Avatar,
    Badge,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Field,
    NativeSelect,
    Stack,
    Text,
    ToggleGroup,
  ],
  template: `
    <div fsCard style="max-inline-size: 440px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Look at the west bay</h3>
        <p fsCardDescription>Tuesday, January 19, 10:00 to 11:00</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <dl fsDataList size="sm">
            <div fsDataListItem>
              <dt fsDataListLabel>Where</dt>
              <dd fsDataListValue>Greenhouse, west door</dd>
            </div>
            <div fsDataListItem>
              <dt fsDataListLabel>From</dt>
              <dd fsDataListValue>Hana Seo</dd>
            </div>
          </dl>
          <div fsStack [gap]="2">
            <p fsText size="sm" tone="muted" role="status">
              {{ text() }} of {{ GUESTS.length + 1 }} come
            </p>
            @for (row of guests(); track row.name) {
              <div fsStack direction="row" [gap]="2" align="center">
                <fs-avatar [name]="row.name" size="xs" decorative />
                <p fsText style="flex: 1">{{ row.name }}</p>
                <span fsBadge size="sm" [tone]="toneOf(row.says)">
                  {{ shown(row.says) }}
                </span>
              </div>
            }
          </div>
          <fs-field label="Tell me before">
            <fs-native-select
              [items]="[
                { value: '0', label: 'Not at all' },
                { value: '10', label: '10 minutes' },
                { value: '60', label: 'An hour' },
              ]"
              [(value)]="soon"
            />
          </fs-field>
        </div>
      </div>
      <div fsCardFooter style="gap: 12px; align-items: center">
        <p fsText weight="medium">Do you come?</p>
        <fs-toggle-group
          label="Do you come?"
          size="sm"
          [items]="SAYS"
          [value]="mine() ? [mine()!] : []"
          (valueChange)="doYouCome($event)"
          variant="segmented"
        />
      </div>
    </div>
  `,
})
export class EventCard {
  protected readonly GUESTS = GUESTS;
  protected readonly SAYS = SAYS;
  protected readonly mine = signal<string | undefined>(undefined);
  protected readonly soon = signal('10');
  protected readonly guests = computed(() => [
    ...GUESTS,
    ...(this.mine() ? [{ name: 'You', says: this.mine()! }] : []),
  ]);
  protected readonly text = computed(
    () => this.guests().filter(({ says }) => says === 'yes').length
  );
  protected readonly shown = (says: string) =>
    SAYS.find(({ value }) => value === says)!.label;
  protected readonly toneOf = (says: string) => TONE[says as 'yes'];
  protected readonly doYouCome = ([next]: string[]) => {
    this.mine.set(next);
  };
}
