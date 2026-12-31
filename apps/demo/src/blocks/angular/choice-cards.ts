import { Component, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  RadioGroup,
  Text,
  toast,
} from '@flowact/ui-angular';

const WAYS = [
  { value: 'now', label: 'Start now', description: 'The team gets the plan today.' },
  {
    value: 'monday',
    label: 'Start on Monday',
    description: 'Everyone has the weekend to read it.',
  },
  { value: 'draft', label: 'Keep it as a draft', description: 'Only you can see it.' },
];
const THEN: Readonly<Record<string, string>> = {
  now: 'Six people get a mail.',
  monday: 'The mail goes out on January 25.',
  draft: 'No mail is sent.',
};

/** A choice that needs a sentence, and what comes of it. */
@Component({
  selector: 'app-choice-cards',
  imports: [
    Button,
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
    RadioGroup,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>When does the plan start?</h3></div>
      <div fsCardContent>
        <fs-radio-group
          label="Start of the plan"
          [items]="WAYS"
          [(value)]="way"
          variant="card"
        />
      </div>
      <div fsCardFooter style="justify-content: space-between; gap: 12px">
        <p fsText tone="muted" size="sm" role="status">{{ THEN[way()] }}</p>
        <button fsButton variant="primary" (press)="goOn()">Go on</button>
      </div>
    </div>
  `,
})
export class ChoiceCards {
  protected readonly WAYS = WAYS;
  protected readonly THEN = THEN;
  protected readonly way = signal<string>('monday');
  protected readonly goOn = () =>
    void toast.success(WAYS.find(({ value }) => value === this.way())!.label);
}
