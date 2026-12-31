import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Dialog,
  Heading,
  Kbd,
  KbdGroup,
  SearchInput,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const GROUPS = [
  {
    name: 'Everywhere',
    keys: [
      ['Search', ['Ctrl', 'K']],
      ['This list', ['?']],
      ['Undo', ['Ctrl', 'Z']],
    ],
  },
  {
    name: 'In the plan',
    keys: [
      ['Add a task', ['N']],
      ['Come back to today', ['T']],
      ['Move a day later', ['Alt', 'Right']],
      ['Make it a day longer', ['Alt', 'Shift', 'Right']],
    ],
  },
  {
    name: 'In a table',
    keys: [
      ['Change the cell', ['Enter']],
      ['Choose the row', ['Space']],
      ['Copy', ['Ctrl', 'C']],
    ],
  },
] as const;

@Component({
  selector: 'app-shortcuts',
  imports: [Heading, Kbd, KbdGroup, SearchInput, Stack, Text],
  host: { style: 'display: contents' },
  template: `
    <div fsStack [gap]="5">
      <fs-search-input
        placeholder="Undo, or Ctrl"
        [(value)]="word"
        [aria]="{ 'aria-label': 'Search shortcuts' }"
      />
      @for (row of found(); track row.name) {
        <div fsStack [gap]="2">
          <h3 fsHeading [size]="4">{{ row.name }}</h3>
          <ul fsStack [gap]="2" style="margin: 0; padding: 0; list-style: none">
            @for (each of row.keys; track each[0]) {
              <li fsStack direction="row" [gap]="3" align="center" justify="between">
                <p fsText>{{ each[0] }}</p>
                <kbd fsKbdGroup>
                  @for (key of each[1]; track key) {
                    <kbd fsKbd>{{ key }}</kbd>
                  }
                </kbd>
              </li>
            }
          </ul>
        </div>
      }
      @if (!found().length) {
        <p fsText tone="muted" role="status">No shortcut for that yet.</p>
      }
    </div>
  `,
})
export class Shortcuts {
  protected readonly word = signal('');
  protected readonly found = computed(() =>
    GROUPS.map(({ name, keys }) => ({
      name,
      keys: keys.filter(([what, press]) =>
        [what, ...press]
          .join(' ')
          .toLowerCase()
          .includes(this.word().trim().toLowerCase())
      ),
    })).filter(({ keys }) => keys.length)
  );
}

/** Every shortcut of the app, by what it is for, with a search that knows the words and the keys. */
@Component({
  selector: 'app-shortcut-help',
  imports: [Button, Dialog, Shortcuts, Stack, Trigger],
  template: `
    <div fsStack [gap]="5" style="max-inline-size: 460px; margin-inline: auto">
      <app-shortcuts />
      <div fsStack direction="row">
        <button fsButton [fsTrigger]="dialog">Open it as a dialog</button>
        <fs-dialog #dialog title="Shortcuts" size="sm"><app-shortcuts /></fs-dialog>
      </div>
    </div>
  `,
})
export class ShortcutHelp {}
