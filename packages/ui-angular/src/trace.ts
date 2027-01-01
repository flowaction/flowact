import { useMessages } from '@flowact/angular/in-language';
import { mountChevron, type TraceMessages, type TraceState } from '@flowact/ui';
import { mountTraceMark, traceOpen, traceStepClass, traceWord } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, contentChild, Directive, inject, input, output, signal, TemplateRef } from '@angular/core';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/angular/collapsible';
import { maybe } from './item-icon.ts';
import { FsMount } from './mount.ts';

/** The detail of a step, `<ng-template fsTraceDetail>` inside it, which makes it open and close. */
@Directive({ selector: 'ng-template[fsTraceDetail]' })
export class TraceDetail {
  readonly content = inject<TemplateRef<unknown>>(TemplateRef);
}

/** A step of a Trace, on an `li`. */
@Component({
  selector: 'li[fsTraceStep]',
  imports: [Collapsible, CollapsiblePanel, CollapsibleTrigger, FsMount, NgTemplateOutlet],
  template: `<ng-template #row>
      @for (one of [mark()]; track one) {<span [class]="'fs-trace-mark is-' + state()" [fsMount]="one"></span>}
      @if (href() !== undefined && !detail()) {<a class="fs-trace-label" [class.fs-shimmer]="state() === 'running'" [href]="href()">{{ label() }}</a>} @else {<span class="fs-trace-label" [class.fs-shimmer]="state() === 'running'">{{ label() }}</span>}
      @if (word(); as word) {<span class="fs-sr">, {{ word }}</span>}
      @if (description(); as text) {<span class="fs-trace-desc">{{ text }}</span>}
      @if (time(); as text) {<span class="fs-trace-time">{{ text }}</span>}
    </ng-template>
    @if (detail(); as detail) {
      <div uiCollapsible [open]="shown()" (openChange)="choose($event)">
        <button type="button" uiCollapsibleTrigger class="fs-trace-row"><ng-container [ngTemplateOutlet]="row" /><span class="fs-acc-icon" [fsMount]="chevron"></span></button>
        <div *uiCollapsiblePanel class="fs-acc-panel is-single"><div class="fs-trace-detail"><ng-container [ngTemplateOutlet]="detail.content" /></div></div>
      </div>
    } @else {
      <div class="fs-trace-row"><ng-container [ngTemplateOutlet]="row" /></div>
    }`,
  host: { '[class]': 'css()' },
})
export class TraceStep {
  readonly label = input.required<string>();
  readonly state = input<TraceState>();
  readonly description = input<string>();
  readonly time = input<string>();
  readonly icon = input<string>();
  readonly href = input<string>();
  readonly open = input(undefined, { transform: maybe });
  readonly defaultOpen = input(undefined, { transform: maybe });
  readonly autoOpen = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<TraceMessages>>();
  protected readonly told = useMessages('trace', () => this.messages());
  readonly openChange = output<boolean>();
  protected readonly detail = contentChild(TraceDetail, { descendants: false });
  private readonly chosen = signal<boolean | undefined>(undefined);
  protected readonly shown = computed(() => traceOpen({ open: this.open(), defaultOpen: this.defaultOpen(), autoOpen: this.autoOpen(), state: this.state() }, this.chosen()));
  protected readonly word = computed(() => traceWord({ state: this.state(), messages: this.told() }));
  protected readonly mark = computed(() => mountTraceMark(this.state(), this.icon()));
  protected readonly css = computed(() => traceStepClass(this.state()));
  protected readonly chevron = mountChevron;

  protected choose(open: boolean): void {
    this.chosen.set(open);
    this.openChange.emit(open);
  }
}
