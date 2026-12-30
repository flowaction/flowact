import { activeIn } from '@flowact/dom';
import { toWall, type Instant } from '@flowact/recurrence';
import { dateText, type DateFields, type DateTextOptions } from '@flowact/time';
import { icon, type IconMap } from './icons.ts';
import type { TimeEditorMessages } from './messages.ts';
import type { RecurrenceMessages } from './recurrence-messages.ts';

/** A time of day picker: a list of the times at the step, or a clock face with an hour and a minute hand. */
export type TimePicker = 'list' | 'clock';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const HALF_DAY = DAY / 2;
/** Interval of the list without a `step`: the one-minute default would list 1440 times. */
const LIST_INTERVAL = 30 * MINUTE;
/** Space between an input group and the popover below or above it, in px. */
const GAP = 4;

/**
 * The popover surface over `@flowact/ui-css` `.fs-pop`, the time list (`.fs-timelist`), the shortcut list (`.fs-menu`)
 * and the clock face.
 */
export const PICKER_STYLE =
  '.fs-time-picker{inset:auto;width:max-content;max-width:100vw;max-height:100%;box-sizing:border-box;margin:0;padding:0;overflow:auto;font-family:var(--fs-font);letter-spacing:var(--fs-letter-spacing)}' +
  // The sections side by side, a rule between those shown.
  '.fs-time-picker:popover-open{display:flex;align-items:stretch}' +
  '.fs-time-section:not([hidden])~.fs-time-section:not([hidden]){border-inline-start:var(--fs-pop-border-width,1px) solid var(--fs-border)}' +
  '.fs-time-picker :is(ul.fs-timelist,ul.fs-menu){margin:0;list-style:none;outline:none}' +
  '.fs-time-picker ul.fs-timelist{width:112px;max-height:min(264px,calc(100vh - 16px));padding:4px}' +
  '.fs-time-picker ul.fs-menu{min-width:200px;padding:4px}' +
  '.fs-time-picker .fs-time[aria-selected=true]{background:var(--fs-primary);color:var(--fs-on-primary);font-weight:600}' +
  '.fs-time-picker .fs-item[aria-selected=false]>.fs-item-end{visibility:hidden}' +
  '.fs-time-picker .fs-item{cursor:default}' +
  // The option the keys move to, while the list has focus.
  '.fs-time-picker [role=listbox]:focus .fs-active{outline:2px solid var(--fs-ring);outline-offset:-2px}' +
  '.fs-time-picker [role=listbox]:focus .fs-active::before{opacity:var(--fs-hover-layer)}' +
  '.fs-time-clock{display:grid;justify-items:center;gap:12px;padding:16px}' +
  '.fs-time-clock>span{font-size:20px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}' +
  '.fs-time-clock-face{position:relative;width:192px;height:192px;border-radius:50%;background:var(--fs-muted);font-size:13px;font-variant-numeric:tabular-nums;cursor:pointer}' +
  '.fs-time-clock-face>span{position:absolute;transform:translate(-50%,-50%);pointer-events:none}' +
  // The hub the hands turn on.
  '.fs-time-clock-face::after{content:"";position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:var(--fs-primary);pointer-events:none}' +
  '.fs-time-clock-hand{position:absolute;left:50%;bottom:50%;width:24px;margin-left:-12px;transform-origin:50% 100%;outline:none}' +
  '.fs-time-clock-hand::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:2px;margin-left:-1px;border-radius:1px;background:var(--fs-primary)}' +
  '.fs-time-clock-hand::before{content:"";position:absolute;left:50%;top:-5px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:var(--fs-primary)}' +
  '.fs-time-clock-hand:focus-visible::before{box-shadow:var(--fs-focus-ring)}' +
  // The numerals' centers sit at 42% of the face and their inner edge near 36%: the minute hand ends short of it.
  '.fs-time-clock-hour{height:24%}.fs-time-clock-minute{height:33%}.fs-time-clock-minute::after{width:1px;margin-left:-.5px}.fs-time-clock-minute::before{width:6px;height:6px;top:-3px;margin-left:-3px}' +
  '.fs-time-clock-period{display:inline-flex;align-items:center;height:var(--fs-control-sm);padding:0 var(--fs-control-pad-sm);border:var(--fs-control-border-width) solid var(--fs-outline-border);border-radius:var(--fs-radius-control);background:var(--fs-outline-bg);box-shadow:var(--fs-outline-shadow);font-size:var(--fs-control-font-size);font-weight:var(--fs-control-weight);cursor:pointer;outline:none}' +
  '.fs-time-clock-period:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  '.fs-time-clock>.fs-btn{justify-self:stretch}' +
  '@media (forced-colors:active){.fs-time-picker [role=listbox]:focus .fs-active{forced-color-adjust:none;background:Highlight;color:HighlightText;outline-color:Highlight}.fs-time-clock-hand:focus-visible{outline:2px solid Highlight}}';

