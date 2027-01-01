import { useMessages } from '@flowact/angular/in-language';
import type { AttachmentMessages, AttachmentProps, AttachmentSize, AttachmentState } from '@flowact/ui';
import { adoptAttachment, attachmentView, INNER_BUTTON, mountClose, mountFileIcon, mountPreview, type Loose } from '@flowact/ui/internal';
import { afterNextRender, booleanAttribute, Component, computed, input, numberAttribute, output } from '@angular/core';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { drawAttrs } from './part.ts';

/** The picture or icon and the text of an attachment, here and in a PromptInput. */
@Component({
  selector: 'fs-attachment-body',
  imports: [FsAttrs, FsMount],
  template: `<span class="fs-attach-media">
      @if (props().src; as src) {
        <img [src]="src" alt="" />
      } @else {
        @for (file of preview() ? [preview()!] : []; track file) {
          <img alt="" [fsMount]="picture(file)" />
        } @empty {
          @for (one of [view().icon]; track one) {
            <span class="fs-select-chev" [fsMount]="icon(one)"></span>
          }
        }
      }
    </span>
    <span class="fs-attach-text">
      @if (props().href !== undefined) {
        <a [class]="view().name" [href]="props().href" [title]="props().name">{{ props().name }}</a>
      } @else if (openable()) {
        <button type="button" [class]="view().name" [title]="props().name" (click)="open.emit()">{{ props().name }}</button>
      } @else {
        <span [class]="view().name" [title]="props().name">{{ props().name }}</span>
      }
      @if (view().detail; as detail) {
        <span class="fs-attach-detail">{{ detail }}</span>
      }
      @if (view().bar; as bar) {
        <progress [fsAttrs]="bar"></progress>
      }
    </span>`,
  host: { '[style.display]': `'contents'` },
})
export class AttachmentBody {
  readonly props = input.required<Loose<AttachmentProps>>();
  readonly preview = input<File>();
  readonly openable = input(false);
  readonly open = output<void>();
  protected readonly view = computed(() => attachmentView(this.props()));
  protected readonly picture = mountPreview;
  protected readonly icon = mountFileIcon;
}

/** Content goes before the button that removes it: buttons of the app. */
@Component({
  selector: 'fs-attachment',
  imports: [AttachmentBody, FsAttrs, FsMount],
  template: `<fs-attachment-body [props]="props()" [openable]="openable()" (open)="open.emit()" />
    <span class="fs-attach-end">
      <ng-content />
      @if (removable()) {
        <button type="button" class="fs-btn" [fsAttrs]="button" [attr.aria-label]="view().remove" (click)="remove.emit()"><span class="fs-select-chev" [fsMount]="cross"></span></button>
      }
    </span>`,
  host: { '[class]': 'view().class' },
})
export class Attachment {
  readonly name = input.required<string>();
  readonly detail = input<string>();
  readonly src = input<string>();
  readonly icon = input<string>();
  readonly state = input<AttachmentState>();
  readonly progress = input(undefined, { transform: (value: unknown) => (value === undefined ? undefined : numberAttribute(value)) });
  readonly size = input<AttachmentSize>();
  readonly orientation = input<'horizontal' | 'vertical'>();
  readonly href = input<string>();
  readonly messages = input<Partial<AttachmentMessages>>();
  protected readonly told = useMessages('attachment', () => this.messages());
  /** Makes the whole card a button, which emits `open`. */
  readonly openable = input(false, { transform: booleanAttribute });
  /** Shows the button that takes it away, which emits `remove`. */
  readonly removable = input(false, { transform: booleanAttribute });
  readonly open = output<void>();
  readonly remove = output<void>();
  protected readonly props = computed(() => ({ name: this.name(), detail: this.detail(), src: this.src(), icon: this.icon(), state: this.state(), progress: this.progress(), size: this.size(), orientation: this.orientation(), href: this.href(), messages: this.told() }));
  protected readonly view = computed(() => attachmentView(this.props()));
  protected readonly button = INNER_BUTTON;
  protected readonly cross = mountClose;

  constructor() {
    const element = drawAttrs(() => this.view().attrs);
    afterNextRender(() => adoptAttachment(element));
  }
}
