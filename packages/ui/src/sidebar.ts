import { safeHref } from './safe-href.ts';
// What Sidebar shares across the four framework packages: the rows as data, which of them are unfolded, the rules, and
// everything that listens to the page: the width of the window, the shortcut and the handle that resizes.
import { BADGE_CSS } from '@flowact/ui-css';
import { BUTTON_CSS } from './button.ts';
import type { MenuEntry } from './menu.ts';
import { listenShortcut, plainPress, watchNarrow } from './page.ts';
import { IconPart, SkeletonPart, VisuallyHiddenPart } from './parts.ts';
import { adoptWith, START_BAR } from './style.ts';
import type { Attrs } from './types.ts';

/** A button at the end of a row or of a group label. With `items` it opens a menu. */
export interface SidebarAction {
  readonly label: string;
  /** Path data on a 24 x 24 box, or trusted SVG markup. Dots unless said. */
  readonly icon?: string;
  readonly onPress?: () => void;
  readonly items?: readonly MenuEntry[];
  /** Hides it until the pointer or focus is on the row. It always shows on touch. */
  readonly quiet?: boolean;
}

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface SidebarItem<Icon = string> {
  readonly type?: 'item';
  /** What `value`, `expanded` and `onNavigate` call it. */
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly href?: string;
  readonly target?: string;
  readonly badge?: string | number;
  readonly disabled?: boolean;
  readonly action?: SidebarAction;
  /** Rows under this one. They fold, and stand in a menu beside a sidebar that shows icons alone. */
  readonly items?: readonly SidebarItem<Icon>[];
  readonly defaultExpanded?: boolean;
  /** For a row that is not a page. */
  readonly onSelect?: () => void;
}

export interface SidebarGroup<Icon = string> {
  readonly type: 'group';
  readonly label: string;
  /** What `expanded` calls it. The label unless said. */
  readonly value?: string;
  readonly items: readonly SidebarItem<Icon>[];
  /** Makes the label a button that folds the group. Unfolded at first unless `defaultExpanded` is `false`. */
  readonly collapsible?: boolean;
  readonly defaultExpanded?: boolean;
  readonly action?: SidebarAction;
}

export interface SidebarSeparator {
  readonly type: 'separator';
}

export type SidebarEntry<Icon = string> = SidebarItem<Icon> | SidebarGroup<Icon> | SidebarSeparator;

/** Every word a Sidebar can put on screen or into the accessibility tree by itself. */
export interface SidebarMessages {
  /** The name of the button that opens and closes it. */
  toggle: string;
  /** The name of the handle at its edge. */
  resize: string;
  /** The name of the button that unfolds a row that is a link too. */
  expand: (label: string) => string;
  loading: string;
  /** The name of the button that closes it on a narrow screen. */
  close: string;
}

export const SIDEBAR_MESSAGES: SidebarMessages = { toggle: 'Toggle sidebar', resize: 'Resize sidebar', expand: (label) => `Pages in ${label}`, loading: 'Loading', close: 'Close' };

/** The navigation of an app beside its content, which is what stands inside. It fills its box, so that box needs a height. */
export interface SidebarProps<Icon = string> {
  items: readonly SidebarEntry<Icon>[];
  /** The accessible name of the navigation. */
  label: string;
  /** The page the app is on. The rows above it unfold. */
  value?: string | null;
  /** Runs on a plain press of a link. Call `event.preventDefault()` and hand the address to a router. */
  onNavigate?: (value: string, event: Event) => void;
  /** `start` unless said. For one on each side, put one Sidebar inside the other. */
  side?: 'start' | 'end';
  /** `floating` is a card beside the content, `inset` makes the content the card. */
  variant?: 'plain' | 'floating' | 'inset';
  /** What closing leaves: its icons, nothing, or `none` for one that does not close. `icon` unless said. */
  collapse?: 'icon' | 'hide' | 'none';
  /** The app remembers it, if it is to be remembered. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Which rows and groups a person folded or unfolded, by value. The rest follow `value` and `defaultExpanded`. */
  expanded?: Readonly<Record<string, boolean>>;
  defaultExpanded?: Readonly<Record<string, boolean>>;
  onExpandedChange?: (expanded: Record<string, boolean>) => void;
  /** Shows a handle at its edge, for the pointer and the arrow keys. */
  resizable?: boolean;
  /** In px. 256 unless said. */
  width?: number;
  defaultWidth?: number;
  onWidthChange?: (width: number) => void;
  /** 200 and 480 unless said. */
  minWidth?: number;
  maxWidth?: number;
  /** Below this window width in px it opens over the page, as a Sheet. 768 unless said, 0 for never. */
  sheetBelow?: number;
  /** Opens and closes it from anywhere on the page. `mod+b` unless said, and none for one at the end. */
  shortcut?: string | false;
  /** Draws grey rows while the entries are on their way. */
  loading?: boolean;
  messages?: Partial<SidebarMessages>;
}

