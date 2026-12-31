import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  CopyButton,
  Dialog,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Select,
  Separator,
  Stack,
  Text,
  Trigger,
} from '@flowact/ui-angular';

const RIGHTS = [
  { value: 'write', label: 'Can change it' },
  { value: 'read', label: 'Can read it' },
  { value: 'none', label: 'Take out' },
];
const LINK = [
  { value: 'closed', label: 'Only people in the list' },
  { value: 'team', label: 'Everyone in the team' },
  { value: 'all', label: 'Anyone with the link' },
];

/** Who can open this, what each of them may do, and a link for the rest. */
@Component({
  selector: 'app-share-dialog',
  imports: [
    Avatar,
    Button,
    CopyButton,
    Dialog,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Select,
    Separator,
    Stack,
    Text,
    Trigger,
  ],
  template: `
    <div fsItem variant="outline" style="max-inline-size: 560px; margin-inline: auto">
      <div fsItemContent>
        <div fsItemTitle>Offer Porto.pdf</div>
        <p fsItemDescription>{{ people().length + 1 }} people, {{ text() }}</p>
      </div>
      <div fsItemActions>
        <button fsButton variant="primary" [fsTrigger]="dialog">Share</button>
        <fs-dialog #dialog title="Share Offer Porto.pdf">
          <div fsStack [gap]="4">
            <form fsForm [onSubmit]="add">
              <div fsStack direction="row" [gap]="2" align="end">
                <fs-field label="Add someone" style="flex: 1">
                  <input
                    fsInput
                    type="email"
                    placeholder="name@example.com"
                    required
                    [(value)]="mail"
                  />
                </fs-field>
                <button
                  fsButton
                  type="submit"
                  [disabled]="
                    !mail().includes('@') || people().some((one) => one.mail === mail())
                  "
                >
                  Add
                </button>
              </div>
            </form>
            <ul fsItemList>
              <li>
                <div fsItem size="xs">
                  <div fsItemMedia>
                    <fs-avatar name="Hana Seo" size="sm" decorative />
                  </div>
                  <div fsItemContent><div fsItemTitle>Hana Seo, you</div></div>
                  <div fsItemActions><p fsText tone="muted" size="sm">Owner</p></div>
                </div>
              </li>
              @for (one of people(); track one.mail) {
                <li>
                  <div fsItem size="xs">
                    <div fsItemMedia>
                      <fs-avatar [name]="one.name" size="sm" decorative />
                    </div>
                    <div fsItemContent>
                      <div fsItemTitle>{{ one.name }}</div>
                    </div>
                    <div fsItemActions>
                      <fs-select
                        aria-label="What {{ one.name }} may do"
                        size="sm"
                        [items]="RIGHTS"
                        [value]="one.right"
                        (valueChange)="what(one, $event)"
                      />
                    </div>
                  </div>
                </li>
              }
            </ul>
            <div fsSeparator></div>
            <fs-field label="Who else can open it">
              <fs-select
                [items]="LINK"
                [value]="link()"
                (valueChange)="onChange($event)"
              />
            </fs-field>
            <div fsStack direction="row" [gap]="2" align="center">
              <input
                fsInput
                aria-label="Link"
                readOnly
                value="https://example.com/s/offer-porto"
                style="flex: 1"
              />
              <button
                fsCopyButton
                value="https://example.com/s/offer-porto"
                variant="outline"
                showLabel
              ></button>
            </div>
          </div>
        </fs-dialog>
      </div>
    </div>
  `,
})
export class ShareDialog {
  protected readonly RIGHTS = RIGHTS;
  protected readonly LINK = LINK;
  protected readonly people = signal([
    { name: 'Ola Berg', mail: 'ola@example.com', right: 'write' },
    { name: 'Kenji Arai', mail: 'kenji@example.com', right: 'read' },
  ]);
  protected readonly link = signal('closed');
  protected readonly mail = signal('');
  protected readonly add = () => {
    this.people.set([
      ...this.people(),
      { name: this.mail().split('@')[0]!, mail: this.mail(), right: 'read' },
    ]);
    this.mail.set('');
  };
  protected readonly text = computed(() =>
    LINK.find(({ value }) => value === this.link())!.label.toLowerCase()
  );
  protected readonly what = (
    one: { name: string; mail: string; right: string },
    right: string | null
  ) => {
    if (right)
      this.people.set(
        right === 'none'
          ? this.people().filter((is) => is !== one)
          : this.people().map((is) => (is === one ? { ...is, right } : is))
      );
  };
  protected readonly onChange = (next: string | null) => {
    if (next) this.link.set(next);
  };
}
