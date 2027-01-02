import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Dialog,
  DropdownMenu,
  Field,
  Form,
  Heading,
  Input,
  Item,
  ItemContent,
  ItemList,
  ItemTitle,
  SearchInput,
  Stack,
  Text,
  toast,
  Trigger,
  type FormValues,
} from '@flowact/ui-angular';

interface Talk {
  readonly id: number;
  readonly name: string;
  readonly day: string;
  readonly kept?: boolean;
}
const TALKS: readonly Talk[] = [
  { id: 1, name: 'Cheaper glass for the roof', day: 'Today' },
  { id: 2, name: 'Letter to the city', day: 'Today' },
  { id: 3, name: 'Hours of January', day: 'Yesterday', kept: true },
  { id: 4, name: 'Which pump fits', day: 'Yesterday' },
  { id: 5, name: 'Words for the offer', day: 'Last week' },
];

/** Talks with an assistant by day: find one, name it, keep it on top, or delete it. */
@Component({
  selector: 'app-conversation-list',
  imports: [
    Button,
    Dialog,
    DropdownMenu,
    Field,
    Form,
    Heading,
    Input,
    Item,
    ItemContent,
    ItemList,
    ItemTitle,
    SearchInput,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 360px; margin-inline: auto">
      <fs-search-input
        placeholder="Search"
        [(value)]="word"
        [aria]="{ 'aria-label': 'Search the talks' }"
      />
      @if (groups().length) {
        @for (row of groups(); track row[0]) {
          <div fsStack [gap]="1">
            <h3 fsHeading [size]="4">{{ row[0] }}</h3>
            <ul fsItemList>
              @for (talk of row[1]; track talk.id) {
                <li
                  style="display: flex; align-items: center; border-radius: 6px"
                  [style.background]="
                    talk.id === at() ? 'var(--fs-item-active-bg)' : 'transparent'
                  "
                >
                  <button
                    fsItem
                    type="button"
                    size="sm"
                    [attr.aria-current]="talk.id === at()"
                    (click)="at.set(talk.id)"
                    style="flex: 1; min-inline-size: 0; background: transparent"
                  >
                    <div fsItemContent>
                      <div fsItemTitle>{{ talk.name }}</div>
                    </div>
                  </button>
                  <button
                    fsButton
                    size="sm"
                    variant="ghost"
                    label="More for {{ talk.name }}"
                    [fsTrigger]="menu"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="5" cy="12" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="19" cy="12" r="2" />
                    </svg>
                  </button>
                  <fs-dropdown-menu
                    #menu
                    align="end"
                    [items]="[
                      { value: 'name', label: 'Rename' },
                      {
                        value: 'keep',
                        label: talk.kept ? 'Do not keep on top' : 'Keep on top',
                      },
                      { type: 'separator' },
                      { value: 'delete', label: 'Delete', tone: 'danger' },
                    ]"
                    (select)="act($event.value, talk)"
                  />
                </li>
              }
            </ul>
          </div>
        }
      } @else {
        <p fsText tone="muted">No talk has that name.</p>
      }
      <fs-dialog
        title="Rename the talk"
        size="sm"
        [open]="!!naming()"
        (openChange)="renameTheTalk($event)"
      >
        @if (!!naming()) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Name" name="name" required>
                <input fsInput [defaultValue]="naming()?.name ?? ''" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Rename</button>
            </div>
          </form>
        }
      </fs-dialog>
    </div>
  `,
})
export class ConversationList {
  protected readonly talks = signal(TALKS);
  protected readonly at = signal(1);
  protected readonly word = signal('');
  protected readonly naming = signal<Talk | undefined>(undefined);
  protected readonly found = computed(() =>
    this.talks().filter(({ name }) =>
      name.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly groups = computed(() =>
    ['On top', ...new Set(TALKS.map(({ day }) => day))]
      .map(
        (name) =>
          [
            name,
            this.found().filter(({ kept, day }) => (kept ? 'On top' : day) === name),
          ] as const
      )
      .filter(([, list]) => list.length)
  );
  protected readonly act = (what: string, talk: Talk) => {
    const talksBefore = this.talks();
    if (what === 'name') {
      this.naming.set(talk);
      return;
    }
    if (what === 'keep') {
      this.talks.set(
        talksBefore.map((one) =>
          one.id === talk.id ? { ...one, kept: !one.kept } : one
        )
      );
      return;
    }
    this.talks.set(talksBefore.filter(({ id }) => id !== talk.id));
    toast(`${talk.name} is deleted`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.talks.set(talksBefore);
        },
      },
    });
  };
  protected readonly submit = ({ name }: FormValues) => {
    this.talks.set(
      this.talks().map((one) =>
        one.id === this.naming()!.id ? { ...one, name: String(name) } : one
      )
    );
    this.naming.set(undefined);
  };
  protected readonly renameTheTalk = (open: boolean) => {
    if (!open) this.naming.set(undefined);
  };
}
