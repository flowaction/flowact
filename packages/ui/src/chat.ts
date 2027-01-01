// A conversation: the rules of its one-element parts (Bubble, Marker, Message, in the table of parts.ts), and the
// scroller that holds the reader's place. The behaviour library follows the end; what it does not do is here.
import type { Mounted } from './field.ts';
import { icon } from './icons.ts';
import { adoptWith } from './style.ts';

export type Side = 'start' | 'end';
export type BubbleVariant = 'primary' | 'secondary' | 'muted' | 'tinted' | 'outline' | 'ghost' | 'danger';

const SWEEP = 'mask-image:linear-gradient(90deg,#000 40%,rgb(0 0 0/.4) 50%,#000 60%);mask-size:300% 100%;animation:fs-sweep 1.8s linear infinite';
/** A light that runs over a text while work goes on. The text says the same, so nothing is lost without it. */
export const SHIMMER_CSS =
  `.fs-shimmer{${SWEEP}}@keyframes fs-sweep{from{mask-position:100% 0}to{mask-position:0 0}}` +
  '.fs-typing{display:inline-block;width:28px;height:8px;vertical-align:middle;color:var(--fs-muted-fg);background:radial-gradient(circle closest-side,currentColor 85%,#0000) 0 0/33.34% 100%;' +
  `${SWEEP}}@media (prefers-reduced-motion:reduce){.fs-shimmer,.fs-typing{animation:none;mask-image:none}}`;

export const BUBBLE_CSS =
  '.fs-bubble{--_bg:var(--fs-secondary-bg,var(--fs-muted));--_fg:var(--fs-fg);--_bd:transparent;position:relative;box-sizing:border-box;width:fit-content;max-width:80%;min-width:0;margin:0;padding:8px 12px;border:1px solid var(--_bd);border-radius:var(--fs-radius-card);background:var(--_bg);color:var(--_fg);font:inherit;font-size:14px;line-height:1.5;text-align:start;overflow-wrap:anywhere}' +
  // A text on its own keeps the line breaks that were typed. Rich content brings its own blocks.
  '.fs-bubble:not(:has(> :not(.fs-reactions))){white-space:pre-line}.fs-bubble > :first-child{margin-block-start:0}.fs-bubble > :last-child:not(.fs-reactions){margin-block-end:0}' +
  '.fs-bubble[data-variant="primary"]{--_bg:var(--fs-primary);--_fg:var(--fs-on-primary)}.fs-bubble[data-variant="muted"]{--_bg:var(--fs-muted);--_fg:var(--fs-muted-fg)}.fs-bubble[data-variant="tinted"]{--_bg:color-mix(in oklab,var(--fs-primary) 12%,var(--fs-bg))}' +
  '.fs-bubble[data-variant="outline"]{--_bg:var(--fs-bg);--_bd:var(--fs-border)}.fs-bubble[data-variant="ghost"]{--_bg:transparent;max-width:100%;padding-inline:0}.fs-bubble[data-variant="danger"]{--_bg:var(--fs-danger-subtle);--_fg:var(--fs-on-danger-subtle)}' +
  '.fs-bubble[data-side="end"]{margin-inline-start:auto}:is(a,button).fs-bubble{cursor:pointer;text-decoration:none}:is(a,button).fs-bubble:hover{background:color-mix(in oklab,var(--_fg) 8%,var(--_bg))}:is(a,button).fs-bubble:focus-visible{outline:none;box-shadow:var(--fs-focus-ring)}' +
  '.fs-bubbles{display:flex;flex-direction:column;gap:2px;width:100%;min-width:0}' +
  '.fs-reactions{position:absolute;inset-block-end:-14px;inset-inline-end:8px;z-index:1;display:inline-flex;align-items:center;gap:2px;padding:2px 6px;border:1px solid var(--fs-border);border-radius:99px;background:var(--fs-card-bg,var(--fs-bg));color:var(--fs-fg);font-size:12px;line-height:1.3;white-space:nowrap}' +
  '.fs-reactions[data-side="top"]{inset-block:-14px auto}.fs-reactions[data-align="start"]{inset-inline:8px auto}.fs-bubble:has(> .fs-reactions){margin-block-end:16px}.fs-bubble:has(> .fs-reactions[data-side="top"]){margin-block:16px 0}' +
  '@media (forced-colors:active){.fs-bubble{border-color:CanvasText}}';

