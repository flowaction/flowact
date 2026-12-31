import {
  afterRenderEffect,
  Component,
  signal,
  type ElementRef,
  viewChild,
} from '@angular/core';
import {
  Badge,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  ToggleGroup,
} from '@flowact/ui-angular';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const WAYS = [
  { value: 'auto', label: 'By the room' },
  { value: 'cards', label: 'Cards' },
  { value: 'table', label: 'Table' },
];
const ROWS = ORDERS.slice(0, 5);

/** The same orders as a table where there is room, and as cards where there is none. */
@Component({
  selector: 'app-phone-table',
  imports: [
    Badge,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    ToggleGroup,
  ],
  template: `
    <div #box>
      <div fsStack [gap]="3">
        <fs-toggle-group
          label="Show as"
          size="sm"
          [items]="WAYS"
          [value]="[way()]"
          (valueChange)="showAs($event)"
          variant="segmented"
          [emptiable]="false"
          style="align-self: start"
        />
        @if (way() === 'table' || (way() === 'auto' && wide())) {
          <div fsTableScroll label="Orders">
            <table fsTable style="white-space: nowrap">
              <thead fsTableHeader>
                <tr fsTableRow>
                  <th fsTableHead>Order</th>
                  <th fsTableHead>Customer</th>
                  <th fsTableHead>Day</th>
                  <th fsTableHead>State</th>
                  <th fsTableHead align="end">Sum</th>
                </tr>
              </thead>
              <tbody fsTableBody>
                @for (one of ROWS; track one.id) {
                  <tr fsTableRow>
                    <td fsTableCell>{{ one.id }}</td>
                    <td fsTableCell>{{ one.customer }}</td>
                    <td fsTableCell>{{ dayText(one.day) }}</td>
                    <td fsTableCell>
                      <span fsBadge size="sm" [tone]="TONE[one.state]">
                        {{ one.state }}
                      </span>
                    </td>
                    <td fsTableCell align="end">{{ euros(one.sum) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <ul fsItemList style="display: grid; gap: 8px">
            @for (one of ROWS; track one.id) {
              <li>
                <div fsItem variant="outline" size="sm">
                  <div fsItemContent>
                    <div fsItemTitle>{{ one.customer }}</div>
                    <p fsItemDescription>{{ one.id }}, {{ dayText(one.day) }}</p>
                  </div>
                  <div
                    fsItemActions
                    style="flex-direction: column; align-items: end; gap: 4px"
                  >
                    <p fsText weight="medium">{{ euros(one.sum) }}</p>
                    <span fsBadge size="sm" [tone]="TONE[one.state]">
                      {{ one.state }}
                    </span>
                  </div>
                </div>
              </li>
            }
          </ul>
        }
      </div>
    </div>
  `,
})
export class PhoneTable {
  protected readonly WAYS = WAYS;
  protected readonly ROWS = ROWS;
  protected readonly dayText = dayText;
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly way = signal('auto');
  protected readonly wide = signal(true);
  private readonly box = viewChild<ElementRef<HTMLDivElement>>('box');
  protected readonly showAs = ([next]: string[]) => {
    if (next) this.way.set(next);
  };

  constructor() {
    // The room of the block decides, not the window: it may stand in a narrow column.
    afterRenderEffect((onCleanup) => {
      const look = new ResizeObserver(([entry]) => {
        this.wide.set(entry!.contentRect.width >= 560);
      });
      look.observe(this.box()?.nativeElement!);
      onCleanup(() => look.disconnect());
    });
  }
}
