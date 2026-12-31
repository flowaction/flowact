import { Component, computed, effect, signal } from '@angular/core';
import {
  Button,
  Dialog,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Progress,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const LAST = 30;

/** Nobody has done anything for a while. A last minute to stay, then the way back in. */
@Component({
  selector: 'app-session-ending',
  imports: [
    Button,
    Dialog,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Progress,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    @if (left() === 0) {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyTitle>You are signed out</div>
        <div fsEmptyDescription>What you wrote is still here.</div>
        <div fsEmptyActions>
          <button fsButton variant="primary" (press)="left.set(undefined)">
            Sign in again
          </button>
        </div>
      </div>
    } @else {
      <div fsStack [gap]="3" align="center">
        <p fsText tone="muted">
          After 20 minutes without a key or a click, this comes up.
        </p>
        <button fsButton [fsTrigger]="dialog">Skip the 20 minutes</button>
        <fs-dialog
          #dialog
          title="Are you still there?"
          size="sm"
          [closeOnOutsidePress]="false"
          [open]="open()"
          (openChange)="left.set($event ? LAST : undefined)"
        >
          @if (open()) {
            <div fsStack [gap]="4">
              <p fsText>
                You are signed out in {{ left() }}
                {{ left() === 1 ? 'second' : 'seconds' }}, so that nobody else uses your
                account.
              </p>
              <fs-progress
                label="Time left"
                hideLabel
                size="sm"
                [value]="left() ?? 0"
                [max]="LAST"
                [tone]="(left() ?? 0) > 10 ? 'primary' : 'danger'"
              />
              <div fsStack direction="row" [gap]="2" justify="end">
                <button fsButton variant="ghost" (press)="left.set(0)">
                  Sign out now
                </button>
                <button fsButton variant="primary" (press)="left.set(undefined)">
                  Stay signed in
                </button>
              </div>
            </div>
          }
        </fs-dialog>
      </div>
    }
  `,
})
export class SessionEnding {
  protected readonly LAST = LAST;
  protected readonly left = signal<number | undefined>(undefined);
  protected readonly open = computed(
    () => this.left() !== undefined && this.left()! > 0
  );

  constructor() {
    effect((onCleanup) => {
      this.left();
      if (!this.open()) return;
      const timer = setTimeout(() => {
        this.left.update((now) => now! - 1);
      }, 1000);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
