/** UI kit display parts, Angular: ui-parts-tree.ts written out as a template, since directives are picked at compile time. */
import { Alert, AlertDescription, AlertTitle, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, ButtonGroup, ButtonLink, Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardTitle, Columns, Container, Empty, EmptyActions, EmptyDescription, EmptyTitle, Heading, Icon, Kbd, KbdGroup, Link, Separator, Skeleton, Spinner, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, VisuallyHidden } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { mountPage } from './ui-basics-setup.ts';
import { MONTHS } from './ui-parts-tree.ts';

@Component({
  selector: 'fs-ui-parts',
  imports: [Alert, AlertDescription, AlertTitle, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, ButtonGroup, ButtonLink, Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardTitle, Columns, Container, Empty, EmptyActions, EmptyDescription, EmptyTitle, Heading, Icon, Kbd, KbdGroup, Link, Separator, Skeleton, Spinner, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, VisuallyHidden],
  template: `<main class="ui-basics">
    <div fsContainer>
      <div fsStack [gap]="6">
        <nav fsBreadcrumb>
          <ol fsBreadcrumbList>
            <li fsBreadcrumbItem>
              <a fsLink href="#">Projects</a>
            </li>
            <li fsBreadcrumbItem>
              <p fsText aria-current="page">Site build</p>
            </li>
          </ol>
        </nav>
        <h2 fsHeading [size]="2">Site build</h2>
        <p fsText tone="muted" [clamp]="2">Everything on this page is one element from the parts table, drawn the same way in four frameworks.</p>
        <div fsStack direction="row" [gap]="2" wrap align="center">
          <button fsButton variant="primary">primary</button>
          <button fsButton variant="secondary">secondary</button>
          <button fsButton variant="outline">outline</button>
          <button fsButton variant="ghost">ghost</button>
          <button fsButton variant="link">link</button>
          <button fsButton variant="primary" tone="danger">Delete</button>
          <button fsButton tone="danger">Remove</button>
          <button fsButton loading>Saving</button>
          <button fsButton size="xs">xs</button>
          <button fsButton size="sm">sm</button>
          <button fsButton size="md">md</button>
          <button fsButton size="lg">lg</button>
          <a fsButtonLink href="#" variant="outline">A link</a>
          <div fsButtonGroup aria-label="Range">
            <button fsButton>Day</button>
            <button fsButton>Week</button>
            <button fsButton>Month</button>
          </div>
          <span fsSpinner></span>
          <kbd fsKbdGroup>
            <kbd fsKbd>Ctrl</kbd>
            <kbd fsKbd>K</kbd>
          </kbd>
        </div>
        <div fsStack direction="row" [gap]="2" wrap>
          <span fsBadge>Draft</span>
          <span fsBadge tone="primary">New</span>
          <span fsBadge tone="success">success</span>
          <span fsBadge tone="warning">warning</span>
          <span fsBadge tone="danger">danger</span>
          <span fsBadge tone="info">info</span>
          <span fsBadge tone="success" variant="outline">success</span>
          <span fsBadge tone="warning" variant="outline">warning</span>
          <span fsBadge tone="danger" variant="outline">danger</span>
          <span fsBadge tone="info" variant="outline">info</span>
          <span fsBadge tone="success" variant="solid" size="sm">success</span>
          <span fsBadge tone="warning" variant="solid" size="sm">warning</span>
          <span fsBadge tone="danger" variant="solid" size="sm">danger</span>
          <span fsBadge tone="info" variant="solid" size="sm">info</span>
        </div>
        <div fsSeparator>or</div>
        <div fsColumns [columns]="{'base':1,'md':2}" [gap]="4">
          <div fsCard>
            <div fsCardHeader>
              <h3 fsCardTitle>Foundation</h3>
              <p fsCardDescription>Starts on Monday</p>
              <div fsCardAction>
                <button fsButton size="sm">Edit</button>
              </div>
            </div>
            <div fsCardContent>
              <p fsText>Three people, two weeks.</p>
            </div>
            <div fsCardFooter>
              <button fsButton variant="primary">Start</button>
            </div>
          </div>
          <div fsStack [gap]="2">
            <div fsAlert tone="success">
              <div fsAlertTitle>A success message</div>
              <div fsAlertDescription>What happened and what to do next.</div>
            </div>
            <div fsAlert tone="warning">
              <div fsAlertTitle>A warning message</div>
              <div fsAlertDescription>What happened and what to do next.</div>
            </div>
            <div fsAlert tone="danger">
              <div fsAlertTitle>A danger message</div>
              <div fsAlertDescription>What happened and what to do next.</div>
            </div>
            <div fsAlert tone="info" live="polite">
              <div fsAlertTitle>A info message</div>
              <div fsAlertDescription>What happened and what to do next.</div>
            </div>
          </div>
        </div>
        <div fsTableScroll label="Tasks">
          <table fsTable>
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead sort="ascending">Task</th>
                <th fsTableHead align="end">Hours</th>
              </tr>
            </thead>
            <tbody fsTableBody>
              <tr fsTableRow selected>
                <td fsTableCell>Dig</td>
                <td fsTableCell align="end">12</td>
              </tr>
              <tr fsTableRow>
                <td fsTableCell>Pour</td>
                <td fsTableCell align="end">8</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div fsColumns [columns]="2" [gap]="4">
          <div fsEmpty>
            <div fsEmptyTitle>No tasks yet</div>
            <div fsEmptyDescription>Add the first one to see the plan.</div>
            <div fsEmptyActions>
              <button fsButton variant="primary">Add task</button>
            </div>
          </div>
          <div fsStack [gap]="2">
            <div fsSkeleton></div>
            <div fsSkeleton></div>
            <div fsSkeleton shape="circle"></div>
            <div fsSkeleton><p fsText>Not here yet</p></div>
          </div>
        </div>
        <div fsStack [direction]="{'base':'column','md':'row'}" [gap]="4">
          <p fsText>Side one</p>
          <p fsText>Side two</p>
        </div>
        <div fsStack direction="row" [gap]="2" align="center">
          <span fsIcon label="Starred">\u2605</span>
          <span fsIcon>\u2606</span>
          <span fsSpinner label="Saving the plan"></span>
          <span fsSpinner label=""></span>
          <span fsVisuallyHidden>Only read out</span>
          <a fsLink href="#docs">Docs</a>
        </div>
        <div fsCard>
          <div fsCardContent>
            <div fsStack [gap]="2" align="start">
              <a fsCardLink href="#plan">Open the plan</a>
              <p fsText>The whole card opens it.</p>
              <button fsButton>Pin</button>
            </div>
          </div>
        </div>
        <div fsTableScroll label="Periods">
          <table fsTable>
            <thead fsTableHeader>
              <tr fsTableRow>
                @for (month of months; track month) {<th fsTableHead>{{ month }}</th>}
              </tr>
            </thead>
            <tbody fsTableBody>
              <tr fsTableRow>
                @for (month of months; track month) {<td fsTableCell>8</td>}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <a fsBadge tone="info" href="#badge">A badge that is a link</a>
  </main>`,
})
export class PageComponent {
  readonly months = MONTHS;
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
