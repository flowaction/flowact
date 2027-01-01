import { mountMenu } from './menu.ts';
import { IconPart, SPINNER_CSS } from './parts.ts';
import { COMBOBOX_CSS } from './combobox.ts';
import { INPUT_CSS } from './input.ts';
import { adoptWith, START_BAR } from './style.ts';
import type { OpenProps } from './types.ts';

export interface CommandItem {
  readonly type?: 'item';
  readonly value: string;
  readonly label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup. */
  readonly icon?: string;
  readonly description?: string;
  /** More words a search finds it by. */
  readonly keywords?: readonly string[];
  /** Shown at the end of the row, and runs it while the Command is in the page, like `mod+p`. */
  readonly shortcut?: string;
  readonly disabled?: boolean;
  /** Makes the row a link. */
  readonly href?: string;
  readonly target?: string;
  /** Opens a page of its own rows instead of running. */
  readonly items?: readonly CommandEntry[];
  /** Before the Command's own `onSelect`. While a returned promise runs the row is busy. */
  readonly onSelect?: () => unknown;
}

export interface CommandGroup {
  readonly type: 'group';
  readonly label: string;
  readonly items: readonly CommandItem[];
}

export interface CommandSeparator {
  readonly type: 'separator';
}

export type CommandEntry = CommandItem | CommandGroup | CommandSeparator;

/** Every word a Command can put on screen or into the accessibility tree by itself. */
export interface CommandMessages {
  /** The placeholder of the search field. */
  placeholder: string;
  empty: string;
  loading: string;
  error: string;
  /** The name of the button that leaves a page. */
  back: string;
}

export const COMMAND_MESSAGES: CommandMessages = { placeholder: 'Type a command or search', empty: 'No results', loading: 'Loading', error: 'Could not load results', back: 'Back' };

export interface CommandProps {
  items: readonly CommandEntry[];
  /** Shown instead of `items` while nothing is typed: recent or suggested rows. */
  emptyItems?: readonly CommandEntry[];
  /** The accessible name of the search field and its list. */
  label: string;
  /** Every row that ran, after its own `onSelect`. While a returned promise runs the row is busy. */
  onSelect?: (value: string, item: CommandItem) => unknown;
  /** The text in the field, when the app owns it. */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /** The open pages, from the first to the one on screen, by the value of the rows that open them. */
  pages?: readonly string[];
  defaultPages?: readonly string[];
  onPagesChange?: (pages: string[]) => void;
  /** `fuzzy` unless said: the typed letters in their order. `false` shows `items` as they are, for a list a server filtered. */
  filter?: 'fuzzy' | 'contains' | 'startsWith' | false | ((item: { label: string; keywords?: readonly string[] }, query: string) => boolean | number);
  status?: 'idle' | 'loading' | 'error';
  /** The end of the list was reached, so the app can add more. */
  onLoadMore?: () => void;
  /** Whether the arrow keys go from the last row to the first. True unless said. */
  loop?: boolean;
  messages?: Partial<CommandMessages>;
}

export interface CommandDialogProps extends CommandProps, OpenProps {
  /** Opens and closes it from anywhere on the page. `mod+k` unless said. */
  shortcut?: string | false;
  /** `false` keeps it open after a row ran. */
  closeOnSelect?: boolean;
}

export const COMMAND_CLASS = {
  root: 'fs-command',
  head: 'fs-command-head',
  input: 'fs-command-input',
  list: 'fs-menu fs-command-list',
  item: 'fs-item fs-command-item',
  status: 'fs-command-status',
  foot: 'fs-command-foot',
} as const;

