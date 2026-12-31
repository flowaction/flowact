import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  Popover,
  SearchInput,
  Stack,
  Text,
  toast,
  Trigger,
  type FormValues,
} from '@flowact/ui-angular';

const FIRST = [
  { name: 'Garden Works', text: '12 people' },
  { name: 'North Clinic', text: '48 people' },
  { name: 'My own', text: 'Only you' },
];

/** Moves between the places you work in, and makes a new one. */
@Component({
  selector: 'app-workspace-switcher',
  imports: [
    Avatar,
    Badge,
    Button,
    Dialog,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemMedia,
    ItemTitle,
    Popover,
    SearchInput,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack align="start">
      <button fsButton size="lg" [fsTrigger]="popover">
        <fs-avatar [name]="here()" size="xs" decorative />
        {{ here() }}
      </button>
      <fs-popover #popover title="Workspaces" [(open)]="open">
        @if (open()) {
          <div fsStack [gap]="3" style="inline-size: min(280px, 76vw)">
            <fs-search-input
              placeholder="Find"
              [(value)]="word"
              [aria]="{ 'aria-label': 'Find a workspace' }"
            />
            <div fsStack [gap]="1">
              @for (row of found(); track row.name) {
                <button
                  fsItem
                  type="button"
                  size="xs"
                  [attr.aria-pressed]="row.name === here()"
                  (click)="go(row.name)"
                >
                  <div fsItemMedia>
                    <fs-avatar [name]="row.name" size="sm" decorative />
                  </div>
                  <div fsItemContent>
                    <div fsItemTitle>{{ row.name }}</div>
                    <p fsItemDescription>{{ row.text }}</p>
                  </div>
                  @if (row.name === here()) {
                    <div fsItemActions><span fsBadge size="sm">Here</span></div>
                  }
                </button>
              }
              @if (!found().length) {
                <p fsText tone="muted">No workspace has that name.</p>
              }
            </div>
            <button fsButton (press)="open.set(false); making.set(true)">
              New workspace
            </button>
          </div>
        }
      </fs-popover>
      <fs-dialog title="New workspace" size="sm" [(open)]="making">
        @if (making()) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Name" name="name" required>
                <input fsInput autocomplete="off" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Make it</button>
            </div>
          </form>
        }
      </fs-dialog>
    </div>
  `,
})
export class WorkspaceSwitcher {
  protected readonly places = signal(FIRST);
  protected readonly here = signal('Garden Works');
  protected readonly word = signal('');
  protected readonly open = signal(false);
  protected readonly making = signal(false);
  protected readonly found = computed(() =>
    this.places().filter(({ name }) =>
      name.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly go = (name: string) => {
    this.here.set(name);
    this.open.set(false);
    this.word.set('');
  };
  protected readonly make = (name: string) => {
    if (!this.places().some((one) => one.name === name))
      this.places.set([...this.places(), { name, text: 'Only you' }]);
    this.making.set(false);
    this.go(name);
    toast.success(`${name} is ready`);
  };
  protected readonly submit = ({ name }: FormValues) => this.make(String(name));
}
