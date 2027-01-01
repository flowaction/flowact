import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, Item, MentionMessages, TextareaProps } from '@flowact/ui';
import { adoptWith, fitRows, INPUT_CSS, MENTION_CLASS, mountMention, textareaAttrs, type MentionHandle, type MentionState } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, effect, ElementRef, input, output, untracked, viewChild } from '@angular/core';
import { Textarea as UiTextarea } from '@ui-sdk/angular/textarea';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted } from './form-control.ts';
import { given } from './part.ts';

@Component({
  selector: 'fs-mention',
  imports: [UiTextarea, FsAttrs],
  template: `<div #root [class]="css"><textarea
    uiTextarea
    class="fs-field fs-input fs-textarea"
    [value]="now()"
    [defaultValue]="defaultValue()"
    (valueChange)="report(value, valueChange, $event)"
    [disabled]="disabled()"
    [readOnly]="readOnly()"
    [required]="required()"
    [autoResize]="autoResize()"
    [fsAttrs]="attrs()"
  ></textarea></div>`,
  host: { '[style.display]': `'contents'` },
})
export class Mention extends FormControlInputs {
  readonly items = input.required<readonly Item[]>();
  readonly trigger = input<string>();
  readonly loading = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<MentionMessages>>();
  protected readonly told = useMessages('mention', () => this.messages());
  /** Runs with what is typed after the trigger. With it the list shows `items` as they are: the app searches. */
  readonly search = input<(query: string) => void>();
  /** Gets the item that went into the text. */
  readonly mention = output<Item>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
  readonly placeholder = input<string>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly autoResize = input(false, { transform: booleanAttribute });
  readonly minRows = input(undefined, { transform: maybeNumber });
  readonly maxRows = input(undefined, { transform: maybeNumber });
  readonly resize = input<TextareaProps['resize']>();
  protected readonly now = this.filled(this.value, () => '');
  protected readonly css: string = MENTION_CLASS;
  protected readonly attrs = computed<Attrs>(() => ({ placeholder: this.placeholder(), name: this.name(), form: this.form(), ...textareaAttrs(given({ autoResize: this.autoResize(), resize: this.resize(), invalid: this.wrong() })), ...this.aria() }));
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  constructor() {
    super();
    let handle: MentionHandle | undefined;
    const state = (): MentionState => ({
      ...given({ trigger: this.trigger(), messages: this.told(), onSearch: this.search() }),
      items: this.items(),
      loading: this.loading(),
      onMention: (item) => this.mention.emit(item),
    });
    const rows = () => fitRows(this.root().nativeElement.querySelector('textarea'), given({ minRows: this.minRows(), maxRows: this.maxRows() }));
    mounted(() => {
      const root = this.root().nativeElement;
      adoptWith(INPUT_CSS)(root);
      handle = mountMention(root, untracked(state));
      return () => handle?.destroy();
    });
    effect(rows);
    effect(() => {
      const next = state();
      untracked(() => handle?.update(next));
    });
  }
}