/** What the app's own content can ask of the sidebar around it. */
export interface SidebarState {
  /** Whether the whole of it shows. On a narrow screen, whether its sheet is open. */
  readonly open: boolean;
  /** Whether it opens over the page. */
  readonly narrow: boolean;
}

export const SIDEBAR_ICON = 'M9 3v18M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z';
export const SIDEBAR_WIDTH = 256;
const SHEET_BELOW = 768;
export const SKELETON_ROWS: readonly number[] = [70, 55, 80, 60, 45];

export const SIDEBAR_CLASS = {
  shell: 'fs-shell',
  main: 'fs-shell-main',
  side: 'fs-side',
  head: 'fs-side-head',
  body: 'fs-side-body',
  foot: 'fs-side-foot',
  group: 'fs-side-group',
  groupHead: 'fs-side-group-head',
  groupLabel: 'fs-side-label',
  list: 'fs-side-list',
  item: 'fs-side-item',
  row: 'fs-side-row',
  text: 'fs-side-text',
  letter: 'fs-side-letter',
  badge: 'fs-side-badge',
  chevron: 'fs-side-chev',
  fold: 'fs-btn fs-side-fold',
  action: 'fs-side-action',
  quiet: 'fs-side-action is-quiet',
  separator: 'fs-side-sep',
  rail: 'fs-side-rail',
  loading: 'fs-side-loading',
} as const;

