// MonthPicker: a month of a year behind a button. The calendar of @flowact/time-editor picks days and has no month
// value, so the twelve months are drawn here. The value, the form and the reset are the date picker's.
import { activeIn } from '@flowact/dom/internal';
import { nameOf, store, type DateHandle, type DateState } from './date.ts';
import { icon } from './icons.ts';
import { INNER_BUTTON, INPUT_CSS } from './input.ts';
import { focusInside } from './page.ts';
import { adoptWith } from './style.ts';

/** Every word a MonthPicker puts on screen or in the accessibility tree by itself. Month names follow `locale`. */
export interface MonthMessages {
  /** Names a picker nothing else names. */
  month: string;
  placeholder: string;
  /** The names of the button that empties it, of the list of months, of the two arrows and of the list of years. */
  clear: (label: string) => string;
  pickMonth: (label: string) => string;
  previousYear: string;
  nextYear: string;
  year: string;
  /** The name of a quarter in a picker of quarters. The year is written as the locale counts it. */
  quarter: (quarter: number, year: string) => string;
  /** Shown, and keeps the form from being sent, while the value is a month that cannot be picked. */
  unavailable: string;
}
export const MONTH_MESSAGES: MonthMessages = {
  month: 'Month',
  placeholder: 'Choose a month',
  clear: (label) => `Clear ${label}`,
  pickMonth: (label) => `Choose ${label}`,
  previousYear: 'Previous year',
  nextYear: 'Next year',
  year: 'Year',
  quarter: (quarter, year) => `Q${quarter} ${year}`,
  unavailable: 'This month is not available',
};
/** What a picker of quarters says in other words. */
export const QUARTER_MESSAGES: Pick<MonthMessages, 'month' | 'placeholder' | 'unavailable'> = { month: 'Quarter', placeholder: 'Choose a quarter', unavailable: 'This quarter is not available' };

/**
 * Values are `YYYY-MM`, null for none: a month of the Gregorian calendar, which is the one shown. The years are counted
 * as `locale` counts them, so `th-TH` shows 2569 for 2026.
 */
export interface MonthPickerProps {
  /**
   * With `'quarter'` it picks a quarter of the calendar year. The value is the first month of the quarter, and any other
   * month of it is read as that one. `min` and `max` let in the quarters that hold them, and `isMonthDisabled` is asked
   * about the first month. Default: `'month'`.
   */
  unit?: 'month' | 'quarter';
  /** Leave it out to let the component keep the value. */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  /** The first and the last month that can be picked. */
  min?: string;
  max?: string;
  /** Says for a `YYYY-MM` month whether it cannot be picked. */
  isMonthDisabled?: (month: string) => boolean;
  /** Shown while it is empty. */
  placeholder?: string;
  size?: 'sm' | 'md' | 'lg';
  /** The button that empties it. Default: shown while there is a value. */
  clearable?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Name in a form. An empty value sends nothing. */
  name?: string;
  /** BCP 47 locale of the text and of the count of years. A calendar with other months, as `fa-IR` has in a DatePicker, is not shown here: `YYYY-MM` could not name them. Default: the browser's. */
  locale?: string;
  messages?: Partial<MonthMessages>;
}

type MonthState = Omit<DateState, 'messages'> & Pick<MonthPickerProps, 'isMonthDisabled' | 'placeholder' | 'messages'>;

