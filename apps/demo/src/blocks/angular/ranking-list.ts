import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
  Tabs,
  Text,
} from '@flowact/ui-angular';

const LISTS = {
  Pages: [
    { name: '/plans', now: 4210, before: 2 },
    { name: '/', now: 3980, before: 1 },
    { name: '/docs/start', now: 2140, before: 3 },
    { name: '/contact', now: 960, before: 5 },
    { name: '/news', now: 610, before: 4 },
  ],
  Countries: [
    { name: 'Portugal', now: 5120, before: 1 },
    { name: 'Germany', now: 2890, before: 3 },
    { name: 'France', now: 2410, before: 2 },
    { name: 'Japan', now: 1130, before: 4 },
    { name: 'Norway', now: 350, before: 5 },
  ],
} as const;
const number = new Intl.NumberFormat('en-US');

/** Who or what is ahead, with a bar for each and how the place changed. */
@Component({
  selector: 'app-ranking-list',
  imports: [Badge, Card, CardContent, CardHeader, CardTitle, Stack, Tabs, Text],
  template: `
    <div fsCard style="max-inline-size: 560px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Visits this week</h3></div>
      <div fsCardContent>
        <div fsStack [gap]="4">
          <fs-tabs
            label="By"
            [items]="byItems"
            [value]="name()"
            (valueChange)="by($event)"
          />
          <ol style="display: grid; gap: 6px; margin: 0; padding: 0; list-style: none">
            @for (one of list(); track one.name; let i = $index) {
              @let up = one.before - i - 1;
              <li
                style="position: relative; display: flex; gap: 10px; align-items: center; padding: 8px 10px"
              >
                <div
                  style="position: absolute; inset-block: 0; inset-inline-start: 0; border-radius: 4px; background: color-mix(in oklab, var(--fs-primary) 14%, transparent)"
                  [style.inline-size]="'' + (one.now / list()[0].now) * 100 + '%'"
                ></div>
                <p fsText style="position: relative; flex: 1">{{ one.name }}</p>
                @if (up !== 0) {
                  <span
                    fsBadge
                    size="sm"
                    [tone]="up > 0 ? 'success' : 'danger'"
                    style="position: relative"
                  >
                    {{ up > 0 ? 'Up ' + up : 'Down ' + -up }}
                  </span>
                }
                <p fsText weight="medium" style="position: relative">
                  {{ number.format(one.now) }}
                </p>
              </li>
            }
          </ol>
        </div>
      </div>
    </div>
  `,
})
export class RankingList {
  protected readonly number = number;
  protected readonly name = signal<keyof typeof LISTS>('Pages');
  protected readonly list = computed(() => LISTS[this.name()]);
  protected readonly byItems = Object.keys(LISTS).map((value) => ({
    value,
    label: value,
  }));
  protected readonly by = (next: string) => {
    this.name.set(next as keyof typeof LISTS);
  };
}
