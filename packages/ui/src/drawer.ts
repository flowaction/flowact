// What Drawer shares across the four framework packages: a window like Sheet, that can be dragged shut and rest at
// more than one size. The head, the body and the foot are those of a Dialog.
import { mountDialog, windowAttrs, type SheetSide } from './dialog.ts';
import { adoptWith } from './style.ts';
import type { Attrs, CloseMessages, FocusTarget, OverlaySize, WindowOpenProps } from './types.ts';

/** A part of the screen up to 1 (`0.5`), px above 1 (`320`), a length (`'20rem'`, `'50%'`), or the drawer's own size. */
export type DrawerSnapPoint = number | 'content' | `${number}px` | `${number}rem` | `${number}%`;

export interface DrawerMessages extends CloseMessages {
  /** The name of the handle, which is a button when there is more than one snap point. */
  resize: string;
}

export interface DrawerProps extends WindowOpenProps {
  /** Names the drawer. `hideTitle` keeps the name and takes it off the screen. */
  title: string;
  hideTitle?: boolean;
  description?: string;
  /** `bottom` unless said. `start` and `end` follow the writing direction. */
  side?: SheetSide;
  size?: OverlaySize;
  /** Where it can rest. With more than one, dragging and the handle go from one to the next. */
  snapPoints?: readonly DrawerSnapPoint[];
  snapPoint?: DrawerSnapPoint;
  defaultSnapPoint?: DrawerSnapPoint;
  onSnapPointChange?: (snapPoint: DrawerSnapPoint) => void;
  /** At this snap point and below, the page behind stays usable. */
  modalAbove?: DrawerSnapPoint;
  /** The bar at the edge. On unless `false`. */
  handle?: boolean;
  /** Off unless said: a drawer is dragged shut. */
  closeButton?: boolean;
  closeOnOutsidePress?: boolean;
  /** `false` keeps Escape, a drag and a press outside from closing it, and tells `onDismissAttempt`. */
  dismissible?: boolean;
  onDismissAttempt?: () => void;
  modal?: boolean;
  initialFocus?: FocusTarget;
  finalFocus?: FocusTarget;
  messages?: Partial<DrawerMessages>;
}

export const DRAWER_MESSAGES: DrawerMessages = { close: 'Close', resize: 'Resize' };

export const DRAWER_CLASS = {
  drawer: 'fs-dialog fs-window fs-drawer',
  backdrop: 'fs-drawer-backdrop',
  handle: 'fs-drawer-handle',
} as const;

// The library places the drawer and moves it, so only its size and its look are set here. It writes the side it landed
// on, as a physical one, in `data-side`, and how many drawers stand above it in `--drawer-stack`.
const CSS =
  '.fs-drawer-backdrop{background:rgb(0 0 0/.32)}' +
  '.fs-drawer{box-sizing:border-box;position:relative;margin:0;border-width:0;overflow:visible;scale:calc(1 - var(--drawer-stack,0) * .04)}' +
  '.fs-drawer:is([data-side="bottom"],[data-side="top"]){width:100vw;max-width:100vw;height:auto;max-height:calc(100dvh - 3rem)}.fs-drawer:is([data-side="left"],[data-side="right"]){width:min(400px,calc(100vw - 3rem));height:100dvh;max-height:100dvh}' +
  '.fs-drawer:is([data-side="left"],[data-side="right"])[data-size="sm"]{width:min(320px,calc(100vw - 3rem))}.fs-drawer:is([data-side="left"],[data-side="right"])[data-size="lg"]{width:min(640px,calc(100vw - 3rem))}.fs-drawer:is([data-side="left"],[data-side="right"])[data-size="full"]{width:100vw}' +
  '.fs-drawer:is([data-side="bottom"],[data-side="top"])[data-size="sm"]{max-height:40dvh}.fs-drawer:is([data-side="bottom"],[data-side="top"])[data-size="full"],.fs-drawer:is([data-side="bottom"],[data-side="top"])[data-snaps]{height:calc(100dvh - 3rem)}' +
  '.fs-drawer[data-side="bottom"]{border-radius:var(--fs-radius-card) var(--fs-radius-card) 0 0;border-top-width:1px}.fs-drawer[data-side="top"]{border-radius:0 0 var(--fs-radius-card) var(--fs-radius-card);border-bottom-width:1px}.fs-drawer[data-side="left"]{border-radius:0 var(--fs-radius-card) var(--fs-radius-card) 0;border-right-width:1px}.fs-drawer[data-side="right"]{border-radius:var(--fs-radius-card) 0 0 var(--fs-radius-card);border-left-width:1px}' +
  // Pulled past its largest size, the drawer leaves the edge of the screen. This fills the gap.
  '.fs-drawer::after{content:"";position:absolute;background:inherit;pointer-events:none}.fs-drawer[data-side="bottom"]::after{inset:100% 0 auto;height:50vh}.fs-drawer[data-side="top"]::after{inset:auto 0 100%;height:50vh}.fs-drawer[data-side="left"]::after{inset:0 100% 0 auto;width:50vw}.fs-drawer[data-side="right"]::after{inset:0 auto 0 100%;width:50vw}' +
  '.fs-drawer > .fs-window-body{flex:1 1 auto}.fs-drawer > .fs-window-close{z-index:1}' +
  '.fs-drawer-handle{flex:none;position:relative;z-index:1;display:flex;align-items:center;justify-content:center;box-sizing:border-box;margin:0;padding:0;border:0;background:none;outline:none;cursor:grab}.fs-drawer-handle::before{content:"";width:40px;height:4px;border-radius:2px;background:var(--fs-border-strong)}.fs-drawer-handle:focus-visible::before{box-shadow:var(--fs-focus-ring)}' +
  // On touch the library lets a bottom drawer scroll itself shut, which a handle that takes no touch would stop.
  '.fs-drawer[data-driver="pointer"] > .fs-drawer-handle{touch-action:none}' +
  '.fs-drawer:is([data-side="bottom"],[data-side="top"]) > .fs-drawer-handle{width:100%;height:24px;margin-block-end:-12px}.fs-drawer[data-side="top"] > .fs-drawer-handle{order:1;margin-block:0}' +
  '.fs-drawer:is([data-side="left"],[data-side="right"]) > .fs-drawer-handle{position:absolute;inset-block:0;width:24px;height:auto}.fs-drawer:is([data-side="left"],[data-side="right"]) > .fs-drawer-handle::before{width:4px;height:40px}.fs-drawer[data-side="left"] > .fs-drawer-handle{right:0}.fs-drawer[data-side="right"] > .fs-drawer-handle{left:0}' +
  '@media (forced-colors:active){.fs-drawer-handle::before{background:ButtonText}}';

const adopt = adoptWith(CSS);
/** Goes on an element inside the drawer, which the kit owns. */
export function mountDrawer(el: Element | null | undefined): void {
  mountDialog(el);
  adopt(el);
}

export const drawerAttrs = (props: { size?: OverlaySize | undefined; snapPoints?: readonly DrawerSnapPoint[] | undefined }): Attrs => ({
  'data-size': windowAttrs({ size: props.size })['data-size'],
  'data-snaps': props.snapPoints ? true : undefined,
});
/** Whether the bar is a button that goes from one size to the next, or only a mark. */
export const handleMoves = (snapPoints: readonly DrawerSnapPoint[] | undefined): boolean => (snapPoints?.length ?? 0) > 1;