const CSS =
  '.fs-shell{position:relative;display:flex;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;color:var(--fs-fg)}.fs-shell-main{flex:1 1 0;box-sizing:border-box;min-width:0;min-height:0;overflow:auto}' +
  '.fs-side{position:relative;z-index:1;flex:none;display:flex;flex-direction:column;box-sizing:border-box;width:var(--fs-side-width,256px);max-width:100%;min-height:0;background:var(--fs-card-bg);color:var(--fs-fg);font-size:var(--fs-control-font-size);transition:width 200ms var(--fs-ease),visibility 200ms}.fs-shell[data-side="end"] > .fs-side{order:1}.fs-shell[data-dragging] > .fs-side{transition:none}' +
  '.fs-shell[data-side="start"] > .fs-side{border-inline-end:1px solid var(--fs-border)}.fs-shell[data-side="end"] > .fs-side{border-inline-start:1px solid var(--fs-border)}' +
  '.fs-shell[data-state="icon"] > .fs-side{width:calc(var(--fs-control-md) + 17px)}.fs-shell[data-state="hidden"] > .fs-side{width:0;border-width:0;visibility:hidden;overflow:hidden}' +
  '.fs-shell[data-variant="floating"] > .fs-side{margin:8px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);box-shadow:var(--fs-elev-card)}.fs-shell[data-variant="floating"][data-state="hidden"] > .fs-side{margin-inline:0;border-width:0}' +
  '.fs-shell[data-variant="inset"]{background:var(--fs-muted)}.fs-shell[data-variant="inset"] > .fs-side{border-width:0;background:none}.fs-shell[data-variant="inset"] > .fs-shell-main{margin:8px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-card);background:var(--fs-bg)}' +
  '.fs-side-head,.fs-side-foot{flex:none;box-sizing:border-box;min-width:0;padding:8px;overflow:hidden}.fs-side-foot{border-block-start:1px solid var(--fs-border)}:is(.fs-side-head,.fs-side-foot):empty{display:none}' +
  '.fs-side-body{flex:1 1 auto;display:flex;flex-direction:column;gap:8px;box-sizing:border-box;min-height:0;padding:8px;overflow:hidden auto;scrollbar-width:thin}' +
  '.fs-side-group{min-width:0}.fs-side-group-head{display:flex;align-items:center;min-height:28px;color:var(--fs-muted-fg)}.fs-side-label{flex:1;display:flex;align-items:center;gap:4px;box-sizing:border-box;min-width:0;min-height:24px;margin:0;padding:0 8px;border:0;border-radius:var(--fs-radius-item);background:none;color:inherit;font:inherit;font-size:12px;font-weight:500;text-align:start;outline:none}button.fs-side-label{cursor:pointer}button.fs-side-label:hover{color:var(--fs-fg)}' +
  '.fs-side-list{display:flex;flex-direction:column;gap:1px;margin:0;padding:0;list-style:none;min-width:0}.fs-side-list .fs-side-list{margin-inline-start:15px;padding-inline-start:8px;border-inline-start:1px solid var(--fs-border)}.fs-side-item{position:relative;min-width:0}.fs-side-line{position:relative;display:flex;align-items:center;min-width:0;border-radius:var(--fs-radius-item)}.fs-side-line:hover{background:var(--fs-item-active-bg)}.fs-side-line:has(> [aria-current="page"]){background:var(--fs-selected-bg);color:var(--fs-selected-fg)}.fs-side-line:has(> [aria-disabled="true"]){background:none}' +
  `.fs-side-line:has(> [aria-current="page"])::after${START_BAR}` +
  '.fs-side-row{flex:1 1 auto;display:flex;align-items:center;gap:8px;box-sizing:border-box;min-width:0;height:var(--fs-control-md);margin:0;padding:0 8px;border:0;border-radius:var(--fs-radius-item);background:none;color:inherit;font:inherit;text-align:start;text-decoration:none;cursor:pointer;outline:none}.fs-side-list .fs-side-list .fs-side-row{height:var(--fs-control-sm)}.fs-side-row[aria-current="page"]{font-weight:500}.fs-side-row[aria-disabled="true"]{opacity:.5;cursor:not-allowed}.fs-side-row > .fs-icon{color:var(--fs-muted-fg)}.fs-side-row[aria-current="page"] > .fs-icon{color:inherit}' +
  ':is(.fs-side-row,.fs-side-label):focus-visible{box-shadow:inset 0 0 0 2px var(--fs-ring)}.fs-side-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fs-side-letter{display:flex;align-items:center;justify-content:center;flex:none;width:var(--fs-icon-size);font-weight:600}' +
  '.fs-side-badge{flex:none;min-width:18px;box-sizing:border-box;padding:0 5px;border-radius:var(--fs-radius-badge);background:color-mix(in oklab,var(--fs-fg) 10%,transparent);font-size:11px;font-weight:600;line-height:18px;text-align:center;font-variant-numeric:tabular-nums}' +
  '.fs-side-chev{display:inline-flex;flex:none;--fs-icon-size:14px;color:var(--fs-muted-fg);transition:rotate var(--fs-duration) var(--fs-ease)}[aria-expanded="true"] > .fs-side-chev{rotate:90deg}[aria-expanded="true"] > .fs-side-chev:dir(rtl){rotate:-90deg}' +
  '.fs-side-action{display:flex;flex:none;margin-inline-end:4px}.fs-side-line > .fs-side-fold{flex:none;margin-inline-end:4px}@media (hover:hover){.fs-side-action.is-quiet:not(:focus-within):not(:has([aria-expanded="true"])){opacity:0}:is(.fs-side-line,.fs-side-group-head):is(:hover,:focus-within) > .fs-side-action.is-quiet{opacity:1}}' +
  '.fs-side-sep{flex:none;height:1px;margin:0 8px;background:var(--fs-border)}' +
  // Icons alone. The label is the name of the row then, and its tooltip.
  '.fs-shell[data-state="icon"] > .fs-side .fs-side-row{justify-content:center;padding:0}.fs-shell[data-state="icon"] > .fs-side .fs-side-row > .fs-side-badge{position:absolute;inset-block-start:5px;inset-inline-end:5px;min-width:0;width:7px;height:7px;padding:0;background:var(--fs-primary);font-size:0}.fs-shell[data-state="icon"] > .fs-side .fs-side-body{scrollbar-width:none}.fs-shell[data-state="icon"] > .fs-side .fs-side-group + .fs-side-group{padding-block-start:8px;border-block-start:1px solid var(--fs-border)}' +
  '.fs-side-rail{position:absolute;z-index:1;inset-block:0;width:9px;outline:none;cursor:col-resize;touch-action:none}.fs-side-rail::after{content:"";position:absolute;inset-block:0;inset-inline-start:4px;width:2px;background:var(--fs-ring);opacity:0;transition:opacity var(--fs-duration) var(--fs-ease)}.fs-side-rail:is(:hover,:focus-visible)::after,.fs-shell[data-dragging] > .fs-side > .fs-side-rail::after{opacity:1}.fs-shell[data-side="start"] > .fs-side > .fs-side-rail{inset-inline-end:-5px}.fs-shell[data-side="end"] > .fs-side > .fs-side-rail{inset-inline-start:-5px}' +
  '.fs-side-loading{display:flex;flex-direction:column;gap:1px}.fs-side-loading > div{display:flex;align-items:center;height:var(--fs-control-md);padding-inline:8px}' +
  // Until the script has measured the window, a phone would draw the whole sidebar beside a page it leaves no room.
  '@media (width < 768px){.fs-shell[data-sheet] > .fs-side{display:none}}' +
  // Paper does not scroll: what the box cuts off on screen goes on to the next page.
  '@media print{.fs-shell,.fs-shell-main{height:auto;overflow:visible}}' +
  // In a sheet the sidebar is all there is, so its own paddings stand.
  '.fs-window:has(> .fs-window-body > .fs-side) > .fs-window-body{display:flex;flex-direction:column;gap:0;padding:0;overflow:hidden}.fs-window:has(> .fs-window-body > .fs-side) > .fs-window-head{padding:0}.fs-window:has(> .fs-window-body > .fs-side) .fs-side{flex:1;width:100%;border:0;background:none}.fs-window:has(> .fs-window-body > .fs-side):has(> .fs-window-close) .fs-side-head{padding-inline-end:48px}' +
  '@media (prefers-reduced-motion:reduce){.fs-side,.fs-side-chev{transition:none}}' +
  '@media (forced-colors:active){.fs-side-line:has(> [aria-current="page"]){outline:2px solid Highlight;outline-offset:-2px}.fs-side-rail::after{background:Highlight}}';

