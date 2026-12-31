import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  CheckboxGroup,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
  type ChoiceItem,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const OFFERS = [
  { id: 'porto', name: 'Porto Glass', price: 12_600, days: 9, years: 10, sets: 'Yes' },
  { id: 'nord', name: 'Nord Fenster', price: 13_900, days: 5, years: 15, sets: 'Yes' },
  { id: 'alba', name: 'Alba Vetro', price: 11_200, days: 21, years: 5, sets: 'No' },
];
type Offer = (typeof OFFERS)[number];
const ROWS: readonly {
  name: string;
  text: (offer: Offer) => string;
  rank?: (offer: Offer) => number;
}[] = [
  { name: 'Price', text: (one) => euros(one.price), rank: (one) => -one.price },
  { name: 'Delivery', text: (one) => `${one.days} days`, rank: (one) => -one.days },
  { name: 'Guarantee', text: (one) => `${one.years} years`, rank: (one) => one.years },
  { name: 'They set it in', text: (one) => one.sets },
];

/** Pick two or three offers and read them side by side. What is best in a row is marked. */
@Component({
  selector: 'app-compare-table',
  imports: [
    Badge,
    Button,
    CheckboxGroup,
    Stack,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsStack direction="row" [gap]="5" align="center" wrap>
        <fs-checkbox-group label="Offers" [items]="offersItems" [(value)]="picked" />
        <fs-switch label="Only what differs" [(checked)]="only" />
      </div>
      @if (shown().length > 1) {
        <div fsTableScroll label="Offers side by side">
          <table fsTable style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                <th fsTableHead>Offer</th>
                @for (row of shown(); track row.id) {
                  <th fsTableHead>{{ row.name }}</th>
                }
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (row of rows(); track row.name) {
                @let best = bestOf(row.rank!);
                <tr fsTableRow>
                  <td fsTableCell>{{ row.name }}</td>
                  @for (one of shown(); track one.id) {
                    <td fsTableCell>
                      {{ row.text(one) }}&ngsp;
                      @if (row.rank && row.rank(one) === best) {
                        <span fsBadge size="sm" tone="success">Best</span>
                      }
                    </td>
                  }
                </tr>
              }
              <tr fsTableRow>
                <td fsTableCell></td>
                @for (row of shown(); track row.id) {
                  <td fsTableCell>
                    <button
                      fsButton
                      size="sm"
                      (press)="toast.success('' + row.name + ' gets the order')"
                      [attr.aria-label]="'Take it: ' + row.name"
                    >
                      Take it
                    </button>
                  </td>
                }
              </tr>
            </tbody>
          </table>
        </div>
      } @else {
        <p fsText tone="muted">Pick two offers to compare them.</p>
      }
    </div>
  `,
})
export class CompareTable {
  protected readonly toast = toast;
  protected readonly picked = signal<readonly string[]>(['porto', 'nord']);
  protected readonly only = signal(false);
  protected readonly shown = computed(() =>
    OFFERS.filter(({ id }) => this.picked().includes(id))
  );
  protected readonly rows = computed(() =>
    ROWS.filter(({ text }) => !this.only() || new Set(this.shown().map(text)).size > 1)
  );
  protected readonly offersItems: readonly ChoiceItem[] = OFFERS.map(
    ({ id, name }) => ({ value: id, label: name })
  );
  protected readonly bestOf = (
    rank: (offer: {
      id: string;
      name: string;
      price: number;
      days: number;
      years: number;
      sets: string;
    }) => number
  ) => rank && Math.max(...this.shown().map(rank));
}
