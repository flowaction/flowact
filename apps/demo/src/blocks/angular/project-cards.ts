import { Component, computed, signal } from '@angular/core';
import {
  AvatarGroup,
  Badge,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Columns,
  Progress,
  Select,
  Stack,
  Text,
  Toggle,
} from '@flowact/ui-angular';

const PROJECTS = [
  {
    name: 'Greenhouse retrofit',
    place: 'Lisbon',
    done: 46,
    days: 17,
    state: 'Late',
    people: ['Hana Seo', 'Kenji Arai', 'Ruth Okafor', 'Ines Moreau'],
  },
  {
    name: 'Pier 3',
    place: 'Porto',
    done: 82,
    days: 6,
    state: 'On time',
    people: ['Ola Berg', 'Kenji Arai'],
  },
  {
    name: 'Old market',
    place: 'Porto',
    done: 12,
    days: 64,
    state: 'On time',
    people: ['Hana Seo', 'Ines Moreau'],
  },
  {
    name: 'West side',
    place: 'Lisbon',
    done: 0,
    days: 90,
    state: 'Not started',
    people: ['Ola Berg'],
  },
];
const TONE = { Late: 'danger', 'On time': 'success', 'Not started': 'info' } as const;
const SORTS = [
  { value: 'days', label: 'What ends first' },
  { value: 'done', label: 'What is furthest' },
  { value: 'name', label: 'Name' },
];

/** Projects as cards: how far, who, and until when. Sort them by what needs you first. */
@Component({
  selector: 'app-project-cards',
  imports: [
    AvatarGroup,
    Badge,
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Columns,
    Progress,
    Select,
    Stack,
    Text,
    Toggle,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm">{{ PROJECTS.length }} projects</p>
        <fs-select
          aria-label="Sort by"
          size="sm"
          [items]="SORTS"
          [value]="sort()"
          (valueChange)="sortBy($event)"
        />
      </div>
      <div fsColumns [columns]="{ base: 1, sm: 2 }" [gap]="4">
        @for (row of list(); track row.name) {
          <div fsCard size="sm">
            <div fsCardHeader>
              <h3 fsCardTitle>{{ row.name }}</h3>
              <p fsCardDescription>{{ row.place }}</p>
              <div fsCardAction>
                <fs-toggle
                  size="sm"
                  [pressed]="pinned().includes(row.name)"
                  (pressedChange)="pin(row.name, $event)"
                  [aria]="{ 'aria-label': 'Pin ' + row.name }"
                >
                  Pin
                </fs-toggle>
              </div>
            </div>
            <div fsCardContent>
              <div fsStack [gap]="4">
                <fs-progress
                  label="{{ row.name }}, done"
                  hideLabel
                  size="sm"
                  [value]="row.done"
                />
                <div fsStack direction="row" [gap]="2" align="center">
                  <span fsBadge size="sm" [tone]="toneOf(row.state)">
                    {{ row.state }}
                  </span>
                  <p fsText size="sm" tone="muted" style="flex: 1">
                    {{ row.done }}%, {{ row.days }} days left
                  </p>
                  <fs-avatar-group
                    size="xs"
                    [max]="3"
                    [items]="row.people.map((name) => ({ name }))"
                  />
                </div>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class ProjectCards {
  protected readonly PROJECTS = PROJECTS;
  protected readonly SORTS = SORTS;
  protected readonly sort = signal('days');
  protected readonly pinned = signal<readonly string[]>(['Greenhouse retrofit']);
  protected readonly list = computed(() =>
    [...PROJECTS].sort(
      (a, b) =>
        Number(this.pinned().includes(b.name)) -
          Number(this.pinned().includes(a.name)) ||
        (this.sort() === 'days'
          ? a.days - b.days
          : this.sort() === 'done'
            ? b.done - a.done
            : a.name.localeCompare(b.name))
    )
  );
  protected readonly sortBy = (next: string | null) => {
    if (next) this.sort.set(next);
  };
  protected readonly pin = (name: string, on: boolean) => {
    this.pinned.set(
      on ? [...this.pinned(), name] : this.pinned().filter((one) => one !== name)
    );
  };
  protected readonly toneOf = (state: string) => TONE[state as keyof typeof TONE];
}
