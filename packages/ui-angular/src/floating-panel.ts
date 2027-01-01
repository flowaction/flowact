import { useMessages } from '@flowact/angular/in-language';
import type { FloatingPanelMessages, FloatingPlace } from '@flowact/ui';
import { createFloating, DIALOG_CLASS } from '@flowact/ui/internal';
import { booleanAttribute, Component, input, output, type Signal, viewChild } from '@angular/core';
import { Dialog as DialogRoot, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/angular/dialog';
import { FsAttrs } from './attrs.ts';
import { HOST, TEMPLATE, Window } from './dialog.ts';
import { maybeNumber } from './form-control.ts';
import { FsMount } from './mount.ts';
import { maybe } from './overlay.ts';

/** A window that leaves the page usable, moved by its head and sized by its corner. */
@Component({
  selector: 'fs-floating-panel',
  // Each by name, not the list of the dialog: for a directive this file does not import, the compiler writes a path Node cannot load.
  imports: [DialogRoot, DialogContent, DialogTitle, DialogDescription, DialogClose, FsMount, FsAttrs],
  template: TEMPLATE,
  host: HOST,
})
export class FloatingPanel extends Window {
  readonly defaultPlace = input<Partial<FloatingPlace>>();
  /** Runs once a move or a resize ends, for an app that keeps the place. */
  readonly placeChangeEnd = output<FloatingPlace>();
  readonly resizable = input(true, { transform: booleanAttribute });
  readonly minWidth = input(undefined, { transform: maybeNumber });
  readonly minHeight = input(undefined, { transform: maybeNumber });
  override readonly modal = input(false, { transform: booleanAttribute });
  override readonly closeOnOutsidePress = input<boolean | undefined, unknown>(false, { transform: maybe });
  override readonly messages = input<Partial<FloatingPanelMessages>>();
  protected override readonly told = useMessages('floatingPanel', () => this.messages());
  /** @internal */
  readonly root: Signal<unknown> = viewChild(DialogRoot);
  protected override readonly tools: ((el: HTMLElement) => () => void) | undefined = createFloating(() => ({
    defaultPlace: this.defaultPlace(),
    onPlaceChangeEnd: (place) => this.placeChangeEnd.emit(place),
    resizable: this.resizable(),
    minWidth: this.minWidth(),
    minHeight: this.minHeight(),
    messages: this.told(),
  })).mount;
  protected look(): string {
    return DIALOG_CLASS.dialog;
  }
  protected side(): null {
    return null;
  }
}
