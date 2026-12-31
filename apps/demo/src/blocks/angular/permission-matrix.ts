import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Checkbox,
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
} from '@flowact/ui-angular';

const ROLES = ['Owner', 'Lead', 'Member', 'Guest'];
const RIGHTS = [
  { id: 'read', name: 'See the plan' },
  { id: 'write', name: 'Change tasks', needs: 'read' },
  { id: 'people', name: 'Give work to people', needs: 'write' },
  { id: 'delete', name: 'Delete a project', needs: 'write' },
];
const FIRST: Readonly<Record<string, readonly string[]>> = {
  Owner: RIGHTS.map(({ id }) => id),
  Lead: ['read', 'write', 'people'],
  Member: ['read', 'write'],
  Guest: ['read'],
};
const needed = (id: string): string[] => {
  const up = RIGHTS.find((one) => one.id === id)?.needs;
  return up ? [up, ...needed(up)] : [];
};

/** What each role may do, as boxes. Turning on a right that needs another turns on both. */
@Component({
  selector: 'app-permission-matrix',
  imports: [
    Badge,
    Button,
    Checkbox,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
  ],
  template: `
    <div fsStack [gap]="3">
      <div fsTableScroll label="Rights of each role">
        <table fsTable style="white-space: nowrap">
          <thead fsTableHeader>
            <tr fsTableRow>
              <th fsTableHead>Right</th>
              @for (role of ROLES; track role) {
                <th fsTableHead align="center">{{ role }}</th>
              }
            </tr>
          </thead>
          <tbody fsTableBody>
            @for (row of RIGHTS; track row.id) {
              <tr fsTableRow>
                <td fsTableCell>{{ row.name }}</td>
                @for (role of ROLES; track role) {
                  <td fsTableCell align="center">
                    <fs-checkbox
                      [checked]="may()[role]!.includes(row.id)"
                      [disabled]="role === 'Owner'"
                      (checkedChange)="turn(role, row.id, $event)"
                      [aria]="{ 'aria-label': '' + role + ': ' + row.name }"
                    />
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div fsStack direction="row" [gap]="2" align="center" justify="between" wrap>
        <p fsText tone="muted" size="sm">An owner can always do everything.</p>
        <div fsStack direction="row" [gap]="2" align="center">
          @if (count() > 0) {
            <span fsBadge tone="warning" role="status">{{ count() }} changed</span>
          }
          <button fsButton [disabled]="!count()" (press)="may.set(saved())">
            Undo
          </button>
          <button
            fsButton
            variant="primary"
            [disabled]="!count()"
            (press)="saved.set(may()); toast.success('Rights saved')"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  `,
})
export class PermissionMatrix {
  protected readonly ROLES = ROLES;
  protected readonly RIGHTS = RIGHTS;
  protected readonly toast = toast;
  protected readonly may = signal(FIRST);
  protected readonly saved = signal(FIRST);
  protected readonly turn = (role: string, id: string, on: boolean) => {
    this.may.set({
      ...this.may(),
      [role]: on
        ? [...new Set([...this.may()[role]!, id, ...needed(id)])]
        : this.may()[role]!.filter((one) => one !== id && !needed(one).includes(id)),
    });
  };
  protected readonly count = computed(() =>
    ROLES.reduce(
      (sum, role) =>
        sum +
        RIGHTS.filter(
          ({ id }) =>
            this.may()[role]!.includes(id) !== this.saved()[role]!.includes(id)
        ).length,
      0
    )
  );
}
