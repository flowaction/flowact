import { activeIn } from '@flowact/dom/internal';
import { icon, type IconMap } from './icons.ts';
import type { TimePickerEnv } from './time-picker.ts';

/** Space between an input group and the popover below or above it, in px. */
const GAP = 4;

/**
 * The popover surface over `@flowact/ui-css` `.fs-pop` and the shortcut list (`.fs-menu`). The times are in
 * `time-picker.ts`.
 */
export const PICKER_STYLE =
  '.fs-time-picker{inset:auto;width:max-content;max-width:100vw;max-height:100%;box-sizing:border-box;margin:0;padding:0;overflow:auto;font-family:var(--fs-font);letter-spacing:var(--fs-letter-spacing)}' +
  // The sections side by side, a rule between those shown.
  '.fs-time-picker:popover-open{display:flex;align-items:stretch}' +
  '.fs-time-section:not([hidden])~.fs-time-section:not([hidden]){border-inline-start:var(--fs-pop-border-width,1px) solid var(--fs-border)}' +
  '.fs-time-picker :is(ul.fs-timelist,ul.fs-menu){margin:0;list-style:none;outline:none}' +
  '.fs-time-picker ul.fs-menu{min-width:200px;padding:4px}' +
  '.fs-time-picker .fs-item[aria-selected=false]>.fs-item-end{visibility:hidden}' +
  '.fs-time-picker .fs-item{cursor:default}' +
  // The option the keys move to, while the list has focus.
  '.fs-time-picker [role=listbox]:focus .fs-active{outline:2px solid var(--fs-ring);outline-offset:-2px}' +
  '.fs-time-picker [role=listbox]:focus .fs-active::before{opacity:var(--fs-hover-layer)}' +
  '@media (forced-colors:active){.fs-time-picker [role=listbox]:focus .fs-active{forced-color-adjust:none;background:Highlight;color:HighlightText;outline-color:Highlight}}';

/** Where a picker's section sits in its popover, from the inline start: shortcuts, date grid, time of day. */
export type Slot = 'shortcuts' | 'grid' | 'time';
const SLOTS: readonly Slot[] = ['shortcuts', 'grid', 'time'];

interface Section {
  readonly el: HTMLElement;
  readonly slot: Slot;
  readonly name: string;
  readonly role: 'listbox' | 'dialog';
  readonly id: string;
  /** The input the section edits, or undefined for a section of the whole group (shortcuts, a range grid). */
  readonly owner: HTMLInputElement | undefined;
  readonly open: () => void;
}

/** One input group's popover: one toggle, one popover, a section per picker the group has. */
interface Host {
  readonly button: HTMLButtonElement;
  readonly popup: HTMLElement;
  readonly add: (section: Section) => void;
}

/** The group being made: its popover, made with the first picker. */
let collecting: { made?: Host } | undefined;

/**
 * Starts a group: every picker made until the returned function runs joins one popover with one toggle,
 * the group's input pickers, shortcuts and grid opening together, shortcuts at the inline start, the grid in the
 * middle, the time of day at the end. A picker made outside a group gets a popover of its own.
 */
export function group(): () => void {
  const was = collecting;
  collecting = {};
  return () => (collecting = was);
}

/**
 * The popover of the group being made, or a new one: its toggle (ghost xs icon button) shows and hides it, and its
 * name, `aria-haspopup` and `aria-controls` follow the section a pick would edit first (grid, then time of day, then
 * shortcuts) among those for the input last focused. Sections for another input of the group (the other end of a
 * range) hide while it opens, so the popover edits the active end.
 */
