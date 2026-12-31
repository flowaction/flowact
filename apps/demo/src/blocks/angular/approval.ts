import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Stack,
  Text,
  VisuallyHidden,
} from '@flowact/ui-angular';

const CHANGES = [
  ['Supplier', 'Lyon', 'Porto'],
  ['Delivery', 'January 22', 'January 18'],
  ['Price', '1,640 euros', '1,820 euros'],
] as const;

/** An assistant wants to do something. You see what changes, and it waits for your word. */
@Component({
  selector: 'app-approval',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Stack,
    Text,
    VisuallyHidden,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Order the glass from Porto?</h3>
        <p fsCardDescription>
          The assistant found an earlier delivery. Nothing is ordered yet.
        </p>
      </div>
      <div fsCardContent>
        <dl fsDataList divided>
          @for (row of CHANGES; track row[0]) {
            <div fsDataListItem>
              <dt fsDataListLabel>{{ row[0] }}</dt>
              <dd fsDataListValue>
                <div fsStack direction="row" [gap]="2" wrap>
                  <s fsText tone="muted">
                    <span fsVisuallyHidden>Was</span>
                    {{ row[1] }}
                  </s>
                  <p fsText weight="medium">
                    <span fsVisuallyHidden>Becomes</span>
                    {{ row[2] }}
                  </p>
                </div>
              </dd>
            </div>
          }
        </dl>
      </div>
      <div fsCardFooter role="status" style="gap: 8px">
        @if (said()) {
          <span fsBadge [tone]="said()! === 'yes' ? 'success' : 'info'">
            {{ said()! === 'yes' ? 'Ordered' : 'Not ordered' }}
          </span>
          <button fsButton variant="ghost" (press)="said.set(undefined)">
            Ask me again
          </button>
        } @else {
          <button fsButton variant="primary" (press)="said.set('yes')">Order it</button>
          <button fsButton (press)="said.set('no')">Keep Lyon</button>
        }
      </div>
    </div>
  `,
})
export class Approval {
  protected readonly CHANGES = CHANGES;
  protected readonly said = signal<'yes' | 'no' | undefined>(undefined);
}
