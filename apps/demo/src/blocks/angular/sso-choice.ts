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
  Text,
} from '@flowact/ui-angular';

/** Your server knows which company has a door of its own. */
const DOORS: Readonly<Record<string, string>> = {
  'portoglass.example': 'Porto Glass',
  'city.example': 'City of Lisbon',
};

/** The address decides how somebody signs in: by the door of the company, a link, or a password. */
@Component({
  selector: 'app-sso-choice',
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
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 400px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Sign in</h3>
        <p fsCardDescription>
          {{ asked() ? email() : 'Start with your address at work.' }}
        </p>
      </div>
      <div fsCardContent>
        @if (!asked()) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Email" required>
                <input fsInput type="email" autocomplete="email" [(value)]="email" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Next</button>
            </div>
          </form>
        } @else {
          <div fsStack [gap]="3">
            @if (way()) {
              <p fsText role="status">{{ way()! }}</p>
            } @else if (door()) {
              <p fsText>{{ door()! }} signs its people in by itself.</p>
              <button
                fsButton
                variant="primary"
                (press)="way.set('On to the door of ' + door()!)"
              >
                Go on with {{ door()! }}
              </button>
            } @else {
              <button fsButton variant="primary" (press)="way.set('Look at your mail')">
                Send me a link
              </button>
              <button fsButton (press)="way.set('Now your password')">
                Use my password
              </button>
            }
            <button fsButton variant="ghost" (press)="back()">Another address</button>
          </div>
        }
      </div>
    </div>
  `,
})
export class SsoChoice {
  protected readonly email = signal('kenji@portoglass.example');
  protected readonly asked = signal(false);
  protected readonly way = signal<string | undefined>(undefined);
  protected readonly door = computed(
    () => DOORS[this.email().split('@')[1]?.toLowerCase() ?? '']
  );
  protected readonly back = () => {
    this.asked.set(false);
    this.way.set(undefined);
  };
  protected readonly submit = () => {
    this.asked.set(true);
  };
}