export const SIDEBAR_STYLE: readonly string[] = [BUTTON_CSS, BADGE_CSS, ...IconPart.css, ...SkeletonPart.css, ...VisuallyHiddenPart.css, CSS];

const holds = (items: readonly SidebarItem<unknown>[] | undefined, value: string | null | undefined): boolean => value !== undefined && value !== null && (items ?? []).some((item) => item.value === value || holds(item.items, value));

/** Whether a row or a group shows what is under it: what a person chose, else whether it holds the current page, else its own default. */
export function isExpanded(entry: SidebarItem<unknown> | SidebarGroup<unknown>, value: string | null | undefined, chosen: Readonly<Record<string, boolean>> | undefined): boolean {
  if (entry.type === 'group') return !entry.collapsible || (chosen?.[entry.value ?? entry.label] ?? (entry.defaultExpanded !== false || holds(entry.items, value)));
  return chosen?.[entry.value] ?? (entry.defaultExpanded === true || holds(entry.items, value));
}
/** What an icon alone says of its row. Its badge is only a dot then, so the text goes in here. */
export const sidebarName = (item: Pick<SidebarItem<unknown>, 'label' | 'badge'>): string => (item.badge === undefined ? item.label : `${item.label} ${item.badge}`);
export const entryKey = (entry: SidebarEntry<unknown>, index: number): string => (entry.type === 'separator' ? `separator-${index}` : entry.type === 'group' ? `group-${entry.value ?? entry.label}` : entry.value);
/** On a sidebar of icons, the row over the current page stands for it. */
export const isCurrent = (item: SidebarItem<unknown>, value: string | null | undefined, icons: boolean): boolean => item.value === value || (icons && holds(item.items, value));