function host(doc: Document, glyph: SVGSVGElement): Host {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'fs-time-picker-button fs-btn';
  Object.assign(button.dataset, { variant: 'ghost', size: 'xs', icon: '' });
  button.append(glyph);
  button.setAttribute('aria-expanded', 'false');
  const popup = doc.createElement('div');
  popup.className = 'fs-time-picker fs-pop';
  popup.popover = 'auto';
  // The invoker is left out of light dismiss, and Escape returns focus to it.
  button.popoverTargetElement = popup;
  // WebKit does not focus a button on a mouse click, and a popover gives focus back to whatever held it, so the
  // button takes focus before the click's own action shows the popup. Else Escape would leave focus on the body.
  button.addEventListener('click', () => button.focus());
  const sections: Section[] = [];
  let active: HTMLInputElement | undefined;
  const shown = () => sections.filter((s) => !s.owner || s.owner === (active ?? sections.find((t) => t.owner)?.owner));
  /** The section a pick edits first among `list`. */
  const lead = (list: readonly Section[]) => [...list].sort((a, b) => rank(a) - rank(b))[0]!;
  const rank = (s: Section) => (s.slot === 'grid' ? 0 : s.slot === 'time' ? 1 : 2);
  const name = () => {
    const now = shown();
    button.setAttribute('aria-label', lead(now).name);
    button.setAttribute('aria-haspopup', now.some((s) => s.role === 'dialog') ? 'dialog' : 'listbox');
    button.setAttribute('aria-controls', now.map((s) => s.id).join(' '));
  };
  const add = (section: Section) => {
    const after = [...popup.children].find((c) => SLOTS.indexOf((c as HTMLElement).dataset.slot as Slot) > SLOTS.indexOf(section.slot));
    popup.insertBefore(section.el, after ?? null);
    sections.push(section);
    if (section.owner && !sections.some((s) => s !== section && s.owner === section.owner)) {
      // `focus`, not `focusin`: WebKit fires only `focus` on a date or time input.
      section.owner.addEventListener('focus', () => {
        active = section.owner;
        if (!popup.matches(':popover-open')) name();
      });
    }
    name();
  };
  popup.addEventListener('focusout', (e) => {
    if (!popup.contains(e.relatedTarget as Node | null) && popup.matches(':popover-open')) popup.hidePopover();
  });
  /**
   * Below the input group from its inline start edge, the right one in a right-to-left editor, moved in to stay in the
   * viewport, and above it when it does not fit below, at the viewport top when it fits neither: the style caps its
   * height at the viewport's, so it scrolls rather than run past the bottom. The direction is the popup's, which it
   * takes from the editor, not the input's: Chrome lays out a date or time input left to right in any host.
   * Computed in viewport px, then written in the popup's own px: a CSS `zoom` around the editor scales its `left` and
   * `top`.
   */
  const place = () => {
    const b = (button.closest('.fs-field') ?? button).getBoundingClientRect();
    const r = { left: b.left, right: b.right, top: b.top - GAP, bottom: b.bottom + GAP };
    const { clientWidth, clientHeight } = doc.documentElement;
    const { width, height } = popup.getBoundingClientRect();
    const zoom = popup.currentCSSZoom ?? 1;
    const rtl = doc.defaultView!.getComputedStyle(popup).direction === 'rtl';
    popup.style.left = `${Math.max(0, Math.min(rtl ? r.right - width : r.left, clientWidth - width)) / zoom}px`;
    popup.style.top = `${(r.bottom + height > clientHeight ? Math.max(0, r.top - height) : r.bottom) / zoom}px`;
  };
  // Placed on `beforetoggle` with no size yet, and again once layout gives it one, before that frame paints: `toggle`
  // may come a frame later. Also when its content changes its size.
  new ResizeObserver(() => popup.matches(':popover-open') && place()).observe(popup);
  // The popover is fixed in the top layer, so it follows a scroll of the page or of any box around the group here, and
  // a resize of the window, which moves the edges it keeps inside. A popover removed while open closes without events,
  // hence the check.
  const view = doc.defaultView!;
  const stop = () => {
    doc.removeEventListener('scroll', follow, true);
    view.removeEventListener('resize', resized);
  };
  const follow = () => (popup.matches(':popover-open') ? place() : stop());
  /**
   * A window that got smaller leaves the popup scrolling inside itself, so what has focus can fall out of sight. Only
   * on a resize: during a page scroll the popup follows the group and nothing inside it moves.
   */
  const resized = () => {
    follow();
    const el = activeIn(popup);
    if (popup.matches(':popover-open') && el instanceof HTMLElement && popup.contains(el)) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  // Before the popover shows, so that its autofocus control has the state when the show focuses it.
  popup.addEventListener('beforetoggle', (e) => {
    const opening = (e as ToggleEvent).newState === 'open';
    button.setAttribute('aria-expanded', String(opening));
    if (!opening) return stop();
    const now = shown();
    for (const s of sections) s.el.hidden = !now.includes(s);
    name();
    doc.addEventListener('scroll', follow, { capture: true, passive: true });
    view.addEventListener('resize', resized);
    for (const s of now) s.open();
    // One control takes focus as the popover shows: the leading section's.
    const first = lead(now).el;
    for (const el of popup.querySelectorAll<HTMLElement>('[autofocus]')) if (!first.contains(el)) el.autofocus = false;
    place();
  });
  popup.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    for (const s of shown()) s.el.querySelector('.fs-active')?.scrollIntoView({ block: 'center' });
  });
  return { button, popup, add };
}

