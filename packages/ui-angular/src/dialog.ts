import {
  ALERT_DIALOG_MESSAGES,
  closeAttrs,
  createFloating,
  DIALOG_CLASS,
  mountClose,
  mountDialog,
  type AlertDialogMessages,
  type Attrs,
  type CloseMessages,
  type FloatingPanelMessages,
  type FloatingPlace,
  type OverlaySize,
  type SheetSide,
} from '@flowact/ui';
import { booleanAttribute, Component, computed, Directive, input, output, type Signal, viewChild } from '@angular/core';
import { AlertDialog as AlertRoot, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@ui-sdk/angular/alert-dialog';
import { createDialogController, Dialog as DialogRoot, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/angular/dialog';
import { FsAttrs } from './attrs.ts';
import { Button } from './button.ts';
import { maybeNumber } from './form-control.ts';
import { FsMount } from './mount.ts';
import { FocusOverlay, maybe } from './overlay.ts';

const TEMPLATE = `<ng-container uiDialog [open]="open()" [defaultOpen]="defaultOpen()" [modal]="modal()" [closeOnOutsidePress]="closeOnOutsidePress()" [controller]="$any(controller)" (beforeOpenChange)="why($event)" (openChange)="openChange.emit($event)">
    <div *uiDialogContent="$any({ initialFocus: initialFocus(), finalFocus: finalFocus() })" [class]="look()" [fsAttrs]="aria()" [attr.data-size]="size() === 'md' ? null : size()" [attr.data-side]="side()">
      <div [class]="css.head">
        <h2 uiDialogTitle [class]="css.title" [class.fs-sr]="hideTitle()">{{ title() }}</h2>
        @if (description() !== undefined) {<p uiDialogDescription [class]="css.description">{{ description() }}</p>}
      </div>
      <div [class]="css.body" [fsMount]="adopt"><ng-content />@if (tools; as mount) {<div class="fs-float-tools" [fsMount]="mount"></div>}</div>
      <div [class]="css.foot"><ng-content select="[fsFooter]" /></div>
      @if (closeButton()) {
        <button uiDialogClose type="button" [class]="css.close" [fsAttrs]="closing()"><span class="fs-icon-slot" [fsMount]="cross"></span></button>
      }
    </div>
  </ng-container>`;
const IMPORTS = [DialogRoot, DialogContent, DialogTitle, DialogDescription, DialogClose, FsMount, FsAttrs];
// A plain `title="…"` also stays on the element, where the browser shows it as a tooltip over the whole window.
const HOST = { '[attr.title]': 'null', '[style.display]': `'contents'` };

@Directive()
abstract class Window extends FocusOverlay {
  readonly title = input.required<string>();
  readonly hideTitle = input(false, { transform: booleanAttribute });
  readonly description = input<string>();
  readonly size = input<OverlaySize>('md');
  readonly closeButton = input(true, { transform: booleanAttribute });
  readonly closeOnOutsidePress = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly modal = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<CloseMessages>>();
  /** Attributes of the window itself. Those on `<fs-dialog>` stay on that element, which has no box. */
  readonly aria = input<Attrs>({});
  protected readonly closing = computed(() => closeAttrs(this.messages()));
  /** Template only. Typed wide, so neither the class strings nor the library's types reach the published declarations. */
  protected readonly css: Readonly<Record<string, string>> = DIALOG_CLASS;
  protected readonly controller: object = createDialogController();
  protected readonly adopt = mountDialog;
  protected readonly cross = mountClose;
  /** The handles of a FloatingPanel. */
  protected readonly tools: ((el: HTMLElement) => () => void) | undefined;

  /** For a button of the app's own: `<button fsButton fsFooter (press)="dialog.close()">`. */
  close(): void {
    (this.controller as { close: () => unknown }).close();
  }
}

/** A window over the page. `[fsTrigger]` on a button opens it. Buttons marked `fsFooter` stay in place while the content scrolls. */
@Component({ selector: 'fs-dialog', imports: IMPORTS, template: TEMPLATE, host: HOST })
export class Dialog extends Window {
  /** @internal */
  readonly root: Signal<unknown> = viewChild(DialogRoot);
  protected look(): string {
    return DIALOG_CLASS.dialog;
  }
  protected side(): null {
    return null;
  }
}

/** A window held against one side of the screen. */
@Component({ selector: 'fs-sheet', imports: IMPORTS, template: TEMPLATE, host: HOST })
export class Sheet extends Window {
  readonly side = input<SheetSide>('end');
  /** @internal */
  readonly root: Signal<unknown> = viewChild(DialogRoot);
  protected look(): string {
    return DIALOG_CLASS.sheet;
  }
}

/** A window that leaves the page usable, moved by its head and sized by its corner. */
@Component({ selector: 'fs-floating-panel', imports: IMPORTS, template: TEMPLATE, host: HOST })
export class FloatingPanel extends Window {
  readonly defaultPlace = input<Partial<FloatingPlace>>();
  /** Runs once a move or a resize ends, for an app that keeps the place. */
  readonly placeChange = output<FloatingPlace>();
  readonly resizable = input(true, { transform: booleanAttribute });
  readonly minWidth = input(undefined, { transform: maybeNumber });
  readonly minHeight = input(undefined, { transform: maybeNumber });
  override readonly modal = input(false, { transform: booleanAttribute });
  override readonly closeOnOutsidePress = input<boolean | undefined, unknown>(false, { transform: maybe });
  override readonly messages = input<Partial<FloatingPanelMessages>>();
  /** @internal */
  readonly root: Signal<unknown> = viewChild(DialogRoot);
  protected override readonly tools: ((el: HTMLElement) => () => void) | undefined = createFloating(() => ({
    defaultPlace: this.defaultPlace(),
    onPlaceChange: (place) => this.placeChange.emit(place),
    resizable: this.resizable(),
    minWidth: this.minWidth(),
    minHeight: this.minHeight(),
    messages: this.messages(),
  })).mount;
  protected look(): string {
    return DIALOG_CLASS.dialog;
  }
  protected side(): null {
    return null;
  }
}

/** A question that has to be answered. A press outside does not close it, and Escape is the same as cancel. An element marked `fsMedia` stands above the title. */
@Component({
  selector: 'fs-alert-dialog',
  imports: [AlertRoot, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogClose, Button, FsMount, FsAttrs],
  template: `<ng-container uiAlertDialog [open]="open()" [defaultOpen]="defaultOpen()" (beforeOpenChange)="why($event)" (openChange)="openChange.emit($event)">
    <div *uiAlertDialogContent="$any({ initialFocus: initialFocus(), finalFocus: finalFocus() })" [class]="css.dialog" [fsAttrs]="aria()" [attr.data-size]="size() === 'md' ? null : size()" [attr.data-tone]="tone()">
      <div [class]="css.head">
        <div [class]="css.media"><ng-content select="[fsMedia]" /></div>
        <h2 uiAlertDialogTitle [class]="css.title">{{ title() }}</h2>
        <p uiAlertDialogDescription [class]="css.description">{{ description() }}</p>
      </div>
      <div [class]="css.body" [fsMount]="adopt"><ng-content /></div>
      <div [class]="css.foot">
        <button fsButton uiAlertDialogClose>{{ words().cancel }}</button>
        <button fsButton uiAlertDialogClose #confirm="uiAlertDialogClose" variant="primary" [tone]="tone()" [loading]="confirm.state().pending" (action)="$event.waitUntil(run())">{{ words().confirm }}</button>
      </div>
    </div>
  </ng-container>`,
  host: HOST,
})
export class AlertDialog extends FocusOverlay {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly size = input<'sm' | 'md'>('md');
  readonly tone = input<'danger'>();
  /** A function rather than an output, which would throw away the promise it returns. */
  readonly onConfirm = input<() => unknown>();
  readonly messages = input<Partial<AlertDialogMessages>>();
  readonly aria = input<Attrs>({});
  /** @internal */
  readonly root: Signal<unknown> = viewChild(AlertRoot);
  protected readonly words = computed(() => ({ ...ALERT_DIALOG_MESSAGES, ...this.messages() }));
  protected readonly css: Readonly<Record<string, string>> = DIALOG_CLASS;
  protected readonly adopt = mountDialog;

  protected async run(): Promise<unknown> {
    return this.onConfirm()?.();
  }
}
