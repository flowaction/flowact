import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  Drawer,
  Field,
  Form,
  Heading,
  Input,
  Item,
  ItemContent,
  ItemList,
  ItemTitle,
  ScrollArea,
  Stack,
  Trigger,
  type FormValues,
} from '@flowact/ui-angular';

const PAGES = [
  {
    id: 'today',
    name: 'Today',
    icon: 'M5 7h14v12H5zM5 11h14M9 4v4M15 4v4',
    rows: [
      'Glass arrives, 08:30',
      'Look at the pump, 10:00',
      'Show Clara the door, 14:30',
    ],
  },
  {
    id: 'tasks',
    name: 'Tasks',
    icon: 'M5 12l4 4 10-10',
    rows: ['Install the glass', 'Connect the heating'],
  },
  {
    id: 'people',
    name: 'People',
    icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    rows: ['Hana Seo', 'Kenji Arai', 'Ola Berg'],
  },
];

/** The frame of an app on a phone: a title on top, the pages at the thumb, one main action. */
@Component({
  selector: 'app-phone-frame',
  imports: [
    Avatar,
    Button,
    Drawer,
    Field,
    Form,
    Heading,
    Input,
    Item,
    ItemContent,
    ItemList,
    ItemTitle,
    ScrollArea,
    Stack,
    Trigger,
  ],
  template: `
    <div
      style="display: grid; grid-template-rows: auto 1fr auto; block-size: 520px; max-inline-size: 340px; margin-inline: auto; border: 1px solid var(--fs-border); border-radius: 24px; overflow: hidden"
    >
      <header
        fsStack
        direction="row"
        [gap]="2"
        align="center"
        justify="between"
        style="padding: 16px 18px 10px"
      >
        <h3 fsHeading [size]="3">{{ name() }}</h3>
        <fs-avatar name="Hana Seo" size="sm" />
      </header>
      <div style="position: relative; min-block-size: 0">
        <fs-scroll-area [label]="name()" style="block-size: 100%">
          <ul fsItemList divided style="margin-inline: 12px">
            @for (row of shown(); track '' + row + ' ' + i; let i = $index) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row }}</div>
                  </div>
                </div>
              </li>
            }
          </ul>
        </fs-scroll-area>
        <button
          fsButton
          label="New task"
          variant="primary"
          size="lg"
          style="position: absolute; inset-inline-end: 16px; inset-block-end: 16px; border-radius: 999px"
          [fsTrigger]="drawer"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <fs-drawer #drawer title="New task">
          <form fsForm [onSubmit]="submit(() => drawer.close())">
            <div fsStack [gap]="4">
              <fs-field label="What has to be done?" name="task" required>
                <input fsInput autocomplete="off" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Add it</button>
            </div>
          </form>
        </fs-drawer>
      </div>
      <nav
        aria-label="Pages"
        style="display: grid; grid-template-columns: repeat(3, 1fr); border-block-start: 1px solid var(--fs-border)"
      >
        @for (page of PAGES; track page.id) {
          <button
            type="button"
            [attr.aria-current]="page.id === at() ? 'page' : undefined"
            (click)="at.set(page.id)"
            style="display: grid; justify-items: center; gap: 4px; padding: 10px 0 14px; border: 0; background: transparent; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer"
            [style.color]="
              page.id === at() ? 'var(--fs-primary)' : 'var(--fs-muted-fg)'
            "
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="page.icon" />
            </svg>
            {{ page.name }}
          </button>
        }
      </nav>
    </div>
  `,
})
export class PhoneFrame {
  protected readonly PAGES = PAGES;
  protected readonly at = signal('today');
  protected readonly more = signal<readonly string[]>([]);
  protected readonly name = computed(
    () => PAGES.find(({ id }) => id === this.at())!.name
  );
  protected readonly rows = computed(
    () => PAGES.find(({ id }) => id === this.at())!.rows
  );
  protected readonly shown = computed(() => [
    ...(this.at() === 'tasks' ? this.more() : []),
    ...this.rows(),
  ]);
  protected readonly submit =
    (close: () => void) =>
    ({ task }: FormValues) => {
      this.more.set([String(task), ...this.more()]);
      this.at.set('tasks');
      close();
    };
}
