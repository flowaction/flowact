import { Component, signal } from '@angular/core';
import {
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  Button,
  DropdownMenu,
  Heading,
  Link,
  Stack,
  Tabs,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const TABS = [
  { value: 'plan', label: 'Plan' },
  { value: 'files', label: 'Files', count: 5 },
  { value: 'people', label: 'People', count: 4 },
];
const MORE = [
  { value: 'Copied', label: 'Make a copy' },
  { value: 'Exported', label: 'Export' },
  { type: 'separator' as const },
  { value: 'Archived', label: 'Archive', tone: 'danger' as const },
];

/** Where you are, what the page is about, and what you can do here. */
@Component({
  selector: 'app-page-header',
  imports: [
    Badge,
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    Button,
    DropdownMenu,
    Heading,
    Link,
    Stack,
    Tabs,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="4">
      <nav fsBreadcrumb>
        <ol fsBreadcrumbList>
          <li fsBreadcrumbItem><a fsLink href="#projects">Projects</a></li>
          <li fsBreadcrumbItem><a fsLink href="#lisbon">Lisbon</a></li>
          <li fsBreadcrumbItem><span aria-current="page">Greenhouse retrofit</span></li>
        </ol>
      </nav>
      <div fsStack direction="row" [gap]="3" justify="between" align="center" wrap>
        <div fsStack [gap]="1">
          <div fsStack direction="row" [gap]="2" align="center" wrap>
            <h3 fsHeading [size]="1">Greenhouse retrofit</h3>
            <span fsBadge tone="success">On time</span>
          </div>
          <p fsText tone="muted">New glass and heating by February 5</p>
        </div>
        <div fsStack direction="row" [gap]="2">
          <button fsButton [fsTrigger]="menu">More</button>
          <fs-dropdown-menu
            #menu
            align="end"
            [items]="MORE"
            (select)="toast($event.value)"
          />
          <button fsButton variant="primary" (press)="toast.success('Link copied')">
            Share
          </button>
        </div>
      </div>
      <fs-tabs label="Project" [items]="TABS" [(value)]="tab" variant="underline" />
    </div>
  `,
})
export class PageHeader {
  protected readonly MORE = MORE;
  protected readonly toast = toast;
  protected readonly TABS = TABS;
  protected readonly tab = signal('plan');
}
