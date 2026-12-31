import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  Column,
  Columns,
  CopyButton,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  DatePicker,
  Field,
  Heading,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Link,
  Stack,
  Tabs,
  Text,
} from '@flowact/ui-angular';

const TABS = [
  { value: 'jobs', label: 'Jobs', count: 2 },
  { value: 'talks', label: 'Talks', count: 3 },
];
const ROWS = {
  jobs: [
    ['Greenhouse retrofit', 'Runs until February 5'],
    ['New front door', 'Done in October'],
  ],
  talks: [
    ['Call about the door', 'Today, 09:20'],
    ['Offer sent', 'January 11'],
    ['First visit', 'December 2'],
  ],
} as const;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** One customer: how to reach them, what they are worth, and the next thing to do. */
@Component({
  selector: 'app-contact-detail',
  imports: [
    Avatar,
    Badge,
    Card,
    CardContent,
    Column,
    Columns,
    CopyButton,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    DatePicker,
    Field,
    Heading,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Link,
    Stack,
    Tabs,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 5 }" [gap]="4">
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsCard>
          <div fsCardContent>
            <div fsStack [gap]="4">
              <div fsStack direction="row" [gap]="3" align="center">
                <fs-avatar name="Clara Mendes" size="lg" decorative />
                <div fsStack [gap]="0">
                  <h3 fsHeading [size]="4">Clara Mendes</h3>
                  <p fsText size="sm" tone="muted">Customer since 2024</p>
                </div>
              </div>
              <dl fsDataList size="sm">
                <div fsDataListItem>
                  <dt fsDataListLabel>Mail</dt>
                  <dd fsDataListValue>
                    <div fsStack direction="row" [gap]="1" align="center">
                      <a fsLink href="mailto:clara@example.com">
                        clara&#64;example.com
                      </a>
                      <button
                        fsCopyButton
                        value="clara@example.com"
                        size="xs"
                        variant="ghost"
                      ></button>
                    </div>
                  </dd>
                </div>
                <div fsDataListItem>
                  <dt fsDataListLabel>Phone</dt>
                  <dd fsDataListValue><a fsLink href="tel:5550142">555 0142</a></dd>
                </div>
                <div fsDataListItem>
                  <dt fsDataListLabel>Bought</dt>
                  <dd fsDataListValue>€18,400</dd>
                </div>
              </dl>
              <fs-field label="Call again on">
                <fs-date-picker clearable min="2027-01-19" [(value)]="next" />
              </fs-field>
            </div>
          </div>
        </div>
      </div>
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <div fsStack [gap]="3">
          <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
            <fs-tabs
              label="About Clara"
              [items]="TABS"
              [value]="tab()"
              (valueChange)="aboutClara($event)"
            />
            <span fsBadge role="status" [tone]="next() ? 'info' : 'warning'">
              {{ text() }}
            </span>
          </div>
          <ul fsItemList divided>
            @for (row of ROWS[tab()]; track row[0]) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row[0] }}</div>
                    <p fsItemDescription>{{ row[1] }}</p>
                  </div>
                </div>
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class ContactDetail {
  protected readonly TABS = TABS;
  protected readonly ROWS = ROWS;
  protected readonly tab = signal<keyof typeof ROWS>('jobs');
  protected readonly next = signal<string | null>('2027-01-22');
  protected readonly aboutClara = (to: string) => {
    this.tab.set(to as keyof typeof ROWS);
  };
  protected readonly text = computed(() =>
    this.next()
      ? `Next call: ${text.format(Date.parse(this.next()!))}`
      : 'No call planned'
  );
}
