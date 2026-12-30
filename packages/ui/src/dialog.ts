// What Dialog, AlertDialog and Sheet share across the four framework packages: one window with a head, a body that
// scrolls and a foot. A Sheet is the same window held against one side of the screen.
import { buttonAttrs } from './button.ts';
import { VisuallyHiddenPart } from './parts.ts';
import { adoptWith } from './style.ts';
import type { Attrs, CloseMessages, DialogProps, FocusTarget, OverlaySize, WindowOpenProps } from './types.ts';

/** Logical, so `start` is the right side in right-to-left text. */
export type SheetSide = 'start' | 'end' | 'top' | 'bottom';

export interface SheetProps extends DialogProps {
  /** `end` unless said. */
  side?: SheetSide;
}

/** Every word an AlertDialog can put on screen by itself. */
export interface AlertDialogMessages {
  cancel: string;
  confirm: string;
}

export interface AlertDialogProps extends WindowOpenProps {
  title: string;
  /** What will happen. Read out with the title, so a question always says what it is about. */
  description: string;
  size?: 'sm' | 'md';
  /** A confirm button for something that is hard to undo. */
  tone?: 'danger';
  /** Runs before the dialog closes. While a promise runs the button is busy; if it fails the dialog stays open. */
  onConfirm?: () => unknown;
  /** Cancel unless said. */
  initialFocus?: FocusTarget;
  finalFocus?: FocusTarget;
  messages?: Partial<AlertDialogMessages>;
}

export const CLOSE_MESSAGES: CloseMessages = { close: 'Close' };
export const ALERT_DIALOG_MESSAGES: AlertDialogMessages = { cancel: 'Cancel', confirm: 'Continue' };

export const DIALOG_CLASS = {
  dialog: 'fs-dialog fs-dialog-layer fs-window',
  sheet: 'fs-dialog fs-dialog-layer fs-window fs-sheet',
  head: 'fs-window-head',
  title: 'fs-card-title fs-window-title',
  hidden: 'fs-sr',
  description: 'fs-window-desc',
  media: 'fs-window-media',
  body: 'fs-window-body',
  foot: 'fs-window-foot',
  close: 'fs-btn fs-window-close',
} as const;

const WINDOW_CSS =
  '.fs-window{--_pad:calc(var(--fs-card-pad) + 4px);display:flex;flex-direction:column;gap:0;padding:0;overflow:hidden;color:var(--fs-fg);outline:none}' +
  '.fs-window[data-size="sm"]{width:min(320px,calc(100vw - 2rem))}.fs-window[data-size="lg"]{width:min(640px,calc(100vw - 2rem))}.fs-window[data-size="full"]{width:calc(100vw - 2rem);height:calc(100dvh - 2rem)}' +
  '.fs-window-head{flex:none;padding:var(--_pad) var(--_pad) 0}.fs-window-head:has(> .fs-sr:only-child){padding-block-start:0}.fs-window:has(> .fs-window-close) > .fs-window-head{padding-inline-end:calc(var(--_pad) + var(--fs-control-sm))}.fs-window:has(> .fs-window-close) > .fs-window-head:has(> .fs-sr:only-child){min-height:calc(var(--_pad) + var(--fs-control-sm) - 16px)}' +
  '.fs-window-title{margin:0;overflow-wrap:anywhere}.fs-window-desc{margin:4px 0 0;color:var(--fs-muted-fg);font-size:13px;line-height:1.5;overflow-wrap:anywhere}' +
  '.fs-window-body{display:grid;align-content:start;gap:16px;flex:0 1 auto;min-height:0;padding:16px var(--_pad) var(--_pad);overflow:auto;overscroll-behavior:contain}.fs-window-body:empty{padding-block-end:4px}.fs-window[data-size="full"] > .fs-window-body,.fs-sheet > .fs-window-body{flex:1 1 auto}' +
  '.fs-window-foot{display:flex;flex:none;flex-wrap:wrap;justify-content:flex-end;gap:8px;padding:12px var(--_pad);border-block-start:1px solid var(--fs-border)}.fs-window-foot:empty{display:none}' +
  '.fs-window-close{position:absolute;inset-block-start:calc(var(--_pad) - 6px);inset-inline-end:calc(var(--_pad) - 8px)}' +
  '.fs-window-media{display:flex;margin-block-end:12px;color:var(--fs-muted-fg);--fs-icon-size:24px}.fs-window-media:empty{display:none}.fs-window[data-tone="danger"] .fs-window-media{color:var(--fs-danger)}' +
  // Beside the page rather than over it: nothing behind is dimmed.
  '.fs-window:not([aria-modal="true"])::backdrop{background:none}';

const side = (name: SheetSide, rule: string, from: string) => `.fs-sheet[data-side="${name}"]{${rule}}@starting-style{.fs-sheet[data-side="${name}"]{translate:${from}}}`;
const SHEET_CSS =
  '.fs-sheet{margin:0;width:min(400px,100vw);max-width:100vw;height:100dvh;max-height:100dvh;border-width:0;border-radius:0;transition:translate 200ms var(--fs-ease)}' +
  '.fs-sheet[data-size="sm"]{width:min(320px,100vw)}.fs-sheet[data-size="lg"]{width:min(640px,100vw)}.fs-sheet[data-size="full"]{width:100vw;height:100dvh}' +
  side('start', 'inset-block:0;inset-inline:0 auto;border-inline-end-width:1px', '-100% 0') +
  side('end', 'inset-block:0;inset-inline:auto 0;border-inline-start-width:1px', '100% 0') +
  '@starting-style{.fs-sheet[data-side="start"]:dir(rtl){translate:100% 0}.fs-sheet[data-side="end"]:dir(rtl){translate:-100% 0}}' +
  side('top', 'inset-block:0 auto;border-block-end-width:1px', '0 -100%') +
  side('bottom', 'inset-block:auto 0;border-block-start-width:1px', '0 100%') +
  '.fs-sheet:is([data-side="top"],[data-side="bottom"]){inset-inline:0;width:100vw}' +
  '.fs-sheet:is([data-side="top"],[data-side="bottom"]):not([data-size="full"]){height:auto;max-height:50dvh}.fs-sheet:is([data-side="top"],[data-side="bottom"])[data-size="sm"]{max-height:30dvh}.fs-sheet:is([data-side="top"],[data-side="bottom"])[data-size="lg"]{max-height:80dvh}' +
  '@media (prefers-reduced-motion:reduce){.fs-sheet{transition:none}}';

/** Brings the rules to the root the window opened in. Goes on an element inside the window, which the kit owns. */
export const mountDialog = adoptWith(...VisuallyHiddenPart.css, WINDOW_CSS, SHEET_CSS);

export const windowAttrs = (props: { size?: OverlaySize | undefined; side?: SheetSide | undefined; tone?: 'danger' | undefined }): Attrs => ({
  'data-size': props.size === 'md' ? undefined : props.size,
  'data-side': props.side,
  'data-tone': props.tone,
});

export const closeAttrs = (messages: Partial<CloseMessages> | undefined): Attrs => buttonAttrs({ variant: 'ghost', size: 'sm', label: messages?.close ?? CLOSE_MESSAGES.close });
