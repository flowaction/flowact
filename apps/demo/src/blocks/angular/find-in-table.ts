import { Component, computed, signal, type ElementRef, viewChild } from '@angular/core';
import {
  Button,
  SearchInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-angular';
import { euros, type Order, ORDERS } from './orders.ts';

const ROWS = ORDERS.slice(0, 9);
const cells = (one: Order) => [
  one.id,
  one.customer,
  one.region,
  one.state,
  euros(one.sum),
];

/** Look for a word in all cells and step from one to the next. */
@Component({
  selector: 'app-find-in-table',
  imports: [
    Button,
    SearchInput,
    Stack,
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
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <div style="inline-size: 240px">
          <fs-search-input
            [value]="word()"
            (valueChange)="word.set($event); at.set(0)"
            [aria]="{ 'aria-label': 'Find in the table' }"
          />
        </div>
        <p fsText size="sm" tone="muted" role="status">
          {{
            look()
              ? found().length
                ? '' + (at() + 1) + ' of ' + found().length
                : 'Not found'
              : ''
          }}
        </p>
        <button fsButton size="sm" [disabled]="!found().length" (press)="go(-1)">
          Back</button
        ><button fsButton size="sm" [disabled]="!found().length" (press)="go(1)">
          Next
        </button>
      </div>
      <div #box>
        <div fsTableScroll label="Orders" style="max-block-size: 260px">
          <table fsTable sticky style="white-space: nowrap">
            <thead fsTableHeader>
              <tr fsTableRow>
                @for (head of ['Order', 'Customer', 'Region', 'State']; track head) {
                  <th fsTableHead>{{ head }}</th>
                }
                <th fsTableHead align="end">Sum</th>
              </tr>
            </thead>
            <tbody fsTableBody>
              @for (one of ROWS; track one.id) {
                <tr fsTableRow>
                  @for (text of cells(one); track $index; let i = $index) {
                    <td
                      fsTableCell
                      [attr.data-cell]="'' + one.id + ' ' + i"
                      [align]="i === 4 ? 'end' : 'start'"
                    >
                      @if ((look() ? text.toLowerCase().indexOf(look()) : -1) < 0) {
                        {{ text }}
                      } @else {
                        {{
                          text.slice(
                            0,
                            look() ? text.toLowerCase().indexOf(look()) : -1
                          )
                        }}<mark
                          style="border-radius: 2px; color: inherit"
                          [style.background]="
                            'color-mix(in oklab, var(--fs-primary) ' +
                            (here() === '' + one.id + ' ' + i ? 45 : 18) +
                            '%, transparent)'
                          "
                          >{{
                            text.slice(
                              look() ? text.toLowerCase().indexOf(look()) : -1,
                              (look() ? text.toLowerCase().indexOf(look()) : -1) +
                                look().length
                            )
                          }}</mark
                        >{{
                          text.slice(
                            (look() ? text.toLowerCase().indexOf(look()) : -1) +
                              look().length
                          )
                        }}
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class FindInTable {
  protected readonly ROWS = ROWS;
  protected readonly cells = cells;
  protected readonly word = signal('no');
  protected readonly at = signal(0);
  private readonly box = viewChild<ElementRef<HTMLDivElement>>('box');
  protected readonly look = computed(() => this.word().trim().toLowerCase());
  protected readonly found = computed(() =>
    this.look()
      ? ROWS.flatMap((one) =>
          cells(one).flatMap((text, i) =>
            text.toLowerCase().includes(this.look()) ? [`${one.id} ${i}`] : []
          )
        )
      : []
  );
  protected readonly here = computed(() => this.found()[this.at()]);
  protected readonly go = (step: number) => {
    const foundBefore = this.found();
    const next = (this.at() + step + foundBefore.length) % foundBefore.length;
    this.at.set(next);
    this.box()
      ?.nativeElement?.querySelector(`[data-cell="${foundBefore[next]}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
