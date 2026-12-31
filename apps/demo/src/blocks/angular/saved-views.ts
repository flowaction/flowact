import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Dialog,
  DropdownMenu,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  Tabs,
  Text,
  toast,
  Trigger,
  type FormValues,
} from '@flowact/ui-angular';
import { euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
  value,
  label: value,
}));
const REGIONS = ['North', 'South', 'East'].map((value) => ({ value, label: value }));
interface View {
  readonly value: string;
  readonly label: string;
  readonly state: string | null;
  readonly region: string | null;
}
const FIRST: readonly View[] = [
  { value: 'all', label: 'All orders', state: null, region: null },
  { value: 'late', label: 'Late', state: 'Late', region: null },
  { value: 'north', label: 'Open in the north', state: 'Open', region: 'North' },
];

/** Keeps a filter under a name, and says when a view was changed since. */
@Component({
  selector: 'app-saved-views',
  imports: [
    Badge,
    Button,
    Dialog,
    DropdownMenu,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Select,
    Stack,
    Tabs,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <fs-tabs
        label="Views"
        [items]="viewsItems()"
        [value]="at()"
        (valueChange)="go($event)"
        variant="underline"
      />
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <fs-select
          aria-label="State"
          [items]="STATES"
          placeholder="Every state"
          clearable
          [value]="now().state"
          (valueChange)="state($event)"
        />
        <fs-select
          aria-label="Region"
          [items]="REGIONS"
          placeholder="Every region"
          clearable
          [value]="now().region"
          (valueChange)="region($event)"
        />
        @if (changed()) {
          <span fsBadge tone="warning">Changed</span>
        }
        @if (changed()) {
          <button fsButton variant="ghost" (press)="go(at())">Undo the change</button>
        }
        <button fsButton [fsTrigger]="menu">View</button>
        <fs-dropdown-menu
          #menu
          [items]="[
            { value: 'keep', label: 'Keep as a new view' },
            {
              value: 'save',
              label: 'Save to ' + view().label,
              disabled: !changed() || at() === 'all',
            },
            { type: 'separator' },
            {
              value: 'delete',
              label: 'Delete ' + view().label,
              tone: 'danger',
              disabled: at() === 'all',
            },
          ]"
          (select)="onSelect($event.value)"
        />
      </div>
      <fs-dialog title="Keep this view" size="sm" [(open)]="naming">
        @if (naming()) {
          <form fsForm [onSubmit]="submit">
            <div fsStack [gap]="4">
              <fs-field label="Name" name="name" required>
                <input fsInput autocomplete="off" />
              </fs-field>
              <button fsButton type="submit" variant="primary">Keep</button>
            </div>
          </form>
        }
      </fs-dialog>
      @if (passes(now()).length) {
        <ul fsItemList divided>
          @for (one of passes(now()).slice(0, 5); track one.id) {
            <li>
              <div fsItem size="sm">
                <div fsItemContent>
                  <div fsItemTitle>{{ one.customer }}</div>
                </div>
                <div fsItemActions>
                  <span fsBadge size="sm" [tone]="TONE[one.state]">
                    {{ one.state }}
                  </span>
                  <p fsText tone="muted" size="sm">{{ one.region }}</p>
                  <p fsText>{{ euros(one.sum) }}</p>
                </div>
              </div>
            </li>
          }
        </ul>
      } @else {
        <p fsText tone="muted">No order is in this view.</p>
      }
    </div>
  `,
})
export class SavedViews {
  protected readonly STATES = STATES;
  protected readonly REGIONS = REGIONS;
  protected readonly TONE = TONE;
  protected readonly euros = euros;
  protected readonly views = signal(FIRST);
  protected readonly at = signal('late');
  protected readonly now = signal({
    state: 'Late' as string | null,
    region: null as string | null,
  });
  protected readonly naming = signal(false);
  protected readonly view = computed(() =>
    this.views().find(({ value }) => value === this.at())!
  );
  protected readonly changed = computed(
    () =>
      this.view().state !== this.now().state || this.view().region !== this.now().region
  );
  protected readonly passes = ({ state, region }: Pick<View, 'state' | 'region'>) =>
    ORDERS.filter(
      (one) => (!state || one.state === state) && (!region || one.region === region)
    );
  protected readonly go = (value: string, list = this.views()) => {
    const next = list.find((one) => one.value === value)!;
    this.at.set(value);
    this.now.set({ state: next.state, region: next.region });
  };
  protected readonly keep = (name: string) => {
    const list = [
      ...this.views(),
      { value: crypto.randomUUID(), label: name, ...this.now() },
    ];
    this.views.set(list);
    this.go(list.at(-1)!.value, list);
    this.naming.set(false);
    toast.success(`${name} is kept`);
  };
  protected readonly viewsItems = computed(() =>
    this.views().map((one) => ({
      value: one.value,
      label: one.label,
      count: this.passes(one).length,
    }))
  );
  protected readonly state = (state: string | null) => {
    this.now.set({ ...this.now(), state });
  };
  protected readonly region = (region: string | null) => {
    this.now.set({ ...this.now(), region });
  };
  protected readonly onSelect = (what: string) => {
    if (what === 'keep') this.naming.set(true);
    if (what === 'save')
      this.views.set(
        this.views().map((one) =>
          one.value === this.at() ? { ...one, ...this.now() } : one
        )
      );
    if (what === 'delete') {
      this.views.set(this.views().filter((one) => one.value !== this.at()));
      this.go('all');
    }
  };
  protected readonly submit = ({ name }: FormValues) => this.keep(String(name));
}
