import { BADGE_CSS } from '@flowact/ui-css';
import { BadgePart, IconPart } from './parts.ts';
import { focusAround } from './page.ts';
import type { Attrs, Tone } from './types.ts';

/** Every word a tag puts into the accessibility tree by itself. */
export interface TagMessages {
  remove: (label: string) => string;
}
export const TAG_MESSAGES: TagMessages = { remove: (label) => `Remove ${label}` };

export interface TagProps<Icon = string> {
  label: string;
  /** SVG path data on a 24 x 24 box, or trusted SVG markup, and in each framework package also what it draws with. */
  icon?: Icon;
  tone?: Tone;
  variant?: 'solid' | 'soft' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  /** Adds a button that asks the app to take the tag away. Delete and Backspace on the tag do the same. */
  removable?: boolean;
  onRemove?: () => void;
  /** Makes the tag a button that stays pressed. */
  selectable?: boolean;
  selected?: boolean;
  defaultSelected?: boolean;
  onChange?: (selected: boolean) => void;
  disabled?: boolean;
  messages?: Partial<TagMessages>;
}

const OWN_CSS =
  '.fs-tag{position:relative;box-sizing:border-box;max-width:100%;--fs-badge-h:24px;font-size:12px}.fs-tag[data-size="sm"]{--fs-badge-h:20px;height:20px;font-size:11px}.fs-tag[data-size="lg"]{--fs-badge-h:32px;--fs-badge-pad:12px;font-size:14px}' +
  '.fs-tag > .fs-icon,.fs-tag-press > .fs-icon{width:14px;height:14px}.fs-tag-text{min-width:0;overflow:hidden;text-overflow:ellipsis;line-height:1.3}' +
  '.fs-tag-press{display:inline-flex;align-items:center;gap:4px;min-width:0;height:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;outline:none}.fs-tag-press::after{content:"";position:absolute;inset:-2px 0;border-radius:inherit}.fs-tag:has(> .fs-tag-press:hover:enabled){box-shadow:inset 0 0 0 1px var(--fs-border-strong)}' +
  '.fs-tag:has(> .fs-tag-press:focus-visible){box-shadow:var(--fs-focus-ring)}.fs-tag-on{display:none}.fs-tag-press[aria-pressed="true"] > .fs-tag-on{display:inline-flex}.fs-tag-press[aria-pressed="true"] > .fs-tag-icon{display:none}' +
  '.fs-tag:has(> .fs-tag-press[aria-pressed="true"]){background:var(--fs-primary);color:var(--fs-on-primary)}' +
  '.fs-tag-x{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin:0 -4px 0 0;margin-inline:0 -4px;padding:0;border:0;border-radius:50%;background:none;color:inherit;opacity:.75;cursor:pointer;outline:none}.fs-tag-x::after{content:"";position:absolute;inset:-3px}.fs-tag-x:hover:enabled{opacity:1;background:color-mix(in oklab,currentColor 16%,transparent)}.fs-tag-x:focus-visible{opacity:1;outline:2px solid currentColor;outline-offset:-1px}' +
  // A tag that is not a button is text, which has to stay readable while its cross is off.
  '.fs-tag.fs-badge.is-disabled{background:var(--fs-muted);color:var(--fs-muted-fg)}.fs-tag.is-disabled:has(> .fs-tag-press),.fs-tag-x:disabled{opacity:.5}.fs-tag :disabled{cursor:not-allowed}' +
  '@media (forced-colors:active){.fs-tag{border:1px solid CanvasText}.fs-tag:has(> .fs-tag-press[aria-pressed="true"]){forced-color-adjust:none;background:Highlight;color:HighlightText}.fs-tag:has(> .fs-tag-press:focus-visible){outline:2px solid Highlight;outline-offset:2px}}';

export const TAG_STYLE: readonly string[] = [BADGE_CSS, ...BadgePart.css, ...IconPart.css, OWN_CSS];

export const tagClass = (disabled: boolean | undefined): string => (disabled ? 'fs-badge fs-tag is-disabled' : 'fs-badge fs-tag');
export const tagAttrs = (props: Pick<TagProps, 'tone' | 'variant' | 'size'>): Attrs => ({ 'data-tone': props.tone, 'data-variant': props.variant, 'data-size': props.size === 'md' ? undefined : props.size });
export const removeName = (label: string, messages: Partial<TagMessages> | undefined): string => (messages?.remove ?? TAG_MESSAGES.remove)(label);

const CROSS = '.fs-tag-x:enabled';
/** Asks for the removal, and once the tag is gone moves the focus to the tag beside it instead of losing it. */
export function removeTag(from: EventTarget | null, remove: () => void): void {
  const own = (from as Element | null)?.closest('.fs-tag')?.querySelector<HTMLElement>(CROSS);
  if (!own) return;
  // The tags of one list, which may each stand in an element of their own.
  let box = own.closest('.fs-tag')?.parentElement ?? null;
  for (let up = 0; box && up < 2 && box.querySelectorAll(CROSS).length < 2; up++) box = box.parentElement;
  const all = [...(box?.querySelectorAll<HTMLElement>(CROSS) ?? [])];
  const at = all.indexOf(own);
  const next = all[at + 1] ?? all[at - 1];
  remove();
  setTimeout(() => {
    // Lost focus falls to what is around the tags: the body, or the dialog they stand in. Anywhere else it moved on.
    if (own.isConnected || !next) return;
    const [now, at] = focusAround(next);
    if (!now || now.contains(at)) next.focus();
  });
}

/** Delete and Backspace on a button of the tag. */
export function tagKey(event: KeyboardEvent, props: Pick<TagProps, 'removable' | 'disabled'>, remove: () => void): void {
  if (!props.removable || props.disabled || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
  event.preventDefault();
  removeTag(event.target, remove);
}
