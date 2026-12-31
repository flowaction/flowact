import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Field,
  Form,
  Input,
  NativeSelect,
  Stack,
  Text,
} from '@flowact/ui-angular';

const ROLES = [
  { value: 'lead', label: 'Leads' },
  { value: 'member', label: 'Works' },
  { value: 'guest', label: 'Reads' },
];
const LINKS: Readonly<Record<string, string>> = { ä: 'a', ö: 'o', ü: 'u' };
const short = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[äöü]/g, (is) => LINKS[is]!)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** A new team in one go: its name, its people, and what each may do. */
@Component({
  selector: 'app-team-setup',
  imports: [
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyTitle,
    Field,
    Form,
    Input,
    NativeSelect,
    Stack,
    Text,
  ],
  template: `
    @if (made()) {
      <div fsEmpty style="margin-inline: auto">
        <div fsEmptyTitle>{{ name() }} is ready</div>
        <div fsEmptyDescription>
          {{ good().length }} {{ good().length === 1 ? 'person gets' : 'people get' }} a
          letter.
        </div>
        <div fsEmptyActions>
          <button fsButton (press)="made.set(false)">Change it</button>
        </div>
      </div>
    } @else {
      <form
        fsForm
        style="max-inline-size: 560px; margin-inline: auto"
        [onSubmit]="submit"
      >
        <div fsStack [gap]="4">
          <fs-field
            label="Name of the team"
            required
            description="Its address: flow.example/{{ short(name()) }}"
          >
            <input fsInput [(value)]="name" />
          </fs-field>
          <div fsStack [gap]="2">
            <p fsText weight="medium">People</p>
            @for (row of people(); track $index; let i = $index) {
              <div fsStack direction="row" [gap]="2" align="center">
                <div style="flex: 1; min-inline-size: 0">
                  <input
                    fsInput
                    type="email"
                    [attr.aria-label]="'Address ' + (i + 1)"
                    placeholder="name@example.com"
                    [value]="row.mail"
                    (valueChange)="put(i, { mail: $event })"
                  />
                </div>
                <div style="inline-size: 100px">
                  <fs-native-select
                    [items]="ROLES"
                    [value]="row.role"
                    (valueChange)="put(i, { role: $event })"
                    [aria]="{ 'aria-label': 'Role ' + (i + 1) }"
                  />
                </div>
              </div>
            }
            <div fsStack direction="row">
              <button fsButton size="sm" (press)="oneMore()">One more</button>
            </div>
          </div>
          <div fsStack direction="row" [gap]="3" align="center" justify="end">
            <p
              fsText
              role="status"
              size="sm"
              [tone]="leads() ? 'muted' : 'danger'"
              style="margin-inline-end: auto"
            >
              {{
                leads()
                  ? '' + good().length + ' of ' + people().length + ' filled in'
                  : 'Somebody has to lead'
              }}
            </p>
            <button fsButton type="submit" variant="primary" [disabled]="!leads()">
              Make the team
            </button>
          </div>
        </div>
      </form>
    }
  `,
})
export class TeamSetup {
  protected readonly short = short;
  protected readonly ROLES = ROLES;
  protected readonly name = signal('Glass and roofs');
  protected readonly people = signal([
    { mail: 'hana@example.com', role: 'lead' },
    { mail: '', role: 'member' },
  ]);
  protected readonly made = signal(false);
  protected readonly put = (
    i: number,
    next: Partial<{ mail: string; role: string }>
  ) => {
    this.people.set(
      this.people().map((one, at) => (at === i ? { ...one, ...next } : one))
    );
  };
  protected readonly good = computed(() =>
    this.people().filter(({ mail }) => mail.trim())
  );
  protected readonly leads = computed(() =>
    this.good().some(({ role }) => role === 'lead')
  );
  protected readonly oneMore = () => {
    this.people.set([...this.people(), { mail: '', role: 'member' }]);
  };
  protected readonly submit = () => {
    if (this.leads()) this.made.set(true);
  };
}
