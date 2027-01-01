import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, FieldSize, TagsInputMessages } from '@flowact/ui';
import { inputAttrs, mountTagsInput, TAGS_INPUT_CLASS, type TagsHandle, type TagsInputState } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, effect, ElementRef, input, output, signal, untracked, viewChild } from '@angular/core';
import { Input as UiInput } from '@ui-sdk/angular/input';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted, NONE } from './form-control.ts';
import { given } from './part.ts';

@Component({
  selector: 'fs-tags-input',
  imports: [UiInput, FsAttrs],
  template: `<div #root [class]="css" [fsAttrs]="look()"><input uiInput class="fs-input" autocomplete="off" data-draft="" [disabled]="disabled()" [readOnly]="readOnly()" [fsAttrs]="attrs()" /></div>`,
  host: { '[style.display]': `'contents'` },
})
export class TagsInput extends FormControlInputs {
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  readonly valueChange = output<string[]>();
  readonly separators = input<readonly string[]>();
  readonly max = input(undefined, { transform: maybeNumber });
  readonly duplicates = input(false, { transform: booleanAttribute });
  readonly validate = input<(tag: string) => boolean | string>();
  readonly addOnBlur = input(true, { transform: booleanAttribute });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly placeholder = input<string>();
  readonly size = input<FieldSize>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<TagsInputMessages>>();
  protected readonly told = useMessages('tagsInput', () => this.messages());
  private readonly now = this.filled(this.value, () => NONE);
  protected readonly css: string = TAGS_INPUT_CLASS;
  protected readonly look = computed(() => inputAttrs({ size: this.size() }));
  protected readonly attrs = computed<Attrs>(() => ({ placeholder: this.placeholder(), ...inputAttrs({ invalid: this.wrong() }), ...this.aria() }));
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  constructor() {
    super();
    const reported = signal(0);
    let handle: TagsHandle | undefined;
    const state = (): TagsInputState => ({
      ...given({
        value: this.now(),
        defaultValue: this.defaultValue(),
        separators: this.separators(),
        max: this.max(),
        validate: this.validate(),
        name: this.name(),
        form: this.form(),
        messages: this.told(),
      }),
      duplicates: this.duplicates(),
      addOnBlur: this.addOnBlur(),
      clearable: this.clearable(),
      required: this.required(),
      disabled: this.disabled(),
      readOnly: this.readOnly(),
      onChange: (value) => {
        this.report(this.value, this.valueChange, value);
        // Also when the app keeps the old tags, so the field goes back to them.
        reported.update((n) => n + 1);
      },
    });
    mounted(() => {
      handle = mountTagsInput(this.root().nativeElement, untracked(state));
      return () => handle?.destroy();
    });
    effect(() => {
      reported();
      const next = state();
      untracked(() => handle?.update(next));
    });
  }
}