const CSS =
  '.fs-month-picker{position:relative;display:inline-block;box-sizing:border-box;width:max-content;min-width:min(220px,100%);max-width:100%}.fs-month-field{position:relative;padding-inline-end:4px}.fs-month-field.is-disabled{opacity:.5}.fs-month-field.is-readonly{background:var(--fs-muted);--_shadow:0 0 #0000}' +
  // The press area covers the box, under the clear button.
  '.fs-month-value{flex:1;min-width:0;height:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;outline:none;cursor:pointer}.fs-month-value.is-placeholder{color:var(--fs-muted-fg)}.fs-month-value:is(:disabled,[aria-readonly="true"]){cursor:default}' +
  '.fs-month-value::after{content:"";position:absolute;inset:0}.fs-month-field > .fs-btn{z-index:1;--_fg:var(--fs-muted-fg)}.fs-month-field > .fs-btn:hover{--_fg:var(--fs-fg)}.fs-month-field > .fs-icon:last-child{margin-inline:4px}.fs-month-field > .fs-btn[hidden]{display:none}' +
  '.fs-month-picker > .fs-date-store{position:absolute;inset-block-end:0;inset-inline-start:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none}.fs-month-picker > .fs-help{margin-block:4px 0}.fs-month-picker > .fs-help:empty{display:none}' +
  '.fs-month-pop{inset:auto;box-sizing:border-box;width:264px;max-width:100vw;margin:0;padding:12px;font-family:var(--fs-font)}.fs-month-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-block-end:8px}' +
  '.fs-month-head > .fs-field{width:auto;padding-inline:var(--fs-field-pad);font-weight:600}' +
  '.fs-month-head > .fs-btn[aria-disabled="true"]{opacity:.5;cursor:not-allowed}' +
  '.fs-month-grid{display:grid;gap:4px}.fs-month-grid > div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.fs-month{padding:0 4px;cursor:pointer}' +
  '.fs-month-grid.is-quarters > div{grid-template-columns:repeat(2,minmax(0,1fr))}.is-quarters .fs-month{flex-direction:column;gap:0;height:auto;padding-block:8px}.fs-quarter-months{font-size:12px;font-weight:400;opacity:.8}' +
  '.fs-month[aria-current="date"]{box-shadow:inset 0 0 0 1px var(--fs-border-strong)}.fs-month[aria-selected="true"]{--_bg:var(--fs-primary);--_fg:var(--fs-on-primary)}.fs-month[aria-disabled="true"]{opacity:.4;cursor:not-allowed}.fs-month:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  '@media (forced-colors:active){.fs-month[aria-selected="true"]{forced-color-adjust:none;background:Highlight;color:HighlightText}}';
const adopt = /* @__PURE__ */ adoptWith(INPUT_CSS, CSS);

const checked = (text: string | null | undefined): string | null => (text && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(text) ? text : null);
/** Months since the year 0. */
const indexOf = (iso: string): number => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5)) - 1;
const isoOf = (month: number): string => `${String(Math.floor(month / 12)).padStart(4, '0')}-${String((month % 12) + 1).padStart(2, '0')}`;
/** A month, and in a picker of quarters the first one of its quarter. */
const monthText = (text: string | null | undefined, { unit }: { unit?: DateState['unit'] }): string | null => {
  const iso = checked(text);
  return iso !== null && unit === 'quarter' ? isoOf(Math.floor(indexOf(iso) / 3) * 3) : iso;
};
/** The calendars that count years their own way over the same twelve months. */
const SAME_MONTHS = ['buddhist', 'japanese', 'roc'];
const FIRST = 12;
const LAST = 9999 * 12 + 11;
/** Space between the box and the months, in px. */
const GAP = 4;

let serial = 0;

