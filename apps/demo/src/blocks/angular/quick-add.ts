import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-angular';

const PEOPLE = ['Hana', 'Ola', 'Kenji', 'Ruth', 'Ines'];
const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'today',
  'tomorrow',
];
interface Task {
  readonly name: string;
  readonly who?: string | undefined;
  readonly day?: string | undefined;
  readonly soon: boolean;
}
/** `Call Porto friday @kenji !` is a name, a day, a person, and a hurry. */
function read(line: string): Task {
  const words = line.trim().split(/\s+/);
  const who = words
    .map((word) =>
      PEOPLE.find((name) => word.toLowerCase() === `@${name.toLowerCase()}`)
    )
    .find(Boolean);
  const day = words.find((word) => DAYS.includes(word.toLowerCase()));
  const name = words
    .filter(
      (word) =>
        word !== day && word !== '!' && word.toLowerCase() !== `@${who?.toLowerCase()}`
    )
    .join(' ');
  return {
    name,
    who,
    day: day && day[0]!.toUpperCase() + day.slice(1).toLowerCase(),
    soon: words.includes('!'),
  };
}

/** Write a task in one line. The day and the person are read out of it as you type. */
@Component({
  selector: 'app-quick-add',
  imports: [
    Badge,
    Button,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 600px; margin-inline: auto">
      <form fsForm [onSubmit]="add">
        <div fsStack [gap]="2">
          <div fsStack direction="row" [gap]="2" align="end">
            <div style="flex: 1">
              <fs-field
                label="New task"
                description="A day, @ and a name, ! when it is soon"
              >
                <input fsInput [(value)]="line" autocomplete="off" />
              </fs-field>
            </div>
          </div>
          <div
            fsStack
            direction="row"
            [gap]="2"
            align="center"
            wrap
            style="min-block-size: 34px"
          >
            <p fsText style="flex: 1" [tone]="!task().name ? toneOf : undefined">
              {{ task().name || 'Write what has to be done' }}
            </p>
            @if (task().day) {
              <span fsBadge size="sm" tone="info">{{ task().day! }}</span>
            }
            @if (task().who) {
              <span fsBadge size="sm" tone="primary">{{ task().who! }}</span>
            }
            @if (task().soon) {
              <span fsBadge size="sm" tone="danger">Soon</span>
            }
            <button
              fsButton
              type="submit"
              size="sm"
              variant="primary"
              [disabled]="!task().name"
            >
              Add
            </button>
          </div>
        </div>
      </form>
      <ul fsItemList divided aria-label="Tasks">
        @for (one of tasks(); track tasks().length - i; let i = $index) {
          <li>
            <div fsItem size="sm">
              <div fsItemContent>
                <div fsItemTitle>{{ one.name }}</div>
              </div>
              <div fsItemActions>
                @if (one.day) {
                  <span fsBadge size="sm" tone="info">{{ one.day }}</span>
                }
                @if (one.who) {
                  <span fsBadge size="sm" tone="primary">{{ one.who }}</span>
                }
                @if (one.soon) {
                  <span fsBadge size="sm" tone="danger">Soon</span>
                }
              </div>
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class QuickAdd {
  protected readonly line = signal('Call Porto Glass friday @kenji !');
  protected readonly tasks = signal<readonly Task[]>([
    { name: 'Order the door', who: 'Ola', day: 'Monday', soon: false },
  ]);
  protected readonly task = computed(() => read(this.line()));
  protected readonly add = () => {
    if (!this.task().name) return;
    this.tasks.set([this.task(), ...this.tasks()]);
    this.line.set('');
  };
  protected readonly toneOf = 'muted' as const;
}
