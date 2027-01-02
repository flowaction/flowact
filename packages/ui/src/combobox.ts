// What a combobox needs on top of the behaviour library, shared by the four framework packages. It takes the list, the
// size and the item parts of a select, and adds the box around the input, the chips and the texts of a search.
import { BADGE_CSS } from '@flowact/ui-css';
import { SPINNER_CSS } from './parts.ts';
import { dropEmpty, SELECT_CSS, trackActiveOption, trackTriggerWidth, type ManyValues, type OneValue, type SelectOptions } from './select.ts';
import type { Item } from './types.ts';

/** Every word a Combobox can put on screen or into the accessibility tree by itself. */
export interface ComboboxMessages {
  /** The name of the button that empties the value and the text. */
  clear: string;
  /** The name of the button that opens and closes the list. */
  open: string;
  /** The name of a chip's button. */
  remove: (label: string) => string;
  /** Read out after a chip went. */
  removed: (label: string) => string;
  loading: string;
  empty: string;
  error: string;
  /** Read out after typing: how many options are left. */
  results: (count: number) => string;
  /** The row that creates what was typed. */
  create: (text: string) => string;
  /** The same row after `onCreate` failed. */
  createError: (text: string) => string;
  /** Read out while `onCreate` takes more than a second. */
  creating: string;
}

export const COMBOBOX_MESSAGES: ComboboxMessages = {
  clear: 'Clear',
  open: 'Show options',
  remove: (label) => `Remove ${label}`,
  removed: (label) => `${label} removed`,
  loading: 'Loading',
  empty: 'No results',
  error: 'Could not load options',
  results: (count) => `${count} ${count === 1 ? 'result' : 'results'}`,
  create: (text) => `Create "${text}"`,
  createError: (text) => `Could not create "${text}". Try again`,
  creating: 'Creating',
};

export type ListStatus = 'idle' | 'loading' | 'error';

export interface ComboboxOptions extends SelectOptions {
  /** The text in the input, when the app owns it. */
  query?: string;
  /** Every change of the text: typing, choosing, closing. */
  onQueryChange?: (query: string) => void;
  /**
   * The text to look options up by, for a list that comes from a server. Empty the first time the list opens, and again
   * once a choice was made or the list closed. It waits for a composed character (Japanese, Chinese) to be finished.
   */
  onSearch?: (text: string) => void;
  /** `contains` unless said. `false` shows `items` as they are, for an app or a server that already filtered them. */
  filter?: false | 'contains' | 'startsWith' | ((item: Item, query: string) => boolean);
  /** Whether `items` are still on their way, or failed to come. */
  status?: ListStatus;
  /** The end of the list was reached, so the app can add the next page. */
  onLoadMore?: () => void;
  /**
   * Offers to create the typed text when no option has that label. The app adds the item and the value. A promise
   * keeps the row busy until it settles.
   */
  onCreate?: (text: string) => unknown;
  /** Text that matches no option becomes the value, as in a native `datalist`. */
  freeText?: boolean;
  messages?: Partial<ComboboxMessages>;
}
export interface ComboboxOneProps extends ComboboxOptions, OneValue {}
export interface ComboboxManyProps extends ComboboxOptions, ManyValues {
  /** The other options are disabled once this many are chosen. */
  maxSelected?: number;
  /** Keeps the typed text after a choice, to pick several of its matches. */
  keepQuery?: boolean;
}
export type ComboboxProps = ComboboxOneProps | ComboboxManyProps;

// The library may put inputs of its own beside the text input, for the form, so the rules name that one by its role.
const COMBOBOX_RULES =
  '.fs-combo-root{display:inline-block;width:264px;max-width:100%}.fs-combo{cursor:text}.fs-combo[data-size="sm"]{height:var(--fs-control-sm)}.fs-combo[data-size="lg"]{height:var(--fs-control-lg)}' +
  '.fs-combo:has(> .fs-combo-chips){height:auto;min-height:var(--fs-control-md);padding-block:4px}.fs-combo[data-size="sm"]:has(> .fs-combo-chips){min-height:var(--fs-control-sm);padding-block:2px}.fs-combo[data-size="lg"]:has(> .fs-combo-chips){min-height:var(--fs-control-lg)}' +
  '.fs-combo > .fs-btn{flex:none;margin-inline-start:-4px}.fs-combo-chips{flex:1;display:flex;flex-wrap:wrap;gap:4px;min-width:0}.fs-combo-chips > [role=combobox]{flex:1 1 64px;height:24px}' +
  '.fs-combo-chip{box-sizing:border-box;height:24px;max-width:100%;padding-inline-end:0;outline-offset:1px}.fs-combo-chip:focus-visible{outline:2px solid var(--fs-accent)}.fs-combo-chip > span{overflow:hidden;text-overflow:ellipsis}.fs-combo-chip > .fs-btn{flex:none;width:24px;height:24px;padding:0}' +
  '.fs-combo:has([role=combobox][aria-invalid="true"]){border-color:var(--fs-danger);--_shadow:var(--fs-field-invalid)}.fs-combo:has([role=combobox]:disabled){opacity:.5;cursor:not-allowed}.fs-combo:has([role=combobox]:read-only:not(:disabled)){background:var(--fs-muted)}' +
  '.fs-combo-status{display:flex;align-items:center;gap:8px;padding:8px;color:var(--fs-muted-fg);font-size:var(--fs-control-font-size);line-height:1.3}.fs-combo-status:not(:has(> :not(.is-quiet))){position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}' +
  // Free text needs no option, so a list with nothing to offer stays out of the way.
  '.fs-select-list:has(> .fs-combo-status):not(:has(> .fs-combo-status > *)):not(:has([role=option]:not([hidden]))){visibility:hidden}.fs-item[aria-busy="true"]{opacity:.5}';