/** What a row carries, whether it is a link or a button. */
export const sidebarRowAttrs = (item: SidebarItem<unknown>, current: boolean): Attrs => ({
  ...(item.href === undefined ? { type: 'button' } : item.disabled ? { role: 'link' } : { href: safeHref(item.href), target: item.target }),
  'aria-disabled': item.disabled ? 'true' : undefined,
  'aria-current': current ? 'page' : undefined,
});

type Go = (item: SidebarItem<unknown>, event: Event) => void;
/** A press on a row that is not turned off. Gives whether the app went somewhere, so an open sheet or menu can close. */
export function pressSidebarItem(item: SidebarItem<unknown>, event: Event, onNavigate: SidebarProps['onNavigate']): boolean {
  if (item.disabled || !plainPress(event)) return false;
  item.onSelect?.();
  if (item.href !== undefined) onNavigate?.(item.value, event);
  return true;
}

/** The rows under a row, as the menu beside a sidebar of icons. */
export function flyoutEntries(item: SidebarItem<unknown>, go: Go): readonly MenuEntry[] {
  const icon = (one: SidebarItem<unknown>) => (typeof one.icon === 'string' ? { icon: one.icon } : {});
  const row = (one: SidebarItem<unknown>): MenuEntry => ({
    label: one.label,
    value: one.value,
    ...icon(one),
    ...(one.disabled && { disabled: true }),
    ...(one.href !== undefined && !one.disabled && { href: safeHref(one.href), ...(one.target && { target: one.target }) }),
    onSelect: (event) => go(one, event),
  });
  const under = (one: SidebarItem<unknown>): MenuEntry[] => [...(one.href !== undefined ? [row(one)] : []), ...(one.items ?? []).map((sub): MenuEntry => (sub.items ? { type: 'submenu', label: sub.label, ...icon(sub), items: under(sub) } : row(sub)))];
  return [{ type: 'group', label: item.label, items: under(item) }];
}

export const sidebarState = (props: { open: boolean; collapse?: SidebarProps['collapse'] | undefined }): 'open' | 'icon' | 'hidden' => (props.open || props.collapse === 'none' ? 'open' : props.collapse === 'hide' ? 'hidden' : 'icon');
export const shellAttrs = (props: { side?: SidebarProps['side'] | undefined; variant?: SidebarProps['variant'] | undefined; collapse?: SidebarProps['collapse'] | undefined; sheetBelow?: number | undefined; open: boolean; narrow: boolean }): Attrs => ({
  'data-side': props.side ?? 'start',
  'data-variant': props.variant === 'plain' ? undefined : props.variant,
  'data-state': props.narrow ? 'hidden' : sidebarState(props),
  // Limit: a stylesheet cannot read another width, so an own `sheetBelow` still shows the sidebar for a moment.
  'data-sheet': (props.sheetBelow ?? SHEET_BELOW) === SHEET_BELOW ? '' : undefined,
});

export interface SidebarSize {
  width?: number | undefined;
  minWidth?: number | undefined;
  maxWidth?: number | undefined;
}
const limits = (size: SidebarSize) => ({ min: size.minWidth ?? 200, max: size.maxWidth ?? 480 });
const fit = (size: SidebarSize, width: number): number => Math.round(Math.min(limits(size).max, Math.max(limits(size).min, width)));