export const MARKER_CSS =
  '.fs-marker{--_c:var(--fs-muted-fg);--_l:var(--fs-border);box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-width:0;margin:0;padding:0;border:0;background:none;color:var(--_c);font:inherit;font-size:12px;line-height:1.5;text-align:start;text-decoration:none}' +
  '.fs-marker:not([data-variant])::before,.fs-marker:not([data-variant])::after{content:"";flex:1;min-width:16px;height:1px;background:var(--_l)}.fs-marker[data-variant="border"]{padding-block-end:8px;border-block-end:1px solid var(--_l)}' +
  '.fs-marker[data-tone="primary"]{--_c:var(--fs-accent);--_l:var(--fs-primary)}.fs-marker[data-tone="danger"]{--_c:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg));--_l:var(--fs-danger)}' +
  ':is(a,button).fs-marker{min-height:24px;cursor:pointer}:is(a,button).fs-marker:hover{text-decoration:underline}:is(a,button).fs-marker:focus-visible{outline:none;border-radius:4px;box-shadow:var(--fs-focus-ring)}' +
  '@media (forced-colors:active){.fs-marker::before,.fs-marker::after{background:CanvasText!important}}';

export const MESSAGE_CSS =
  '.fs-message{display:flex;gap:8px;min-width:0;color:var(--fs-fg);font-size:14px;line-height:1.5}.fs-message[data-side="end"]{flex-direction:row-reverse}' +
  '.fs-message-avatar{display:flex;flex:none;align-self:flex-end;width:28px;justify-content:center}.fs-message-avatar[data-align="start"]{align-self:flex-start}.fs-message:has(.fs-message-foot) > .fs-message-avatar:not([data-align="start"]){margin-block-end:28px}' +
  '.fs-message-body{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;max-width:80%}.fs-message-body > *{max-width:100%}.fs-message:has(.fs-bubble[data-variant="ghost"]) > .fs-message-body{flex:1;max-width:100%}.fs-message[data-side="end"] > .fs-message-body{align-items:flex-end}.fs-message-body .fs-bubble{max-width:100%}.fs-message[data-side="end"] .fs-bubble{margin-inline-start:auto}' +
  '.fs-message-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px;color:var(--fs-muted-fg);font-size:12px}.fs-message-name{color:var(--fs-fg);font-weight:500}.fs-message-time{color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}' +
  '.fs-message-foot{display:flex;flex-wrap:wrap;align-items:center;gap:0 8px;min-height:24px;color:var(--fs-muted-fg);font-size:12px}.fs-message[data-side="end"] .fs-message-foot{justify-content:flex-end}' +
  '.fs-message-status{display:inline-flex;align-items:center;gap:4px}.fs-message-status .fs-icon{width:14px;height:14px}.fs-message-status[data-tone="danger"]{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}' +
  '.fs-message-actions{display:inline-flex;align-items:center;gap:2px}@media (hover:hover){.fs-message-actions[data-reveal="hover"]{opacity:0;transition:opacity var(--fs-duration) var(--fs-ease)}.fs-message:is(:hover,:focus-within) .fs-message-actions{opacity:1}}' +
  '.fs-messages{display:flex;flex-direction:column;gap:4px;min-width:0}';

// ---- The scroller

/** Every word a message scroller puts on screen or into the accessibility tree by itself. */
export interface MessageScrollerMessages {
  /** The name of the scrolling region. */
  label: string;
  /** The button that goes back to the end. */
  toEnd: string;
  /** Beside it, how many messages came while the reader was away. */
  unread: (count: number) => string;
}
export const MESSAGE_SCROLLER_MESSAGES: MessageScrollerMessages = { label: 'Messages', toEnd: 'Jump to latest', unread: (count) => `${count} new` };

/**
 * Its children are the rows: messages, markers, a typing sign. Each is a direct child, or stands in a MessageGroup that
 * is one, so the scroller can hold the reader's place. A row with `data-turn` (`turn` on Message) starts a turn: it goes
 * near the top, and the answer grows into the room under it. A row with `aria-busy` (`busy` on Message) is read out once it is done, not word by word.
 */
