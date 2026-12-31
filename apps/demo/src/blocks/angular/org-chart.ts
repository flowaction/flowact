import {
  afterRenderEffect,
  Component,
  computed,
  input,
  output,
  signal,
  type ElementRef,
  viewChild,
} from '@angular/core';
import {
  Avatar,
  Button,
  Card,
  CardContent,
  SearchInput,
  Stack,
  Text,
} from '@flowact/ui-angular';

interface Person {
  readonly name: string;
  readonly role: string;
  readonly team?: readonly Person[];
}
const TOP: Person = {
  name: 'Hana Seo',
  role: 'Site lead',
  team: [
    {
      name: 'Ola Berg',
      role: 'Wood',
      team: [
        { name: 'Lena Voss', role: 'Carpenter' },
        { name: 'Tomas Berg', role: 'Learns' },
      ],
    },
    {
      name: 'Kenji Arai',
      role: 'Glass',
      team: [{ name: 'Mei Tanaka', role: 'Glazier' }],
    },
    { name: 'Ruth Okafor', role: 'Heating' },
  ],
};
const count = (one: Person): number =>
  (one.team ?? []).reduce((sum, each) => sum + 1 + count(each), 0);
const has = (one: Person, word: string): boolean =>
  one.name.toLowerCase().includes(word) || !!one.team?.some((each) => has(each, word));
interface Look {
  readonly one: Person;
  readonly look: string;
  readonly shut: readonly string[];
  readonly onFold: (name: string) => void;
}

@Component({
  selector: 'app-member',
  imports: [Avatar, Button, Card, CardContent, Stack, Text],
  host: { style: 'display: contents' },
  template: `
    <li style="display: grid; gap: 10px; justify-items: center; align-content: start">
      <div
        fsCard
        style="inline-size: 168px"
        [style.outline]="hit() ? '2px solid var(--fs-primary)' : null"
      >
        <div fsCardContent>
          <div fsStack [gap]="2" align="center">
            <fs-avatar [name]="one().name" size="sm" decorative />
            <div fsStack [gap]="0" align="center">
              <p fsText weight="medium">{{ one().name }}</p>
              <p fsText size="sm" tone="muted">{{ one().role }}</p>
            </div>
            @if (one().team) {
              <button
                fsButton
                size="xs"
                variant="ghost"
                [disabled]="!!look()"
                [attr.aria-expanded]="!!open()"
                [attr.aria-label]="
                  '' +
                  count(one()) +
                  ' ' +
                  (count(one()) === 1 ? 'person works' : 'people work') +
                  ' for ' +
                  one().name
                "
                (press)="fold.emit(one().name)"
              >
                {{ count(one()) }} {{ count(one()) === 1 ? 'person' : 'people' }}
              </button>
            }
          </div>
        </div>
      </div>
      @if (one().team && open()) {
        <div
          style="inline-size: 1px; block-size: 12px; background: var(--fs-border)"
        ></div>
        <ul
          style="display: flex; gap: 16px; margin: 0; padding: 14px 0 0; list-style: none; border-block-start: 1px solid var(--fs-border)"
        >
          @for (each of one().team!; track each.name) {
            <app-member
              [one]="each"
              [look]="look()"
              [shut]="shut()"
              (fold)="fold.emit($event)"
            />
          }
        </ul>
      }
    </li>
  `,
})
export class Member {
  protected readonly count = count;
  readonly one = input.required<Person>();
  readonly look = input.required<string>();
  readonly shut = input.required<readonly string[]>();
  readonly fold = output<string>();
  protected readonly open = computed(() =>
    this.look()
      ? this.one().team?.some((each) => has(each, this.look()))
      : !this.shut().includes(this.one().name)
  );
  protected readonly hit = computed(
    () => !!this.look() && this.one().name.toLowerCase().includes(this.look())
  );
}

/** Who works for whom. Fold a team, or find a person in it. */
@Component({
  selector: 'app-org-chart',
  imports: [Member, SearchInput, Stack],
  template: `
    <div fsStack [gap]="4">
      <div style="inline-size: 240px; margin-inline: auto">
        <fs-search-input
          placeholder="Find a person"
          [(value)]="word"
          [aria]="{ 'aria-label': 'Find a person' }"
        />
      </div>
      <div
        #chart
        role="region"
        aria-label="People"
        tabindex="0"
        style="overflow-x: auto"
      >
        <ul
          style="inline-size: max-content; min-inline-size: 100%; margin: 0; padding: 4px; list-style: none"
        >
          <app-member
            [one]="TOP"
            [look]="look()"
            [shut]="shut()"
            (fold)="onFold($event)"
          />
        </ul>
      </div>
    </div>
  `,
})
export class OrgChart {
  protected readonly TOP = TOP;
  protected readonly word = signal('');
  protected readonly shut = signal<readonly string[]>([]);
  private readonly chart = viewChild<ElementRef<HTMLDivElement>>('chart');
  protected readonly look = computed(() => this.word().trim().toLowerCase());
  protected readonly onFold = (name: string) => {
    this.shut.set(
      this.shut().includes(name)
        ? this.shut().filter((one) => one !== name)
        : [...this.shut(), name]
    );
  };

  constructor() {
    // Where the chart is wider than its room, it opens on the person at the top.
    afterRenderEffect(() => {
      const box = this.chart()?.nativeElement;
      if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    });
  }
}
