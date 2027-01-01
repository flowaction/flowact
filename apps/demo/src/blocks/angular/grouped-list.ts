import { Component, signal, type ElementRef, viewChild } from '@angular/core';
import {
  Avatar,
  Button,
  Heading,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  Stack,
} from '@flowact/ui-angular';

const NAMES = [
  'Amara Diallo',
  'Clara Mendes',
  'Hana Seo',
  'Ines Moreau',
  'Kenji Arai',
  'Lena Voss',
  'Leo Fischer',
  'Mei Tanaka',
  'Ola Berg',
  'Oscar Lind',
  'Priya Nair',
  'Ruth Okafor',
  'Sara Costa',
  'Tomas Berg',
];
const GROUPS = [...new Set(NAMES.map((name) => name[0]!))].map(
  (letter) => [letter, NAMES.filter((name) => name.startsWith(letter))] as const
);

/** A long list under headings that stay in sight, with a way to jump to a letter. */
@Component({
  selector: 'app-grouped-list',
  imports: [Avatar, Button, Heading, Item, ItemContent, ItemMedia, ItemTitle, Stack],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 420px; margin-inline: auto">
      <div
        fsStack
        direction="row"
        [gap]="1"
        wrap
        role="group"
        aria-label="Jump to a letter"
      >
        @for (row of GROUPS; track row[0]) {
          <button
            fsButton
            size="xs"
            [variant]="row[0] === at() ? 'secondary' : 'ghost'"
            [attr.aria-pressed]="row[0] === at()"
            (press)="jump(row[0])"
          >
            {{ row[0] }}
          </button>
        }
      </div>
      <div
        #box
        role="region"
        aria-label="People"
        tabindex="0"
        (scroll)="people($event)"
        style="position: relative; block-size: 320px; overflow-y: auto; border: 1px solid var(--fs-border); border-radius: 8px"
      >
        @for (row of GROUPS; track row[0]) {
          <section [attr.data-letter]="row[0]">
            <h3
              fsHeading
              [size]="4"
              style="position: sticky; inset-block-start: 0; z-index: 1; padding: 6px 12px; background: var(--fs-bg); border-block-end: 1px solid var(--fs-border)"
            >
              {{ row[0] }}
            </h3>
            <ul style="margin: 0; padding: 0; list-style: none">
              @for (name of row[1]; track name) {
                <li>
                  <div fsItem size="sm">
                    <div fsItemMedia>
                      <fs-avatar [name]="name" size="sm" decorative />
                    </div>
                    <div fsItemContent>
                      <div fsItemTitle>{{ name }}</div>
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>
        }
      </div>
    </div>
  `,
})
export class GroupedList {
  protected readonly GROUPS = GROUPS;
  private readonly box = viewChild<ElementRef<HTMLDivElement>>('box');
  protected readonly at = signal('A');
  protected readonly jump = (letter: string) => {
    const head = this.box()?.nativeElement!.querySelector<HTMLElement>(
      `[data-letter="${letter}"]`
    )!;
    this.box()?.nativeElement!.scrollTo({ top: head.offsetTop });
    this.at.set(letter);
  };
  protected readonly people = (event: Event) => {
    const { scrollTop, children } = event.currentTarget as HTMLDivElement;
    const heads = [...children] as HTMLElement[];
    this.at.set(
      heads.filter((one) => one.offsetTop <= scrollTop + 2).at(-1)?.dataset['letter'] ??
        'A'
    );
  };
}
