import { useMessages } from '@flowact/angular/in-language';
import type { CodeBlockMessages, CodeLines, CodeToken } from '@flowact/ui';
import { adoptWith, CODE_BLOCK_STYLE, codeView, fitCode } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, booleanAttribute, Component, computed, Directive, effect, ElementRef, inject, input, numberAttribute, Renderer2, viewChild } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { CopyButton } from './copy-button.ts';
import { adopts, drawAttrs } from './part.ts';

const count = (value: unknown): number | undefined => (value === undefined ? undefined : numberAttribute(value));

/** Trusted markup as it is, as in the other three frameworks. The binding of Angular would drop the colours in it. */
@Directive({ selector: '[fsTrustedHtml]' })
class TrustedHtml {
  readonly fsTrustedHtml = input.required<string>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const renderer = inject(Renderer2);
    effect(() => renderer.setProperty(element, 'innerHTML', this.fsTrustedHtml()));
  }
}

/** Content goes beside the button that copies: buttons of the app. */
@Component({
  selector: 'fs-code-block',
  imports: [CopyButton, FsAttrs, NgTemplateOutlet, TrustedHtml],
  template: `<ng-template #end><span class="fs-codeblock-end" [class.is-floating]="!view().head"><ng-content />@if (copy()) {<button fsCopyButton [value]="code()" size="xs" [messages]="told()"></button>}</span></ng-template>
    @if (view().head) {
      <div class="fs-codeblock-head">
        @if (title() !== undefined) {<span class="fs-codeblock-title">{{ title() }}</span>}
        @if (language() !== undefined) {<span class="fs-codeblock-language">{{ language() }}</span>}
        <ng-container [ngTemplateOutlet]="end" />
      </div>
    }
    <pre #pre class="fs-codeblock-code" [fsAttrs]="view().pre"><code>@for (line of view().lines; track $index) {@if (line.html !== undefined) {<span [fsAttrs]="line.attrs" [fsTrustedHtml]="line.html"></span>} @else {<span [fsAttrs]="line.attrs">@for (one of line.tokens; track $index) {@if (one.class || one.color) {<span [class]="one.class" [style.color]="one.color">{{ one.text }}</span>} @else {{{ one.text }}}}</span>}}</code></pre>
    @if (!view().head) {<ng-container [ngTemplateOutlet]="end" />}`,
  // A `title` written on the tag would be a tooltip too.
  host: { class: 'fs-codeblock', '[attr.title]': 'null', '[style.display]': `'block'` },
})
export class CodeBlock {
  readonly code = input.required<string>();
  readonly title = input<string>();
  readonly language = input<string>();
  readonly tokens = input<readonly (readonly CodeToken[])[]>();
  readonly html = input<string>();
  readonly lineNumbers = input(false, { transform: booleanAttribute });
  readonly startLine = input(undefined, { transform: count });
  readonly highlight = input<CodeLines>();
  readonly added = input<CodeLines>();
  readonly removed = input<CodeLines>();
  readonly wrap = input(false, { transform: booleanAttribute });
  readonly maxRows = input(undefined, { transform: count });
  readonly size = input<'sm' | 'md'>();
  readonly tone = input<'danger'>();
  readonly copy = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<CodeBlockMessages>>();
  protected readonly told = useMessages('codeBlock', () => this.messages());
  private readonly pre = viewChild.required<ElementRef<HTMLElement>>('pre');
  protected readonly view = computed(() =>
    codeView({ code: this.code(), title: this.title(), language: this.language(), tokens: this.tokens(), html: this.html(), lineNumbers: this.lineNumbers(), startLine: this.startLine(), highlight: this.highlight(), added: this.added(), removed: this.removed(), wrap: this.wrap(), maxRows: this.maxRows(), size: this.size(), tone: this.tone(), messages: this.told() }),
  );

  constructor() {
    const element = drawAttrs(() => this.view().root);
    adopts(element, adoptWith(...CODE_BLOCK_STYLE));
    afterRenderEffect(() => fitCode(this.pre().nativeElement, this.maxRows()));
  }
}
