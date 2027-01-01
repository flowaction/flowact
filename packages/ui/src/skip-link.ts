// SkipLink: the first link of a page, seen once it has focus, that takes the keyboard past the navigation.
import { activeIn } from '@flowact/dom/internal';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';

export interface SkipLinkProps {
  /** The id of the element to go to. */
  target: string;
  messages?: Partial<SkipLinkMessages>;
}
export interface SkipLinkMessages {
  /** Shown unless the link has content of its own. */
  skip: string;
}
export const SKIP_LINK_MESSAGES: SkipLinkMessages = { skip: 'Skip to content' };

export const SKIP_LINK_CLASS = 'fs-skip-link';
export const skipLinkAttrs = (target: string): Attrs => ({ href: `#${target}` });

const CSS =
  '.fs-skip-link{position:fixed;inset-block-start:8px;inset-inline-start:8px;z-index:9999;padding:8px 14px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-control);background:var(--fs-bg);color:var(--fs-fg);font-family:var(--fs-font);font-size:var(--fs-control-font-size);font-weight:500;text-decoration:none;box-shadow:var(--fs-elev-card);outline:2px solid var(--fs-ring);outline-offset:2px}' +
    '.fs-skip-link:not(:focus){width:1px;height:1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';
export const mountSkipLink = /* @__PURE__ */ adoptWith(CSS);

/** Moves focus itself: a router that reads the hash would take `#main` for a page, and a hash alone moves no focus in a shadow root. */
export function skip(event: Event, target: string): void {
  const { button, ctrlKey, metaKey, shiftKey } = event as MouseEvent;
  if (event.defaultPrevented || button || ctrlKey || metaKey || shiftKey) return;
  const to = ((event.target as HTMLElement).getRootNode() as Document | ShadowRoot).getElementById(target);
  if (!to) return;
  event.preventDefault();
  to.focus();
  if (activeIn(to) !== to) {
    // A plain element takes focus for this once.
    to.tabIndex = -1;
    to.addEventListener('blur', () => to.removeAttribute('tabindex'), { once: true });
    to.focus();
  }
  to.scrollIntoView();
}
