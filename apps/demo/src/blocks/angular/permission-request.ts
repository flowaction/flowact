import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  Heading,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

type State = 'ask' | 'yes' | 'no';
const WORDS = {
  ask: [
    'Hear when a task is yours',
    'We send a message when somebody gives you a task, and at no other time. Your browser asks once.',
  ],
  yes: ['Messages are on', 'You hear about new tasks, even when this page is closed.'],
  no: [
    'Your browser said no',
    'It does not ask twice. Open the lock beside the address, choose Notifications, then Allow.',
  ],
} as const;

/** Before the browser asks, say what for. And what to do when the answer was no. */
@Component({
  selector: 'app-permission-request',
  imports: [Badge, Button, Card, CardContent, Dialog, Heading, Stack, Text, Trigger],
  template: `
    <div fsCard style="max-inline-size: 460px; margin-inline: auto">
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack [gap]="2" role="status">
            <div fsStack direction="row" [gap]="2" align="center">
              <h3 fsHeading [size]="3">{{ title() }}</h3>
              @if (status() !== 'ask') {
                <span fsBadge [tone]="status() === 'yes' ? 'success' : 'danger'">
                  {{ status() === 'yes' ? 'On' : 'Off' }}
                </span>
              }
            </div>
            <p fsText>{{ text() }}</p>
          </div>
          <div fsStack direction="row" [gap]="2" wrap>
            @if (status() === 'ask') {
              <button fsButton variant="primary" [fsTrigger]="dialog">
                Turn messages on
              </button>
              <fs-dialog
                #dialog
                title="The browser asks"
                description="Here your app calls Notification.requestPermission()."
                size="sm"
                [(open)]="asking"
              >
                <div fsStack direction="row" [gap]="2" justify="end">
                  <button fsButton (press)="answer('no')">Block</button>
                  <button fsButton variant="primary" (press)="answer('yes')">
                    Allow
                  </button>
                </div>
              </fs-dialog>
              <button
                fsButton
                variant="ghost"
                (press)="toast('We ask again next week')"
              >
                Not now
              </button>
            }
            @if (status() !== 'ask') {
              <button fsButton (press)="status.set('ask')">
                {{ status() === 'yes' ? 'Turn them off' : 'I have changed it' }}
              </button>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PermissionRequest {
  protected readonly toast = toast;
  protected readonly status = signal<State>('ask');
  protected readonly asking = signal(false);
  protected readonly title = computed(() => WORDS[this.status()][0]);
  protected readonly text = computed(() => WORDS[this.status()][1]);
  protected readonly answer = (next: State) => {
    this.status.set(next);
    this.asking.set(false);
  };
}
