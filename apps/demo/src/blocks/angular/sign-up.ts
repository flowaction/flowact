import { Component, computed, effect, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Field,
  Form,
  Input,
  Stack,
  toast,
} from '@flowact/ui-angular';

const strong = (is: string) => is.length >= 10;

/** A new account in one card: what is needed, and what happens after. */
@Component({
  selector: 'app-sign-up',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Checkbox,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Field,
    Form,
    Input,
    Stack,
  ],
  template: `
    <div fsCard style="max-inline-size: 400px; margin-inline: auto">
      @if (sent()) {
        <div fsCardContent>
          <div fsEmpty style="margin-inline: auto">
            <div fsEmptyTitle>Look at your mail</div>
            <div fsEmptyDescription>
              We wrote to {{ email() }}. The link works for one hour.
            </div>
            <div fsEmptyActions>
              <button fsButton (press)="toast('Sent again')">Send it again</button>
              <button fsButton variant="ghost" (press)="sent.set(false)">
                Another address
              </button>
            </div>
          </div>
        </div>
      } @else {
        <div fsCardHeader>
          <h3 fsCardTitle>Make an account</h3>
          <p fsCardDescription>Free for thirty days. No card needed.</p>
        </div>
        <div fsCardContent>
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Your name" name="name" required>
                <input fsInput autocomplete="name" />
              </fs-field>
              <fs-field
                label="Email"
                required
                [error]="
                  taken() ? 'This address has an account. Sign in instead.' : undefined
                "
              >
                <input fsInput type="email" autocomplete="email" [(value)]="email" />
              </fs-field>
              <fs-field
                label="Password"
                required
                [error]="
                  word() && !strong(word())
                    ? '' + (10 - word().length) + ' more characters'
                    : undefined
                "
                description="At least 10 characters"
              >
                <input
                  fsInput
                  type="password"
                  autocomplete="new-password"
                  [(value)]="word"
                />
              </fs-field>
              <fs-checkbox
                label="I have read the terms"
                required
                [(checked)]="agreed"
              />
              <button
                fsButton
                type="submit"
                variant="primary"
                [loading]="busy()"
                [disabled]="!agreed()"
              >
                Make the account
              </button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
})
export class SignUp {
  protected readonly toast = toast;
  protected readonly strong = strong;
  protected readonly email = signal('');
  protected readonly word = signal('');
  protected readonly agreed = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly taken = computed(
    () => this.email().trim().toLowerCase() === 'hana@example.com'
  );
  protected readonly submit = () => {
    this.busy.set(!this.taken() && strong(this.word()));
  };

  constructor() {
    effect((onCleanup) => {
      if (!this.busy()) return;
      const timer = setTimeout(() => {
        this.busy.set(false);
        this.sent.set(true);
      }, 900);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
