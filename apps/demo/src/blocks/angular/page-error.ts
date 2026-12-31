import { Component, signal } from '@angular/core';
import {
  Button,
  CopyButton,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Kbd,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const CODE = 'plan-504-7f21';

/** A page that did not load: what happened, what still works, and what to tell the people who help. */
@Component({
  selector: 'app-page-error',
  imports: [
    Button,
    CopyButton,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Kbd,
    Stack,
    Text,
  ],
  template: `
    @if (tries() > 1) {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyTitle>The plan is here again</div>
        <div fsEmptyDescription>Nothing you wrote was lost.</div>
        <div fsEmptyActions>
          <button fsButton (press)="tries.set(0)">Break it again</button>
        </div>
      </div>
    } @else {
      <div fsEmpty role="alert" style="margin-inline: auto">
        <div fsEmptyTitle>The plan did not load</div>
        <div fsEmptyDescription>
          {{
            tries()
              ? 'The server still does not answer. Try once more.'
              : 'The server took too long to answer. Your changes are kept on this device.'
          }}
        </div>
        <div fsEmptyActions>
          <button fsButton variant="primary" [loading]="busy()" (press)="again()">
            Try again
          </button>
          <button fsButton (press)="toast('The copy of 14:10 opens')">
            Open the last copy
          </button>
        </div>
        <div fsStack direction="row" [gap]="2" align="center" justify="center">
          <p fsText tone="muted" size="sm">Tell us this code</p>
          <kbd fsKbd>{{ CODE }}</kbd>
          <button fsCopyButton [value]="CODE" size="sm"></button>
        </div>
      </div>
    }
  `,
})
export class PageError {
  protected readonly toast = toast;
  protected readonly CODE = CODE;
  protected readonly tries = signal(0);
  protected readonly busy = signal(false);
  protected readonly again = async () => {
    this.busy.set(true);
    await new Promise((done) => setTimeout(done, 700));
    this.busy.set(false);
    this.tries.set(this.tries() + 1);
  };
}