export const COMBOBOX_CSS: readonly string[] = [SELECT_CSS, BADGE_CSS, SPINNER_CSS, COMBOBOX_RULES];

export const comboboxClass = {
  root: 'fs-combo-root',
  box: 'fs-field fs-combo',
  chips: 'fs-combo-chips',
  chip: 'fs-badge fs-combo-chip',
  list: 'fs-pop fs-pop-menu fs-select-list',
} as const;

/** The line above the options. `quiet` is for a screen reader alone. */
export function comboboxStatus(state: { status: ListStatus; count: number }, freeText: boolean | undefined, messages: Partial<ComboboxMessages> | undefined): { text: string; quiet: boolean; loading: boolean } {
  const words = { ...COMBOBOX_MESSAGES, ...messages };
  if (state.status === 'loading') return { text: words.loading, quiet: false, loading: true };
  if (state.status === 'error') return { text: words.error, quiet: false, loading: false };
  if (state.count > 0) return { text: words.results(state.count), quiet: true, loading: false };
  return { text: freeText ? '' : words.empty, quiet: false, loading: false };
}

/**
 * What the library marks without an arrow key: the first match once text is typed and, with one value, the chosen
 * option when the list opens. Several values mark none there, as Enter would take a chosen one out. Free text marks
 * nothing, so Enter takes the text.
 */
export const comboboxHighlight = (freeText: boolean | undefined, multiple: boolean | undefined): boolean | 'selected' => !freeText && (multiple || 'selected');

/** What is read out by itself. The status line speaks for the results, so only a removed chip is left. */
export const comboboxAnnouncement =
  (messages: Partial<ComboboxMessages> | undefined) =>
  (change: { type: string; label?: string }): string | null =>
    change.type === 'removed' ? (messages?.removed ?? COMBOBOX_MESSAGES.removed)(change.label ?? '') : null;

/**
 * Turns what happens to the text into `onSearch`: what was typed, once, then empty when the list is whole again. The
 * first time the list opens it asks for the whole list too, so an app can wait with its first request until then.
 */
export function searchReporter(report: (text: string) => void): { changed: (query: string, change: { reason: string; composing: boolean }) => void; opened: () => void } {
  let last: string | undefined;
  return {
    changed(query, change) {
      if (change.composing) return;
      const text = change.reason === 'input-change' ? query : '';
      if (text !== (last ?? '')) report((last = text));
    },
    opened() {
      if (last === undefined) report((last = ''));
    },
  };
}

/**
 * A key pressed while text is composed belongs to the input method: the Enter that ends a Korean, Japanese or Chinese
 * composition must not choose an option, create one or submit the form. Safari ends the composition before that Enter
 * and marks it with key code 229 alone.
 */
function guardComposition(root: HTMLElement): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.isComposing && event.keyCode !== 229) return;
    event.stopPropagation();
    if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
  };
  root.addEventListener('keydown', onKeyDown, true);
  return () => root.removeEventListener('keydown', onKeyDown, true);
}

/** Everything a framework package attaches to a mounted combobox root. */
export function mountCombobox(root: HTMLElement): () => void {
  const off = [guardComposition(root), trackTriggerWidth(root, root.querySelector('.fs-combo')), trackActiveOption(root), dropEmpty(root)];
  return () => off.forEach((stop) => stop());
}

/** The list hangs from the whole box, not from the input inside it. Read on every check, so the box may come later. */
export const boxAnchor = (box: () => Element | null | undefined): { getBoundingClientRect: () => DOMRect } => ({ getBoundingClientRect: () => box()?.getBoundingClientRect() ?? new DOMRect() });


