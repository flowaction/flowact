import {
  Component,
  input,
  output,
  signal,
  type ElementRef,
  viewChild,
} from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Stack,
  Text,
} from '@flowact/ui-angular';

const FACTS = [
  { id: 'name', label: 'Name', text: 'Greenhouse retrofit' },
  { id: 'place', label: 'Place', text: 'Rua das Flores 12' },
  { id: 'phone', label: 'Phone', text: '' },
];

@Component({
  selector: 'app-edit',
  imports: [Button, Input, Stack, Text],
  host: { style: 'display: contents' },
  template: `
    <div #box>
      @if (draft() === undefined) {
        <button
          fsButton
          variant="ghost"
          size="sm"
          [attr.aria-label]="
            '' + (text() || 'Add') + ', change ' + label().toLowerCase()
          "
          (press)="draft.set(text())"
          style="justify-content: start; font-weight: 400"
        >
          @if (text()) {
            {{ text() }}
          } @else {
            <span fsText tone="muted">Add</span>
          }
        </button>
      } @else {
        <div fsStack direction="row" [gap]="2" (keydown)="onKeyDown($event)">
          <div style="flex: 1">
            <input
              fsInput
              autofocus
              size="sm"
              [attr.aria-label]="label()"
              [(value)]="draft"
            />
          </div>
          <button fsButton size="sm" variant="primary" (press)="end(true)">Keep</button>
          <button fsButton size="sm" variant="ghost" (press)="end(false)">
            Cancel
          </button>
        </div>
      }
    </div>
  `,
})
export class Edit {
  readonly label = input.required<string>();
  readonly text = input.required<string>();
  readonly keep = output<string>();
  protected readonly draft = signal<string | undefined>(undefined);
  private readonly box = viewChild<ElementRef<HTMLDivElement>>('box');
  protected readonly end = (keep: boolean) => {
    if (keep && this.draft() !== undefined) this.keep.emit(this.draft()!.trim());
    this.draft.set(undefined);
    requestAnimationFrame(() =>
      this.box()?.nativeElement?.querySelector('button')?.focus()
    );
  };
  protected readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      this.end(event.key === 'Enter');
    }
  };
}

/** Text that turns into a field when you press it. Enter keeps it, Escape does not. */
@Component({
  selector: 'app-inline-edit-field',
  imports: [
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Edit,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 480px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>The project</h3>
        <p fsCardDescription>Press a value to change it.</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="2">
          @for (row of facts(); track row.id) {
            <div
              style="display: grid; grid-template-columns: 60px minmax(0, 1fr); gap: 10px; align-items: center"
            >
              <p fsText size="sm" tone="muted">{{ row.label }}</p>
              <app-edit
                [label]="row.label"
                [text]="row.text"
                (keep)="onKeep(row.id, $event)"
              />
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class InlineEditField {
  protected readonly facts = signal(FACTS);
  protected readonly onKeep = (id: string, next: string) => {
    this.facts.set(
      this.facts().map((one) => (one.id === id ? { ...one, text: next } : one))
    );
  };
}
