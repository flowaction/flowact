import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Sidebar,
  type SidebarEntry,
  SidebarTrigger,
  Stack,
} from '@flowact/ui-angular';
import { line } from '@flowact/theme/icons/line';

const PAGES: readonly SidebarEntry[] = [
  { value: 'plan', label: 'Plan', icon: line.icons.calendar!, href: '#plan' },
  { value: 'inbox', label: 'Inbox', icon: line.icons.info!, href: '#inbox', badge: 3 },
  { value: 'files', label: 'Files', icon: line.icons.download!, href: '#files' },
  { type: 'separator' },
  {
    value: 'settings',
    label: 'Settings',
    icon: line.icons.settings!,
    href: '#settings',
  },
];
const ROWS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  plan: [
    ['Install the glass', 'Jan 21 to Jan 28'],
    ['Connect the heating', 'Jan 21 to Jan 26'],
    ['Hang the lights', 'Jan 29 to Feb 2'],
  ],
  inbox: [
    ['Hana Seo', 'Can the glass come a week earlier?'],
    ['Ola Berg', 'The old frames are out.'],
    ['Ruth Okafor', 'The valve comes on Thursday.'],
  ],
  files: [
    ['Roof.pdf', '2.4 MB'],
    ['Offer Porto.pdf', '240 KB'],
  ],
  settings: [
    ['Language', 'English'],
    ['Time zone', 'Lisbon'],
  ],
};

/** The frame of an app: its pages on the side, folded to icons on demand, and the page beside them. */
@Component({
  selector: 'app-app-shell',
  imports: [
    Avatar,
    Badge,
    Heading,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Sidebar,
    SidebarTrigger,
    Stack,
  ],
  template: `
    <div style="height: 420px; overflow: hidden">
      <fs-sidebar
        label="App"
        [items]="PAGES"
        [value]="page()"
        collapse="icon"
        [width]="200"
        style="block-size: 100%; min-block-size: 0"
        (navigate)="$event.event.preventDefault(); page.set($event.value)"
      >
        <div
          fsStack
          [gap]="4"
          style="padding: 20px; inline-size: 100%; box-sizing: border-box"
        >
          <div fsStack direction="row" [gap]="2" align="center">
            <button fsSidebarTrigger></button>
            <h3 fsHeading [size]="3" style="flex: 1">{{ title().label }}</h3>
            <fs-avatar name="Hana Seo" size="sm" />
          </div>
          <ul fsItemList divided>
            @for (row of ROWS[page()]!; track row[0]; let i = $index) {
              <li>
                <div fsItem size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ row[0] }}</div>
                    <p fsItemDescription>{{ row[1] }}</p>
                  </div>
                  @if (page() === 'inbox' && i === 0) {
                    <div fsItemActions><span fsBadge size="sm">New</span></div>
                  }
                </div>
              </li>
            }
          </ul>
        </div>
      </fs-sidebar>
    </div>
  `,
})
export class AppShell {
  protected readonly ROWS = ROWS;
  protected readonly PAGES = PAGES;
  protected readonly page = signal('plan');
  protected readonly title = computed(
    () =>
      PAGES.find((one) => 'value' in one && one.value === this.page()) as {
        label: string;
      }
  );
}
