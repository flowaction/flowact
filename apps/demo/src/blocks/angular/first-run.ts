import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  Progress,
  Stack,
  Text,
} from '@flowact/ui-angular';

const STEPS = [
  {
    id: 'project',
    name: 'Make your first project',
    text: 'Give it a name and the day it starts.',
    does: 'Make a project',
  },
  {
    id: 'people',
    name: 'Invite two people',
    text: 'They see the plan and what is theirs.',
    does: 'Invite people',
  },
  {
    id: 'tasks',
    name: 'Bring your tasks',
    text: 'From a table, a calendar, or by hand.',
    does: 'Choose a file',
  },
  {
    id: 'phone',
    name: 'Get the app on your phone',
    text: 'It works without a connection too.',
    does: 'Send me the link',
  },
];

/** What to do first in a new workspace: four steps, one open at a time, and gone when all are done. */
@Component({
  selector: 'app-first-run',
  imports: [
    Button,
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Collapsible,
    Progress,
    Stack,
    Text,
  ],
  template: `
    @if (away()) {
      <div fsStack align="center">
        <button fsButton variant="ghost" (press)="away.set(false)">
          Show the first steps again
        </button>
      </div>
    } @else {
      <div fsCard style="max-inline-size: 520px; margin-inline: auto">
        <div fsCardHeader>
          <h3 fsCardTitle>{{ all() ? 'You are ready' : 'First steps' }}</h3>
          <p fsCardDescription role="status">
            {{ done().length }} of {{ STEPS.length }} done
          </p>
          <div fsCardAction>
            <button fsButton size="sm" variant="ghost" (press)="away.set(true)">
              Hide
            </button>
          </div>
        </div>
        <div fsCardContent>
          <div fsStack [gap]="3">
            <fs-progress
              label="First steps"
              hideLabel
              size="sm"
              [value]="done().length"
              [max]="STEPS.length"
              [tone]="all() ? 'success' : 'primary'"
            />
            @for (row of STEPS; track row.id) {
              <fs-collapsible
                [label]="done().includes(row.id) ? '' + row.name + ', done' : row.name"
                [open]="open() === row.id"
                (openChange)="open.set($event ? row.id : undefined)"
              >
                <div fsStack [gap]="3">
                  <p fsText tone="muted">{{ row.text }}</p>
                  <div fsStack direction="row">
                    <button
                      fsButton
                      size="sm"
                      variant="primary"
                      [disabled]="done().includes(row.id)"
                      (press)="finish(row.id)"
                    >
                      {{ row.does }}
                    </button>
                  </div>
                </div>
              </fs-collapsible>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class FirstRun {
  protected readonly STEPS = STEPS;
  protected readonly done = signal<readonly string[]>(['project']);
  protected readonly open = signal<string | undefined>('people');
  protected readonly away = signal(false);
  protected readonly finish = (id: string) => {
    const now = [...this.done(), id];
    this.done.set(now);
    this.open.set(STEPS.find((one) => !now.includes(one.id))?.id);
  };
  protected readonly all = computed(() => this.done().length === STEPS.length);
}
