import {
  afterRenderEffect,
  Component,
  computed,
  signal,
  type ElementRef,
  viewChild,
} from '@angular/core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Field,
  Input,
  Link,
  Stack,
  toast,
} from '@flowact/ui-angular';

const FIELDS = [
  {
    id: 'name',
    label: 'Name of the project',
    wrong: (is: string) => !is.trim() && 'Give the project a name',
  },
  {
    id: 'email',
    label: 'Email of the customer',
    wrong: (is: string) =>
      !/^\S+@\S+\.\S+$/.test(is) && 'Write an address like name@example.com',
  },
  {
    id: 'budget',
    label: 'Budget in euros',
    wrong: (is: string) => !(Number(is) > 0) && 'Write a number above 0',
  },
  { id: 'place', label: 'Place', wrong: () => false as const },
];

/** What is wrong with a long form, on top, with a link to each field. */
@Component({
  selector: 'app-error-summary',
  imports: [Alert, AlertDescription, AlertTitle, Button, Field, Input, Link, Stack],
  template: `
    <form
      novalidate
      style="max-inline-size: 520px; margin-inline: auto"
      (submit)="$event.preventDefault(); send()"
    >
      <div fsStack [gap]="4">
        @if (tried() && wrong().length > 0) {
          <div #top [attr.tabindex]="-1">
            <div fsAlert tone="danger">
              <div fsAlertTitle>
                {{ wrong().length }}
                {{ wrong().length === 1 ? 'field needs' : 'fields need' }} another look
              </div>
              <div fsAlertDescription>
                <ul style="margin: 0; padding-inline-start: 18px">
                  @for (row of wrong(); track row.id) {
                    <li>
                      <a
                        fsLink
                        [attr.href]="'#project-' + row.id"
                        (click)="$event.preventDefault(); goTo(row.id)"
                      >
                        {{ row.text }}
                      </a>
                    </li>
                  }
                </ul>
              </div>
            </div>
          </div>
        }
        @for (row of FIELDS; track row.id) {
          <fs-field
            [label]="row.label"
            [error]="
              tried() ? wrong().find((one) => one.id === row.id)?.text : undefined
            "
          >
            <input
              fsInput
              [attr.id]="'project-' + row.id"
              [value]="values()[row.id]!"
              (valueChange)="onChange(row.id, $event)"
            />
          </fs-field>
        }
        <div fsStack direction="row" justify="end">
          <button fsButton type="submit" variant="primary">Make the project</button>
        </div>
      </div>
    </form>
  `,
})
export class ErrorSummary {
  protected readonly FIELDS = FIELDS;
  protected readonly values = signal<Readonly<Record<string, string>>>({
    name: '',
    email: 'clara@',
    budget: 'about 5000',
    place: 'Lisbon',
  });
  protected readonly tried = signal(false);
  private readonly top = viewChild<ElementRef<HTMLDivElement>>('top');
  protected readonly wrong = computed(() =>
    FIELDS.flatMap((field) => {
      const text = field.wrong(this.values()[field.id]!);
      return text ? [{ id: field.id, text }] : [];
    })
  );
  protected readonly goTo = (id: string) =>
    document.getElementById(`project-${id}`)?.focus();
  protected readonly send = () => {
    if (!this.wrong().length) return void toast.success('The project is made');
    if (this.tried()) this.top()?.nativeElement?.focus();
    this.tried.set(true);
  };
  protected readonly onChange = (id: string, next: string) => {
    this.values.set({ ...this.values(), [id]: next });
  };

  constructor() {
    afterRenderEffect(() => {
      if (this.tried()) this.top()?.nativeElement?.focus();
    });
  }
}
