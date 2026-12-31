import { Component, signal } from '@angular/core';
import {
  Badge,
  Button,
  ContextMenu,
  DropdownMenu,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  type MenuEntry,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const FIRST = [
  { id: 1, name: 'Install the glass', who: 'Kenji Arai', state: 'At work' },
  { id: 2, name: 'Connect the heating', who: 'Ruth Okafor', state: 'Planned' },
  { id: 3, name: 'Hang the lights', who: 'Ines Moreau', state: 'Planned' },
];
const STATES = ['Planned', 'At work', 'Done'],
  PEOPLE = ['Kenji Arai', 'Ruth Okafor', 'Ines Moreau', 'Ola Berg'];
const TONE = { Planned: 'info', 'At work': 'warning', Done: 'success' } as Readonly<
  Record<string, 'info' | 'warning' | 'success'>
>;

/** A right click on a task, or the same menu from a button: change its state, its person, or its place. */
@Component({
  selector: 'app-task-context-menu',
  imports: [
    Badge,
    Button,
    ContextMenu,
    DropdownMenu,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemTitle,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 600px; margin-inline: auto">
      <p fsText size="sm" tone="muted">Right click a task, or press its button.</p>
      <div fsStack [gap]="2">
        @for (task of tasks(); track task.id) {
          <div fsItem variant="outline" size="sm" [fsTrigger]="contextMenu">
            <div fsItemContent>
              <div fsItemTitle>{{ task.name }}</div>
              <p fsItemDescription>{{ task.who }}</p>
            </div>
            <div fsItemActions>
              <span fsBadge size="sm" [tone]="TONE[task.state]!">{{ task.state }}</span>
              <button
                fsButton
                size="sm"
                variant="ghost"
                label="More for {{ task.name }}"
                [fsTrigger]="dropdownMenu"
              >
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>
              <fs-dropdown-menu #dropdownMenu align="end" [items]="menu(task)" />
            </div>
          </div>
          <fs-context-menu #contextMenu [items]="menu(task)" />
        }
      </div>
    </div>
  `,
})
export class TaskContextMenu {
  protected readonly TONE = TONE;
  protected readonly tasks = signal(FIRST);
  protected readonly put = (id: number, next: Partial<(typeof FIRST)[number]>) => {
    this.tasks.set(
      this.tasks().map((one) => (one.id === id ? { ...one, ...next } : one))
    );
  };
  protected readonly menu = ({
    id,
    who,
    state,
  }: (typeof FIRST)[number]): readonly MenuEntry[] => [
    {
      type: 'group',
      label: 'State',
      items: [
        {
          type: 'radio',
          value: state,
          onChange: (next) => this.put(id, { state: next }),
          options: STATES.map((value) => ({ value, label: value })),
        },
      ],
    },
    { type: 'separator' },
    {
      type: 'submenu',
      label: 'Give it to',
      items: PEOPLE.filter((one) => one !== who).map((label) => ({
        label,
        onSelect: () => this.put(id, { who: label }),
      })),
    },
    {
      label: 'Make a copy',
      onSelect: () => {
        this.tasks.set([
          ...this.tasks(),
          {
            ...this.tasks().find((one) => one.id === id)!,
            id: Math.max(...this.tasks().map((one) => one.id)) + 1,
            state: 'Planned',
          },
        ]);
      },
    },
    { type: 'separator' },
    {
      label: 'Delete',
      tone: 'danger',
      onSelect: () => {
        const tasksBefore = this.tasks();
        this.tasks.set(tasksBefore.filter((one) => one.id !== id));
        toast('Deleted', {
          action: {
            label: 'Undo',
            onPress: () => {
              this.tasks.set(tasksBefore);
            },
          },
        });
      },
    },
  ];
}
