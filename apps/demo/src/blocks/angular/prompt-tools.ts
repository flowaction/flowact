import { Component, computed, signal } from '@angular/core';
import {
  Bubble,
  Button,
  DropdownMenu,
  Heading,
  Message,
  MessageContent,
  MessageFooter,
  PromptInput,
  Stack,
  Text,
  ToggleGroup,
  Trigger,
  type MenuEntry,
  type PromptMessage,
} from '@flowact/ui-angular';

const LOOKS = [
  { value: 'plan', label: 'The plan' },
  { value: 'orders', label: 'Orders' },
  { value: 'web', label: 'The web' },
];
const WAYS = [
  { value: 'fast', label: 'Fast' },
  { value: 'deep', label: 'Thorough' },
];

/** A field for a longer question: what the assistant may look at, how it thinks, and files. */
@Component({
  selector: 'app-prompt-tools',
  imports: [
    Bubble,
    Button,
    DropdownMenu,
    Heading,
    Message,
    MessageContent,
    MessageFooter,
    PromptInput,
    Stack,
    Text,
    ToggleGroup,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 640px; margin-inline: auto">
      @if (asked()) {
        <article fsMessage side="end">
          <div fsMessageContent>
            <div fsBubble variant="primary">{{ asked()!.text }}</div>
            <div fsMessageFooter>{{ asked()!.with }}</div>
          </div>
        </article>
      } @else {
        <h3 fsHeading [size]="3" style="text-align: center">
          What do you want to know?
        </h3>
      }
      <fs-prompt-input
        label="Your question"
        placeholder="Which task is most likely to be late?"
        attach
        [minRows]="3"
        [onSubmit]="submit"
      >
        <button fsButton size="sm" variant="ghost" [fsTrigger]="menu">
          Look at {{ looks().length }}
        </button>
        <fs-dropdown-menu #menu [items]="items()" />
        <fs-toggle-group
          label="How it thinks"
          size="sm"
          [items]="WAYS"
          [value]="[way()]"
          (valueChange)="howItThinks($event)"
          variant="segmented"
          [emptiable]="false"
        />
      </fs-prompt-input>
      <p fsText role="status" size="sm" tone="muted">
        {{
          names().length
            ? 'It looks at ' + names().join(' and ') + '.'
            : 'It answers from what it knows.'
        }}
      </p>
    </div>
  `,
})
export class PromptTools {
  protected readonly WAYS = WAYS;
  protected readonly looks = signal<readonly string[]>(['plan']);
  protected readonly way = signal('fast');
  protected readonly asked = signal<{ text: string; with: string } | undefined>(
    undefined
  );
  protected readonly names = computed(() =>
    LOOKS.filter(({ value }) => this.looks().includes(value)).map(({ label }) =>
      label.toLowerCase()
    )
  );
  protected readonly items = computed<readonly MenuEntry[]>(() =>
    LOOKS.map(({ value, label }) => ({
      type: 'checkbox' as const,
      value,
      label,
      checked: this.looks().includes(value),
      closeOnSelect: false,
      onCheckedChange: (on: boolean) => {
        this.looks.set(
          on ? [...this.looks(), value] : this.looks().filter((one) => one !== value)
        );
      },
    }))
  );
  protected readonly howItThinks = ([next]: string[]) => {
    if (next) this.way.set(next);
  };
  protected readonly submit = ({ text, files }: PromptMessage) => {
    this.asked.set({
      text,
      with: [
        this.way() === 'fast' ? 'Fast' : 'Thorough',
        this.names().length
          ? `looks at ${this.names().join(' and ')}`
          : 'looks at nothing',
        ...(files.length ? [`${files.length} files`] : []),
      ].join(', '),
    });
  };
}
