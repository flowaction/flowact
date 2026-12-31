import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EventTimeline,
  EventTimelineContent,
  EventTimelineDescription,
  EventTimelineItem,
  EventTimelineMarker,
  EventTimelineTitle,
  Field,
  Form,
  Input,
  Stack,
  type FormValues,
} from '@flowact/ui-angular';

interface Say {
  readonly who: string;
  readonly role: string;
  readonly said?: 'yes' | 'no';
  readonly when?: string;
  readonly why?: string;
}
const FIRST: readonly Say[] = [
  { who: 'Ola Berg', role: 'Asked for it', said: 'yes', when: 'Monday, 09:10' },
  { who: 'Hana Seo', role: 'Site lead', said: 'yes', when: 'Monday, 11:42' },
  { who: 'You', role: 'Costs' },
  { who: 'Clara Mendes', role: 'Customer' },
];

/** Who has to say yes, in which order, and where it waits now. */
@Component({
  selector: 'app-approval-trail',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTitle,
    Field,
    Form,
    Input,
    Stack,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>A crane for two days, €950</h3>
        <p fsCardDescription role="status">
          {{
            stopped()
              ? 'Stopped'
              : here()
                ? 'Waits for ' + (here()!.who === 'You' ? 'you' : here()!.who)
                : 'Everyone said yes'
          }}
        </p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <ol fsEventTimeline aria-label="Answers">
            @for (row of list(); track row.who; let i = $index) {
              <li fsEventTimelineItem [tone]="row.said ? toneOf(row.said!) : undefined">
                <span fsEventTimelineMarker></span>
                <div fsEventTimelineContent>
                  <div fsEventTimelineTitle>{{ row.who }}</div>
                  <p fsEventTimelineDescription>
                    {{ row.role
                    }}{{
                      row.said
                        ? ', ' + (row.said === 'yes' ? 'yes' : 'no') + ': ' + row.when
                        : i === at()
                          ? ', has it now'
                          : ', after that'
                    }}{{ row.why ? '. ' + row.why : '' }}
                  </p>
                </div>
              </li>
            }
          </ol>
          @if (here()?.who === 'You' && !here()!.said) {
            <form fsForm [onSubmit]="submit">
              <div fsStack [gap]="3">
                <fs-field
                  label="Why not?"
                  name="why"
                  required
                  description="Only when you say no"
                >
                  <input fsInput />
                </fs-field>
                <div fsStack direction="row" [gap]="2" justify="end">
                  <button fsButton type="submit">Say no</button>
                  <button fsButton variant="primary" (press)="say('yes')">
                    Say yes
                  </button>
                </div>
              </div>
            </form>
          } @else {
            <button fsButton variant="ghost" (press)="list.set(FIRST)">
              Take my answer back
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class ApprovalTrail {
  protected readonly FIRST = FIRST;
  protected readonly list = signal(FIRST);
  protected readonly at = computed(() =>
    this.list().findIndex(({ said }) => said !== 'yes')
  );
  protected readonly here = computed(() => this.list()[this.at()]);
  protected readonly stopped = computed(() => this.here()?.said === 'no');
  protected readonly say = (said: 'yes' | 'no', why?: string) => {
    this.list.set(
      this.list().map((one, i) =>
        i === this.at() ? { ...one, said, when: 'Now', ...(why && { why }) } : one
      )
    );
  };
  protected readonly toneOf = (said: 'yes' | 'no') =>
    said === 'yes' ? ('success' as const) : ('danger' as const);
  protected readonly submit = ({ why }: FormValues) => this.say('no', String(why));
}
