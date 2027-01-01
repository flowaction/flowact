import { useMessages } from '@flowact/angular/in-language';
import type { SkipLinkMessages } from '@flowact/ui';
import { mountSkipLink, skip, SKIP_LINK_MESSAGES, skipLinkAttrs } from '@flowact/ui/internal';
import { afterNextRender, Component, input } from '@angular/core';
import { drawAttrs } from './part.ts';

/** The first thing in the page: seen once it has focus, it takes the keyboard to the element with this id: `<a fsSkipLink="main"></a>`. */
@Component({
  selector: 'a[fsSkipLink]',
  template: `<ng-content>{{ told()?.skip ?? text }}</ng-content>`,
  host: { class: 'fs-skip-link', '(click)': 'go($event)' },
})
export class SkipLink {
  // Not `target`, which the browser would read on a link as the window to open.
  readonly target = input.required<string>({ alias: 'fsSkipLink' });
  readonly messages = input<Partial<SkipLinkMessages>>();
  protected readonly told = useMessages('skipLink', () => this.messages());
  protected readonly text: string = SKIP_LINK_MESSAGES.skip;

  constructor() {
    const element = drawAttrs(() => skipLinkAttrs(this.target()));
    afterNextRender(() => mountSkipLink(element));
  }

  protected go(event: Event): void {
    skip(event, this.target());
  }
}
