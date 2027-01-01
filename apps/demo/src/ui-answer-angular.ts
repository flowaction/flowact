/** A Markdown answer that comes in bit by bit, Angular. */
import { Bubble, Button, Message, MessageContent, MessageScroller } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { Answer } from './outside/answer-angular.ts';
import { createTalk, type Line } from './ui-answer-setup.ts';
import { mountPage } from './ui-basics-setup.ts';

@Component({
  selector: 'fs-ui-answer',
  imports: [Answer, Bubble, Button, Message, MessageContent, MessageScroller],
  template: `<main class="ui-answer">
    <div class="talk">
      <fs-message-scroller>
        @for (line of lines(); track line.id) {
          <article fsMessage [side]="line.mine ? 'end' : 'start'" [turn]="line.mine" [busy]="!line.done">
            <div fsMessageContent>@if (line.mine) {<div fsBubble>{{ line.text }}</div>} @else {<app-answer [text]="line.text" [done]="line.done" />}</div>
          </article>
        }
      </fs-message-scroller>
    </div>
    <button fsButton variant="primary" (press)="ask()">Ask</button>
  </main>`,
})
class PageComponent {
  readonly lines = signal<readonly Line[]>([]);
  readonly ask = createTalk((next) => this.lines.set(next));
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
