import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Combobox,
  Link,
  Stack,
  Text,
  toast,
  type ListEntry,
} from '@flowact/ui-angular';

const ALL = [
  { id: 'A-2044', name: 'Order A-2044', kind: 'Order' },
  { id: 'offer', name: 'Offer, glass', kind: 'File' },
  { id: 'permit', name: 'Permit 4410', kind: 'File' },
  { id: 'heating', name: 'Connect the heating', kind: 'Task' },
  { id: 'lights', name: 'Hang the lights', kind: 'Task' },
  { id: 'porto', name: 'Porto Glass', kind: 'Company' },
];

/** What belongs to a record, by kind, with a way to add a link or cut it. */
@Component({
  selector: 'app-related-records',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Combobox,
    Link,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 520px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Belongs to Install the glass</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          @for (row of groups(); track row[0]) {
            <div fsStack [gap]="1">
              <p fsText size="sm" tone="muted">
                {{ row[0] }}{{ row[1].length > 1 ? ', ' + row[1].length : '' }}
              </p>
              @for (each of row[1]; track each.id) {
                <div fsStack direction="row" [gap]="2" align="center" justify="between">
                  <a
                    fsLink
                    [attr.href]="'#' + each.id"
                    (click)="$event.preventDefault()"
                  >
                    {{ each.name }}
                  </a>
                  <button
                    fsButton
                    size="xs"
                    variant="ghost"
                    [attr.aria-label]="'Cut the link to ' + each.name"
                    (press)="cut(each.id, each.name)"
                  >
                    Cut
                  </button>
                </div>
              }
            </div>
          }
          @if (!linked().length) {
            <p fsText tone="muted">Nothing is linked yet.</p>
          }
          @for (key of [linked().length]; track key) {
            <fs-combobox
              aria-label="Link something"
              placeholder="Link something"
              [items]="linkSomethingItems()"
              [value]="null"
              (valueChange)="linkSomething($event)"
            />
          }
        </div>
      </div>
    </div>
  `,
})
export class RelatedRecords {
  protected readonly linked = signal<readonly string[]>(['A-2044', 'offer', 'lights']);
  protected readonly rest = computed(() =>
    ALL.filter(({ id }) => !this.linked().includes(id))
  );
  protected readonly groups = computed(() =>
    [...new Set(ALL.map(({ kind }) => kind))]
      .map(
        (kind) =>
          [
            kind,
            ALL.filter((one) => one.kind === kind && this.linked().includes(one.id)),
          ] as const
      )
      .filter(([, list]) => list.length)
  );
  protected readonly cut = (id: string, name: string) => {
    const linkedBefore = this.linked();
    this.linked.set(linkedBefore.filter((one) => one !== id));
    toast(`${name} is no longer linked`, {
      action: {
        label: 'Undo',
        onPress: () => {
          this.linked.set(linkedBefore);
        },
      },
    });
  };
  protected readonly linkSomethingItems = computed<readonly ListEntry[]>(() =>
    this.rest().map(({ id, name, kind }) => ({
      value: id,
      label: name,
      description: kind,
    }))
  );
  protected readonly linkSomething = (id: string | null) => {
    if (id) this.linked.set([...this.linked(), id]);
  };
}
