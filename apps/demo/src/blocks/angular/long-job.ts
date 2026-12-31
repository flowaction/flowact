import { Component, computed, effect, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Progress,
  ProgressCircle,
  Stack,
  Text,
  Trace,
  TraceStep,
} from '@flowact/ui-angular';

const STEPS = [
  'Read the file',
  'Check 2,400 rows',
  'Look for doubles',
  'Write the customers',
];

/** Work that takes minutes: how far, how long still, what it does now, and a way to leave it. */
@Component({
  selector: 'app-long-job',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
    Progress,
    ProgressCircle,
    Stack,
    Text,
    Trace,
    TraceStep,
  ],
  template: `
    @if (status() === 'away' && !over()) {
      <div
        fsStack
        direction="row"
        [gap]="3"
        align="center"
        style="max-inline-size: 520px; margin-inline: auto; padding: 12px; border: 1px solid var(--fs-border); border-radius: 8px"
      >
        <fs-progress-circle
          label="Import of the customers"
          size="sm"
          [value]="done()"
        />
        <p fsText style="flex: 1">Importing, {{ done() }}%</p>
        <button fsButton size="sm" (press)="status.set('runs')">Show it</button>
      </div>
    } @else {
      <div fsCard style="max-inline-size: 520px; margin-inline: auto">
        <div fsCardHeader>
          <h3 fsCardTitle>Import of the customers</h3>
          <p fsCardDescription role="status">
            {{
              over()
                ? '2,388 are in, 12 were there already'
                : status() === 'stopped'
                  ? 'Stopped. Nothing was changed.'
                  : 'About ' +
                    left() +
                    ' ' +
                    (left() === 1 ? 'second' : 'seconds') +
                    ' left'
            }}
          </p>
        </div>
        <div fsCardContent>
          <div fsStack [gap]="4">
            <fs-progress
              label="How far it is"
              [value]="done()"
              showValue
              [tone]="
                over() ? 'success' : status() === 'stopped' ? 'danger' : 'primary'
              "
            />
            <ol fsTrace>
              @for (label of STEPS; track label; let i = $index) {
                <li
                  fsTraceStep
                  [label]="label"
                  [state]="
                    over() || i < at()
                      ? 'done'
                      : i > at() || status() === 'stopped'
                        ? 'pending'
                        : 'running'
                  "
                ></li>
              }
            </ol>
          </div>
        </div>
        <div fsCardFooter style="gap: 8px; justify-content: flex-end">
          @if (over() || status() === 'stopped') {
            <button fsButton (press)="again()">Run it again</button>
          } @else {
            <button fsButton variant="ghost" (press)="status.set('stopped')">
              Stop
            </button>
            <button fsButton (press)="status.set('away')">
              Go on in the background
            </button>
          }
        </div>
      </div>
    }
  `,
})
export class LongJob {
  protected readonly STEPS = STEPS;
  protected readonly done = signal(8);
  protected readonly status = signal<'runs' | 'stopped' | 'away'>('runs');
  protected readonly over = computed(() => this.done() >= 100);
  protected readonly at = computed(() =>
    Math.min(STEPS.length - 1, Math.floor(this.done() / 25))
  );
  protected readonly left = computed(() => Math.ceil((100 - this.done()) / 8));
  protected readonly again = () => {
    this.done.set(0);
    this.status.set('runs');
  };

  constructor() {
    // Stands in for the news from your server.
    effect((onCleanup) => {
      this.done();
      if (this.status() === 'stopped' || this.over()) return;
      const timer = setTimeout(() => {
        this.done.set(Math.min(100, this.done() + 4));
      }, 500);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
