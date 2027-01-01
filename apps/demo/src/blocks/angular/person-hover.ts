import { Component, computed, input } from '@angular/core';
import {
  Avatar,
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  HoverCard,
  Link,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const PEOPLE = {
  hana: {
    name: 'Hana Seo',
    role: 'Site lead',
    place: 'Lisbon',
    time: '10:40',
    state: 'Here',
  },
  kenji: {
    name: 'Kenji Arai',
    role: 'Glazier',
    place: 'Osaka',
    time: '19:40',
    state: 'Away until Monday',
  },
} as const;

@Component({
  selector: 'app-person',
  imports: [
    Avatar,
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    HoverCard,
    Link,
    Stack,
    Text,
    Trigger,
  ],
  host: { style: 'display: contents' },
  template: `
    <a
      fsLink
      [attr.href]="'#' + id()"
      (click)="$event.preventDefault()"
      [fsTrigger]="card"
    >
      {{ name() }}
    </a>
    <fs-hover-card #card>
      <div fsStack [gap]="3" style="min-inline-size: 240px">
        <div fsStack direction="row" [gap]="3" align="center">
          <fs-avatar [name]="name()" decorative />
          <div fsStack [gap]="0">
            <p fsText weight="medium">{{ name() }}</p>
            <p fsText size="sm" tone="muted">{{ role() }}</p>
          </div>
        </div>
        <dl fsDataList size="sm">
          <div fsDataListItem>
            <dt fsDataListLabel>In {{ place() }}</dt>
            <dd fsDataListValue>{{ time() }}</dd>
          </div>
          <div fsDataListItem>
            <dt fsDataListLabel>State</dt>
            <dd fsDataListValue>{{ state() }}</dd>
          </div>
        </dl>
        <button fsButton size="sm" (press)="toast('A message to ' + name())">
          Write to {{ name().split(' ')[0] }}
        </button>
      </div>
    </fs-hover-card>
  `,
})
export class Person {
  protected readonly toast = toast;
  readonly id = input.required<'kenji' | 'hana'>();
  protected readonly name = computed(() => PEOPLE[this.id()].name);
  protected readonly role = computed(() => PEOPLE[this.id()].role);
  protected readonly place = computed(() => PEOPLE[this.id()].place);
  protected readonly time = computed(() => PEOPLE[this.id()].time);
  protected readonly state = computed(() => PEOPLE[this.id()].state);
}

/** A name in a text that shows who it is: the role, the time there, and how to reach them. */
@Component({
  selector: 'app-person-hover',
  imports: [Heading, Person, Stack, Text],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 560px; margin-inline: auto">
      <h3 fsHeading [size]="4">Minutes of Monday</h3>
      <div fsText>
        <app-person id="hana" />
        opens the site at eight. The glass goes in from the west side, and
        <app-person id="kenji" />
        checks each bay before the next one starts.
      </div>
      <p fsText size="sm" tone="muted">
        Rest on a name, or move to it with the Tab key.
      </p>
    </div>
  `,
})
export class PersonHover {}
