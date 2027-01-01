/** UI kit chat, Angular: the sections of ui-chat-react.tsx. */
import { Attachment, AttachmentGroup, Avatar, Bubble, BubbleGroup, BubbleReactions, Button, CodeBlock, CopyButton, Marker, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageScroller, MessageStatus, MessageTime, PromptInput, Questionnaire, Shimmer, Trace, TraceDetail, TraceStep, TypingIndicator, type QuestionnaireAnswers, type RejectedFile } from '@flowact/ui-angular';
import { Component, computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { answered, CHECK_LIST, choiceOnly, CODE, createShort, createTalk, failed, FILES, fileStatus, FRENCH, LOG, LONG, MARKUP, PICTURE, QUESTIONS, SHORT, SHORT_QUESTIONS, slow, START, stepsWhile, TOKENS, went } from './ui-chat-setup.ts';

@Component({
  selector: 'fs-ui-chat',
  imports: [Attachment, AttachmentGroup, Avatar, Bubble, BubbleGroup, BubbleReactions, Button, CodeBlock, CopyButton, Marker, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageScroller, MessageStatus, MessageTime, PromptInput, Questionnaire, Shimmer, Trace, TraceDetail, TraceStep, TypingIndicator],
  template: `<main class="ui-chat">
    <section id="talk">
      <h2>MessageScroller and PromptInput</h2>
      <div class="ui-talk">
        <fs-message-scroller (reachStart)="change('start', '')">
          <div fsMarker>Today</div>
          @for (one of talk().lines; track one.id) {
            <article fsMessage [side]="one.mine ? 'end' : 'start'" [turn]="one.status !== undefined" [busy]="one.busy === true">
              @if (!one.mine) {<div fsMessageAvatar><fs-avatar name="Ada Lovelace" size="sm" /></div>}
              <div fsMessageContent>
                <div fsMessageHeader><span fsMessageName>{{ one.mine ? 'You' : 'Ada' }}</span><time fsMessageTime>{{ one.time }}</time></div>
                @for (name of one.files ?? []; track name) {<fs-attachment [name]="name" size="sm" />}
                @if (one.text) {<div fsBubble [variant]="one.mine ? 'primary' : 'secondary'">{{ one.text }}</div>} @else if (one.busy) {<span fsTypingIndicator label="Ada is typing"></span>}
                <div fsMessageFooter>
                  @if (one.status) {<span fsMessageStatus>{{ one.status }}</span>}
                  <span fsMessageActions reveal="hover" aria-label="Message actions"><button fsCopyButton [value]="one.text" size="xs"></button></span>
                </div>
              </div>
            </article>
          }
        </fs-message-scroller>
      </div>
      <fs-prompt-input label="Message" placeholder="Write a message" attach [busy]="talk().busy" (submit)="act.send($event)" (stop)="act.stop()" />
      <div class="ui-row"><button fsButton (press)="act.older()">Load older</button><button fsButton (press)="act.receive()">Receive one</button></div>
    </section>

    <section id="short">
      <h2>A short conversation, and a slow server</h2>
      <div class="ui-talk is-short">
        <fs-message-scroller [messages]="SHORT_WORDS" (reachStart)="change('short', '')">
          <div fsMessageGroup>
            @for (line of short(); track line.id) {<article fsMessage [busy]="line.busy === true"><div fsMessageContent><div fsBubble>{{ line.text }}</div></div></article>}
          </div>
        </fs-message-scroller>
      </div>
      <fs-prompt-input label="Slow" attach [onSubmit]="slow" />
      <div class="ui-row"><button fsButton (press)="one.more()">Say more</button><button fsButton (press)="one.again()">Say it better</button><button fsButton (press)="went()">It went</button><button fsButton (press)="failed()">It failed</button></div>
    </section>

    <section id="bubbles">
      <h2>Bubble, Marker and Message</h2>
      @for (variant of VARIANTS; track variant) {<div fsBubble [variant]="variant">{{ variant }}</div>}
      <div fsBubbleGroup>
        <div fsBubble side="end" variant="primary">On the other side</div>
        <div fsBubble side="end" variant="primary">With an answer<div fsBubbleReactions label="Two thumbs up">+2</div></div>
        <div fsBubble>Reactions on top<div fsBubbleReactions side="top" align="start"><span>3 likes</span></div></div>
      </div>
      <div fsMarker>12 March</div>
      <div fsMarker tone="primary">3 unread messages</div>
      <div fsMarker variant="plain">Ada joined</div>
      <div fsMarker variant="border">Chapter two</div>
      <div fsMarker tone="danger" live="polite">Connection lost</div>
      <div fsMessageGroup>
        <article fsMessage side="end">
          <div fsMessageAvatar align="start"><fs-avatar name="Alan Turing" size="sm" /></div>
          <div fsMessageContent>
            <div fsBubble variant="primary">First of two</div>
            <div fsBubble variant="primary">Second of two</div>
            <div fsMessageFooter>
              <span fsMessageStatus tone="danger">Not sent</span>
              <span fsMessageActions aria-label="Message actions"><button fsButton size="xs" variant="ghost">Try again</button></span>
            </div>
          </div>
        </article>
      </div>
      <span fsShimmer>Thinking it over</span>
      <span fsTypingIndicator></span>
    </section>

    <section id="attachments">
      <h2>Attachment</h2>
      <div fsAttachmentGroup label="Sent files">
        <fs-attachment name="report.pdf" detail="PDF, 1.2 MB" openable (open)="change('open', 'report')" removable (remove)="change('remove', 'report')" />
        <fs-attachment name="map.png" [src]="PICTURE" detail="PNG" href="#map" />
        <fs-attachment name="notes.txt" state="idle" detail="Waiting" />
        <fs-attachment name="orders.csv" state="uploading" progress="40" removable (remove)="change('remove', 'orders')" />
        <fs-attachment name="film.mp4" state="uploading" />
        <fs-attachment name="scan.tiff" state="processing" />
        <fs-attachment name="huge.zip" state="error" detail="Larger than 20 MB"><button fsButton size="xs" variant="ghost">Retry</button></fs-attachment>
      </div>
      <div fsAttachmentGroup wrap>
        <fs-attachment name="small.txt" size="sm" detail="Small" />
        <fs-attachment name="tiny.txt" size="xs" removable (remove)="change('remove', 'tiny')" />
        <fs-attachment name="Checklist" [icon]="CHECK_LIST" state="error" />
      </div>
      <div fsAttachmentGroup wrap>
        <fs-attachment name="map.png" orientation="vertical" [src]="PICTURE" detail="PNG" removable (remove)="change('remove', 'map')" />
        <fs-attachment name="letter.doc" orientation="vertical" size="sm" detail="DOC" />
      </div>
    </section>

    <section id="code">
      <h2>CodeBlock and CopyButton</h2>
      <fs-code-block title="total.ts" language="TypeScript" [code]="CODE" [tokens]="TOKENS" lineNumbers highlight="3,5" />
      <fs-code-block code="npm install" />
      <fs-code-block title="Change" [code]="CODE" [added]="[100]" removed="99" lineNumbers startLine="98" />
      <fs-code-block title="Query" [code]="QUERY" [html]="MARKUP"><button fsButton size="xs" variant="ghost">Run</button></fs-code-block>
      <fs-code-block title="Wrapped" [code]="LONG" wrap [copy]="false" />
      <fs-code-block title="Log" size="sm" [code]="LOG" maxRows="6" />
      <fs-code-block size="sm" tone="danger" code="Error: no answer after 30 s" />
      <div class="ui-row">
        <button fsCopyButton value="copied text" (copy)="change('copy', $event)"></button>
        <button fsCopyButton [value]="late" showLabel variant="outline" size="md"></button>
        <button fsCopyButton value="x" showLabel disabled [messages]="{ copy: 'Copier' }"></button>
      </div>
    </section>

    <section id="trace">
      <h2>Trace</h2>
      <button fsButton (press)="running.set(!running())">Finish or run again</button>
      <ol fsTrace>
        @for (step of steps(); track step.label) {
          @if (step.detail) {
            <li fsTraceStep [label]="step.label" [state]="step.state" [description]="step.description" [time]="step.time" [autoOpen]="step.autoOpen === true"><ng-template fsTraceDetail>{{ step.detail }}</ng-template></li>
          } @else {
            <li fsTraceStep [label]="step.label" [state]="step.state" [description]="step.description" [time]="step.time"></li>
          }
        }
        <li fsTraceStep label="Check the sources" state="done" defaultOpen (openChange)="change('sources', $event)">
          <ng-template fsTraceDetail>
            <ol fsTrace>
              <li fsTraceStep label="Order handbook" href="#handbook"></li>
              <li fsTraceStep label="Packing list" [icon]="CHECK_LIST"></li>
              <li fsTraceStep label="Run the query" state="done"><ng-template fsTraceDetail><fs-code-block size="sm" code="select 1" /></ng-template></li>
            </ol>
          </ng-template>
        </li>
      </ol>
    </section>

    <section id="steps">
      <h2>Questionnaire, one at a time</h2>
      <fs-questionnaire [aria]="{ 'aria-label': 'Shipping' }" [questions]="QUESTIONS" shortcuts="letters" (valueChange)="answered('answers', $event)" (stepChange)="change('step', $event)" (submit)="answered('submit', $event)" />
    </section>
    <section id="all">
      <h2>Questionnaire, all together</h2>
      <fs-questionnaire [aria]="{ 'aria-label': 'Order' }" [questions]="SHORT_QUESTIONS" layout="all" shortcuts="numbers" [defaultValue]="{ size: { choices: ['l'], text: '' } }" [errors]="{ email: 'Already used.' }" [messages]="{ submit: 'Order' }" (submit)="answered('order', $event)" />
      <fs-questionnaire [aria]="{ 'aria-label': 'Sending' }" [questions]="ONE" layout="all" loading />
      <fs-questionnaire [aria]="{ 'aria-label': 'Held by the app' }" [questions]="ONE" layout="all" [value]="held()" (valueChange)="hold($event)" />
    </section>

    <form id="prompts" (submit)="save($event)">
      <h2>PromptInput</h2>
      <fs-prompt-input label="With files" attach accept=".csv,image/*" maxFiles="3" maxSize="5000" [defaultFiles]="FILES" [fileStatus]="fileStatus" (reject)="rejected($event)" (submit)="change('files', $event.files.length)" />
      <fs-prompt-input label="Note" name="note" submitOn="mod+enter" minRows="3" maxRows="5" [value]="draft()" (valueChange)="draft.set($event)" [messages]="FRENCH" (submit)="change('note', $event.text)">
        <button fsButton size="sm" variant="ghost" (press)="draft.set('A draft')">Use a draft</button>
      </fs-prompt-input>
      <fs-prompt-input label="Busy" busy (stop)="change('stop', 'busy')" />
      <fs-prompt-input label="Disabled" placeholder="Closed" disabled attach />
      <button fsButton type="submit">Save</button>
    </form>
  </main>`,
})
class PageComponent {
  readonly talk = signal(START);
  readonly act = createTalk((talk) => this.talk.set(talk));
  readonly short = signal(SHORT);
  readonly one = createShort((next) => this.short.set(next));
  readonly SHORT_WORDS = { label: 'Short talk', toEnd: 'To the end' };
  readonly slow = slow;
  readonly went = went;
  readonly failed = failed;
  readonly draft = signal('');
  readonly running = signal(true);
  readonly steps = computed(() => stepsWhile(this.running()));
  readonly held = signal<QuestionnaireAnswers>({});
  readonly hold = choiceOnly((next) => this.held.set(next));
  readonly VARIANTS = ['primary', 'secondary', 'muted', 'tinted', 'outline', 'ghost', 'danger'] as const;
  readonly QUERY = 'select name\nfrom orders\nwhere late';
  readonly ONE = SHORT_QUESTIONS.slice(0, 1);
  readonly CHECK_LIST = CHECK_LIST;
  readonly CODE = CODE;
  readonly FILES = FILES;
  readonly FRENCH = FRENCH;
  readonly LOG = LOG;
  readonly LONG = LONG;
  readonly MARKUP = MARKUP;
  readonly PICTURE = PICTURE;
  readonly QUESTIONS = QUESTIONS;
  readonly SHORT_QUESTIONS = SHORT_QUESTIONS;
  readonly TOKENS = TOKENS;
  readonly fileStatus = fileStatus;
  readonly late = () => 'late text';

  change(name: string, value: string | number | boolean): void {
    change(name, String(value));
  }

  answered(name: string, answers: QuestionnaireAnswers): void {
    answered(name, answers);
  }

  rejected(files: readonly RejectedFile[]): void {
    change('reject', files.map((one) => one.reasons.join('+')).join());
  }

  save(event: Event): void {
    event.preventDefault();
    change('form', String(new FormData(event.currentTarget as HTMLFormElement).get('note')));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
