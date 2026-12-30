/** The open record of a screen: beside the views while there is room, so they are seen to follow an edit, else over them. */
import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Button, Heading, Sheet, Stack, Text } from '@flowact/ui-angular';
import { returnFocus } from '../screens/return-focus.ts';

const WIDE = matchMedia('(min-width: 1100px)');

/** `title` undefined when no record is open. Its content belongs under an `@if`, as it is made whether it shows or not. */
@Component({
  selector: 'demo-record-panel',
  imports: [Button, Heading, NgTemplateOutlet, Sheet, Stack, Text],
  // One slot, as Angular gives the content to the last of several.
  template: `
    <ng-template #content><ng-content /></ng-template>
    @if (!wide()) {
      <fs-sheet [title]="title() ?? ''" [description]="note()" [open]="title() !== undefined" (openChange)="$event || closed.emit()"><ng-container [ngTemplateOutlet]="content" /></fs-sheet>
    } @else if (title() !== undefined) {
      <aside class="work-side" aria-label="Open record">
        <div fsStack direction="row" justify="between" align="start" [gap]="2">
          <div fsStack [gap]="1">
            <h2 fsHeading [size]="4">{{ title() }}</h2>
            <p fsText size="sm" tone="muted">{{ note() }}</p>
          </div>
          <button fsButton size="sm" variant="ghost" (press)="close()">Close</button>
        </div>
        <ng-container [ngTemplateOutlet]="content" />
      </aside>
    }
  `,
  host: { '[style.display]': "'contents'" },
})
export class RecordPanel {
  readonly title = input.required<string | undefined>();
  readonly note = input.required<string>();
  readonly closed = output<void>();
  readonly wide = signal(WIDE.matches);

  constructor() {
    const changed = () => this.wide.set(WIDE.matches);
    WIDE.addEventListener('change', changed);
    inject(DestroyRef).onDestroy(() => WIDE.removeEventListener('change', changed));
  }

  close(): void {
    returnFocus();
    this.closed.emit();
  }
}
