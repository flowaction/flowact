// Mention: a textarea that offers names once `@` is typed. The frameworks render the box with its textarea, and this
// adds the list. Focus stays in the text, and the list is told through `aria-activedescendant`.
import type { TextareaProps } from './input.ts';
import { icon } from './icons.ts';
import { adoptWith } from './style.ts';
import { STORE_CSS } from './submit.ts';
import type { Item } from './types.ts';

export interface MentionMessages {
  /** The name of the list. */
  list: string;
  none: string;
  loading: string;
  /** Read out as the list changes. */
  count: (count: number) => string;
}
export const MENTION_MESSAGES: MentionMessages = {
  list: 'Suggestions',
  none: 'No matches',
  loading: 'Loading',
  count: (count) => (count === 1 ? '1 suggestion' : `${count} suggestions`),
};

export interface MentionProps extends TextareaProps {
  /** Who or what can be mentioned. The label is what goes into the text. */
  items: readonly Item[];
  /** Opens the list, at the start of a word. `@` unless said. */
  trigger?: string;
  /** Shows that `items` are still on their way. */
  loading?: boolean;
  messages?: Partial<MentionMessages>;
}
export interface MentionEvents {
  /** Runs with what is typed after the trigger. With it the list shows `items` as they are: the app searches. */
  onSearch?: ((query: string) => void) | undefined;
  /** Runs with the item that went into the text. */
  onMention?: ((item: Item) => void) | undefined;
}
/** What a framework package hands over on every render. */
export type MentionState = Pick<MentionProps, 'items' | 'trigger' | 'loading' | 'messages'> & MentionEvents;
export interface MentionHandle {
  update(state: MentionState): void;
  destroy(): void;
}

export const MENTION_CLASS = 'fs-mention';
export const MENTION_CSS =
  STORE_CSS +
  '.fs-mention{position:relative;display:block;min-width:0;width:100%}' +
  '.fs-mention-list{position:fixed;inset:auto;box-sizing:border-box;width:max-content;min-width:180px;max-width:min(320px,calc(100vw - 16px));max-height:240px;margin:0;overflow-y:auto}.fs-mention-list:not(:popover-open){display:none}' +
  '.fs-mention-list > .fs-item{height:auto;min-height:var(--fs-control-sm);padding-block:4px;cursor:pointer}.fs-mention-list .fs-item-label{line-height:1.35}.fs-mention-list .fs-item-desc{display:block;overflow:hidden;text-overflow:ellipsis;color:var(--fs-muted-fg);font-size:12px;font-weight:400}.fs-mention-note{padding:8px;color:var(--fs-muted-fg);font-size:var(--fs-control-font-size);line-height:1.3}' +
  '@media (forced-colors:active){.fs-mention-list > .fs-item.is-active{outline:2px solid Highlight;outline-offset:-2px}}';
const adopt = adoptWith(MENTION_CSS);

