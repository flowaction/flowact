import { useMessages } from '@flowact/angular/in-language';
import { CLASS, type ButtonSize, type ButtonVariant, type CopyButtonMessages, type CopyState } from '@flowact/ui';
import { adoptWith, COPY_BUTTON_STYLE, copyView, createCopier, mountCopy } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { announce } from '@ui-sdk/core';
import { FsMount } from './mount.ts';
import { adopts, drawAttrs } from './part.ts';

/** On the native button. `copy` says whether the browser let it. */
@Component({
  selector: 'button[fsCopyButton]',
  imports: [FsMount],
  template: `<span [class]="view().mark" [fsMount]="marks"></span>{{ view().text }}`,
  host: { '[class]': 'css', '(click)': 'press()' },
})
export class CopyButton {
  readonly value = input.required<string | (() => string)>();
  readonly variant = input<ButtonVariant>();
  readonly size = input<ButtonSize>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly showLabel = input(false, { transform: booleanAttribute });
  readonly messages = input<Partial<CopyButtonMessages>>();
  protected readonly told = useMessages('copyButton', () => this.messages());
  readonly copy = output<boolean>();
  private readonly state = signal<CopyState>('idle');
  protected readonly view = computed(() => copyView({ variant: this.variant(), size: this.size(), disabled: this.disabled(), showLabel: this.showLabel(), messages: this.told() }, this.state()));
  protected readonly css: string = CLASS.button;
  protected readonly marks = mountCopy;
  protected readonly press: () => void;

  constructor() {
    const element = drawAttrs(() => this.view().attrs);
    const copier = createCopier(
      () => ({ value: this.value(), messages: this.told() }),
      (state) => this.state.set(state),
      announce,
      (done) => this.copy.emit(done),
    );
    this.press = () => void copier.press(element);
    adopts(element, adoptWith(...COPY_BUTTON_STYLE));
    inject(DestroyRef).onDestroy(copier.stop);
  }
}
