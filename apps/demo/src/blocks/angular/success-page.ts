import { Component, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CopyButton,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

/** It worked: what was done, the number to keep, and the two things people do next. */
@Component({
  selector: 'app-success-page',
  imports: [
    Button,
    Card,
    CardContent,
    CopyButton,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Heading,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 480px; margin-inline: auto">
      <div fsCardContent>
        <div fsStack [gap]="5">
          <div fsStack [gap]="3" align="center">
            <span
              aria-hidden="true"
              style="display: grid; place-items: center; inline-size: 52px; block-size: 52px; border-radius: 999px; background: color-mix(in oklab, var(--fs-success) 16%, transparent); color: var(--fs-success)"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <div fsStack [gap]="1" align="center">
              <h3 fsHeading [size]="2">The glass is ordered</h3>
              <p fsText tone="muted" style="text-align: center">
                A letter is on its way to hana&#64;example.com.
              </p>
            </div>
          </div>
          <dl fsDataList divided>
            <div fsDataListItem>
              <dt fsDataListLabel>Number</dt>
              <dd fsDataListValue>
                <div fsStack direction="row" [gap]="2" align="center">
                  <span>A-2065</span>
                  &ngsp;
                  <button
                    fsCopyButton
                    value="A-2065"
                    size="xs"
                    variant="ghost"
                  ></button>
                </div>
              </dd>
            </div>
            <div fsDataListItem>
              <dt fsDataListLabel>Arrives</dt>
              <dd fsDataListValue>Tuesday, January 26</dd>
            </div>
            <div fsDataListItem>
              <dt fsDataListLabel>Paid</dt>
              <dd fsDataListValue>€1,820</dd>
            </div>
          </dl>
          <div fsStack [gap]="2">
            <button fsButton variant="primary" (press)="toast('The order opens')">
              See the order
            </button>
            <button fsButton [disabled]="kept()" (press)="kept.set(true)">
              {{ kept() ? 'It is in the calendar' : 'Put the day in the calendar' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SuccessPage {
  protected readonly toast = toast;
  protected readonly kept = signal(false);
}
