import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, PromptInputMessages, PromptInputProps, PromptMessage, RejectedFile } from '@flowact/ui';
import { adoptPrompt, attachmentView, fitRows, INNER_BUTTON, INPUT_CLASS, keepFocus, mountClip, mountClose, mountSend, pressBox, pressSend, promptBlocked, promptChanged, promptFile, promptSend, promptWords, sendPrompt, type Loose, type PromptFiles, type PromptText } from '@flowact/ui/internal';
import { afterRenderEffect, booleanAttribute, Component, computed, input, linkedSignal, numberAttribute, output, signal } from '@angular/core';
import { createFileInputController, FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/angular/file-input';
import { createInputController, Textarea } from '@ui-sdk/angular/textarea';
import { AttachmentBody } from './attachment.ts';
import { FsAttrs } from './attrs.ts';
import { host } from './item-icon.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';

const count = (value: unknown): number | undefined => (value === undefined ? undefined : numberAttribute(value));

/** Content goes in the row of the send button: controls of the app. `aria` reaches the text field, with any other native attribute in it. */
@Component({
  selector: 'fs-prompt-input',
  imports: [AttachmentBody, FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger, FsAttrs, FsMount, Textarea],
  template: `<div uiFileInput class="fs-prompt-root" [controller]="$any(picked)" multiple [disabled]="disabled() || !attach()" [value]="$any(files())" [defaultValue]="$any(defaultFiles())" [accept]="accept()" [maxFiles]="maxFiles()" [maxSize]="maxSize()" [announcement]="announcement" (valueChange)="hold($event)" (reject)="reject.emit($event.value)">
    <div uiFileInputDropzone class="fs-field fs-prompt" [fsMount]="adopt" (click)="box($event)">
      <div uiFileInputList #list="uiFileInputList" class="fs-prompt-files" [attr.aria-label]="words().files">@for (file of list.state().value; track file) {@let one = item(file);
        <div uiFileInputItem [file]="file" [class]="one.view.class" [fsAttrs]="one.view.attrs">
          <fs-attachment-body [props]="one.props" [preview]="one.props.preview" />
          <span class="fs-attach-end"><button type="button" uiFileInputItemRemove class="fs-btn" [fsAttrs]="button" [attr.aria-label]="one.view.remove"><span class="fs-select-chev" [fsMount]="cross"></span></button></span>
        </div>}</div>
      <textarea uiTextarea [class]="css" [fsAttrs]="attrs()" rows="1" autoResize [controller]="$any(text)" [disabled]="disabled()" [value]="value()" [defaultValue]="defaultValue()" [submitShortcut]="submitOn()" (submit)="enter()" (valueChange)="type($event)"></textarea>
      <div class="fs-prompt-bar">
        @if (attach()) {<button type="button" uiFileInputTrigger class="fs-btn" data-variant="ghost" data-size="sm" data-icon [attr.aria-label]="words().attach"><span class="fs-select-chev" [fsMount]="clip"></span></button>}
        <ng-content />
        <button class="fs-btn fs-prompt-send" [fsAttrs]="send().attrs" (mousedown)="keep($event)" (click)="press($event)"><span [class]="send().mark" [fsMount]="marks"></span></button>
      </div>
    </div>
  </div>`,
  host: { '[style.display]': `'block'`, '[style.width]': `'100%'` },
})
export class PromptInput {
  readonly label = input.required<string>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly busy = input(false, { transform: booleanAttribute });
  readonly submitOn = input<'enter' | 'mod+enter'>('enter');
  readonly placeholder = input<string>();
  readonly name = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly minRows = input(undefined, { transform: count });
  readonly maxRows = input(undefined, { transform: count });
  readonly attach = input(false, { transform: booleanAttribute });
  readonly files = input<readonly File[]>();
  readonly defaultFiles = input<readonly File[]>();
  readonly accept = input<string | readonly string[]>();
  readonly maxFiles = input(undefined, { transform: count });
  readonly maxSize = input(undefined, { transform: count });
  readonly fileStatus = input<PromptInputProps['fileStatus']>();
  readonly messages = input<Partial<PromptInputMessages>>();
  protected readonly told = useMessages('promptInput', () => this.messages());
  readonly aria = input<Attrs>({});
  readonly valueChange = output<string>();
  readonly filesChange = output<File[]>();
  // An input beside the event, since the field waits for the promise it returns.
  readonly onSubmit = input<PromptInputProps['onSubmit']>();
  /** The same, for an app that has nothing to wait for: an event returns no promise. */
  readonly submit = output<PromptMessage>();
  readonly stop = output<void>();
  readonly reject = output<readonly RejectedFile[]>();

  protected readonly text: PromptText = createInputController();
  protected readonly picked: PromptFiles = createFileInputController();
  private readonly typed = linkedSignal(() => this.value() ?? this.defaultValue() ?? '');
  private readonly held = linkedSignal(() => this.files() ?? this.defaultFiles() ?? []);
  private readonly sending = signal(false);
  private readonly wait = (on: boolean): void => this.sending.set(on);
  protected readonly words = computed(() => promptWords(this.told()));
  protected readonly send = computed(() => promptSend(this.props(), promptBlocked(this.props(), this.typed(), this.held(), this.sending())));
  protected readonly attrs = computed((): Attrs => ({ 'aria-label': this.label(), placeholder: this.placeholder(), name: this.name(), enterkeyhint: this.submitOn() === 'enter' ? 'send' : undefined, ...this.aria() }));
  protected readonly css = `${INPUT_CLASS.bare} fs-prompt-text`;
  protected readonly button = INNER_BUTTON;
  protected readonly adopt = adoptPrompt;
  protected readonly cross = mountClose;
  protected readonly clip = mountClip;
  protected readonly marks = mountSend;
  protected readonly keep = keepFocus;
  protected readonly announcement = (change: Parameters<typeof promptChanged>[0]): string | null => promptChanged(change, this.told());

  constructor() {
    const element = host();
    const fit = () => fitRows(element.querySelector<HTMLElement>('.fs-prompt-text'), given({ minRows: this.minRows(), maxRows: this.maxRows() }));
    afterRenderEffect(fit);
  }

  private props(): Loose<PromptInputProps> {
    return { busy: this.busy(), disabled: this.disabled(), messages: this.told(), fileStatus: this.fileStatus(), onSubmit: (message) => (this.submit.emit(message), this.onSubmit()?.(message)), onStop: () => this.stop.emit() };
  }

  protected item(file: File) {
    const props = promptFile(file, this.props());
    return { props, view: attachmentView(props) };
  }

  protected type(value: string): void {
    if (this.value() === undefined) this.typed.set(value);
    this.valueChange.emit(value);
  }

  protected hold(files: File[]): void {
    if (this.files() === undefined) this.held.set(files);
    this.filesChange.emit(files);
  }

  protected enter(): void {
    sendPrompt(this.text, this.picked, this.props(), this.wait);
  }

  protected press(event: MouseEvent): void {
    pressSend(event, this.text, this.picked, this.props(), this.wait);
  }

  protected box(event: Event): void {
    pressBox(event, this.text);
  }
}
