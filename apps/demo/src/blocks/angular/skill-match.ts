import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-angular';

const NEEDS = ['Glass', 'Heights', 'Crane'];
const PEOPLE = [
  { name: 'Kenji Arai', knows: ['Glass', 'Heights', 'Crane'], free: 24 },
  { name: 'Ola Berg', knows: ['Heights', 'Crane', 'Wood'], free: 40 },
  { name: 'Lena Voss', knows: ['Glass', 'Heights'], free: 32 },
  { name: 'Ines Moreau', knows: ['Heights', 'Cables'], free: 40 },
];
const HOURS = 24;

/** Who can do this job: the people in order of what they know and when they are free. */
@Component({
  selector: 'app-skill-match',
  imports: [
    Avatar,
    Badge,
    Button,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Tag,
    Text,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <p fsText weight="medium">Set the roof glass, {{ HOURS }} hours. Needs</p>
        @for (need of NEEDS; track need) {
          <fs-tag
            [label]="need"
            selectable
            [selected]="needs().includes(need)"
            (selectedChange)="onChange(need, $event)"
          />
        }
      </div>
      <ul fsItemList divided>
        @for (one of order(); track one.name; let i = $index) {
          @let missing = needs().filter((need) => !one.knows.includes(need));
          <li>
            <div fsItem style="flex-wrap: wrap">
              <div fsItemMedia><fs-avatar [name]="one.name" decorative /></div>
              <div fsItemContent style="flex: 1 1 200px">
                <div fsItemTitle>
                  {{ one.name }}
                  @if (i === 0) {
                    <span fsBadge size="sm" tone="success">Best fit</span>
                  }
                </div>
                <p fsItemDescription>
                  {{
                    missing.length
                      ? 'Does not know ' + missing.join(' or ').toLowerCase()
                      : 'Knows all of it'
                  }},
                  {{
                    one.free < HOURS
                      ? 'only ' + one.free + ' hours free'
                      : '' + one.free + ' hours free'
                  }}
                </p>
              </div>
              <div fsItemActions>
                <button
                  fsButton
                  size="sm"
                  [variant]="chosen() === one.name ? 'primary' : 'outline'"
                  [attr.aria-pressed]="chosen() === one.name"
                  [attr.aria-label]="
                    '' + (chosen() === one.name ? 'Chosen' : 'Choose') + ': ' + one.name
                  "
                  (press)="chosen.set(chosen() === one.name ? undefined : one.name)"
                >
                  {{ chosen() === one.name ? 'Chosen' : 'Choose' }}
                </button>
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class SkillMatch {
  protected readonly HOURS = HOURS;
  protected readonly NEEDS = NEEDS;
  protected readonly needs = signal<readonly string[]>(NEEDS);
  protected readonly chosen = signal<string | undefined>(undefined);
  protected readonly fit = (one: (typeof PEOPLE)[number]) =>
    this.needs().filter((need) => one.knows.includes(need)).length * 2 +
    Math.min(one.free / HOURS, 1);
  protected readonly order = computed(() =>
    [...PEOPLE].sort((a, b) => this.fit(b) - this.fit(a))
  );
  protected readonly onChange = (need: string, on: boolean) => {
    this.needs.set(
      on ? [...this.needs(), need] : this.needs().filter((one) => one !== need)
    );
  };
}
