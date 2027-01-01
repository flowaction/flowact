import { useMessages } from '@flowact/angular/in-language';
import type { Attrs, DrawerMessages, DrawerSnapPoint, OverlaySize, SheetSide } from '@flowact/ui';
import { closeAttrs, DIALOG_CLASS, DRAWER_CLASS, DRAWER_MESSAGES, drawerAttrs, handleMoves, mountClose, mountDrawer } from '@flowact/ui/internal';
import { booleanAttribute, Component, computed, input, output, type Signal, viewChild } from '@angular/core';
import { createDrawerController, Drawer as DrawerRoot, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerHandle, DrawerTitle } from '@ui-sdk/angular/drawer';
import { FsAttrs } from './attrs.ts';
import { FsMount } from './mount.ts';
import { FocusOverlay, maybe } from './overlay.ts';

/** A Sheet that is dragged: shut, or from one size to the next. `[fsTrigger]` on a button opens it. Buttons marked `fsFooter` stay in place while the content scrolls. */
@Component({
  selector: 'fs-drawer',
  imports: [DrawerRoot, DrawerBackdrop, DrawerContent, DrawerHandle, DrawerTitle, DrawerDescription, DrawerClose, FsAttrs, FsMount],
  template: `<ng-container
    uiDrawer
    [open]="open()"
    [defaultOpen]="defaultOpen()"
    [side]="side()"
    [snapPoints]="$any(snapPoints())"
    [snapPoint]="snapPoint()"
    [defaultSnapPoint]="defaultSnapPoint()"
    [modalAbove]="modalAbove()"
    [modal]="modal()"
    [closeOnOutsidePress]="closeOnOutsidePress()"
    [dismissible]="dismissible()"
    [controller]="$any(controller)"
    (beforeOpenChange)="why($event)"
    (openChange)="openChange.emit($event)"
    (snapPointChange)="snapPointChange.emit($any($event))"
    (dismissAttempt)="dismissAttempt.emit()"
  >
    <div *uiDrawerBackdrop [class]="css.backdrop"></div>
    <div *uiDrawerContent="$any({ initialFocus: initialFocus(), finalFocus: finalFocus() })" [class]="css.drawer" [fsAttrs]="look()">
      @if (handle()) {
        @if (moves()) {
          <button uiDrawerHandle type="button" [class]="css.handle" [attr.aria-label]="told()?.resize ?? resize"></button>
        } @else {
          <div [class]="css.handle" aria-hidden="true"></div>
        }
      }
      <div [class]="part.head">
        <h2 uiDrawerTitle [class]="part.title" [class.fs-sr]="hideTitle()">{{ title() }}</h2>
        @if (description() !== undefined) {<p uiDrawerDescription [class]="part.description">{{ description() }}</p>}
      </div>
      <div [class]="part.body" [fsMount]="adopt"><ng-content /></div>
      <div [class]="part.foot"><ng-content select="[fsFooter]" /></div>
      @if (closeButton()) {
        <button uiDrawerClose type="button" [class]="part.close" [fsAttrs]="closing()"><span class="fs-icon-slot" [fsMount]="cross"></span></button>
      }
    </div>
  </ng-container>`,
  host: { '[attr.title]': 'null', '[style.display]': `'contents'` },
})
export class Drawer extends FocusOverlay {
  readonly title = input.required<string>();
  readonly hideTitle = input(false, { transform: booleanAttribute });
  readonly description = input<string>();
  readonly side = input<SheetSide>('bottom');
  readonly size = input<OverlaySize>();
  readonly snapPoints = input<readonly DrawerSnapPoint[]>();
  readonly snapPoint = input<DrawerSnapPoint>();
  readonly defaultSnapPoint = input<DrawerSnapPoint>();
  readonly snapPointChange = output<DrawerSnapPoint>();
  readonly modalAbove = input<DrawerSnapPoint>();
  readonly handle = input(true, { transform: booleanAttribute });
  readonly closeButton = input(false, { transform: booleanAttribute });
  readonly closeOnOutsidePress = input<boolean | undefined, unknown>(undefined, { transform: maybe });
  readonly dismissible = input(true, { transform: booleanAttribute });
  readonly dismissAttempt = output<void>();
  readonly modal = input(true, { transform: booleanAttribute });
  readonly messages = input<Partial<DrawerMessages>>();
  protected readonly told = useMessages('drawer', () => this.messages());
  /** Attributes of the drawer itself. Those on `<fs-drawer>` stay on that element, which has no box. */
  readonly aria = input<Attrs>({});
  /** @internal */
  readonly root: Signal<unknown> = viewChild(DrawerRoot);
  protected readonly look = computed<Attrs>(() => ({ ...this.aria(), ...drawerAttrs({ size: this.size(), snapPoints: this.snapPoints() }) }));
  protected readonly moves = computed(() => handleMoves(this.snapPoints()));
  protected readonly closing = computed(() => closeAttrs(this.told()));
  protected readonly css: Readonly<Record<string, string>> = DRAWER_CLASS;
  protected readonly part: Readonly<Record<string, string>> = DIALOG_CLASS;
  protected readonly resize: string = DRAWER_MESSAGES.resize;
  protected readonly controller: object = createDrawerController();
  protected readonly adopt = mountDrawer;
  protected readonly cross = mountClose;

  /** For a button of the app's own: `<button fsButton fsFooter (press)="drawer.close()">`. */
  close(): void {
    (this.controller as { close: () => unknown }).close();
  }
}