const mod = (n: number, by: number) => ((n % by) + by) % by;
/** The next multiple of `by` past `value` in direction `dir`, so an off-step value moves onto the step first. */
const snap = (value: number, by: number, dir: 1 | -1) => (dir > 0 ? Math.floor(value / by) + 1 : Math.ceil(value / by) - 1) * by;

interface PickerEnv {
  readonly doc: Document;
  readonly msgs: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;
  readonly zone: string;
  readonly step: number | undefined;
  readonly locale: string | undefined;
  readonly hourCycle: DateTextOptions['hourCycle'];
  readonly icons: IconMap | undefined;
}

/**
 * Times of day (ms after 00:00) as `Intl` writes them in `locale` and `hourCycle`: `text` with two-digit hours and
 * minutes, and seconds when the time has them; `digits`, the same text in Latin digits with the rest left out, for
 * type-ahead; `period`, the AM or PM of a 12-hour cycle. `twelve` is whether the cycle is 12-hour.
 */
function timeText({ locale, hourCycle }: PickerEnv) {
  const o: DateTextOptions = { ...(locale !== undefined && { locale }), ...(hourCycle !== undefined && { hourCycle }) };
  const fields = (time: number): DateFields => ({ hour: '2-digit', minute: '2-digit', ...(time % MINUTE ? { second: '2-digit' } : {}) });
  const minutes = dateText(o, fields(0));
  const cycle = minutes.resolvedOptions().hourCycle;
  return {
    twelve: cycle === 'h11' || cycle === 'h12',
    text: (time: number) => dateText(o, fields(time)).format(time),
    digits: (time: number) => dateText(o, { ...fields(time), numberingSystem: 'latn' }).format(time).replace(/\D/g, ''),
    period: (time: number) => minutes.formatToParts(time).find((p) => p.type === 'dayPeriod')?.value ?? '',
  };
}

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
 * A button that opens `kind` in a popover, and the popover, to put after a time or date-and-time `input` named
 * `label`. A pick focuses the input and writes the picked time of day into it, on the date it shows (today in the
 * display zone when it shows none), then fires `input` and `change` as typing does. The input's `step` is not
 * touched: focusing it sets the step, and a write to it drops the digits typed so far.
 */
export function timePicker(env: PickerEnv, input: HTMLInputElement, label: string, kind: TimePicker, id: string): readonly HTMLElement[] {
  const shown = () => (input.value ? input.valueAsNumber : toWall(Date.now() as Instant, env.zone));
  const { button, popup, body } = popover(env.doc, input, () => icon(input, 'chevron-down', env.icons), 'time', env.msgs.pickTime(label), kind === 'list' ? 'listbox' : 'dialog', id, () =>
    view.open(input.value ? mod(input.valueAsNumber, DAY) : undefined, mod(shown(), DAY)),
  );
  const pick = (time: number) => {
    const day = input.type === 'time' ? 0 : shown() - mod(shown(), DAY);
    popup.hidePopover();
    input.focus();
    input.valueAsNumber = day + time;
    fire(input);
  };
  const view = (kind === 'list' ? timeList : timeClock)(env, label, pick);
  view.element.id = id;
  body.append(view.element);
  return [button, popup];
}

/**
 * A button that opens a list of `labels` in a popover below `anchor`, for the input or range named `label`. It opens on
 * the label at the index `current` gives, marked selected, else on the first. A pick closes the list and calls `choose`
 * with the label's index.
 */