export interface MessageScrollerProps {
  /** Opens at the end and follows it while the reader is there. True unless said; false opens at the start. */
  follow?: boolean;
  /** The reader came near the first message: the moment to load older ones. Once each time. Also when the messages do not fill the view, which cannot be scrolled then, and again after each load that leaves room. */
  onReachStart?: () => void;
  messages?: Partial<MessageScrollerMessages>;
}

export const CHAT_CLASS = { root: 'fs-chat', view: 'fs-chat-view', rows: 'fs-chat-rows', end: 'fs-btn fs-chat-end' } as const;
export const CHAT_CSS =
  '.fs-chat{position:relative;display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;color:var(--fs-fg)}' +
  // The browser's own anchoring stays off, so the place is held once and the same way in every browser.
  '.fs-chat-view{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;overflow-anchor:none;overscroll-behavior:contain;outline:none}.fs-chat-view:focus-visible{box-shadow:inset 0 0 0 2px var(--fs-ring)}' +
  '.fs-chat-rows{display:flex;flex-direction:column;gap:16px;padding:16px;padding-block-end:calc(16px + var(--_room,0px))}.fs-chat-rows > *{flex:none;scroll-margin-block:16px}' +
  '.fs-btn.fs-chat-end{position:absolute;inset-inline:0;inset-block-end:12px;width:fit-content;margin-inline:auto;border-radius:99px;background:var(--fs-card-bg,var(--fs-bg));box-shadow:var(--_focus),var(--fs-elev-popover);transition:opacity var(--fs-duration) var(--fs-ease)}.fs-chat-end[inert]{opacity:0;visibility:hidden}';

/** The behaviour library's scroll controller, as far as it is used here. */
export interface ScrollApi {
  isSticking(): boolean;
  isAtEnd(): boolean;
  scrollToEnd(options: { behavior: 'instant' | 'smooth' }): void;
}
/** Reads a text out politely, through the behaviour library's one live region. */
export type Say = (text: string) => void;

const GROUP = '.fs-messages';
/** What can start a turn: a row, a message of a group, or the group. */
const TURNS = `:scope > [data-turn],:scope > ${GROUP} > [data-turn]`;

/** How much of what came before stays visible above a new turn. */
const PEEK = 64;

