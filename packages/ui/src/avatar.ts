import { BADGE_CSS } from '@flowact/ui-css';
import type { Attrs } from './types.ts';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';
export type AvatarStatus = 'online' | 'away' | 'busy' | 'offline';

/** The words of the status dot, which has only a colour and a shape. */
export type AvatarMessages = Record<AvatarStatus, string>;
export const AVATAR_MESSAGES: AvatarMessages = { online: 'Online', away: 'Away', busy: 'Busy', offline: 'Offline' };

export interface AvatarProps {
  /** Who it is: the accessible name, and the initials shown without a picture. */
  name: string;
  src?: string;
  /** Instead of the initials taken from `name`. */
  initials?: string;
  size?: AvatarSize;
  status?: AvatarStatus;
  /** The name stands beside it, so it is not read twice. */
  decorative?: boolean;
  /** Milliseconds before the initials show, so a fast picture does not flash them. */
  delay?: number;
  messages?: Partial<AvatarMessages>;
}

/** Every word an avatar group puts on screen or into the accessibility tree by itself. */
export interface AvatarGroupMessages {
  more: (count: number) => string;
}
export const AVATAR_GROUP_MESSAGES: AvatarGroupMessages = { more: (count) => `${count} more` };

export type AvatarItem = Pick<AvatarProps, 'name' | 'src' | 'initials' | 'status'>;

export interface AvatarGroupProps {
  items: readonly AvatarItem[];
  /** How many are drawn. The rest become a count. */
  max?: number;
  /** How many there are, when `items` holds only the first ones. */
  total?: number;
  size?: AvatarSize;
  /** The accessible name of the group. */
  label?: string;
  messages?: Partial<AvatarGroupMessages & AvatarMessages>;
}

const OWN_CSS =
  '.fs-avatar{position:relative;vertical-align:middle}.fs-avatar-in{display:contents;border-radius:inherit}.fs-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit}' +
  '.fs-avatar-dot{--_s:var(--fs-success);position:absolute;inset-inline-end:-2px;inset-block-end:-2px;box-sizing:border-box;width:10px;height:10px;border:2px solid var(--fs-card-bg,var(--fs-bg));border-radius:50%;background:var(--_s)}.fs-avatar[data-size="lg"] > .fs-avatar-dot{width:12px;height:12px}' +
  '.fs-avatar-dot[data-status="away"]{--_s:var(--fs-warning)}.fs-avatar-dot[data-status="busy"]{--_s:var(--fs-danger)}.fs-avatar-dot[data-status="offline"]{background:var(--fs-card-bg,var(--fs-bg));box-shadow:inset 0 0 0 2px var(--fs-muted-fg)}' +
  '@media (forced-colors:active){.fs-avatar{border:1px solid CanvasText}.fs-avatar-dot{forced-color-adjust:none;background:Highlight;border-color:Canvas}.fs-avatar-dot[data-status="offline"]{background:Canvas}}';

export const AVATAR_STYLE = [BADGE_CSS, OWN_CSS] as const;

/** The first letter of the first and of the last word. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const letter = (word: string | undefined) => (word ? ([...word][0] as string).toLocaleUpperCase() : '');
  return letter(words[0]) + (words.length > 1 ? letter(words.at(-1)) : '');
}

/** One name for the whole avatar, the same while the picture loads, after it, and without one. */
export function avatarAttrs(props: Omit<AvatarProps, 'src' | 'delay'>): Attrs {
  const status = props.status && (props.messages?.[props.status] ?? AVATAR_MESSAGES[props.status]);
  const name = [!props.decorative && props.name, status].filter(Boolean).join(', ');
  return { 'data-size': props.size === 'md' ? undefined : props.size, ...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': 'true' }) };
}

/** Which avatars a group draws, and the count that stands for the rest. */
export function avatarGroup(props: AvatarGroupProps): { shown: readonly AvatarItem[]; rest: number; more: string } {
  const shown = props.items.slice(0, props.max ?? props.items.length);
  const rest = Math.max(0, (props.total ?? props.items.length) - shown.length);
  return { shown, rest, more: (props.messages?.more ?? AVATAR_GROUP_MESSAGES.more)(rest) };
}