export function shortcutPicker(env: Pick<PickerEnv, 'doc' | 'msgs' | 'icons'>, anchor: HTMLElement, label: string, labels: readonly string[], current: () => number, choose: (i: number) => void, id: string): readonly HTMLElement[] {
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

interface View {
  readonly element: HTMLElement;
  /** Shows `value`, the input's time of day or undefined when empty, starting near `near`. */
  open(value: number | undefined, near: number): void;
}

/**
 * The WAI-ARIA listbox pattern over `texts`: focus on the list, the active option by `aria-activedescendant`. The arrow
 * keys move by one, PageUp and PageDown by `page`, Home and End to the ends, a printable key to the option `find` gives
 * for the keys typed within a second, and Enter or a click picks.
 */
function listbox(doc: Document, name: string, texts: readonly string[], pick: (i: number) => void, find: (typed: string) => number, page: number, dress: (item: HTMLLIElement) => void) {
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

/** A listbox of the times at the step from 00:00, in the locale's text and hour cycle. */
function timeList(env: PickerEnv, label: string, pick: (time: number) => void): View {
  const { doc, msgs, step } = env;
  const { text, digits: digitsOf, period } = timeText(env);
  const interval = step ? step * 1000 : LIST_INTERVAL;
  const times = Array.from({ length: Math.ceil(DAY / interval) }, (_, i) => i * interval);
  const digits = times.map(digitsOf);
  /** Letters alone, lower case: `p.m.` and `PM` both `pm`. */
  const letters = (s: string) => s.toLowerCase().replace(/[\d\p{P}\p{Z}]/gu, '');
  const periods = times.map((t) => letters(period(t)));
  /**
   * The first time whose text's digits start with the typed digits, else whose digits without the hour's leading zero
   * do, and whose AM or PM starts with the typed letters. A time the host hides, past its limits, is not one.
   */
  const find = (typed: string) => {
    const want = typed.replace(/\D/g, '');
    const half = letters(typed);
    const match = (unpad: boolean) => digits.findIndex((d, i) => !list.items[i]!.hidden && (unpad ? d.replace(/^0/, '') : d).startsWith(want) && periods[i]!.startsWith(half));
    const i = match(false);
    return i < 0 ? match(true) : i;
  };
  const list = listbox(doc, msgs.pickTime(label), times.map(text), (i) => pick(times[i]!), find, Math.max(1, Math.round(HOUR / interval)), (item) => (item.className = 'fs-time'));
  list.element.className = 'fs-timelist';
  return {
    element: list.element,
    open(value, near) {
      for (const [i, item] of list.items.entries()) item.setAttribute('aria-selected', String(times[i] === value));
      const at = times.findIndex((t) => t >= near);
      list.activate(at < 0 ? times.length - 1 : at);
    },
  };
}

/**
 * A clock face whose hour and minute hands are WAI-ARIA sliders: the arrow keys move a hand, Enter or the set button
 * picks the time, and a click on the face moves the focused hand there. The hour hand moves by an hour within the day,
 * or on a 12-hour cycle within the morning or the afternoon, which an AM/PM spinbutton after the face switches; when
 * the step is whole hours, it moves over the times at the step from 00:00 in that span instead, and the minute hand is
 * left out. The minute hand moves by the step when it divides an hour, else by a minute, within the hour, as the native
 * input's sections do.
 */
function timeClock(env: PickerEnv, label: string, pick: (time: number) => void): View {
  const { doc, msgs, step } = env;
  const { text, twelve, period: periodOf } = timeText(env);
  /** The part of the day the hour hand turns in. */
  const span = twelve ? HALF_DAY : DAY;
  const stepMs = (step || 60) * 1000;
  /** With a whole-hour step, the hour hand's stops: the times at the step from 00:00, as the list has them. */
  const stops = stepMs % HOUR ? undefined : Array.from({ length: Math.ceil(DAY / stepMs) }, (_, i) => i * stepMs);
  const minuteStep = stepMs < HOUR && HOUR % stepMs === 0 ? Math.max(stepMs, MINUTE) : MINUTE;
  const element = doc.createElement('div');
  element.className = 'fs-time-clock';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', msgs.pickTime(label));
  const face = doc.createElement('div');
  face.className = 'fs-time-clock-face';
  for (let n = 1; n <= 12; n++) {
    const number = doc.createElement('span');
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(n);
    number.style.left = `${50 + 42 * Math.sin((n * Math.PI) / 6)}%`;
    number.style.top = `${50 - 42 * Math.cos((n * Math.PI) / 6)}%`;
    face.append(number);
  }
  const readout = doc.createElement('span');
  readout.setAttribute('aria-hidden', 'true');
  const hand = (part: string, name: string, max: number) => {
    const el = doc.createElement('div');
    el.className = `fs-time-clock-hand fs-time-clock-${part}`;
    el.tabIndex = 0;
    el.setAttribute('role', 'slider');
    el.setAttribute('aria-label', name);
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', String(max));
    return el;
  };
  const hour = hand('hour', msgs.hours, span / HOUR - 1);
  const minute = stepMs % HOUR ? hand('minute', msgs.minutes, 59) : undefined;
  hour.autofocus = true;
  face.append(hour, ...(minute ? [minute] : []));
  const period = twelve ? doc.createElement('div') : undefined;
  if (period) {
    period.className = 'fs-time-clock-period';
    period.tabIndex = 0;
    period.setAttribute('role', 'spinbutton');
    period.setAttribute('aria-label', msgs.dayPeriod);
    period.setAttribute('aria-valuemin', '0');
    period.setAttribute('aria-valuemax', '1');
  }
  const set = doc.createElement('button');
  set.type = 'button';
  set.className = 'fs-btn';
  set.dataset.size = 'sm';
  set.textContent = msgs.setTime;
  element.append(face, readout, ...(period ? [period] : []), set);

  let time = 0;
  const show = (t: number) => {
    time = t;
    const h = Math.floor(t / HOUR);
    const m = (t % HOUR) / MINUTE;
    readout.textContent = text(t);
    hour.style.transform = `rotate(${(h % 12) * 30 + m / 2}deg)`;
    hour.setAttribute('aria-valuenow', String(Math.floor(mod(t, span) / HOUR)));
    hour.setAttribute('aria-valuetext', text(t));
    if (period) {
      period.textContent = periodOf(t);
      period.setAttribute('aria-valuenow', t < HALF_DAY ? '0' : '1');
      period.setAttribute('aria-valuetext', periodOf(t));
    }
    if (!minute) return;
    minute.style.transform = `rotate(${m * 6}deg)`;
    minute.setAttribute('aria-valuenow', String(Math.floor(m)));
    minute.setAttribute('aria-valuetext', text(t));
  };
  const inHour = (m: number) => time - mod(time, HOUR) + mod(m, HOUR);
  const inSpan = (t: number) => time - mod(time, span) + mod(t, span);
  /** The stops in the span that starts at `start`; the hour stays put in a span without one (a step of a day or more, PM). */
  const stopsFrom = (start: number) => stops!.filter((t) => t >= start && t < start + span);
  const own = () => stopsFrom(time - mod(time, span));
  /** The next stop past the time in direction `dir`, wrapping in the span, so an off-step time moves onto a stop first. */
  const moveHour = (dir: 1 | -1) => {
    if (!stops) return inSpan(time + dir * HOUR);
    const at = own();
    return (dir > 0 ? (at.find((t) => t > time) ?? at[0]) : (at.findLast((t) => t < time) ?? at.at(-1))) ?? time;
  };
  /** The same time in the other half, or with a whole-hour step its first stop from there, else its last. */
  const toHalf = (afternoon: boolean) => {
    const t = mod(time, HALF_DAY) + (afternoon ? HALF_DAY : 0);
    if (!stops) return t;
    const at = stopsFrom(afternoon ? HALF_DAY : 0);
    return at.find((s) => s >= t) ?? at.at(-1) ?? time;
  };
  const pm = () => time >= HALF_DAY;
  const keys: Record<string, (el: HTMLElement) => number> = {
    ArrowUp: (el) => (el === hour ? moveHour(1) : el === period ? toHalf(!pm()) : inHour(snap(mod(time, HOUR), minuteStep, 1))),
    ArrowRight: (el) => keys.ArrowUp!(el),
    ArrowDown: (el) => (el === hour ? moveHour(-1) : el === period ? toHalf(!pm()) : inHour(snap(mod(time, HOUR), minuteStep, -1))),
    ArrowLeft: (el) => keys.ArrowDown!(el),
    Home: (el) => (el === hour ? (stops ? (own()[0] ?? time) : inSpan(mod(time, HOUR))) : el === period ? toHalf(false) : inHour(0)),
    End: (el) => (el === hour ? (stops ? (own().at(-1) ?? time) : inSpan(span - HOUR + mod(time, HOUR))) : el === period ? toHalf(true) : inHour(HOUR - minuteStep)),
  };
  /** The half a key typed on the AM/PM control names: the one whose text starts with it, as the native AM/PM section takes A and P. */
  const typedHalf = (key: string) => [false, true].find((half) => periodOf(toHalf(half)).toLowerCase().startsWith(key.toLowerCase()));
  for (const el of [hour, ...(minute ? [minute] : []), ...(period ? [period] : [])]) {
    el.addEventListener('keydown', (e) => {
      const key = keys[e.key];
      const half = el === period && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey ? typedHalf(e.key) : undefined;
      if (key) show(key(el));
      else if (half !== undefined) show(toHalf(half));
      else if (e.key === 'Enter') pick(time);
      else return;
      e.preventDefault();
    });
  }
  period?.addEventListener('click', () => show(toHalf(!pm())));
  set.addEventListener('click', () => pick(time));
  // On mousedown, so that focus does not leave the popover for the face, which takes none.
  face.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const r = face.getBoundingClientRect();
    const turn = mod(Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) / (2 * Math.PI), 1);
    const target = minute && activeIn(face) === minute ? minute : hour;
    if (target === hour) show(mod(Math.round(turn * 12), 12) * HOUR + (time >= DAY / 2 ? DAY / 2 : 0) + mod(time, HOUR));
    else show(inHour(Math.round((turn * HOUR) / minuteStep) * minuteStep));
    target.focus();
  });
  return {
    element,
    open(value, near) {
      show(value ?? near - mod(near, minuteStep));
    },
  };
}