/** What a screen reader gets of a row: its text, without buttons, pictures and decoration, with a space between blocks. */
function spoken(row: Element): string {
  const walk = row.ownerDocument.createTreeWalker(row, 4 /* text */);
  let text = '';
  let last: Element | null = null;
  while (walk.nextNode()) {
    const from = walk.currentNode.parentElement as Element;
    if (from.closest('[aria-hidden="true"],[role="img"],[hidden],button,style,script')) continue;
    let block: Element | null = from;
    while (block && block !== row && getComputedStyle(block).display === 'inline') block = block.parentElement;
    text += (block === last ? '' : ' ') + (walk.currentNode.nodeValue ?? '');
    last = block;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Attaches a mounted scroller. `root` holds the elements of `CHAT_CLASS`, and `api` moves its view. */
export function mountMessageScroller(root: HTMLElement, api: ScrollApi, say: Say, read: () => Pick<MessageScrollerProps, 'follow' | 'onReachStart' | 'messages'>): Mounted {
  adoptWith(CHAT_CSS)(root);
  const view = root.querySelector<HTMLElement>(`.${CHAT_CLASS.view}`) as HTMLElement;
  const rows = view.querySelector<HTMLElement>(`.${CHAT_CLASS.rows}`) as HTMLElement;
  const button = root.querySelector<HTMLElement>('.fs-chat-end') as HTMLElement;
  const word = <K extends keyof MessageScrollerMessages>(key: K): MessageScrollerMessages[K] => read().messages?.[key] ?? MESSAGE_SCROLLER_MESSAGES[key];
  /** Every row, with the messages of a group instead of the group. */
  const items = (): Element[] => [...rows.children].flatMap((row) => (row.matches(GROUP) ? [...row.children] : [row]));
  const following = () => read().follow !== false && api.isSticking();

  // The button: an arrow, and the words. Nothing in it is the framework's.
  const words = button.ownerDocument.createElement('span');
  button.replaceChildren(icon(button, 'arrow-down'), words);
  let unread = 0;
  const label = () => {
    words.textContent = unread > 0 ? `${word('toEnd')} (${word('unread')(unread)})` : word('toEnd');
  };

  // The reader's place: the first row in view and how far down it is.
  let held: { row: Element; top: number; scroll: number } | undefined;
  const hold = () => {
    const from = view.getBoundingClientRect().top;
    const all = items();
    let low = 0;
    let high = all.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((all[middle] as Element).getBoundingClientRect().bottom > from) high = middle;
      else low = middle + 1;
    }
    const row = all[low];
    held = row && { row, top: row.getBoundingClientRect().top - from, scroll: view.scrollTop };
  };
  const keep = () => {
    if (following()) return;
    // Someone scrolled and the event is still on its way: that move stands.
    if (!held?.row.isConnected || held.scroll !== view.scrollTop) return hold();
    const moved = held.row.getBoundingClientRect().top - view.getBoundingClientRect().top - held.top;
    if (Math.abs(moved) >= 1) view.scrollTop += moved;
    held.scroll = view.scrollTop;
  };

  // Room under the last turn, so that its start can stand near the top while the answer is still short.
  let room = 0;
  const makeRoom = () => {
    const turn = [...rows.querySelectorAll(TURNS)].at(-1);
    const used = turn && (rows.lastElementChild as Element).getBoundingClientRect().bottom - turn.getBoundingClientRect().top;
    const next = used === undefined ? 0 : Math.max(0, Math.floor(view.clientHeight - PEEK - 16 - used));
    if (next === room) return false;
    const more = next > room;
    room = next;
    rows.style.setProperty('--_room', `${room}px`);
    return more;
  };

  // New messages. A row waits here while it is busy.
  const seen = new WeakSet<Element>([...items(), ...rows.querySelectorAll(TURNS)]);
  const busy = (row: Element) => row.matches('[aria-busy="true"]') || row.querySelector('[aria-busy="true"]') !== null;
  const waiting = new Set<Element>(items().filter(busy));
  let lines: string[] = [];
  let timer = 0;
  const own = rows.ownerDocument.defaultView!;
  const speak = () => {
    for (const row of waiting) {
      if (row.isConnected && busy(row)) continue;
      waiting.delete(row);
      const text = row.isConnected ? spoken(row) : '';
      if (text) lines.push(text);
    }
    if (lines.length === 0 || timer) return;
    // Together, since a second announcement takes the place of the first.
    timer = own.setTimeout(() => {
      timer = 0;
      say(lines.join('. '));
      lines = [];
    }, 150);
  };
  let filled = rows.childElementCount > 0;
  /** Whether the app was asked for older messages because these leave room, until more come in above. */
  let asked = false;
  const changed = () => {
    const all = items();
    const fresh = all.slice(all.findLastIndex((row) => seen.has(row)) + 1);
    const turned = fresh.some((row) => row.hasAttribute('data-turn') || (!seen.has(row.parentElement!) && row.parentElement!.matches(`${GROUP}[data-turn]`)));
    if (all.some((row, at) => at < all.length - fresh.length && !seen.has(row))) asked = false;
    for (const row of [...all, ...rows.querySelectorAll(TURNS)]) seen.add(row);
    const first = !filled;
    filled = all.length > 0;
    keep();
    if (makeRoom() && !turned && following()) api.scrollToEnd({ behavior: 'instant' });
    // What fills an empty scroller is the conversation so far, not news. An answer that still comes in is.
    if (first) for (const row of fresh.filter(busy)) waiting.add(row);
    if (first || fresh.length === 0) return speak();
    if (turned && read().follow !== false) api.scrollToEnd({ behavior: 'smooth' });
    else if (!following()) {
      unread += fresh.length;
      label();
    }
    for (const row of fresh) waiting.add(row);
    speak();
  };

  let near = view.scrollTop <= PEEK;
  const scrolled = () => {
    hold();
    if (unread > 0 && api.isAtEnd()) {
      unread = 0;
      label();
    }
    const was = near;
    near = view.scrollTop <= PEEK;
    if (near && !was) read().onReachStart?.();
  };

  /** Without room to scroll no scroll event tells that the start is in view. */
  const askMore = () => {
    if (asked || !filled || view.clientHeight === 0 || view.scrollHeight - room > view.clientHeight) return;
    asked = true;
    read().onReachStart?.();
  };

  // The text of an answer changes far below a row. That is none of this one's.
  const added = new MutationObserver((records) => records.some(({ target }) => target === rows || (target.parentNode === rows && (target as Element).matches(GROUP))) && changed());
  added.observe(rows, { childList: true, subtree: true });
  const done = new MutationObserver((records) => {
    // A message already read out may be written again: a retry, a search that found more.
    for (const target of new Set(records.map((record) => record.target as Element))) if (target.matches('[aria-busy="true"]') && items().includes(target)) waiting.add(target);
    speak();
  });
  done.observe(rows, { subtree: true, attributes: true, attributeFilter: ['aria-busy'] });
  const sized = new ResizeObserver(() => {
    keep();
    if (makeRoom() && following()) api.scrollToEnd({ behavior: 'instant' });
    askMore();
  });
  sized.observe(view);
  sized.observe(rows);
  view.addEventListener('scroll', scrolled, { passive: true });
  label();
  if (makeRoom() && following()) api.scrollToEnd({ behavior: 'instant' });
  hold();
  return {
    update: label,
    stop() {
      added.disconnect();
      done.disconnect();
      sized.disconnect();
      own.clearTimeout(timer);
      view.removeEventListener('scroll', scrolled);
    },
  };
}

// ---- The rules of Trace. They stand here, since the table of parts holds its list.
export const TRACE_CSS =
  '.fs-trace{display:grid;grid-template-columns:minmax(0,1fr);margin:0;padding:0;list-style:none;color:var(--fs-fg);font-size:13px;line-height:20px}.fs-trace-step{position:relative;min-width:0}' +
  '.fs-trace-step:not(:last-child)::before{content:"";position:absolute;inset-inline-start:9.5px;inset-block:26px -2px;width:1px;background:var(--fs-border)}' +
  '.fs-trace-row{box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:28px;margin:0;padding:4px 6px 4px 0;border:0;border-radius:var(--fs-radius-item);background:none;color:inherit;font:inherit;text-align:start}button.fs-trace-row{cursor:pointer;outline:none}button.fs-trace-row:hover .fs-trace-label{text-decoration:underline;text-underline-offset:3px}button.fs-trace-row:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  '.fs-trace-mark{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;color:var(--fs-muted-fg);--fs-icon-size:14px}.fs-trace-dot{box-sizing:border-box;width:6px;height:6px;border-radius:50%;background:currentColor}' +
  '.fs-trace-step.is-pending > * > .fs-trace-row,.fs-trace-step.is-pending > .fs-trace-row{color:var(--fs-muted-fg)}.is-pending > .fs-trace-mark,.fs-trace-mark.is-pending{color:var(--fs-muted-fg)}.fs-trace-mark.is-pending > .fs-trace-dot{width:10px;height:10px;border:1.5px solid currentColor;background:none}' +
  '.fs-trace-mark.is-running{color:var(--fs-accent)}.fs-trace-mark.is-done{color:color-mix(in oklab,var(--fs-success) 72%,var(--fs-fg))}.fs-trace-mark.is-error,.is-error > * > .fs-trace-row > .fs-trace-label,.is-error > .fs-trace-row > .fs-trace-label{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}' +
  '.fs-trace-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}a.fs-trace-label{color:inherit;text-underline-offset:3px}a.fs-trace-label:focus-visible{outline:2px solid var(--fs-ring);outline-offset:1px}.fs-trace-desc,.fs-trace-time{flex:none;color:var(--fs-muted-fg);font-size:12px}.fs-trace-time{margin-inline-start:auto;font-variant-numeric:tabular-nums}' +
  '.fs-trace-row > .fs-acc-icon{--fs-icon-size:14px}.fs-trace-row[aria-expanded="true"] > .fs-acc-icon{rotate:180deg}.fs-trace-detail{padding:2px 0 8px;margin-inline-start:28px;color:var(--fs-muted-fg)}.fs-trace-detail > .fs-codeblock{color:var(--fs-fg)}@media (forced-colors:active){.fs-trace-dot{background:CanvasText}}';
