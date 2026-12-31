import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Collapsible,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-angular';

const ASKS = [
  {
    id: 'run',
    name: 'To do the work',
    text: 'Your name, address, and the plan of the house.',
    must: true,
  },
  {
    id: 'photo',
    name: 'To show photos',
    text: 'Pictures of the work on our site, without your name.',
    must: false,
  },
  {
    id: 'news',
    name: 'To write to you',
    text: 'Four letters a year. You can stop them in each one.',
    must: false,
  },
];

/** What somebody agrees to, one by one: what has to be, and what is up to them. */
@Component({
  selector: 'app-consent-form',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Checkbox,
    Collapsible,
    Stack,
    Switch,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>What we may do with your data</h3>
        <p fsCardDescription role="status">
          {{
            done()
              ? 'Kept: ' + yes().length + ' of ' + ASKS.length
              : 'You can change this at any time.'
          }}
        </p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          @for (row of ASKS; track row.id) {
            <div fsStack direction="row" [gap]="3" align="center">
              <div fsStack [gap]="0" style="flex: 1">
                <p fsText weight="medium">{{ row.name }}</p>
                <p fsText size="sm" tone="muted">{{ row.text }}</p>
              </div>
              @if (row.must) {
                <span fsBadge size="sm">Has to be</span>
              } @else {
                <fs-switch
                  [checked]="yes().includes(row.id)"
                  [disabled]="done()"
                  (checkedChange)="onChange(row.id, $event)"
                  [aria]="{ 'aria-label': row.name }"
                />
              }
            </div>
          }
          <fs-collapsible label="The whole text">
            We keep your data for ten years, as the law asks for bills. After that it is
            deleted. You can ask for a copy, and for a change, by letter or by mail.
          </fs-collapsible>
          <fs-checkbox
            label="I have read the text"
            [disabled]="done()"
            [(checked)]="read"
          />
        </div>
      </div>
      <div fsCardFooter style="gap: 8px; flex-wrap: wrap; justify-content: flex-end">
        @if (done()) {
          <button fsButton (press)="done.set(false)">Change it</button>
        } @else {
          <button fsButton [disabled]="!read() || all()" (press)="yesToAll()">
            Yes to all
          </button>
          <button
            fsButton
            variant="primary"
            [disabled]="!read()"
            (press)="done.set(true)"
          >
            Keep my choice
          </button>
        }
      </div>
    </div>
  `,
})
export class ConsentForm {
  protected readonly ASKS = ASKS;
  protected readonly yes = signal<readonly string[]>(['run']);
  protected readonly read = signal(false);
  protected readonly done = signal(false);
  protected readonly all = computed(() => this.yes().length === ASKS.length);
  protected readonly onChange = (id: string, on: boolean) => {
    this.yes.set(on ? [...this.yes(), id] : this.yes().filter((one) => one !== id));
  };
  protected readonly yesToAll = () => {
    this.yes.set(ASKS.map(({ id }) => id));
    this.done.set(true);
  };
}
