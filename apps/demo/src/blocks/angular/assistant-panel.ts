import { Component, computed, effect, signal } from '@angular/core';
import {
  Avatar,
  Bubble,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Message,
  MessageAvatar,
  MessageContent,
  MessageScroller,
  PromptInput,
  Shimmer,
  Stack,
  Trace,
  TraceStep,
  type PromptMessage,
} from '@flowact/ui-angular';

const ANSWERS: Readonly<Record<string, string>> = {
  'Which task is late?':
    'Connect the heating is two days late. It waits for a valve that comes on Thursday.',
  'Who is free next week?': 'Ruth is free from Tuesday, and Ola on Friday.',
};
const STEPS = ['Read 42 tasks', 'Look at the calendars'];
interface Turn {
  readonly ask: string;
  readonly say: string;
}

/** An assistant beside your page: it shows what it reads, and can be stopped. The answers are written beforehand. */
@Component({
  selector: 'app-assistant-panel',
  imports: [
    Avatar,
    Bubble,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Message,
    MessageAvatar,
    MessageContent,
    MessageScroller,
    PromptInput,
    Shimmer,
    Stack,
    Trace,
    TraceStep,
  ],
  template: `
    <div fsCard style="max-inline-size: 460px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Plan assistant</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="3">
          <div style="display: grid; block-size: 300px">
            <fs-message-scroller [messages]="{ label: 'Messages' }">
              @for (row of rows(); track $index; let i = $index) {
                <article fsMessage side="end">
                  <div fsMessageContent>
                    <div fsBubble variant="primary">{{ row.ask }}</div>
                  </div>
                </article>
                <article fsMessage side="start">
                  <div fsMessageAvatar>
                    <fs-avatar name="Plan" size="sm" decorative />
                  </div>
                  <div fsMessageContent>
                    @if (row.say) {
                      <div fsBubble>{{ row.say }}</div>
                    } @else {
                      <span fsShimmer>Looking at the plan</span>
                      <ol fsTrace>
                        @for (label of STEPS; track label; let n = $index) {
                          <li
                            fsTraceStep
                            [label]="label"
                            [state]="
                              n < busy()!.step
                                ? 'done'
                                : n === busy()!.step
                                  ? 'running'
                                  : 'pending'
                            "
                          ></li>
                        }
                      </ol>
                    }
                  </div>
                </article>
              }
            </fs-message-scroller>
          </div>
          <div fsStack direction="row" [gap]="2" wrap>
            @for (text of shown; track text) {
              <button fsButton size="sm" [disabled]="!!busy()" (press)="ask(text)">
                {{ text }}
              </button>
            }
          </div>
          <fs-prompt-input
            label="Your question"
            placeholder="Ask about the plan"
            [busy]="!!busy()"
            (stop)="stop()"
            [onSubmit]="submit"
          />
        </div>
      </div>
    </div>
  `,
})
export class AssistantPanel {
  protected readonly STEPS = STEPS;
  protected readonly turns = signal<readonly Turn[]>([
    { ask: 'Which task is late?', say: ANSWERS['Which task is late?']! },
  ]);
  protected readonly busy = signal<{ ask: string; step: number } | undefined>(
    undefined
  );
  protected readonly ask = (text: string) => {
    this.busy.set({ ask: text, step: 0 });
  };
  protected readonly stop = () => {
    this.turns.set([...this.turns(), { ask: this.busy()!.ask, say: 'Stopped.' }]);
    this.busy.set(undefined);
  };
  protected readonly rows = computed(() => [
    ...this.turns(),
    ...(this.busy() ? [{ ask: this.busy()!.ask, say: '' }] : []),
  ]);
  protected readonly shown = Object.keys(ANSWERS);
  protected readonly submit = ({ text }: PromptMessage) => {
    void (this.busy() || this.ask(text));
  };

  constructor() {
    // Stands in for the answer of your model: a step at a time.
    effect((onCleanup) => {
      if (!this.busy()) return;
      const { ask, step } = this.busy()!;
      const timer = setTimeout(() => {
        if (step < STEPS.length) {
          this.busy.set({ ask, step: step + 1 });
          return;
        }
        this.turns.update((all) => [
          ...all,
          {
            ask,
            say:
              ANSWERS[ask] ??
              'I only know two answers here. Press one of the questions.',
          },
        ]);
        this.busy.set(undefined);
      }, 700);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
