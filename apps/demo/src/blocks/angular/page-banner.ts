import { Component, computed, signal } from '@angular/core';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Button,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const NEWS = [
  {
    id: 'stop',
    tone: 'warning',
    title: 'Closed for an hour on Sunday',
    text: 'From 06:00 to 07:00 nobody can sign in.',
    act: 'Remind me',
  },
  {
    id: 'new',
    tone: 'info',
    title: 'Plans can be printed',
    text: 'Open a plan, then Export.',
    act: 'Try it',
  },
  {
    id: 'end',
    tone: 'danger',
    title: 'Your trial ends in three days',
    text: 'After that you can read, but not change.',
    act: 'Choose a plan',
  },
] as const;

/** News for everyone over a page, one at a time, that stays away once it is closed. */
@Component({
  selector: 'app-page-banner',
  imports: [Alert, AlertActions, AlertDescription, AlertTitle, Button, Stack, Text],
  template: `
    <div
      fsStack
      [gap]="0"
      style="border: 1px solid var(--fs-border); border-radius: 10px; overflow: hidden"
    >
      @if (one()) {
        <div fsAlert [tone]="one()!.tone" style="border-radius: 0">
          <div fsAlertTitle>{{ one()!.title }}</div>
          <div fsAlertDescription>{{ one()!.text }}</div>
          <div fsAlertActions>
            @if (shown().length > 1) {
              <button
                fsButton
                size="sm"
                variant="ghost"
                (press)="at.set((at() + 1) % shown().length)"
              >
                {{ text() }} of {{ shown().length }}, next
              </button>
            }
            <button fsButton size="sm" (press)="toast(one()!.title)">
              {{ one()!.act }}
            </button>
            <button fsButton size="sm" variant="ghost" (press)="close()">Close</button>
          </div>
        </div>
      }
      <div fsStack [gap]="3" align="center" style="padding: 48px 20px">
        <p fsText tone="muted">Your page goes on here.</p>
        @if (!shown().length) {
          <button fsButton size="sm" (press)="showTheNews()">
            Show the news again
          </button>
        }
      </div>
    </div>
  `,
})
export class PageBanner {
  protected readonly toast = toast;
  protected readonly left = signal<readonly string[]>(NEWS.map(({ id }) => id));
  protected readonly at = signal(0);
  protected readonly shown = computed(() =>
    NEWS.filter(({ id }) => this.left().includes(id))
  );
  protected readonly one = computed(
    () => this.shown()[Math.min(this.at(), this.shown().length - 1)]
  );
  protected readonly close = () => {
    this.left.set(this.left().filter((id) => id !== this.one()!.id));
    this.at.set(0);
  };
  protected readonly text = computed(
    () => Math.min(this.at(), this.shown().length - 1) + 1
  );
  protected readonly showTheNews = () => {
    this.left.set(NEWS.map(({ id }) => id));
  };
}
