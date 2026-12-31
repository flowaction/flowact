import { Component, signal } from '@angular/core';
import {
  AvatarGroup,
  Badge,
  Button,
  Columns,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  Progress,
  Select,
  Stack,
  toast,
} from '@flowact/ui-angular';

const STATES = [
  { value: 'Planned', label: 'Planned' },
  { value: 'Running', label: 'Running' },
  { value: 'Done', label: 'Done' },
];
const TONE: Readonly<Record<string, 'info' | 'warning' | 'success'>> = {
  Planned: 'info',
  Running: 'warning',
  Done: 'success',
};
const FACTS = [
  ['Starts', 'January 21'],
  ['Ends', 'January 28'],
  ['Place', 'Lisbon, west side'],
  ['Waits for', 'Remove old frames'],
];
const PEOPLE = [{ name: 'Kenji Arai' }, { name: 'Ola Berg' }, { name: 'Hana Seo' }];

/** The top of one record: its name, its state, and the facts people look for first. */
@Component({
  selector: 'app-record-header',
  imports: [
    AvatarGroup,
    Badge,
    Button,
    Columns,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Heading,
    Progress,
    Select,
    Stack,
  ],
  template: `
    <div fsStack [gap]="5">
      <div fsStack direction="row" [gap]="3" justify="between" align="center" wrap>
        <div fsStack direction="row" [gap]="2" align="center" wrap>
          <h3 fsHeading [size]="2">Install the glass</h3>
          <span fsBadge [tone]="TONE[status()]!">{{ status() }}</span>
        </div>
        <div fsStack direction="row" [gap]="2" align="center">
          <fs-avatar-group label="People" [items]="PEOPLE" [max]="3" size="sm" />
          <button
            fsButton
            variant="ghost"
            [label]="follow() ? 'Stop following' : 'Follow'"
            [attr.aria-pressed]="follow()"
            (press)="onPress()"
          >
            <svg
              viewBox="0 0 24 24"
              [attr.fill]="follow() ? 'currentColor' : 'none'"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" />
            </svg>
          </button>
          <fs-select
            aria-label="State"
            [items]="STATES"
            [value]="status()"
            (valueChange)="state($event)"
          />
          <button fsButton variant="primary" (press)="toast('The form opens')">
            Edit
          </button>
        </div>
      </div>
      <fs-progress
        label="Done"
        [value]="status() === 'Done' ? 100 : status() === 'Planned' ? 0 : 40"
        showValue
      />
      <div fsColumns [columns]="{ base: 1, sm: 2, md: 4 }" [gap]="4">
        @for (row of FACTS; track row[0]) {
          <dl fsDataList orientation="vertical">
            <div fsDataListItem>
              <dt fsDataListLabel>{{ row[0] }}</dt>
              <dd fsDataListValue>{{ row[1] }}</dd>
            </div>
          </dl>
        }
      </div>
    </div>
  `,
})
export class RecordHeader {
  protected readonly TONE = TONE;
  protected readonly PEOPLE = PEOPLE;
  protected readonly STATES = STATES;
  protected readonly toast = toast;
  protected readonly FACTS = FACTS;
  protected readonly status = signal('Running');
  protected readonly follow = signal(false);
  protected readonly onPress = () => {
    const followBefore = this.follow();
    this.follow.set(!followBefore);
    toast(followBefore ? 'You get no more news' : 'You get news of this task');
  };
  protected readonly state = (next: string | null) => {
    if (next) this.status.set(next);
  };
}