/** Limit: the first ones are drawn. Whoever has more types another letter. */
const MOST = 50;
const GAP = 4;
/** Without accents and case. NFKD also splits Hangul, so the first letter of a syllable already finds the name. */
const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** The items a query finds, by label or by another word of theirs. */
export const mentionsFor = (items: readonly Item[], query: string): readonly Item[] => {
  const words = fold(query);
  return words === '' ? items : items.filter((item) => [item.label, ...(item.keywords ?? [])].some((one) => fold(one).includes(words)));
};
/** The trigger the caret stands behind and what is typed after it. */
export function mentionAt(text: string, trigger: string): { at: number; query: string } | undefined {
  const at = text.lastIndexOf(trigger);
  if (at < 0 || (at > 0 && !/[\s([{"'“‘]/.test(text[at - 1] as string))) return undefined;
  const query = text.slice(at + trigger.length);
  // A name may have spaces in it, but not at its start or end.
  return /^\s|\s$|\n/.test(query) ? undefined : { at, query };
}

const COPIED = [
  'direction', 'boxSizing', 'width', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'fontFamily', 'fontSize', 'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'letterSpacing', 'lineHeight', 'tabSize', 'textAlign', 'textIndent', 'textTransform', 'wordSpacing',
] as const;
/** Where a character of a textarea stands in the window: the text is laid out again in a box of the same shape. */
function spotOf(area: HTMLTextAreaElement, at: number): { left: number; top: number; bottom: number } {
  const doc = area.ownerDocument;
  const look = getComputedStyle(area);
  const twin = doc.createElement('div');
  for (const name of COPIED) twin.style[name] = look[name];
  Object.assign(twin.style, { position: 'absolute', visibility: 'hidden', insetBlockStart: '0', insetInlineStart: '0', borderStyle: 'solid', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: `${area.offsetWidth}px`, boxSizing: 'border-box' });
  const mark = doc.createElement('span');
  mark.textContent = area.value.slice(at, at + 1) || '.';
  twin.append(area.value.slice(0, at), mark);
  area.after(twin);
  const [box, from, to] = [area.getBoundingClientRect(), twin.getBoundingClientRect(), mark.getBoundingClientRect()];
  twin.remove();
  const [left, top] = [box.left + to.left - from.left - area.scrollLeft, box.top + to.top - from.top - area.scrollTop];
  return { left, top, bottom: top + to.height };
}

let count = 0;

export function mountMention(root: HTMLElement, first: MentionState): MentionHandle {
  adopt(root);
  const doc = root.ownerDocument;
  const view = doc.defaultView as Window;
  const area = root.querySelector('textarea') as HTMLTextAreaElement;
  const id = `fs-mention-${++count}`;
  const list = doc.createElement('div');
  list.className = 'fs-pop fs-pop-menu fs-menu fs-mention-list';
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.setAttribute('popover', 'manual');
  const status = doc.createElement('span');
  status.className = 'fs-unseen';
  status.setAttribute('role', 'status');
  root.append(list, status);
  area.setAttribute('aria-autocomplete', 'list');
  area.setAttribute('aria-haspopup', 'listbox');

  let state = first;
  let found: { at: number; query: string } | undefined;
  let rows: readonly Item[] = [];
  let active = -1;
  /** The trigger the list was closed at, until less than `keep` characters stand behind it. */
  let shut: { at: number; keep: number } | undefined;
  let searched: string | undefined;
  let composing = false;

  const say = () => ({ ...MENTION_MESSAGES, ...state.messages });
  const trigger = () => state.trigger ?? '@';
  const isOpen = () => list.matches(':popover-open');

  function close() {
    found = undefined;
    searched = undefined;
    active = -1;
    if (isOpen()) list.hidePopover();
    area.removeAttribute('aria-controls');
    area.removeAttribute('aria-activedescendant');
    status.textContent = '';
  }

  /** Under the trigger, or over it without room there, and inside the window. */
  function place() {
    if (!found) return;
    const spot = spotOf(area, found.at);
    const box = area.getBoundingClientRect();
    // Scrolled out of the textarea, the trigger is not a place to stand at.
    const [top, bottom] = [Math.max(spot.top, box.top), Math.min(Math.max(spot.bottom, box.top), box.bottom)];
    const { width, height } = list.getBoundingClientRect();
    const { clientWidth, clientHeight } = doc.documentElement;
    const zoom = list.currentCSSZoom ?? 1;
    const under = bottom + GAP;
    const left = view.getComputedStyle(area).direction === 'rtl' ? spot.left - width : spot.left;
    list.style.left = `${Math.max(8, Math.min(left, clientWidth - width - 8)) / zoom}px`;
    list.style.top = `${(under + height > clientHeight && top - GAP - height >= 0 ? top - GAP - height : under) / zoom}px`;
  }

  function point(to: number) {
    active = to;
    [...list.children].forEach((row, at) => {
      row.classList.toggle('is-active', at === to);
      if (rows.length) row.setAttribute('aria-selected', String(at === to));
    });
    const row = to < 0 ? undefined : list.children[to];
    if (!row) return area.removeAttribute('aria-activedescendant');
    area.setAttribute('aria-activedescendant', row.id);
    row.scrollIntoView({ block: 'nearest' });
  }

  function rowOf(item: Item, at: number): HTMLElement {
    const row = doc.createElement('div');
    row.className = 'fs-item';
    row.id = `${id}-${at}`;
    row.setAttribute('role', 'option');
    if (item.disabled) row.setAttribute('aria-disabled', 'true');
    if (item.icon) {
      const slot = doc.createElement('span');
      slot.className = 'fs-item-icon';
      slot.append(icon(root, 'check', { check: item.icon }));
      row.append(slot);
    }
    const label = doc.createElement('span');
    label.className = 'fs-item-label';
    label.textContent = item.label;
    if (item.description) {
      const more = doc.createElement('span');
      more.className = 'fs-item-desc';
      more.textContent = item.description;
      label.append(more);
    }
    row.append(label);
    return row;
  }

  function draw() {
    if (!found) return;
    const words = say();
    const kept = rows[active]?.value;
    rows = (state.onSearch ? state.items : mentionsFor(state.items, found.query)).slice(0, MOST);
    // Whoever types on after a name nobody has is writing a sentence.
    if (!rows.length && /\s/.test(found.query)) return close();
    if (rows.length) list.replaceChildren(...rows.map(rowOf));
    else {
      const note = doc.createElement('div');
      note.className = 'fs-mention-note';
      note.setAttribute('role', 'option');
      note.setAttribute('aria-disabled', 'true');
      note.textContent = state.loading ? words.loading : words.none;
      list.replaceChildren(note);
    }
    list.setAttribute('aria-label', words.list);
    if (state.loading) list.setAttribute('aria-busy', 'true');
    else list.removeAttribute('aria-busy');
    const text = rows.length ? words.count(rows.length) : state.loading ? words.loading : words.none;
    if (status.textContent !== text) status.textContent = text;
    if (!isOpen()) list.showPopover();
    area.setAttribute('aria-controls', id);
    place();
    const again = kept === undefined ? -1 : rows.findIndex((item) => item.value === kept && !item.disabled);
    point(again >= 0 ? again : rows.findIndex((item) => !item.disabled));
  }

  function look() {
    // An input method selects the part it is converting.
    if (composing && area.selectionStart !== area.selectionEnd) return;
    if (area.readOnly || area.matches(':disabled') || area.selectionStart !== area.selectionEnd) return close();
    const next = mentionAt(area.value.slice(0, area.selectionStart), trigger());
    if (!next) return close();
    if (shut && (shut.at !== next.at || next.query.length < shut.keep)) shut = undefined;
    if (shut) return close();
    // Only the caret was heard of again. New rows would take the old ones from under a press.
    if (found && isOpen() && next.at === found.at && next.query === found.query) return;
    // The first row again for other letters.
    if (next.query !== found?.query) active = -1;
    found = next;
    if (state.onSearch && searched !== next.query) {
      searched = next.query;
      state.onSearch(next.query);
      if (!found) return;
    }
    draw();
  }

  function pick(item: Item | undefined) {
    if (!found || !item || item.disabled) return;
    const { at } = found;
    const caret = area.selectionStart;
    const text = `${trigger()}${item.label}`;
    shut = { at, keep: item.label.length };
    area.setSelectionRange(at, caret);
    const space = /^\s/.test(area.value.slice(caret)) ? '' : ' ';
    // Old, and still the only way that leaves the change in the browser's own undo.
    if (!doc.execCommand('insertText', false, text + space)) {
      area.setRangeText(text + space, at, caret, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    close();
    state.onMention?.(item);
  }

  const move = (by: number) => {
    const free = rows.flatMap((item, at) => (item.disabled ? [] : [at]));
    if (free.length) point(free[(free.indexOf(active) + by + free.length) % free.length] as number);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!isOpen() || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown') move(1);
    else if (e.key === 'ArrowUp') move(active < 0 ? 0 : -1);
    else if (e.key === 'Escape') {
      if (found) shut = { at: found.at, keep: 0 };
      close();
    } else if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && rows[active]) pick(rows[active]);
    else return;
    // The list took the key, so a form is not sent and a dialog around it stays open.
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onCompose = (e: Event) => {
    composing = e.type === 'compositionstart';
    if (!composing) look();
  };
  const onSelect = () => void (doc.activeElement === area || area.matches(':focus') ? isOpen() && look() : undefined);
  const rowAt = (e: Event) => [...list.children].indexOf((e.target as Element).closest('.fs-item') as Element);
  // Focus stays in the text.
  const onDown = (e: Event) => e.preventDefault();
  const onClick = (e: Event) => pick(rows[rowAt(e)]);
  const onOver = (e: Event) => {
    const at = rowAt(e);
    if (at >= 0 && at !== active && !rows[at]?.disabled) point(at);
  };
  const follow = (e?: Event) => void (isOpen() && !(e?.target instanceof Node && list.contains(e.target)) && place());

  area.addEventListener('keydown', onKey, true);
  area.addEventListener('input', look);
  area.addEventListener('compositionstart', onCompose);
  area.addEventListener('compositionend', onCompose);
  area.addEventListener('blur', close);
  doc.addEventListener('selectionchange', onSelect);
  area.addEventListener('selectionchange', onSelect);
  list.addEventListener('mousedown', onDown);
  list.addEventListener('click', onClick);
  list.addEventListener('pointermove', onOver);
  doc.addEventListener('scroll', follow, { capture: true, passive: true });
  view.addEventListener('resize', follow);

  return {
    update(next) {
      const same = next.items === state.items && next.loading === state.loading && next.messages === state.messages;
      state = next;
      if (found && !same) draw();
    },
    destroy() {
      area.removeEventListener('keydown', onKey, true);
      area.removeEventListener('input', look);
      area.removeEventListener('compositionstart', onCompose);
      area.removeEventListener('compositionend', onCompose);
      area.removeEventListener('blur', close);
      doc.removeEventListener('selectionchange', onSelect);
      area.removeEventListener('selectionchange', onSelect);
      doc.removeEventListener('scroll', follow, true);
      view.removeEventListener('resize', follow);
      close();
      list.remove();
      status.remove();
    },
  };
}
