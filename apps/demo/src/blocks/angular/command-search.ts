import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Command,
  CommandDialog,
  Kbd,
  KbdGroup,
  Stack,
  Text,
  toast,
  Trigger,
} from '@flowact/ui-angular';

const PAGES = [
  { value: 'plan', label: 'Plan' },
  { value: 'inbox', label: 'Inbox' },
  { value: 'files', label: 'Files' },
];
const PEOPLE = [
  { value: 'hana', label: 'Hana Seo', description: 'Site lead' },
  { value: 'ola', label: 'Ola Berg', description: 'Carpenter' },
  { value: 'kenji', label: 'Kenji Arai', description: 'Glazier' },
];
const ACTS = [
  { value: 'new', label: 'New task', keywords: ['add', 'create'] },
  { value: 'give', label: 'Give work to', items: PEOPLE },
  { value: 'export', label: 'Export the plan', keywords: ['pdf', 'print'] },
];
const EVERY = [...PAGES, ...PEOPLE, ...ACTS.filter((one) => !one.items)];

/** One box for pages, people, tasks, and commands. What you used last comes first. */
@Component({
  selector: 'app-command-search',
  imports: [Button, Command, CommandDialog, Kbd, KbdGroup, Stack, Text, Trigger],
  template: `
    <div fsStack [gap]="4" style="max-inline-size: 560px; margin-inline: auto">
      <div fsStack direction="row" [gap]="3" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm">
          In your app it opens over the page, from a button or the keyboard.
        </p>
        <button fsButton [fsTrigger]="dialog">
          Search
          <kbd fsKbdGroup>
            <kbd fsKbd>Ctrl</kbd>
            <kbd fsKbd>K</kbd>
          </kbd>
        </button>
        <fs-command-dialog
          #dialog
          label="Search everything"
          [items]="items()"
          [shortcut]="false"
          [onSelect]="choose"
        />
      </div>
      <div style="max-block-size: 340px">
        <fs-command
          label="Search everything here"
          [items]="items()"
          [onSelect]="choose"
        />
      </div>
    </div>
  `,
})
export class CommandSearch {
  protected readonly last = signal<readonly string[]>(['plan']);
  protected readonly items = computed(() =>
    [
      {
        label: 'Last used',
        items: this.last().map((value) => ({
          ...EVERY.find((one) => one.value === value)!,
          value: `last-${value}`,
        })),
      },
      { label: 'Pages', items: PAGES },
      { label: 'People', items: PEOPLE },
      { label: 'Do', items: ACTS },
    ].map((group) => ({ type: 'group' as const, ...group }))
  );
  protected readonly choose = (value: string) => {
    const id = value.replace('last-', '');
    toast(`You chose ${EVERY.find((one) => one.value === id)?.label ?? id}`);
    this.last.set([id, ...this.last().filter((one) => one !== id)].slice(0, 3));
  };
}
