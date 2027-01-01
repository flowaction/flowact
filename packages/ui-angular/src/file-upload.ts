import { useMessages } from '@flowact/angular/in-language';
import type { FileStatus, FileUploadMessages, RejectedFile } from '@flowact/ui';
import { adoptWith, checkFile, FILE_UPLOAD_CSS, FILE_UPLOAD_MESSAGES, fileKey, fileRow, INNER_BUTTON, mountClose, mountThumbnail, mountUpload, refusalText, submitFilled, uploadButton, uploadNews } from '@flowact/ui/internal';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, input, output, signal } from '@angular/core';
import { createFileInputController, relativePath } from '@ui-sdk/core/file-input';
import { FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/angular/file-input';
import { FsAttrs } from './attrs.ts';
import { FormControlInputs, maybeNumber, mounted, NONE } from './form-control.ts';
import { FsMount } from './mount.ts';
import { given } from './part.ts';
import { Progress } from './progress.ts';

/** `aria` reaches the button. Sending the files is the app's. */
@Component({
  selector: 'fs-file-upload',
  imports: [FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger, FsAttrs, FsMount, NgTemplateOutlet, Progress],
  template: `<div
    uiFileInput
    class="fs-upload"
    [value]="$any(now())"
    [defaultValue]="$any(defaultValue())"
    (valueChange)="take($event)"
    (reject)="leave($any($event).value)"
    [accept]="accept()"
    [multiple]="multiple()"
    [maxFiles]="maxFiles()"
    [maxSize]="maxSize()"
    [minSize]="minSize()"
    [controller]="$any(controller)"
    [validate]="check()"
    [directory]="directory()"
    [capture]="capture()"
    [announcement]="news"
    [name]="name()"
    [form]="form()"
    [required]="required()"
    [disabled]="disabled()"
  >
    <ng-template #button><button type="button" uiFileInputTrigger class="fs-btn" [fsAttrs]="attrs()">{{ words().browse }}</button>@if (description()) {<span class="fs-upload-hint">{{ description() }}</span>}</ng-template>
    @if (variant() === 'button') {<ng-container [ngTemplateOutlet]="button" />} @else {
      <div uiFileInputDropzone class="fs-upload-zone"><span class="fs-upload-mark" [fsMount]="mark"></span><span>{{ words().drop }}</span><ng-container [ngTemplateOutlet]="button" /></div>
    }
    @for (one of refused(); track one.file) {<span class="fs-upload-error">{{ one.file.name }}: {{ why(one) }}</span>}
    @if (list()) {
      <div uiFileInputList #files="uiFileInputList" class="fs-upload-list" [attr.aria-label]="words().files">@for (file of files.state().value; track key(file)) {<div uiFileInputItem class="fs-upload-file" [file]="file">
          @let one = row(file);
          <span class="fs-upload-pic" [fsMount]="picture(file)"></span>
          <span class="fs-upload-text">
            <span class="fs-upload-name">{{ one.name }}</span>
            <span class="fs-upload-size">{{ one.note ? one.size + ' · ' + one.note : one.size }}</span>
            @if (one.progress !== undefined) {<fs-progress [label]="one.progressName" hideLabel size="sm" [value]="one.progress" />}
            @if (one.error) {<span class="fs-upload-error">{{ one.error }}</span>}
          </span>
          <button type="button" uiFileInputItemRemove class="fs-btn" [fsAttrs]="small" [attr.aria-label]="one.remove"><span class="fs-select-chev" [fsMount]="cross"></span></button>
        </div>}</div>
    }
  </div>`,
  host: { '[style.display]': `'contents'` },
})
export class FileUpload extends FormControlInputs {
  readonly value = input<readonly File[]>();
  readonly defaultValue = input<readonly File[]>();
  readonly valueChange = output<File[]>();
  /** The files that were left out, and why. */
  readonly reject = output<readonly RejectedFile[]>();
  readonly accept = input<string | readonly string[]>();
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly maxFiles = input(undefined, { transform: maybeNumber });
  readonly maxSize = input(undefined, { transform: maybeNumber });
  readonly minSize = input(undefined, { transform: maybeNumber });
  readonly validate = input<(file: File) => string | undefined>();
  readonly directory = input(false, { transform: booleanAttribute });
  readonly capture = input<'user' | 'environment'>();
  readonly variant = input<'dropzone' | 'button'>('dropzone');
  readonly list = input(true, { transform: booleanAttribute });
  readonly preview = input(true, { transform: booleanAttribute });
  readonly fileStatus = input<(file: File) => FileStatus | undefined>();
  readonly description = input<string>();
  readonly required = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<FileUploadMessages>>();
  protected readonly told = useMessages('fileUpload', () => this.messages());
  protected readonly now = this.filled(this.value, () => NONE);
  protected readonly refused = signal<readonly RejectedFile[]>([]);
  protected readonly words = computed<FileUploadMessages>(() => ({ ...FILE_UPLOAD_MESSAGES, ...this.told() }));
  protected readonly attrs = computed(() => uploadButton(this.marked(this.aria()), this.words().browse));
  private readonly limits = computed(() => given({ accept: this.accept(), maxFiles: this.multiple() || this.directory() ? this.maxFiles() : 1, maxSize: this.maxSize(), minSize: this.minSize(), messages: this.told() }));
  protected readonly news = (change: Parameters<typeof uploadNews>[0]): string | null => uploadNews(change, this.limits());
  protected readonly controller: object = createFileInputController();
  protected readonly check = computed(() => checkFile(given({ validate: this.validate(), multiple: this.multiple(), directory: this.directory() }), () => (this.controller as { getValue: () => readonly File[] }).getValue(), relativePath));
  protected readonly small = INNER_BUTTON;
  protected readonly mark = mountUpload;
  protected readonly cross = mountClose;
  protected readonly key = fileKey;

  constructor() {
    super();
    mounted((el) => (adoptWith(FILE_UPLOAD_CSS)(el), submitFilled(el)));
  }

  protected picture(file: File) {
    return mountThumbnail(file, this.preview());
  }
  protected row(file: File) {
    return fileRow(file, given({ fileStatus: this.fileStatus(), messages: this.told() }));
  }
  protected why(one: RejectedFile): string {
    return refusalText(one, this.limits());
  }
  protected take(files: File[]): void {
    this.refused.set([]);
    this.report(this.value, this.valueChange, files);
  }
  protected leave(refused: RejectedFile[]): void {
    this.refused.set(refused);
    this.reject.emit(refused);
  }
}
