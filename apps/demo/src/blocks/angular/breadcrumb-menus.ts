import { Component, computed, signal } from '@angular/core';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  Button,
  DropdownMenu,
  Heading,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Trigger,
} from '@flowact/ui-angular';
import { line } from '@flowact/theme/icons/line';

const SITES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  Lisbon: {
    'Greenhouse retrofit': ['Plan', 'Files', 'Costs'],
    'West side': ['Plan', 'Files'],
  },
  Porto: { 'Pier 3': ['Plan', 'Costs'], 'Old market': ['Plan'] },
};
const asItems = (
  list: readonly string[],
  now: string,
  onChange: (to: string) => void
) => [
  {
    type: 'radio' as const,
    value: now,
    onChange,
    options: list.map((value) => ({ value, label: value })),
  },
];

/** A path where every step opens its neighbors, so you change the project without going back. */
@Component({
  selector: 'app-breadcrumb-menus',
  imports: [
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    Button,
    DropdownMenu,
    Heading,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="5">
      <nav fsBreadcrumb>
        <ol fsBreadcrumbList>
          @for (row of steps(); track row.what; let i = $index) {
            <li fsBreadcrumbItem>
              @if (row.all.length > 1) {
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  [attr.aria-label]="'' + row.now + ', change the ' + row.what"
                  [attr.aria-current]="i === 2 ? ariaCurrentOf : undefined"
                  [fsTrigger]="menu"
                >
                  {{ row.now }}
                  <svg
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path [attr.d]="line.icons['chevron-down']!" />
                  </svg>
                </button>
                <fs-dropdown-menu #menu [items]="asItems(row.all, row.now, row.go)" />
              } @else {
                <span [attr.aria-current]="i === 2 ? ariaCurrentOf : undefined">
                  {{ row.now }}
                </span>
              }
            </li>
          }
        </ol>
      </nav>
      <div fsStack [gap]="3">
        <h3 fsHeading [size]="2">{{ project() }}, {{ page() }}</h3>
        <ul fsItemList divided>
          @for (row of rows(); track row[0]) {
            <li>
              <div fsItem size="sm">
                <div fsItemContent>
                  <div fsItemTitle>{{ row[0] }}</div>
                  <p fsItemDescription>{{ row[1].join(', ') }}</p>
                </div>
              </div>
            </li>
          }
        </ul>
      </div>
    </div>
  `,
})
export class BreadcrumbMenus {
  protected readonly asItems = asItems;
  protected readonly line = line;
  protected readonly path = signal(['Lisbon', 'Greenhouse retrofit', 'Plan']);
  protected readonly site = computed(() => this.path()[0]);
  protected readonly project = computed(() => this.path()[1]);
  protected readonly page = computed(() => this.path()[2]);
  protected readonly goSite = (to: string) => {
    const first = Object.keys(SITES[to]!)[0]!;
    this.path.set([to, first, SITES[to]![first]![0]!]);
  };
  protected readonly goProject = (to: string) => {
    this.path.set([
      this.site()!,
      to,
      SITES[this.site()!]![to]!.includes(this.page()!) ? this.page()! : 'Plan',
    ]);
  };
  protected readonly steps = computed(() => [
    { now: this.site()!, all: Object.keys(SITES), go: this.goSite, what: 'site' },
    {
      now: this.project()!,
      all: Object.keys(SITES[this.site()!]!),
      go: this.goProject,
      what: 'project',
    },
    {
      now: this.page()!,
      all: SITES[this.site()!]![this.project()!]!,
      go: (to: string) => {
        this.path.set([this.site()!, this.project()!, to]);
      },
      what: 'page',
    },
  ]);
  protected readonly ariaCurrentOf = 'page' as const;
  protected readonly rows = computed(() => Object.entries(SITES[this.site()!]!));
}
