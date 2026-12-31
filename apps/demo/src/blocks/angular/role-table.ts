import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  SearchInput,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
  Trigger,
  type MenuEntry,
} from '@flowact/ui-angular';

const FIRST = [
  { name: 'Hana Seo', mail: 'hana@example.com', role: 'owner', seen: 'Now' },
  { name: 'Ola Berg', mail: 'ola@example.com', role: 'lead', seen: 'Yesterday' },
  { name: 'Kenji Arai', mail: 'kenji@example.com', role: 'member', seen: '3 days ago' },
  { name: 'Ines Moreau', mail: 'ines@example.com', role: 'member', seen: '' },
];
const ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'lead', label: 'Lead' },
  { value: 'member', label: 'Member' },
];

/** The people of a workspace: change a role in the row, invite again, or take someone out. The last owner stays. */
@Component({
  selector: 'app-role-table',
  imports: [
    Avatar,
    Badge,
    Button,
    DropdownMenu,
    SearchInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    Trigger,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsStack direction="row" [gap]="3" align="center" wrap>
        <div style="inline-size: 240px">
          <fs-search-input
            placeholder="Name or email"
            [(value)]="word"
            [aria]="{ 'aria-label': 'Search people' }"
          />
        </div>
        <p fsText tone="muted" size="sm" role="status">
          {{ shown().length }} of {{ people().length }}
        </p>
      </div>
      <div fsTableScroll label="People">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Person</th>
              <th fsTableHead>Role</th>
              <th fsTableHead>Last here</th>
              <th fsTableHead align="end">Action</th>
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of shown(); track row.name) {
              @let last = row.role === 'owner' && owners() === 1;
              <tr fsTableRow>
                <td fsTableCell>
                  <div fsStack direction="row" [gap]="3" align="center">
                    <fs-avatar [name]="row.name" size="sm" decorative />
                    <div fsStack [gap]="0">
                      {{ row.name }}
                      <p fsText size="sm" tone="muted">{{ row.mail }}</p>
                    </div>
                  </div>
                </td>
                <td fsTableCell>
                  <fs-select
                    aria-label="Role of {{ row.name }}"
                    size="sm"
                    [items]="ROLES"
                    [disabled]="last"
                    [value]="row.role"
                    (valueChange)="roleOf(row.name, $event)"
                  />
                </td>
                <td fsTableCell>
                  @if (row.seen) {
                    {{ row.seen }}
                  } @else {
                    <span fsBadge size="sm" tone="warning">Invited</span>
                  }
                </td>
                <td fsTableCell align="end">
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-label]="'More for ' + row.name"
                    [fsTrigger]="menu"
                  >
                    More
                  </button>
                  <fs-dropdown-menu
                    #menu
                    align="end"
                    [items]="items(row.seen, last)"
                    (select)="
                      $event.value === 'out'
                        ? remove(row.name)
                        : toast.success('' + row.mail + ' has a new invitation')
                    "
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class RoleTable {
  protected readonly ROLES = ROLES;
  protected readonly toast = toast;
  protected readonly people = signal(FIRST);
  protected readonly word = signal('');
  protected readonly owners = computed(
    () => this.people().filter(({ role }) => role === 'owner').length
  );
  protected readonly shown = computed(() =>
    this.people().filter(({ name, mail }) =>
      `${name} ${mail}`.toLowerCase().includes(this.word().trim().toLowerCase())
    )
  );
  protected readonly remove = (name: string) => {
    const peopleBefore = this.people();
    this.people.set(peopleBefore.filter((one) => one.name !== name));
    toast(`${name} is out`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.people.set(peopleBefore);
        },
      },
    });
  };
  protected readonly roleOf = (name: string, next: string | null) => {
    if (next)
      this.people.set(
        this.people().map((one) => (one.name === name ? { ...one, role: next } : one))
      );
  };
  protected readonly items = (seen: string, last: boolean): readonly MenuEntry[] => [
    ...(seen ? [] : [{ value: 'again', label: 'Invite again' }]),
    { value: 'out', label: 'Take out', tone: 'danger', disabled: last },
  ];
}