/** The wrapper puts it in the tab order, which each framework spells its own way. */
export const railAttrs = (props: SidebarSize & { messages?: Partial<SidebarMessages> | undefined; controls: string }): Attrs => ({
  role: 'separator',
  'aria-orientation': 'vertical',
  'aria-label': props.messages?.resize ?? SIDEBAR_MESSAGES.resize,
  'aria-controls': props.controls,
  'aria-valuenow': String(props.width ?? SIDEBAR_WIDTH),
  'aria-valuemin': String(limits(props).min),
  'aria-valuemax': String(limits(props).max),
});

/** What a mounted shell reads of its component, on every event. */
export interface SidebarHost {
  read(): SidebarSize & { [Key in 'side' | 'collapse' | 'shortcut' | 'sheetBelow']?: SidebarProps[Key] | undefined } & { open: boolean };
  narrow(narrow: boolean): void;
  /** Opens or closes what shows now, the sidebar or its sheet. */
  toggle(): void;
  open(open: boolean): void;
  resize(width: number): void;
}

/** Everything a framework package attaches to the mounted shell. `sheetBelow` is read once. */
export function mountSidebar(shell: HTMLElement, host: SidebarHost, matches: (event: KeyboardEvent, shortcut: string) => boolean): () => void {
  adoptWith(...SIDEBAR_STYLE)(shell);
  const railOf = (event: Event): HTMLElement | null => {
    const rail = (event.target as Element).closest<HTMLElement>('.fs-side-rail');
    return rail?.closest('.fs-shell') === shell ? rail : null;
  };
  /** 1 when moving right makes it wider. */
  const way = () => ((host.read().side === 'end') === (getComputedStyle(shell).direction === 'rtl') ? 1 : -1);
  /** Well below its smallest width it closes, and opens again on the way back. */
  const drag = (width: number) => {
    const now = host.read();
    const closes = now.collapse !== 'none' && width < limits(now).min * 0.6;
    if (closes !== !now.open) host.open(!closes);
    if (!closes) host.resize(fit(now, width));
  };
  const down = (event: PointerEvent) => {
    const rail = railOf(event);
    if (!rail || event.button !== 0) return;
    event.preventDefault();
    rail.focus({ preventScroll: true });
    const from = event.clientX;
    const width = rail.parentElement!.getBoundingClientRect().width;
    const sign = way();
    const stop = new AbortController();
    const options = { signal: stop.signal };
    const end = () => {
      stop.abort();
      delete shell.dataset['dragging'];
    };
    rail.setPointerCapture(event.pointerId);
    rail.addEventListener(
      'pointermove',
      (move) => {
        if (!shell.dataset['dragging'] && Math.abs(move.clientX - from) < 3) return;
        shell.dataset['dragging'] = 'true';
        drag(width + (move.clientX - from) * sign);
      },
      options,
    );
    rail.addEventListener('lostpointercapture', end, options);
  };
  const key = (event: KeyboardEvent) => {
    if (!railOf(event)) return;
    const now = host.read();
    const width = now.width ?? SIDEBAR_WIDTH;
    const next = { ArrowRight: width + 16 * way(), ArrowLeft: width - 16 * way(), Home: limits(now).min, End: limits(now).max }[event.key];
    if (next !== undefined && now.open) host.resize(fit(now, next));
    else if (event.key === 'Enter' && now.collapse !== 'none') host.open(!now.open);
    else return;
    event.preventDefault();
  };
  const twice = (event: MouseEvent) => {
    if (railOf(event) && host.read().collapse !== 'none') host.open(!host.read().open);
  };
  shell.addEventListener('pointerdown', down);
  shell.addEventListener('keydown', key);
  shell.addEventListener('dblclick', twice);
  const keys = () => {
    const { shortcut, side, collapse } = host.read();
    return shortcut ?? (side === 'end' || collapse === 'none' ? false : 'mod+b');
  };
  const off = [watchNarrow(host.read().sheetBelow ?? SHEET_BELOW, (narrow) => host.narrow(narrow)), listenShortcut(keys, matches, () => host.toggle())];
  return () => {
    off.forEach((stop) => stop());
    shell.removeEventListener('pointerdown', down);
    shell.removeEventListener('keydown', key);
    shell.removeEventListener('dblclick', twice);
  };
}
