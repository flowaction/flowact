import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Form,
  Input,
  Progress,
  Stack,
  Text,
} from '@flowact/ui-angular';

interface Step {
  readonly id: number;
  readonly text: string;
  readonly done: boolean;
}
const FIRST: readonly Step[] = [
  'Measure the five openings',
  'Order the crane for Thursday',
  'Cover the floor',
  'Set in the first pane',
].map((text, i) => ({ id: i, text, done: i < 2 }));

/** The small steps of a task, how many are done, and a line to write the next one. */
@Component({
  selector: 'app-task-checklist',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Checkbox,
    Form,
    Input,
    Progress,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Install the glass</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <div fsStack [gap]="2">
            <div fsStack direction="row" [gap]="2" align="center" justify="between">
              <p fsText size="sm" tone="muted" role="status">
                {{ done() }} of {{ steps().length }} done
              </p>
              <button
                fsButton
                size="sm"
                variant="ghost"
                [attr.aria-pressed]="hide()"
                (press)="hide.set(!hide())"
              >
                Hide what is done
              </button>
            </div>
            <fs-progress
              label="Steps done"
              hideLabel
              size="sm"
              [value]="done()"
              [max]="maxOf()"
              [tone]="done() === steps().length ? 'success' : 'primary'"
            />
          </div>
          <ul fsStack [gap]="2" style="margin: 0; padding: 0; list-style: none">
            @for (one of steps().filter((one) => !hide() || !one.done); track one.id) {
              <li fsStack direction="row" [gap]="2" align="center" justify="between">
                <fs-checkbox
                  [label]="one.text"
                  [checked]="one.done"
                  (checkedChange)="onChange(one, $event)"
                />
                <button
                  fsButton
                  size="sm"
                  variant="ghost"
                  label="Remove: {{ one.text }}"
                  (press)="steps.set(steps().filter((is) => is !== one))"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </li>
            }
          </ul>
          <form fsForm [onSubmit]="add">
            <div fsStack direction="row" [gap]="2">
              <input
                fsInput
                aria-label="Next step"
                placeholder="Next step"
                [(value)]="text"
                style="flex: 1"
              />
              <button fsButton type="submit">Add</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class TaskChecklist {
  protected readonly steps = signal(FIRST);
  protected readonly text = signal('');
  protected readonly hide = signal(false);
  protected readonly done = computed(
    () => this.steps().filter((one) => one.done).length
  );
  protected readonly add = () => {
    if (!this.text().trim()) return;
    this.steps.set([
      ...this.steps(),
      {
        id: Math.max(-1, ...this.steps().map(({ id }) => id)) + 1,
        text: this.text().trim(),
        done: false,
      },
    ]);
    this.text.set('');
  };
  protected readonly maxOf = computed(() => Math.max(1, this.steps().length));
  protected readonly onChange = (one: Step, on: boolean) => {
    this.steps.set(this.steps().map((is) => (is === one ? { ...is, done: on } : is)));
  };
}
