import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  Field,
  Form,
  Input,
  RadioGroup,
  Stack,
  Text,
  Trigger,
  type ChoiceItem,
  type FormValues,
} from '@flowact/ui-angular';

interface Pay {
  readonly id: number;
  readonly name: string;
  readonly until: string;
  readonly old?: boolean;
}
const FIRST: readonly Pay[] = [
  { id: 1, name: 'Card ending in 4242', until: '08/28' },
  { id: 2, name: 'Card ending in 1881', until: '01/27', old: true },
];

/** The cards a plan is paid with: which one is used, which one runs out, and a new one. */
@Component({
  selector: 'app-payment-methods',
  imports: [
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Dialog,
    Field,
    Form,
    Input,
    RadioGroup,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>How you pay</h3>
        <p fsCardDescription role="status">{{ text() }} pays on February 1</p>
      </div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <fs-radio-group
            label="Pay with"
            variant="card"
            [items]="payWithItems()"
            [(value)]="main"
          />
          <div fsStack direction="row" [gap]="2" justify="end" wrap>
            <button fsButton [disabled]="cards().length < 2" (press)="takeThisOne()">
              Take this one out
            </button>
            <button fsButton variant="primary" [fsTrigger]="dialog">Add a card</button>
            <fs-dialog #dialog title="A new card" size="sm" [(open)]="adding">
              @if (adding()) {
                <form fsForm [onSubmit]="submit">
                  <div fsStack [gap]="4">
                    <p fsText size="sm" tone="muted">
                      In your app, put the field of your payment service here. Card
                      numbers should not pass through your server.
                    </p>
                    <fs-field label="Number" name="number" required>
                      <input
                        fsInput
                        inputmode="numeric"
                        autocomplete="off"
                        placeholder="0000 0000 0000 0000"
                      />
                    </fs-field>
                    <fs-field label="Good until" name="until" required>
                      <input fsInput autocomplete="off" placeholder="MM/YY" />
                    </fs-field>
                    <button fsButton type="submit" variant="primary">Add it</button>
                  </div>
                </form>
              }
            </fs-dialog>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PaymentMethods {
  protected readonly cards = signal(FIRST);
  protected readonly main = signal('1');
  protected readonly adding = signal(false);
  protected readonly add = (number: string, until: string) => {
    const id = Math.max(...this.cards().map((one) => one.id)) + 1;
    this.cards.set([
      ...this.cards(),
      { id, name: `Card ending in ${number.replace(/\D/g, '').slice(-4)}`, until },
    ]);
    this.adding.set(false);
  };
  protected readonly text = computed(
    () => this.cards().find(({ id }) => String(id) === this.main())!.name
  );
  protected readonly payWithItems = computed<readonly ChoiceItem[]>(() =>
    this.cards().map(({ id, name, until, old }) => ({
      value: String(id),
      label: name,
      description: old ? `Runs out this month, ${until}` : `Good until ${until}`,
    }))
  );
  protected readonly takeThisOne = () => {
    const left = this.cards().filter(({ id }) => String(id) !== this.main());
    this.cards.set(left);
    this.main.set(String(left[0]!.id));
  };
  protected readonly submit = ({ number, until }: FormValues) => {
    if (!/^[\d ]{16,19}$/.test(String(number)))
      return { number: 'Write all 16 digits' };
    if (!/^(0[1-9]|1[0-2])\/\d\d$/.test(String(until))) return { until: 'Like 08/28' };
    this.add(String(number), String(until));
  };
}
