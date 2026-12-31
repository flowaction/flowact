import { Component, effect, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  OtpInput,
  Stack,
  Text,
} from '@flowact/ui-angular';

const RIGHT = '482917';

/** Six digits from an email: a wrong code says so, and a new one can be sent after a while. */
@Component({
  selector: 'app-verification-code',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    OtpInput,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 400px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>{{ status() === 'in' ? 'You are in' : 'Check your email' }}</h3>
        <p fsCardDescription>
          {{
            status() === 'in'
              ? 'This device stays signed in for 30 days.'
              : 'We sent six digits to clara@example.com. Here they are ' + RIGHT + '.'
          }}
        </p>
      </div>
      <div fsCardContent>
        @if (status() === 'in') {
          <button fsButton (press)="status.set('open'); code.set('')">
            Start again
          </button>
        } @else {
          <div fsStack [gap]="4">
            <fs-otp-input
              [groups]="[3, 3]"
              [length]="6"
              [value]="code()"
              (valueChange)="code.set($event); status.set('open')"
              (complete)="check($event)"
              [invalid]="status() === 'wrong'"
              [aria]="{ 'aria-label': 'Code from the email' }"
            />
            @if (status() === 'wrong') {
              <p fsText tone="danger" size="sm" role="alert">
                That code is not right. Look for the newest email.
              </p>
            }
            <div fsStack direction="row" [gap]="2" align="center" wrap>
              <button
                fsButton
                size="sm"
                [disabled]="wait() > 0"
                (press)="wait.set(20); code.set(''); status.set('open')"
              >
                Send a new code
              </button>
              @if (wait() > 0) {
                <p fsText tone="muted" size="sm">in {{ wait() }} seconds</p>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class VerificationCode {
  protected readonly RIGHT = RIGHT;
  protected readonly code = signal('');
  protected readonly status = signal<'open' | 'wrong' | 'in'>('open');
  protected readonly wait = signal(20);
  protected readonly check = (typed: string) => {
    this.status.set(typed === RIGHT ? 'in' : 'wrong');
  };

  constructor() {
    effect((onCleanup) => {
      if (!this.wait()) return;
      const timer = setTimeout(() => {
        this.wait.set(this.wait() - 1);
      }, 1000);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
