/** Attribute names are the HTML ones, so every framework spreads them as they are. True is an empty attribute, undefined removes it. */
export type Attrs = Readonly<Record<string, string | true | undefined>>;

export interface Item {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
  /** SVG path data on a 24 x 24 box, or SVG markup. Markup goes in as it is, so it has to come from the app itself. */
  readonly icon?: string;
  /** A second line in the open list. The closed control shows the label alone. */
  readonly description?: string;
  /** More words a search finds the item by. */
  readonly keywords?: readonly string[];
}

/** Items under one name, which a screen reader reads with them. */
export interface ItemGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly Item[];
}

export interface ItemSeparator {
  readonly type: 'separator';
}

export type ListEntry = Item | ItemGroup | ItemSeparator;

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'link';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';
/** What a colour means. The word beside it says the same, so the colour never speaks alone. */
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

export interface ButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** An action that is hard to undo. */
  tone?: 'danger';
  /** `button` unless said, so a button in a form does not submit it by accident. */
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  /** Keeps the press target and its focus while the work runs, instead of taking the button away. */
  loading?: boolean;
}

export interface IconButtonProps extends ButtonProps {
  /** The accessible name. An icon alone has none. */
  label: string;
}

/** Where an overlay puts focus: a selector, an element, or a function that finds one. */
export type FocusTarget = string | HTMLElement | (() => HTMLElement | null | undefined);

/** Whether an overlay is open: the app holds it with `open`, or the component does, starting from `defaultOpen`. */
export interface OpenProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * What opened or closed a window: its trigger, a button that closes it, the confirm button of an AlertDialog, Escape or
 * the back button, a press outside, a swipe, focus that went elsewhere, or code of the app.
 */
export type OpenChangeReason = 'trigger' | 'close' | 'confirm' | 'escape' | 'outside' | 'swipe' | 'focus' | 'code';
export interface OpenChangeDetails {
  readonly reason: OpenChangeReason;
}
/** `OpenProps` of a window, which also says why. */
export interface WindowOpenProps extends Omit<OpenProps, 'onOpenChange'> {
  /** Runs when it opens and closes. `details.reason` says what did it: `trigger`, `close`, `confirm`, `escape`, `outside`, `swipe`, `focus` or `code`. */
  onOpenChange?: (open: boolean, details: OpenChangeDetails) => void;
}
const REASONS: Readonly<Record<string, OpenChangeReason>> = {
  'trigger-press': 'trigger',
  'close-press': 'close',
  action: 'confirm',
  'escape-key': 'escape',
  back: 'escape',
  'outside-press': 'outside',
  swipe: 'swipe',
  'focus-out': 'focus',
  'window-blur': 'focus',
};
/** The behaviour library's word for it, in the kit's own few. */
export const openDetails = (details: { readonly reason: string } | undefined): OpenChangeDetails => ({ reason: REASONS[details?.reason ?? ''] ?? 'code' });

/** Every word a Dialog, a Sheet or a Popover can put into the accessibility tree by itself. */
export interface CloseMessages {
  close: string;
}

export type OverlaySize = 'sm' | 'md' | 'lg' | 'full';

export interface DialogProps extends WindowOpenProps {
  /** Names the dialog. `hideTitle` keeps the name and takes it off the screen. */
  title: string;
  hideTitle?: boolean;
  description?: string;
  size?: OverlaySize;
  /** The button in the corner. On unless `false`. */
  closeButton?: boolean;
  /** On unless `false`, so a press beside a half filled form can be kept from throwing it away. Off when not modal. */
  closeOnOutsidePress?: boolean;
  /** `false` leaves the page behind usable. */
  modal?: boolean;
  /** The first focusable element unless said. `'content'` is the dialog itself, for a long text. */
  initialFocus?: FocusTarget;
  /** The trigger unless said, or what had focus before. */
  finalFocus?: FocusTarget;
  messages?: Partial<CloseMessages>;
}

/** Props as a framework hands them on: what nobody set may be there as undefined. */
export type Loose<T> = { readonly [K in keyof T]?: T[K] | undefined };
