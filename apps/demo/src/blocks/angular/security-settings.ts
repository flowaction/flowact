import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CopyButton,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  OtpInput,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const DEVICES = [
  { id: 1, name: 'Laptop, Lisbon', when: 'This device', here: true },
  { id: 2, name: 'Phone, Lisbon', when: 'An hour ago', here: false },
  { id: 3, name: 'Tablet, Porto', when: '12 days ago', here: false },
];

/** How the account is kept safe: a second step, and every device that is signed in. */
@Component({
  selector: 'app-security-settings',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    CopyButton,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    OtpInput,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="5" style="max-inline-size: 640px; margin-inline: auto">
      <div fsCard>
        <div fsCardHeader>
          <h3 fsCardTitle>A second step</h3>
          <p fsCardDescription>A code from your phone, besides the password.</p>
        </div>
        <div fsCardContent>
          <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
            <span fsBadge role="status" [tone]="second() ? 'success' : 'warning'">
              {{ second() ? 'On' : 'Off' }}
            </span>
            <button
              fsButton
              [variant]="second() ? 'outline' : 'primary'"
              (press)="onPress()"
              [fsTrigger]="dialog"
            >
              {{ second() ? 'Turn it off' : 'Turn it on' }}
            </button>
            <fs-dialog
              #dialog
              title="Turn on the second step"
              size="sm"
              [open]="asking()"
              (openChange)="asking.set($event); wrong.set(false)"
            >
              @if (asking()) {
                <div fsStack [gap]="4">
                  <p fsText>
                    Write this key in the app on your phone, then the six digits it
                    shows.
                  </p>
                  <div fsStack direction="row" [gap]="2" align="center">
                    <p fsText weight="medium">K7QP 2M4X 9TBD</p>
                    <button fsCopyButton value="K7QP2M4X9TBD" size="sm"></button>
                  </div>
                  <fs-otp-input
                    [length]="6"
                    [invalid]="wrong()"
                    (complete)="sixDigits($event)"
                    [aria]="{ 'aria-label': 'Six digits' }"
                  />
                  <p
                    fsText
                    size="sm"
                    role="status"
                    [tone]="wrong() ? 'danger' : 'muted'"
                  >
                    {{
                      wrong()
                        ? 'That is not the code. Look at the app again.'
                        : 'Here, 123456 works.'
                    }}
                  </p>
                </div>
              }
            </fs-dialog>
          </div>
        </div>
      </div>
      <div fsCard>
        <div fsCardHeader><h3 fsCardTitle>Where you are signed in</h3></div>
        <div fsCardContent>
          <div fsStack [gap]="3">
            <ul fsItemList divided>
              @for (row of devices(); track row.id) {
                <li>
                  <div fsItem size="sm">
                    <div fsItemContent>
                      <div fsItemTitle>{{ row.name }}</div>
                      <p fsItemDescription>{{ row.when }}</p>
                    </div>
                    @if (!row.here) {
                      <div fsItemActions>
                        <button
                          fsButton
                          size="sm"
                          [attr.aria-label]="'Sign out: ' + row.name"
                          (press)="
                            devices.set(devices().filter((one) => one.id !== row.id))
                          "
                        >
                          Sign out
                        </button>
                      </div>
                    }
                  </div>
                </li>
              }
            </ul>
            <button
              fsButton
              [disabled]="devices().length < 2"
              (press)="signOutEverywhere()"
            >
              Sign out everywhere else
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SecuritySettings {
  protected readonly second = signal(false);
  protected readonly asking = signal(false);
  protected readonly devices = signal(DEVICES);
  protected readonly wrong = signal(false);
  protected readonly sixDigits = (code: string) =>
    code === '123456'
      ? (this.second.set(true), this.asking.set(false))
      : this.wrong.set(true);
  protected readonly onPress = () => {
    if (this.second()) this.second.set(false);
  };
  protected readonly signOutEverywhere = () => {
    this.devices.set(this.devices().filter(({ here }) => here));
  };
}
