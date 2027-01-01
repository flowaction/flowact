/** A table that changes by words, Angular. */
import { Grid } from '@flowact/angular';
import { Bubble, Button, Message, MessageActions, MessageContent, MessageFooter, MessageScroller, MessageStatus, PromptInput, type PromptMessage } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal, viewChild } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { createViewTalk, type Line } from './outside/view-talk.ts';
import { mountPage } from './ui-basics-setup.ts';
import { askModel, handOver, options, store, type Order } from './ui-words-setup.ts';

@Component({
  selector: 'fs-ui-words',
  imports: [Bubble, Button, Grid, Message, MessageActions, MessageContent, MessageFooter, MessageScroller, MessageStatus, PromptInput],
  template: `<main class="ui-words">
    <div class="grid">
      <fs-grid [source]="store" [columns]="options.columns" [formatRules]="options.formatRules" [locale]="options.locale" [zone]="options.zone" label="Orders" [headerFilters]="true" (columnStateChange)="talk.changed()" />
    </div>
    <div class="talk">
      <fs-message-scroller>
        @for (line of now().lines; track line.id) {
          <article fsMessage [side]="line.mine ? 'end' : 'start'" [turn]="line.mine" [busy]="!line.done">
            <div fsMessageContent>
              <div fsBubble>@if (line.said.length > 1) {<ul>@for (one of line.said; track one) {<li>{{ one }}</li>}</ul>} @else {{{ line.said[0] }}}</div>
              @if (line.refused.length) {<div fsBubble variant="outline">Left out: {{ line.refused.join('. ') }}.</div>}
              @if (line.undone !== undefined) {
                <div fsMessageFooter>
                  <span fsMessageStatus live="polite">{{ line.undone ? 'Undone' : '' }}</span>
                  <span fsMessageActions><button fsButton size="xs" (press)="talk.turn()">{{ line.undone ? 'Apply again' : 'Undo' }}</button></span>
                </div>
              }
            </div>
          </article>
        }
      </fs-message-scroller>
      <fs-prompt-input label="What to show" placeholder="Late orders of last month by region" [busy]="now().busy" (stop)="talk.stop()" [onSubmit]="send" />
    </div>
  </main>`,
})
class PageComponent {
  readonly store = store;
  readonly options = options;
  readonly now = signal<{ lines: readonly Line[]; busy: boolean }>({ lines: [], busy: false });
  private readonly grid = viewChild.required<Grid<Order>>(Grid);
  readonly talk = createViewTalk(handOver(() => this.grid().engine!), options, askModel, (lines, busy) => this.now.set({ lines, busy }));
  readonly send = ({ text }: PromptMessage) => void this.talk.ask(text);
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
