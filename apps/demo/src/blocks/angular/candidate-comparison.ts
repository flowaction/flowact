import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';
import { euros } from './orders.ts';

const PEOPLE = [
  { name: 'Kenji Arai', end: 'January 28', cost: 2520, hours: 44, moves: 'Nothing' },
  {
    name: 'Lena Voss',
    end: 'January 27',
    cost: 2880,
    hours: 36,
    moves: 'West side doors, 2 days',
  },
  {
    name: 'Ola Berg',
    end: 'February 2',
    cost: 2100,
    hours: 52,
    moves: 'Pier 3 repair, 4 days',
  },
];
const FACTS = [
  { label: 'Done', read: (one: (typeof PEOPLE)[number]) => one.end },
  { label: 'Costs', read: (one: (typeof PEOPLE)[number]) => euros(one.cost) },
  {
    label: 'Hours in the week',
    read: (one: (typeof PEOPLE)[number]) => `${one.hours} of 40`,
  },
  { label: 'Moves', read: (one: (typeof PEOPLE)[number]) => one.moves },
];

/** Three people for one job, side by side: what it costs, when it ends, and what it moves. */
@Component({
  selector: 'app-candidate-comparison',
  imports: [
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    Stack,
    Text,
  ],
  template: `
    <div fsStack [gap]="4">
      <div fsColumns [columns]="{ base: 1, sm: 3 }" [gap]="3">
        @for (one of PEOPLE; track one.name) {
          @let on = one.name === who();
          <div fsColumn>
            <div
              fsCard
              style="block-size: 100%"
              [style.outline]="on ? '2px solid var(--fs-primary)' : null"
            >
              <div fsCardContent>
                <div fsStack [gap]="4">
                  <div fsStack direction="row" [gap]="2" align="center">
                    <fs-avatar [name]="one.name" size="sm" decorative />
                    <p fsText weight="medium">{{ one.name }}</p>
                  </div>
                  <dl fsDataList size="sm" orientation="vertical">
                    @for (each of FACTS; track each.label) {
                      <div fsDataListItem>
                        <dt fsDataListLabel>{{ each.label }}</dt>
                        <dd fsDataListValue>{{ each.read(one) }}</dd>
                      </div>
                    }
                  </dl>
                  @if (one.hours > 40) {
                    <span fsBadge size="sm" tone="warning" style="align-self: start">
                      {{ one.hours - 40 }} hours too many
                    </span>
                  }
                  <button
                    fsButton
                    size="sm"
                    [attr.aria-pressed]="on"
                    [variant]="on ? 'primary' : 'outline'"
                    [attr.aria-label]="
                      '' + (on ? 'Chosen' : 'Choose') + ': ' + one.name
                    "
                    (press)="who.set(one.name)"
                  >
                    {{ on ? 'Chosen' : 'Choose' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        }
      </div>
      <div fsStack direction="row" [gap]="3" align="center" justify="end" wrap>
        <p fsText role="status" tone="muted">
          Done {{ chosen().end }}, for {{ euros(chosen().cost) }}
        </p>
        <button
          fsButton
          variant="primary"
          (press)="toast.success('' + who() + ' sets the glass')"
        >
          Give the job to {{ who().split(' ')[0] }}
        </button>
      </div>
    </div>
  `,
})
export class CandidateComparison {
  protected readonly PEOPLE = PEOPLE;
  protected readonly FACTS = FACTS;
  protected readonly euros = euros;
  protected readonly toast = toast;
  protected readonly who = signal('Kenji Arai');
  protected readonly chosen = computed(() =>
    PEOPLE.find(({ name }) => name === this.who())!
  );
}
