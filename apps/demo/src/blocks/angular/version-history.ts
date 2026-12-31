import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

interface Version {
  readonly id: number;
  readonly who: string;
  readonly when: string;
  readonly text: string;
}
const FIRST: readonly Version[] = [
  {
    id: 1,
    who: 'Hana Seo',
    when: 'January 12',
    text: 'We replace the glass of the roof. The work takes three weeks.',
  },
  {
    id: 2,
    who: 'Kenji Arai',
    when: 'January 14',
    text: 'We replace the glass of the roof and the east wall. The work takes three weeks.',
  },
  {
    id: 3,
    who: 'Hana Seo',
    when: 'January 18',
    text: 'We replace the glass of the roof and the east wall. The work takes four weeks and ends on February 5.',
  },
];
/** The words of two texts in order, each kept, taken out, or put in. */
function changes(before: string, after: string) {
  const a = before.split(' '),
    b = after.split(' ');
  const best = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i]![j] =
        a[i] === b[j]
          ? best[i + 1]![j + 1]! + 1
          : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const out: { word: string; as: 'same' | 'out' | 'in' }[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j])
      (out.push({ word: a[i++]!, as: 'same' }), j++);
    else if (i < a.length && (j === b.length || best[i + 1]![j]! >= best[i]![j + 1]!))
      out.push({ word: a[i++]!, as: 'out' });
    else out.push({ word: b[j++]!, as: 'in' });
  }
  return out;
}

/** Earlier versions of a text: read what changed in each, and bring one back. */
@Component({
  selector: 'app-version-history',
  imports: [
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Text,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 5 }" [gap]="5">
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <ul fsItemList>
          @for (one of rows(); track one.id) {
            <li>
              <button
                fsItem
                type="button"
                size="sm"
                [attr.aria-current]="one.id === id()"
                (click)="id.set(one.id)"
                style="inline-size: 100%"
                [style.background]="
                  one.id === id() ? 'var(--fs-item-active-bg)' : 'transparent'
                "
              >
                <div fsItemMedia>
                  <fs-avatar [name]="one.who" size="sm" decorative />
                </div>
                <div fsItemContent>
                  <div fsItemTitle>
                    {{ one.when }}&ngsp;
                    @if (one === now()) {
                      <span fsBadge size="sm">Now</span>
                    }
                  </div>
                  <p fsItemDescription>{{ one.who }}</p>
                </div>
              </button>
            </li>
          }
        </ul>
      </div>
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <div fsCard>
          <div fsCardContent>
            <div fsStack [gap]="4">
              <p fsText style="line-height: 1.7">
                @for (row of shown2(); track $index; let i = $index) {
                  <span>
                    @if (row.as === 'out') {
                      <del style="color: var(--fs-muted-fg)">{{ row.word }}</del>
                    } @else if (row.as === 'in') {
                      <ins style="font-weight: 600">{{ row.word }}</ins>
                    } @else {
                      {{ row.word }}
                    }
                    {{ ' ' }}
                  </span>
                }
              </p>
              <p fsText tone="muted" size="sm">
                {{
                  at()
                    ? 'Underlined words are new, struck ones are gone.'
                    : 'The first version.'
                }}
              </p>
              <div fsStack direction="row">
                <button fsButton [disabled]="shown() === now()" (press)="back()">
                  Bring this one back
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class VersionHistory {
  protected readonly all = signal(FIRST);
  protected readonly id = signal(3);
  protected readonly at = computed(() =>
    this.all().findIndex((one) => one.id === this.id())
  );
  protected readonly shown = computed(() => this.all()[this.at()]!);
  protected readonly now = computed(() => this.all().at(-1)!);
  protected readonly back = () => {
    const shownBefore = this.shown();
    const next = {
      id: this.now().id + 1,
      who: 'You',
      when: 'Now',
      text: shownBefore.text,
    };
    this.all.set([...this.all(), next]);
    this.id.set(next.id);
    toast.success(`The text of ${shownBefore.when} is back`);
  };
  protected readonly rows = computed(() => [...this.all()].reverse());
  protected readonly shown2 = computed(() =>
    this.at()
      ? changes(this.all()[this.at() - 1]!.text, this.shown().text)
      : this.shown()
          .text.split(' ')
          .map((word) => ({ word, as: 'same' as const }))
  );
}
