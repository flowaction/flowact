import { Component, signal } from '@angular/core';
import {
  Avatar,
  Button,
  DropdownMenu,
  NavigationMenu,
  SearchInput,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const PAGES = [
  { value: 'home', label: 'Home', href: '#home' },
  { value: 'plans', label: 'Plans', href: '#plans' },
  {
    value: 'people',
    label: 'People',
    links: [
      { value: 'team', label: 'Team', href: '#team', description: 'Who works here' },
      { value: 'load', label: 'Load', href: '#load', description: 'Who has too much' },
    ],
  },
];
const NEW = [
  { value: 'Task', label: 'Task', shortcut: 'T' },
  { value: 'Project', label: 'Project', shortcut: 'P' },
  { value: 'Person', label: 'Person' },
];

/** The bar over an app: where you are, a search in the middle, and what you can start. */
@Component({
  selector: 'app-top-bar',
  imports: [
    Avatar,
    Button,
    DropdownMenu,
    NavigationMenu,
    SearchInput,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div
      fsStack
      [gap]="0"
      style="border: 1px solid var(--fs-border); border-radius: 8px"
    >
      <header
        fsStack
        direction="row"
        [gap]="3"
        align="center"
        wrap
        style="padding: 10px; border-block-end: 1px solid var(--fs-border)"
      >
        <fs-navigation-menu
          label="App"
          [items]="PAGES"
          [value]="page()"
          [collapseBelow]="0"
          (navigate)="$event.event.preventDefault(); page.set($event.value)"
        />
        <div style="flex: 1 1 180px; max-inline-size: 360px; margin-inline: auto">
          <fs-search-input
            placeholder="Search"
            [(value)]="word"
            [aria]="{ 'aria-label': 'Search the app' }"
          />
        </div>
        <div fsStack direction="row" [gap]="3" align="center">
          <button fsButton variant="primary" [fsTrigger]="menu">New</button>
          <fs-dropdown-menu
            #menu
            align="end"
            [items]="NEW"
            (select)="toast.success('' + $event.value + ' made')"
          />
          <fs-avatar name="Hana Seo" size="sm" />
        </div>
      </header>
      <div fsStack align="center" style="padding: 56px 20px">
        <p fsText tone="muted" role="status">
          {{
            word()
              ? 'Looking for ' + word()
              : 'This is the page ' + page()[0]!.toUpperCase() + page().slice(1)
          }}
        </p>
      </div>
    </div>
  `,
})
export class TopBar {
  protected readonly PAGES = PAGES;
  protected readonly NEW = NEW;
  protected readonly toast = toast;
  protected readonly page = signal('plans');
  protected readonly word = signal('');
}
