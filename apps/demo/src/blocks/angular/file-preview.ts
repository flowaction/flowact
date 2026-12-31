import { Component, computed, signal } from '@angular/core';
import {
  Badge,
  Button,
  Carousel,
  CarouselSlide,
  Heading,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';

const FILES = [
  { name: 'Roof, east side', size: '2.4 MB', who: 'Hana Seo', hue: 210, pages: 3 },
  { name: 'West bay', size: '4.1 MB', who: 'Kenji Arai', hue: 150, pages: 1 },
  { name: 'Permit 4410', size: '0.8 MB', who: 'City of Lisbon', hue: 30, pages: 2 },
];

/** Files one after another, large, with what is known about each. */
@Component({
  selector: 'app-file-preview',
  imports: [Badge, Button, Carousel, CarouselSlide, Heading, Stack, Text],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 640px; margin-inline: auto">
      <div fsStack direction="row" [gap]="2" align="center" wrap>
        <div fsStack [gap]="0" style="margin-inline-end: auto">
          <h3 fsHeading [size]="4">{{ name() }}</h3>
          <p fsText size="sm" tone="muted">{{ size() }}, from {{ who() }}</p>
        </div>
        @if (seen().includes(at())) {
          <span fsBadge tone="success">Checked</span>
        }
        <button fsButton size="sm" (press)="toast('' + name() + ' is on its way')">
          Download
        </button>
        <button fsButton size="sm" variant="primary" (press)="onPress()">
          {{ seen().includes(at()) ? 'Look again' : 'It is right' }}
        </button>
      </div>
      <fs-carousel
        label="Files"
        [items]="FILES"
        [itemLabel]="(one) => one.name"
        [(page)]="at"
        dots
      >
        <ng-template fsCarouselSlide let-one>
          <div
            role="img"
            [attr.aria-label]="'Picture of ' + one.name"
            style="display: grid; place-items: center; block-size: 260px; border-radius: 8px"
            [style.background]="
              'linear-gradient(160deg, hsl(' +
              one.hue +
              ' 45% 78%), hsl(' +
              one.hue +
              ' 40% 52%))'
            "
          >
            <svg
              width="120"
              height="120"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              stroke-width="0.8"
              aria-hidden="true"
            >
              <path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M5 9h14M12 4v10" />
            </svg>
          </div>
        </ng-template>
      </fs-carousel>
      <p fsText role="status" size="sm" tone="muted">
        File {{ at() }} of {{ FILES.length }}, {{ pages() }}
        {{ pages() === 1 ? 'page' : 'pages' }}, {{ seen().length }} checked
      </p>
    </div>
  `,
})
export class FilePreview {
  protected readonly toast = toast;
  protected readonly FILES = FILES;
  protected readonly at = signal(1);
  protected readonly seen = signal<readonly number[]>([]);
  protected readonly name = computed(() => FILES[this.at() - 1]!.name);
  protected readonly size = computed(() => FILES[this.at() - 1]!.size);
  protected readonly who = computed(() => FILES[this.at() - 1]!.who);
  protected readonly pages = computed(() => FILES[this.at() - 1]!.pages);
  protected readonly onPress = () => {
    this.seen.set(
      this.seen().includes(this.at())
        ? this.seen().filter((one) => one !== this.at())
        : [...this.seen(), this.at()]
    );
  };
}
