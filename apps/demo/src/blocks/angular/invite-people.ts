import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Form,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  TagsInput,
  Text,
  toast,
} from '@flowact/ui-angular';

const ROLES = [
  { value: 'Lead', label: 'Lead', description: 'Changes everything but the bill' },
  { value: 'Member', label: 'Member', description: 'Changes tasks' },
  { value: 'Guest', label: 'Guest', description: 'Only reads' },
];
const isMail = (text: string) =>
  /^\S+@\S+\.\S+$/.test(text) || 'This is not an email address';
const PLACES = 5;

/** Several addresses at once, one role for all, and a list of who has not answered yet. */
@Component({
  selector: 'app-invite-people',
  imports: [
    Badge,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Field,
    Form,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Select,
    Stack,
    TagsInput,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Invite people</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="5">
          <form fsForm [onSubmit]="send">
            <div fsStack [gap]="4">
              <fs-field
                label="Email addresses"
                description="Press Enter or a comma after each one."
              >
                <fs-tags-input
                  [separators]="[',', ' ']"
                  [validate]="
                    (mail) =>
                      open().some((one) => one.mail === mail)
                        ? 'Already invited'
                        : isMail(mail)
                  "
                  [max]="left()"
                  [(value)]="mails"
                />
              </fs-field>
              <fs-field label="Role">
                <fs-select
                  [items]="ROLES"
                  [value]="role()"
                  (valueChange)="onChange($event)"
                />
              </fs-field>
              <div
                fsStack
                direction="row"
                [gap]="3"
                align="center"
                justify="between"
                wrap
              >
                <p fsText tone="muted" size="sm" role="status">
                  {{ left() - mails().length }} of {{ PLACES }} places are free
                </p>
                <button
                  fsButton
                  type="submit"
                  variant="primary"
                  [disabled]="!mails().length"
                >
                  Invite {{ mails().length || '' }}
                </button>
              </div>
            </div>
          </form>
          <ul fsItemList divided aria-label="Not answered yet">
            @for (one of open(); track one.mail) {
              <li>
                <div fsItem size="sm" style="flex-wrap: wrap">
                  <div fsItemContent style="flex: 1 1 170px">
                    <div fsItemTitle>{{ one.mail }}</div>
                    <p fsItemDescription>{{ one.role }}</p>
                  </div>
                  <div fsItemActions>
                    <span fsBadge size="sm" tone="warning">Waiting</span>
                    <button
                      fsButton
                      size="sm"
                      variant="ghost"
                      (press)="takeBack(one)"
                      [attr.aria-label]="'Take back the invitation of ' + one.mail"
                    >
                      Take back
                    </button>
                  </div>
                </div>
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class InvitePeople {
  protected readonly isMail = isMail;
  protected readonly ROLES = ROLES;
  protected readonly PLACES = PLACES;
  protected readonly mails = signal<readonly string[]>(['ruth@example.com']);
  protected readonly role = signal('Member');
  protected readonly open = signal<readonly { mail: string; role: string }[]>([
    { mail: 'ines@example.com', role: 'Member' },
  ]);
  protected readonly left = computed(() => PLACES - this.open().length);
  protected readonly send = () => {
    const mailsBefore = this.mails();
    this.open.set([
      ...this.open(),
      ...mailsBefore.map((mail) => ({ mail, role: this.role() })),
    ]);
    this.mails.set([]);
    toast.success(
      mailsBefore.length === 1
        ? `${mailsBefore[0]} is invited`
        : `${mailsBefore.length} people are invited`
    );
  };
  protected readonly onChange = (next: string | null) => {
    if (next) this.role.set(next);
  };
  protected readonly takeBack = (one: { mail: string; role: string }) => {
    this.open.set(this.open().filter(({ mail }) => mail !== one.mail));
  };
}
