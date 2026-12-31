import { Component, computed, signal } from '@angular/core';
import { Card, Command, Stack, Text, type CommandEntry } from '@flowact/ui-angular';

const THINGS = [
  { value: 'Install the glass', group: 'Tasks' },
  { value: 'Order the glass', group: 'Tasks' },
  { value: 'Porto Glass', group: 'Companies' },
  { value: 'Kenji Arai, glazier', group: 'People' },
  { value: 'Ruth Okafor, heating', group: 'People' },
  { value: 'Connect the heating', group: 'Tasks' },
];
const entry = ({ value }: { value: string }) => ({ value, label: value });

/** A search that helps: what you looked for last, what fits as you type, and where it is. */
@Component({
  selector: 'app-search-suggest',
  imports: [Card, Command, Stack, Text],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 520px; margin-inline: auto">
      <div fsCard>
        <fs-command
          label="Search tasks, people, and companies"
          [items]="items"
          [emptyItems]="emptyItemsOf()"
          [(query)]="query"
          [onSelect]="open"
          [messages]="{ placeholder: 'Search tasks, people, and companies' }"
        />
      </div>
      <p fsText role="status" size="sm" tone="muted">
        {{ found() ? 'You opened ' + found()! : 'Type glass or heating' }}
      </p>
    </div>
  `,
})
export class SearchSuggest {
  protected readonly query = signal('');
  protected readonly last = signal<readonly string[]>([
    'Porto Glass',
    'Connect the heating',
  ]);
  protected readonly found = signal<string | undefined>(undefined);
  protected readonly items = ['Tasks', 'People', 'Companies'].map((label) => ({
    type: 'group' as const,
    label,
    items: THINGS.filter(({ group }) => group === label).map(entry),
  }));
  protected readonly open = (value: string) => {
    this.found.set(value);
    this.last.set([value, ...this.last().filter((one) => one !== value)].slice(0, 3));
    this.query.set('');
  };
  protected readonly emptyItemsOf = computed<readonly CommandEntry[]>(() => [
    {
      type: 'group',
      label: 'You looked for',
      items: this.last().map((value) => ({ value, label: value })),
    },
  ]);
}