const CSS =
  '.fs-command{box-sizing:border-box;display:flex;flex-direction:column;width:100%;min-width:0;min-height:0;border:var(--fs-pop-border-width) solid var(--fs-border);border-radius:var(--fs-radius-popover);background:var(--fs-pop-bg);color:var(--fs-fg);overflow:hidden}' +
  '.fs-command-head{display:flex;flex:none;align-items:center;gap:8px;height:44px;padding-inline:12px;border-block-end:1px solid var(--fs-border);color:var(--fs-muted-fg)}.fs-command-head > .fs-btn{flex:none;margin-inline-start:-6px}.fs-command-input{flex:1;min-width:0;height:100%;margin:0;padding:0;border:0;background:none;color:var(--fs-fg);font:inherit;font-size:14px;outline:none;appearance:none}.fs-command-input::placeholder{color:var(--fs-muted-fg);opacity:1}' +
  '.fs-command-list{box-sizing:border-box;flex:0 1 auto;min-height:0;max-height:320px;padding:4px;overflow-y:auto;overscroll-behavior:contain;scroll-padding-block:4px}.fs-command-list > .fs-menu-group > .fs-item{scroll-margin-block:4px}.fs-command-list:not(:has([role=option])){padding:0}' +
  // Typing and the pointer move one mark, so the row under a resting pointer has none of its own.
  '.fs-command-item{box-sizing:border-box;height:auto;min-height:var(--fs-control-md);padding-block:6px;font-weight:400;text-decoration:none;cursor:pointer;box-shadow:none}.fs-command-item[aria-selected="true"]{font-weight:400}.fs-command-item:hover:not([aria-selected="true"]){background:transparent}.fs-command-item[aria-selected="true"]{background:var(--fs-item-active-bg)}' +
  `.fs-command-item[aria-selected="true"]::after${START_BAR}` +
  '.fs-command-item[aria-disabled="true"]{cursor:default}.fs-command-item[aria-busy="true"]{opacity:.5}.fs-command-item .fs-item-label{line-height:1.35}' +
  '.fs-command-list mark{background:none;color:inherit;font-weight:600}' +
  '.fs-command-status:not(:empty){display:flex;align-items:center;justify-content:center;gap:8px;padding:24px 16px;color:var(--fs-muted-fg);font-size:13px}.fs-command-status[hidden]{display:none}' +
  '.fs-command-foot{flex:none;display:flex;align-items:center;gap:12px;padding:8px 12px;border-block-start:1px solid var(--fs-border);color:var(--fs-muted-fg);font-size:12px}.fs-command-foot:empty{display:none}' +
  '.fs-window:has(> .fs-window-body > :is(.fs-command,fs-command)){width:min(560px,calc(100vw - 2rem));margin-block-start:min(20dvh,160px)}.fs-window:has(> .fs-window-body > :is(.fs-command,fs-command)) > .fs-window-body{padding:0;overflow:hidden}.fs-window:has(> .fs-window-body > :is(.fs-command,fs-command)) > .fs-window-head{padding:0}.fs-window:has(> .fs-window-body > :is(.fs-command,fs-command)) .fs-command{border:0;border-radius:0;max-height:calc(100dvh - 4rem)}' +
  '@media (forced-colors:active){.fs-command-item[aria-selected="true"]{forced-color-adjust:none;background:Highlight;color:HighlightText}.fs-command-item[aria-selected="true"] :is(.fs-item-hint,.fs-item-desc,.fs-item-icon,.fs-item-end){color:inherit}}';

const adopt = adoptWith(...COMBOBOX_CSS, INPUT_CSS, SPINNER_CSS, ...IconPart.css, CSS);
export function mountCommand(el: Element | null | undefined): void {
  mountMenu(el);
  adopt(el);
}

const flat = (entries: readonly CommandEntry[]): CommandItem[] => entries.flatMap((entry) => (entry.type === 'separator' ? [] : entry.type === 'group' ? flat(entry.items) : [entry, ...flat(entry.items ?? [])]));

/** Runs a row by its value, wherever it is: its own handler, then the Command's, which also gets what the first one returned. A shortcut runs a row no search shows. */
export function runCommand(props: Pick<CommandProps, 'items' | 'emptyItems'>, value: string, onSelect: ((value: string, item: CommandItem, own?: unknown) => unknown) | undefined): unknown {
  const item = flat([...props.items, ...(props.emptyItems ?? [])]).find((one) => one.value === value);
  if (!item || item.items) return undefined;
  const own = item.onSelect?.();
  const results = [own, onSelect?.(value, item, own)].filter((result) => result instanceof Promise);
  return results.length ? Promise.all(results) : undefined;
}
/** What the list draws, as the kit's own entries: the library hands back the ones it was given. */
export const commandRows = (items: unknown): readonly CommandEntry[] => items as readonly CommandEntry[];
/** Whether the line of a loading or failed list says something. */
export const commandStatus = (status: CommandProps['status'], messages: Partial<CommandMessages> | undefined): string => (status === 'loading' ? (messages?.loading ?? COMMAND_MESSAGES.loading) : status === 'error' ? (messages?.error ?? COMMAND_MESSAGES.error) : '');
