import { activeIn } from '@flowact/dom/internal';

/**
 * The grid's one popover (column menu, set filter, columns panel). It uses the native `popover`
 * attribute, so it renders in the top layer above the sticky header and closes on Escape and
 * outside clicks without script.
 */
export interface Popup {
  readonly el: HTMLElement;
  /** Shows `children` under `anchor`, focuses the first item, and calls `closed` once when it hides. */
  open(anchor: Element, role: 'menu' | 'dialog', label: string, children: readonly Node[], closed: () => void): void;
  close(): void;
}

export function createPopup(host: HTMLElement, rtl: boolean): Popup {
  const doc = host.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'fs-grid-pop fs-pop fs-pop-menu fs-menu';
  el.popover = 'auto';
  host.append(el);
  let closed: (() => void) | null = null;
  // beforetoggle is synchronous, so a popup replaced by the next one never runs the next one's callback.
  el.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'closed') return;
    const done = closed;
    closed = null;
    done?.();
  });
  el.addEventListener('keydown', (e) => {
    if (el.getAttribute('role') !== 'menu') return;
    const items = [...el.querySelectorAll<HTMLElement>('[role=menuitem]')];
    const i = items.indexOf(activeIn(el) as HTMLElement);
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? -1 : null;
    if (e.key === 'Tab') {
      e.preventDefault();
      close();
    } else if (to !== null) {
      e.preventDefault();
      items.at(to % items.length)?.focus();
    }
  });
  const close = (): void => {
    if (el.matches(':popover-open')) el.hidePopover();
  };
  return {
    el,
    open(anchor, role, label, children, done) {
      close();
      el.setAttribute('role', role);
      el.setAttribute('aria-label', label);
      el.replaceChildren(...children);
      const r = anchor.getBoundingClientRect();
      // Under the anchor's inline-start edge, so an RTL menu opens leftward from the header's right edge.
      if (rtl) el.style.right = `${Math.max(0, doc.documentElement.clientWidth - r.right)}px`;
      else el.style.left = `${Math.max(0, r.left)}px`;
      el.style.top = `${r.bottom}px`;
      closed = done;
      el.showPopover();
      // Moved back as far as it passes the far edges of the screen: a phone, or an anchor near the bottom.
      const { clientWidth, clientHeight } = doc.documentElement;
      const b = el.getBoundingClientRect();
      const across = rtl ? -b.left : b.right - clientWidth;
      const side = rtl ? 'right' : 'left';
      if (across > 0) el.style[side] = `${Math.max(0, parseFloat(el.style[side]) - across)}px`;
      if (b.bottom > clientHeight) el.style.top = `${Math.max(0, r.bottom - (b.bottom - clientHeight))}px`;
      el.querySelector<HTMLElement>('[role=menuitem], input, textarea, button')?.focus();
    },
    close,
  };
}