/**
 * A section `slot` of the group's popover (a new popover when no group is being made) for a picker named `name`, with
 * `role` and `id`, editing `owner` (undefined for the whole group). `open` runs as the popover opens. The picker puts
 * its view in `body` and closes or opens the popover through `popup`.
 */
export function popover(doc: Document, owner: HTMLInputElement | undefined, glyph: () => SVGSVGElement, slot: Slot, name: string, role: 'listbox' | 'dialog', id: string, open: () => void) {
  const { button, popup, add } = collecting ? (collecting.made ??= host(doc, glyph())) : host(doc, glyph());
  const body = doc.createElement('div');
  body.className = 'fs-time-section';
  body.dataset.slot = slot;
  add({ el: body, slot, name, role, id, owner, open });
  return { button, popup, body };
}

/** Fires `input` and `change` on `input`, as typing a value does. */
export function fire(input: HTMLInputElement): void {
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * A button that opens a list of `labels` in a popover below `anchor`, for the input or range named `label`. It opens on
 * the label at the index `current` gives, marked selected, else on the first. A pick closes the list and calls `choose`
 * with the label's index.
 */
export function shortcutPicker(env: Pick<TimePickerEnv, 'doc' | 'msgs' | 'icons'>, anchor: HTMLElement, label: string, labels: readonly string[], current: () => number, choose: (i: number) => void, id: string): readonly HTMLElement[] {
  const name = env.msgs.shortcuts(label);
  const { button, popup, body } = popover(env.doc, undefined, () => icon(anchor, 'chevron-down', env.icons), 'shortcuts', name, 'listbox', id, () => {
    const at = current();
    for (const [i, item] of list.items.entries()) item.setAttribute('aria-selected', String(i === at));
    list.activate(Math.max(0, at));
  });
  const lower = labels.map((l) => l.toLowerCase());
  const pick = (i: number) => {
    popup.hidePopover();
    choose(i);
  };
  const list = listbox(env.doc, name, labels, pick, (typed) => lower.findIndex((l) => l.startsWith(typed.toLowerCase())), 10, (item) => {
    item.className = 'fs-item';
    const text = env.doc.createElement('span');
    text.className = 'fs-item-label';
    text.append(...item.childNodes);
    const check = icon(anchor, 'check', env.icons);
    check.classList.add('fs-item-end');
    item.append(text, check);
  });
  list.element.className = 'fs-menu';
  list.element.id = id;
  body.append(list.element);
  return [button, popup];
}

/**
 * The WAI-ARIA listbox pattern over `texts`: focus on the list, the active option by `aria-activedescendant`. The arrow
 * keys move by one, PageUp and PageDown by `page`, Home and End to the ends, a printable key to the option `find` gives
 * for the keys typed within a second, and Enter or a click picks.
 */
export function listbox(doc: Document, name: string, texts: readonly string[], pick: (i: number) => void, find: (typed: string) => number, page: number, dress: (item: HTMLLIElement) => void) {
  const list = doc.createElement('ul');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', name);
  list.tabIndex = 0;
  list.autofocus = true;
  const items = texts.map((text) => {
    const item = doc.createElement('li');
    item.setAttribute('role', 'option');
    item.textContent = text;
    item.setAttribute('aria-selected', 'false');
    dress(item);
    return item;
  });
  list.append(...items);
  let active = 0;
  const activate = (i: number) => {
    items[active]?.classList.remove('fs-active');
    active = Math.max(0, Math.min(items.length - 1, i));
    const item = items[active]!;
    item.classList.add('fs-active');
    item.id = `${list.id}-${active}`;
    list.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({ block: 'nearest' });
  };
  let typed = '';
  let typedAt = 0;
  const moves: Record<string, () => number> = {
    ArrowDown: () => active + 1,
    ArrowUp: () => active - 1,
    PageDown: () => active + page,
    PageUp: () => active - page,
    Home: () => 0,
    End: () => items.length - 1,
  };
  list.addEventListener('keydown', (e) => {
    const move = moves[e.key];
    if (move) activate(move());
    else if (e.key === 'Enter') pick(active);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      typed = (e.timeStamp - typedAt > 1000 ? '' : typed) + e.key;
      typedAt = e.timeStamp;
      const i = find(typed);
      if (i >= 0) activate(i);
    } else return;
    e.preventDefault();
  });
  list.addEventListener('click', (e) => {
    const i = items.indexOf((e.target as HTMLElement).closest('[role=option]') as HTMLLIElement);
    if (i >= 0) pick(i);
  });
  return { element: list, items, activate };
}
