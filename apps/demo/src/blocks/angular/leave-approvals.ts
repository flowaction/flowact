import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  Empty,
  EmptyActions,
  EmptyTitle,
  Field,
  Form,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Tabs,
  Textarea,
  toast,
  type FormValues,
} from '@flowact/ui-angular';

interface Ask {
  readonly who: string;
  readonly days: string;
  readonly note: string;
  readonly said?: 'yes' | 'no';
  readonly why?: string;
}
const FIRST: readonly Ask[] = [
  { who: 'Ola Berg', days: 'February 8 to 12', note: 'Nobody else is away' },
  {
    who: 'Ruth Okafor',
    days: 'February 11 to 19',
    note: 'Ola is away for two of the days',
  },
  { who: 'Kenji Arai', days: 'January 28', note: 'The glass is due that day' },
];

/** Requests that wait for you: say yes, or no with a reason. */
@Component({
  selector: 'app-leave-approvals',
  imports: [
    Avatar,
    Badge,
    Button,
    Dialog,
    Empty,
    EmptyActions,
    EmptyTitle,
    Field,
    Form,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Tabs,
    Textarea,
  ],
  template: `
    <div fsStack [gap]="3">
      <fs-tabs label="Requests" [items]="requestsItems()" [(value)]="tab" />
      @if (shown().length) {
        <ul fsItemList divided>
          @for (one of shown(); track one.who) {
            <li>
              <div fsItem style="flex-wrap: wrap">
                <div fsItemMedia><fs-avatar [name]="one.who" decorative /></div>
                <div fsItemContent style="flex: 1 1 180px">
                  <div fsItemTitle>{{ one.who }}, {{ one.days }}</div>
                  <p fsItemDescription>{{ one.why ?? one.note }}</p>
                </div>
                <div fsItemActions>
                  @if (one.said) {
                    <span fsBadge [tone]="one.said === 'yes' ? 'success' : 'danger'">
                      {{ one.said === 'yes' ? 'Approved' : 'Refused' }}
                    </span>
                  } @else {
                    <button
                      fsButton
                      size="sm"
                      variant="primary"
                      (press)="say(one.who, 'yes')"
                      [attr.aria-label]="'Approve ' + one.who"
                    >
                      Approve
                    </button>
                    <button
                      fsButton
                      size="sm"
                      (press)="no.set(one.who)"
                      [attr.aria-label]="'Refuse ' + one.who"
                    >
                      Refuse
                    </button>
                  }
                </div>
              </div>
            </li>
          }
        </ul>
      } @else {
        <div fsEmpty style="margin-inline: auto">
          <div fsEmptyTitle>
            {{ tab() === 'open' ? 'Nothing waits for you' : 'No answers yet' }}
          </div>
          <div fsEmptyActions>
            <button fsButton (press)="asks.set(FIRST); tab.set('open')">
              Start again
            </button>
          </div>
        </div>
      }
      <fs-dialog
        title="Refuse {{ no() ?? '' }}?"
        size="sm"
        [open]="!!no()"
        (openChange)="refuse($event)"
      >
        @if (!!no()) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field
                label="Reason"
                name="why"
                required
                description="They read this word for word."
              >
                <textarea fsTextarea rows="3"></textarea>
              </fs-field>
              <button fsButton type="submit" variant="primary" tone="danger">
                Refuse
              </button>
            </div>
          </form>
        }
      </fs-dialog>
    </div>
  `,
})
export class LeaveApprovals {
  protected readonly FIRST = FIRST;
  protected readonly asks = signal(FIRST);
  protected readonly tab = signal('open');
  protected readonly no = signal<string | undefined>(undefined);
  protected readonly say = (who: string, said: 'yes' | 'no', why?: string) => {
    const asksBefore = this.asks();
    this.asks.set(
      asksBefore.map((one) =>
        one.who === who ? { ...one, said, ...(why && { why }) } : one
      )
    );
    toast(`${who} gets your answer`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.asks.set(asksBefore);
        },
      },
    });
  };
  protected readonly shown = computed(() =>
    this.asks().filter((one) => (this.tab() === 'open' ? !one.said : one.said))
  );
  protected readonly requestsItems = computed(() => [
    {
      value: 'open',
      label: 'Waiting',
      count: this.asks().filter((one) => !one.said).length,
    },
    {
      value: 'done',
      label: 'Answered',
      count: this.asks().filter((one) => one.said).length,
    },
  ]);
  protected readonly submit = ({ why }: FormValues) => {
    this.say(this.no()!, 'no', String(why));
    this.no.set(undefined);
  };
  protected readonly refuse = (open: boolean) => {
    if (!open) this.no.set(undefined);
  };
}