/** Client only, as `mountDatePicker`. */
export function mountMonthPicker(root: HTMLElement, given: DateState): DateHandle {
  adopt(root);
  const doc = root.ownerDocument;
  const view = doc.defaultView!;
  const id = `fs-month${++serial}`;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] => {
    const made = doc.createElement(tag);
    made.className = cls;
    for (const [name, value] of Object.entries(attrs)) made.setAttribute(name, value);
    return made;
  };
  const state = () => kept.state as MonthState;
  const byQuarter = () => state().unit === 'quarter';
  const words = () => ({ ...MONTH_MESSAGES, ...(byQuarter() && QUARTER_MESSAGES), ...Object.fromEntries(Object.entries(state().messages ?? {}).filter(([, text]) => text !== undefined)) }) as MonthMessages;
  const format = (fields: Intl.DateTimeFormatOptions) => {
    const own = new Intl.DateTimeFormat(state().locale).resolvedOptions().calendar;
    const text = new Intl.DateTimeFormat(state().locale, { calendar: SAME_MONTHS.includes(own) ? own : 'gregory', timeZone: 'UTC', ...fields });
    return (month: number) => text.format(new Date(0).setUTCFullYear(Math.floor(month / 12), month % 12, 1));
  };
  /** The month or the quarter with its year. */
  const named = () => {
    const [full, year] = [format({ month: 'long', year: 'numeric' }), format({ year: 'numeric' })];
    return byQuarter() ? (month: number) => words().quarter(Math.floor((month % 12) / 3) + 1, year(month)) : full;
  };
  const blocked = (iso: string) => {
    const [min, max] = [monthText(state().min, state()), monthText(state().max, state())];
    return (min !== null && iso < min) || (max !== null && iso > max) || state().isMonthDisabled?.(iso) === true;
  };
  const today = () => new Date().getFullYear() * 12 + new Date().getMonth();

  const field = el('div', 'fs-field fs-month-field');
  // A combobox reads its text as its value, which a button with a name of its own does not.
  const trigger = el('button', 'fs-month-value', { type: 'button', role: 'combobox', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': id });
  const clear = el('button', 'fs-btn', { type: 'button', tabindex: '-1' });
  for (const [name, value] of Object.entries(INNER_BUTTON)) clear.setAttribute(name, value === true ? '' : value!);
  const input = el('input', 'fs-date-store', { type: 'text', tabindex: '-1', 'aria-hidden': 'true', autocomplete: 'off' });
  const note = el('p', 'fs-help is-error', { id: `${id}-note` });
  const popup = el('div', 'fs-pop fs-month-pop', { id, role: 'dialog' });
  popup.popover = 'auto';
  const head = el('div', 'fs-month-head');
  const arrow = () => el('button', 'fs-btn', { type: 'button', 'data-variant': 'ghost', 'data-size': 'sm', 'data-icon': '' });
  const [previous, next] = [arrow(), arrow()];
  const year = el('select', 'fs-field', { 'data-size': 'sm' });
  const grid = el('div', 'fs-month-grid', { role: 'grid' });
  head.append(previous, year, next);
  popup.append(head, grid);
  field.append(trigger, clear);
  root.append(field, input, note, popup);
  field.prepend(icon(field, 'calendar'));
  field.append(icon(field, 'chevron-down'));
  clear.append(icon(clear, 'x'));
  previous.append(icon(previous, 'chevron-left'));
  next.append(icon(next, 'chevron-right'));
  // The browser takes focus to the store for a value that is missing or wrong.
  input.focus = () => trigger.focus();
  input.addEventListener('focus', () => trigger.focus());

  const kept = store(root, given, () => dress(), () => ({ start: monthText(input.value, kept.state), end: null }), undefined, monthText, 'YYYY-MM');
  input.value = kept.current.start ?? '';
  kept.adopt([input]);

  /** The month the keys are on. */
  let at = 0;
  const close = () => {
    popup.hidePopover();
    trigger.focus();
  };
  const pick = (iso: string | null) => {
    input.value = iso ?? '';
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
    dress();
  };

  /** Cells in a row. */
  const across = () => (byQuarter() ? 2 : 3);
  /** Draws the year of `month`, the one Tab stop on it, and takes focus there when `move`. */
  function draw(month: number, move: boolean) {
    at = Math.max(FIRST, Math.min(LAST, month));
    const step = byQuarter() ? 3 : 1;
    at -= at % step;
    const shown = Math.floor(at / 12);
    const text = words();
    const short = format({ month: 'short' });
    const full = named();
    const number = format({ year: 'numeric' });
    const [min, max] = [monthText(state().min, state()), monthText(state().max, state())];
    const first = Math.min(shown, min === null ? shown - 50 : Number(min.slice(0, 4)));
    const last = Math.max(shown, max === null ? shown + 50 : Number(max.slice(0, 4)));
    year.replaceChildren(
      ...Array.from({ length: last - first + 1 }, (_, n) => first + n)
        .filter((y) => y >= 1 && y <= 9999)
        .map((y) => Object.assign(el('option', '', { value: String(y) }), { textContent: number(y * 12), selected: y === shown })),
    );
    // Not `disabled`: at the last year that would drop the focus of the reader who pressed it.
    const ends = (arrow: HTMLElement, at: boolean) => (at ? arrow.setAttribute('aria-disabled', 'true') : arrow.removeAttribute('aria-disabled'));
    ends(previous, shown <= 1 || (min !== null && isoOf((shown - 1) * 12 + 11) < min));
    ends(next, shown >= 9999 || (max !== null && isoOf((shown + 1) * 12) > max));
    const cells = Array.from({ length: 12 / step }, (_, n) => {
      const one = shown * 12 + n * step;
      const iso = isoOf(one);
      const cell = el('div', 'fs-btn fs-month', { role: 'gridcell', 'data-variant': 'ghost', 'data-month': iso, 'aria-label': full(one), 'aria-selected': String(iso === kept.current.start) });
      cell.textContent = step > 1 ? full(one) : short(one);
      if (step > 1) {
        // The months are a help for the eye and for the ear, not part of the name.
        const months = `${short(one)} - ${short(one + 2)}`;
        cell.append(Object.assign(el('span', 'fs-quarter-months'), { textContent: months }));
        cell.setAttribute('aria-description', months);
      }
      cell.tabIndex = one === at ? 0 : -1;
      // The popover takes focus to it as it opens.
      cell.autofocus = one === at;
      if (one === today() - (today() % step)) cell.setAttribute('aria-current', 'date');
      if (blocked(iso)) cell.setAttribute('aria-disabled', 'true');
      return cell;
    });
    grid.replaceChildren(
      ...[0, 1, 2, 3].slice(0, cells.length / across()).map((n) => {
        const row = el('div', '', { role: 'row' });
        row.append(...cells.slice(n * across(), (n + 1) * across()));
        return row;
      }),
    );
    if (move) cells[(at % 12) / step]!.focus();
  }

  let required = false;
  function dress() {
    const now = state();
    const aria = now.aria ?? {};
    const text = words();
    const value = kept.current.start;
    const [off, fixed] = [now.disabled === true, now.readOnly === true];
    const label = nameOf(root, kept.state, text.month);
    trigger.textContent = value === null ? (now.placeholder ?? text.placeholder) : named()(indexOf(value));
    trigger.classList.toggle('is-placeholder', value === null);
    trigger.disabled = off;
    // The one button light dismiss leaves alone, so a press on it closes what it opened.
    trigger.popoverTargetElement = off || fixed ? null : popup;
    if (fixed) trigger.setAttribute('aria-readonly', 'true');
    else trigger.removeAttribute('aria-readonly');
    if (now.required === true || required) {
      input.required = now.required === true;
      if (input.required) trigger.setAttribute('aria-required', 'true');
      else trigger.removeAttribute('aria-required');
    }
    required = now.required === true;
    input.disabled = off;
    field.classList.toggle('is-disabled', off);
    field.classList.toggle('is-readonly', fixed);
    if (now.size === 'sm' || now.size === 'lg') field.dataset['size'] = now.size;
    else delete field.dataset['size'];
    clear.hidden = value === null || off || fixed || now.clearable === false;
    grid.classList.toggle('is-quarters', byQuarter());
    clear.setAttribute('aria-label', text.clear(label));
    popup.setAttribute('aria-label', text.pickMonth(label));
    grid.setAttribute('aria-label', text.pickMonth(label));
    previous.setAttribute('aria-label', text.previousYear);
    next.setAttribute('aria-label', text.nextYear);
    year.setAttribute('aria-label', text.year);
    const bad = value !== null && blocked(value);
    input.setCustomValidity(bad ? text.unavailable : '');
    note.textContent = bad ? text.unavailable : '';
    const attrs: Record<string, unknown> = {
      ...aria,
      'aria-label': label,
      // The name above already took in the elements this points at.
      'aria-labelledby': undefined,
      'aria-describedby': [aria['aria-describedby'], bad && note.id].filter(Boolean).join(' ') || undefined,
      'aria-invalid': bad ? 'true' : aria['aria-invalid'],
    };
    for (const [name, one] of Object.entries(attrs)) {
      if (one === undefined) trigger.removeAttribute(name);
      else trigger.setAttribute(name, one === true ? 'true' : String(one));
    }
  }

  /** Under the box, over it without room there, and inside the window. */
  const place = () => {
    const box = field.getBoundingClientRect();
    const { width, height } = popup.getBoundingClientRect();
    const { clientWidth, clientHeight } = doc.documentElement;
    const zoom = popup.currentCSSZoom ?? 1;
    const rtl = view.getComputedStyle(root).direction === 'rtl';
    const below = box.bottom + GAP;
    popup.style.left = `${Math.max(0, Math.min(rtl ? box.right - width : box.left, clientWidth - width)) / zoom}px`;
    popup.style.top = `${(below + height > clientHeight ? Math.max(0, box.top - GAP - height) : below) / zoom}px`;
  };
  const follow = () => popup.matches(':popover-open') && place();
  const size = new ResizeObserver(follow);
  size.observe(popup);
  doc.addEventListener('scroll', follow, { capture: true, passive: true });
  view.addEventListener('resize', follow);

  popup.addEventListener('beforetoggle', (e) => {
    const opening = (e as ToggleEvent).newState === 'open';
    trigger.setAttribute('aria-expanded', String(opening));
    if (!opening) return;
    const [min, max] = [monthText(state().min, state()), monthText(state().max, state())];
    const near = kept.current.start === null ? today() : indexOf(kept.current.start);
    draw(Math.min(Math.max(near, min === null ? FIRST : indexOf(min)), max === null ? LAST : indexOf(max)), false);
    place();
  });
  popup.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !popup.contains(e.relatedTarget as Node) && popup.matches(':popover-open')) popup.hidePopover();
  });
  popup.addEventListener('keydown', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-month]');
    const ahead = view.getComputedStyle(root).direction === 'rtl' ? -1 : 1;
    const step = byQuarter() ? 3 : 1;
    const row = step * across();
    const moves: Record<string, number> = { ArrowLeft: -ahead * step, ArrowRight: ahead * step, ArrowUp: -row, ArrowDown: row, PageUp: -12, PageDown: 12, Home: -(at % 12), End: 11 - (at % 12) };
    if (e.key === 'Escape') close();
    else if (cell && moves[e.key] !== undefined) draw(at + moves[e.key]!, true);
    else if (cell && (e.key === 'Enter' || e.key === ' ')) cell.click();
    else return;
    // Handled here, so a dialog or a cell editor around it does not take the key as its own.
    e.preventDefault();
    e.stopPropagation();
  });
  grid.addEventListener('click', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-month]');
    if (!cell || cell.getAttribute('aria-disabled') === 'true') return;
    close();
    pick(cell.dataset['month']!);
  });
  previous.addEventListener('click', () => previous.ariaDisabled !== 'true' && draw(at - 12, false));
  next.addEventListener('click', () => next.ariaDisabled !== 'true' && draw(at + 12, false));
  year.addEventListener('change', (e) => {
    // The year is the popover's own, not a value of the form around.
    e.stopPropagation();
    draw(Number(year.value) * 12 + (at % 12), false);
  });
  year.addEventListener('input', (e) => e.stopPropagation());
  trigger.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || state().readOnly === true || popup.matches(':popover-open')) return;
    e.preventDefault();
    popup.showPopover();
  });
  clear.addEventListener('mousedown', (e) => e.preventDefault());
  clear.addEventListener('click', () => {
    trigger.focus();
    pick(null);
  });
  dress();
  const free = focusInside(root, () => trigger.focus());
  return {
    update(to) {
      kept.update(to);
      dress();
      if (popup.matches(':popover-open')) draw(at, grid.contains(activeIn(root)));
    },
    focus: () => trigger.focus(),
    destroy() {
      free();
      size.disconnect();
      doc.removeEventListener('scroll', follow, true);
      view.removeEventListener('resize', follow);
      kept.destroy();
      root.replaceChildren();
    },
  };
}
