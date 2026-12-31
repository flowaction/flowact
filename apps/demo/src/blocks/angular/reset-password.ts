import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  Form,
  Input,
  Stack,
} from '@flowact/ui-angular';

/** Three small steps back into an account: the address, the mail, and a new password. */
@Component({
  selector: 'app-reset-password',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Field,
    Form,
    Input,
    Stack,
  ],
  template: `
    <div fsCard style="max-inline-size: 400px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>
          {{
            [
              'Forgot your password?',
              'Look at your mail',
              'A new password',
              'That worked',
            ][step()]
          }}
        </h3>
        <p fsCardDescription role="status">
          {{
            [
              'We send you a link.',
              'If ' + email() + ' has an account, a link is there.',
              'At least 10 characters.',
              'You can sign in with it now.',
            ][step()]
          }}
        </p>
      </div>
      <div fsCardContent>
        @if (step() === 0) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Email" required>
                <input fsInput type="email" autocomplete="email" [(value)]="email" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Send the link</button>
            </div>
          </form>
        }
        @if (step() === 1) {
          <div fsStack [gap]="3">
            <button fsButton variant="primary" (press)="step.set(2)">
              Open the link
            </button>
            <button fsButton variant="ghost" (press)="step.set(0)">
              Another address
            </button>
          </div>
        }
        @if (step() === 2) {
          <form fsForm [onSubmit]="onSubmit">
            <div fsStack [gap]="4">
              <fs-field
                label="New password"
                required
                [error]="
                  short() ? '' + (10 - one().length) + ' more characters' : undefined
                "
              >
                <input
                  fsInput
                  type="password"
                  autocomplete="new-password"
                  [(value)]="one"
                />
              </fs-field>
              <fs-field
                label="Once more"
                required
                [error]="differ() ? 'The two are not the same' : undefined"
              >
                <input
                  fsInput
                  type="password"
                  autocomplete="new-password"
                  [(value)]="two"
                />
              </fs-field>
              <button fsButton type="submit" variant="primary">Keep it</button>
            </div>
          </form>
        }
        @if (step() === 3) {
          <button
            fsButton
            variant="primary"
            (press)="step.set(0); one.set(''); two.set('')"
          >
            Sign in
          </button>
        }
      </div>
    </div>
  `,
})
export class ResetPassword {
  protected readonly step = signal(0);
  protected readonly email = signal('');
  protected readonly one = signal('');
  protected readonly two = signal('');
  protected readonly short = computed(
    () => this.one().length > 0 && this.one().length < 10
  );
  protected readonly differ = computed(
    () => this.two().length > 0 && this.one() !== this.two()
  );
  protected readonly submit = () => {
    this.step.set(1);
  };
  protected readonly onSubmit = () => {
    if (this.one().length >= 10 && this.one() === this.two()) this.step.set(3);
  };
}
