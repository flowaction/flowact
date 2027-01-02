import { activeIn } from '@flowact/dom/internal';
import { toWall, type Instant } from '@flowact/recurrence';
import { dateText, type DateTextOptions } from '@flowact/time';
import { adoptStyle } from '@flowact/ui-css';
import { calendarCells, type DateGridContext } from './date-grid.ts';
import { fire } from './picker.ts';

/** What the editor hands a segment group for one date, date-and-time or time input. */
export interface SegmentedInputContext extends Pick<DateGridContext, 'input' | 'label' | 'locale' | 'calendarSystem' | 'zone'> {
  /** 12- or 24-hour times, the editor's `hourCycle`. Undefined is the cycle of `locale`. */
  readonly hourCycle: NonNullable<DateTextOptions['hourCycle']> | undefined;
  readonly messages: DateGridContext['messages'];
  /** Days the up and down arrows move a whole date by on its day section, over the end of a month. Default: that section alone goes round by one. */
  readonly dayStep?: number | undefined;
}

/**
 * Makes the group of sections to put right after the input, which stays the value store; undefined leaves the
 * browser's own input showing, for a calendar whose parts cannot be typed as numbers.
 */
export type SegmentedInput = (context: SegmentedInputContext) => HTMLElement | undefined;

/**
 * The group of sections and the value store it hides. A section is as wide as its digits and highlights while it has
 * focus, in place of the text selection, which is what the browser's own sections look like.
 */
const STYLE =
  '.fs-segments{display:inline-flex;align-items:center;min-width:0;white-space:pre;font-weight:500}' +
  '.fs-segments>input{flex:none;min-width:0;height:auto;padding:0;border:0;border-radius:3px;background:none;color:inherit;font:inherit;text-align:center;outline:none}' +
  '.fs-segments>input::selection{background:none}' +
  '.fs-segments>input::placeholder{color:var(--fs-muted-fg);opacity:1}' +
  '.fs-segments>input:focus{background:var(--fs-primary-subtle,color-mix(in oklab,var(--fs-primary) 14%,var(--fs-bg)));color:var(--fs-on-primary-subtle,var(--fs-accent))}' +
  // Transparent, not `display:none`: a submit the value store blocks has to be able to focus it, which sends focus on
  // to the first section.
  '.fs-segments-value{position:absolute;flex:none;width:1px;min-width:0;height:1px;padding:0;border:0;opacity:0;pointer-events:none}' +
  '@media (forced-colors:active){.fs-segments>input:focus{forced-color-adjust:none;background:Highlight;color:HighlightText}}';

const DAY = 86_400_000;
type Unit = 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second' | 'fractionalSecond' | 'dayPeriod';
interface Segment {
  readonly unit: Unit;
  readonly el: HTMLInputElement;
  /** Digits that fill the section and move to the next. */
  readonly size: number;
  /** Digits a value shows in, as Intl writes this calendar's part: four for a Gregorian year, three for a roc one. */
  readonly pad: number;
  readonly min: number;
  readonly max: number;
  value: number | undefined;
  typed: string;
}

/** Calendars whose year digits name no one year: japanese restarts them in each era, which the sections do not take. */
const WORDED = new Set(['japanese']);

/**
 * The editor's own date and time sections, one `spinbutton` for each part of the value, in place of the browser's.
 * Their order, separators, digits and 12- or 24-hour clock are `locale`, `calendarSystem` and `hourCycle`'s, as
 * `Intl` writes them, so the three browsers show the same text and take the same keys. The input keeps the value, its
 * validity, the form and the browser's own picker, hidden and out of the Tab order; the sections write it and read it
 * back on every change made elsewhere. Digits move on to the next section when the one being typed is full, the
 * separator keys and the left and right arrows move between them, the up and down arrows step one (the minute by the
 * input's `step`), Home and End take the smallest and largest, Backspace and Delete empty one, and copy and paste
 * take the whole value. A partly entered value writes no value and blocks a submit, as the browser's own `badInput`
 * does. Undefined for a calendar Intl does not write as numbers (chinese, dangi, hebrew) or whose years restart
 * (japanese), which keep the browser's own input.
 */
export const segmentedInput: SegmentedInput = ({ input, label, locale, hourCycle, calendarSystem, zone, messages, dayStep }) => {
  const doc = input.ownerDocument;
  const options: DateTextOptions = { ...(locale !== undefined && { locale }), ...(hourCycle && { hourCycle }), ...(calendarSystem !== undefined && { calendarSystem }) };
  // Firefox gives a read-only native input no focus to hand on; the sections are what is read-only.
  const readOnly = input.readOnly;
  input.readOnly = false;
  const dated = input.type !== 'time';
  const timed = input.type !== 'date';
  const format = dateText(options, {
    ...(dated && { year: 'numeric', month: '2-digit', day: '2-digit' }),
    ...(timed && { hour: '2-digit', minute: '2-digit' }),
    ...(timed && input.step && { second: '2-digit' }),
    ...(timed && input.step === '0.001' && { fractionalSecondDigits: 3 }),
  });
  const { calendar, numberingSystem, hourCycle: cycle } = format.resolvedOptions();
  const sample = format.formatToParts(Date.UTC(2026, 10, 25, 13, 45));
  if (dated && (WORDED.has(calendar) || sample.filter((p) => /^(year|month|day)$/.test(p.type) && /^\p{Nd}+$/u.test(p.value)).length < 3)) return undefined;
  adoptStyle(input, STYLE);
  const cells = dated && calendar !== 'gregory' && calendar !== 'iso8601' ? calendarCells(calendar) : undefined;
  const numbers = (size: number) => new Intl.NumberFormat(locale, { numberingSystem, useGrouping: false, minimumIntegerDigits: size });
  const local = Array.from({ length: 10 }, (_, i) => numbers(1).format(i));
  const latin = (text: string) => [...text.normalize('NFKC')].map((c) => (local.includes(c) ? String(local.indexOf(c)) : c)).join('');
  const names = new Intl.DisplayNames(locale, { type: 'dateTimeField' });
  const short = new Intl.DisplayNames(locale, { type: 'dateTimeField', style: 'narrow' });
  const latinParts = dateText({ ...options, locale: 'en-US', calendarSystem: calendar, ...(cycle && { hourCycle: cycle as 'h23' }) }, { ...(dated && { year: 'numeric', month: 'numeric', day: 'numeric' }), ...(timed && { hour: 'numeric', minute: 'numeric' }), numberingSystem: 'latn' });
  const periods = [1, 13].map((h) => dateText({ ...options, hourCycle: 'h12' }, { hour: 'numeric' }).formatToParts(Date.UTC(2026, 0, 1, h)).find((p) => p.type === 'dayPeriod')?.value ?? '');
  // Nobody means the year 27 by `27`, and the century is not guessed at. Calendars in their first thousand years (roc) have such years.
  const minYear = dated && Number(latinParts.formatToParts(Date.now()).find((p) => p.type === 'year')?.value) >= 1000 ? 100 : 1;
  const monthName = dateText({ ...options, calendarSystem: calendar }, { month: 'long' });
  const [h0, h1] = { h11: [0, 11], h12: [1, 12], h23: [0, 23], h24: [1, 24] }[(cycle ?? 'h23') as 'h23'];
  const RANGE: Record<Unit, readonly [min: number, max: number, size: number]> = {
    year: [minYear, 9999, 4],
    month: [1, cells ? 13 : 12, 2],
    day: [1, cells ? 32 : 31, 2],
    hour: [h0!, h1!, 2],
    minute: [0, 59, 2],
    second: [0, 59, 2],
    fractionalSecond: [0, 999, 3],
    dayPeriod: [0, 1, 0],
  };
  const now = () => toWall(Date.now() as Instant, zone);
  const group = doc.createElement('span');
  group.className = 'fs-segments';
  group.role = 'group';
  group.setAttribute('aria-label', label);
  input.classList.add('fs-segments-value');
  const segments: Segment[] = [];
  /** The era text of a calendar that writes one (roc): redrawn with the value, as its wording follows the year. */
  const eras: HTMLElement[] = [];
  // Sections run left to right in every host, as numbers with slashes do, unless the locale marks its separators right to left.
  const rtl = sample.some((p) => p.value.includes('\u200f'));
  group.dir = rtl ? 'rtl' : 'ltr';
  for (const p of sample) {
    const range = RANGE[p.type as Unit];
    if (!range) {
      const s = doc.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      s.textContent = p.value;
      if (p.type === 'era') eras.push(s);
      group.append(s);
      continue;
    }
    const el = doc.createElement('input');
    const [min, max, size] = range;
    const unit = p.type as Unit;
    const field = unit === 'fractionalSecond' ? 'second' : unit;
    el.type = 'text';
    el.role = 'spinbutton';
    el.inputMode = unit === 'dayPeriod' ? 'text' : 'numeric';
    el.autocomplete = 'off';
    el.spellcheck = false;
    el.readOnly = readOnly;
    if (readOnly) el.setAttribute('aria-readonly', 'true');
    el.setAttribute('aria-label', `${names.of(field)}, ${label}`);
    el.setAttribute('aria-valuemin', String(min));
    el.setAttribute('aria-valuemax', String(max));
    el.placeholder = unit === 'dayPeriod' ? '--' : [...(short.of(field) ?? '-')].slice(0, size).join('');
    el.style.width = unit === 'dayPeriod' ? `${Math.max(...periods.map((t) => [...t].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0))) + 0.5}ch` : `${size + 0.5}ch`;
    segments.push({ unit, el, size, pad: unit === 'year' ? [...p.value].length : size, min, max, value: undefined, typed: '' });
    group.append(el);
  }
  const by = (unit: Unit) => segments.find((s) => s.unit === unit);
  const val = (unit: Unit, none = 0) => by(unit)?.value ?? none;

  const paint = (s: Segment) => {
    const text = s.value === undefined ? '' : s.unit === 'dayPeriod' ? periods[s.value]! : numbers(s.typed ? 1 : s.pad).format(s.value);
    if (s.el.value !== text) s.el.value = text;
    if (s.value === undefined) s.el.removeAttribute('aria-valuenow');
    else s.el.setAttribute('aria-valuenow', String(s.value));
    const spoken = s.value === undefined ? messages.emptySegment : s.unit === 'month' && !cells ? monthName.format(Date.UTC(2026, s.value - 1, 1)) : '';
    if (spoken) s.el.setAttribute('aria-valuetext', spoken);
    else s.el.removeAttribute('aria-valuetext');
    if (activeIn(input) === s.el) s.el.select();
  };
  /** Redraws the era text for `at`, the wall time the sections show; left as it is while they do not make one. */
  const era = (at: number | undefined) => {
    if (!eras.length || at === undefined) return;
    const parts = format.formatToParts(at).filter((p) => p.type === 'era');
    eras.forEach((el, i) => (el.textContent = parts[i]?.value ?? el.textContent));
  };
  const number = (at: number, type: string) => Number(latinParts.formatToParts(at).find((p) => p.type === type)?.value);
  /** Epoch day of the calendar's `y`-`m`-`d`, or undefined when that month has no such day. */
  const dayOf = (y: number, m: number, d: number): number | undefined => {
    if (!cells) {
      const day = new Date(0).setUTCFullYear(y, m - 1, d) / DAY;
      return new Date(day * DAY).getUTCDate() === d ? day : undefined;
    }
    const near = input.value ? Math.floor(input.valueAsNumber / DAY) : Math.floor(now() / DAY);
    const year = cells.start('year', cells.addYears(near, y - number(near * DAY, 'year')));
    const day = cells.addMonths(year, m - 1) + d - 1;
    return number(day * DAY, 'month') === m && number(day * DAY, 'day') === d ? day : undefined;
  };
  /** The wall time the sections show, undefined while one is empty or no such day is. */
  const wall = (): number | undefined => {
    if (segments.some((s) => s.value === undefined || s.value < s.min || s.value > s.max)) return undefined;
    const day = dated ? dayOf(val('year'), val('month'), val('day')) : 0;
    if (day === undefined) return undefined;
    const hour = by('dayPeriod') ? (val('hour') % 12) + 12 * val('dayPeriod') : val('hour') % 24;
    return day * DAY + ((hour * 60 + val('minute')) * 60 + val('second')) * 1000 + val('fractionalSecond');
  };
  /** Marks a partly entered value as the native input's own `badInput` would: no value, and no form submit. */
  const hold = (partial: boolean) => {
    input.toggleAttribute('data-partial', partial);
    input.setCustomValidity(partial ? messages.incomplete : '');
  };
  let own = false;
  /** Writes the sections into the native input; `pending` keeps a value whose digits may go on from being reported. */
  const push = (pending = false) => {
    const at = pending ? undefined : wall();
    const partial = at === undefined && segments.some((s) => s.value !== undefined);
    const state = () => input.value + input.hasAttribute('data-partial');
    const was = state();
    if (at === undefined) input.value = '';
    else input.valueAsNumber = at;
    era(at);
    hold(partial);
    if (was === state()) return;
    own = true;
    fire(input);
    own = false;
  };
  const partOf = (at: number, unit: Unit): number => {
    const d = new Date(at);
    return unit === 'dayPeriod' ? (d.getUTCHours() >= 12 ? 1 : 0) : unit === 'second' ? d.getUTCSeconds() : unit === 'fractionalSecond' ? d.getUTCMilliseconds() : number(at, unit);
  };
  const pull = () => {
    if (own) return;
    const at = input.value ? input.valueAsNumber : undefined;
    hold(false);
    for (const s of segments) {
      s.typed = '';
      s.value = at === undefined ? undefined : partOf(at, s.unit);
      paint(s);
    }
    era(at);
  };
  /** Ends typing in `s`: its digits are the whole number. */
  const settle = (s: Segment) => {
    if (!s.typed) return;
    s.typed = '';
    if (s.value !== undefined && s.value < s.min) s.value = undefined;
    paint(s);
    push();
  };
  const go = (from: Segment, step: number) => {
    const to = segments[segments.indexOf(from) + step];
    if (!to) return false;
    to.el.focus();
    return true;
  };
  /** What was typed without a key or a press that moves, to know an ISO date typed where the year does not come first. */
  let run = '';
  const isDate = (s: Segment) => s.unit === 'year' || s.unit === 'month' || s.unit === 'day';
  const write = (which: (s: Segment) => boolean, value: (unit: Unit) => number | undefined) => {
    for (const s of segments) {
      if (!which(s)) continue;
      s.typed = '';
      s.value = value(s.unit);
      paint(s);
    }
    push();
  };
  /** Takes `c` as part of `2027-02-15`, with `T14:05` after it in an input with a time. No section gets a digit of a part until that part is whole. */
  const typeIso = (s: Segment, c: string): boolean => {
    // It starts at the first section, or it is a part of the value that is corrected.
    if (!run && s !== segments[0]) run = ' ';
    run += c;
    if (!dated || segments[0]!.unit === 'year' || !/^\d{4}-(?:[\d-]{0,5}|\d\d-\d\d[T ][\d:]{0,5})$/.test(run)) return false;
    const time = run.length > 10;
    if (time && !timed) return true;
    const [day, clock = '00:00'] = run.split(/[T ]/) as [string, string?];
    const at = Date.parse(`${day}T${clock}Z`);
    const whole = (time ? /^\d\d:\d\d$/.test(clock) : day.length === 10) && !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === day;
    // The year alone shows while the date is typed, as the other two would be guesses.
    if (whole) write(time ? (s) => !isDate(s) : isDate, (unit) => partOf(at, unit));
    else if (run.length === 5) write(isDate, (unit) => (unit === 'year' ? number(Date.parse(`${run.slice(0, 4)}-07-01`), 'year') : undefined));
    else if (run.length === 11) write((s) => !isDate(s), () => undefined);
    if (whole) (time ? segments.at(-1)! : (by('hour') ?? by('day'))!).el.focus();
    return true;
  };
  const type = (s: Segment, text: string) => {
    for (const c of latin(text)) {
      if (typeIso(s, c)) {
        paint(s);
        continue;
      }
      if (s.unit === 'dayPeriod') {
        s.typed += c.toLowerCase();
        const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}]/gu, '');
        const i = periods.findIndex((p, n) => flat(p).startsWith(flat(s.typed)) && !flat(periods[1 - n]!).startsWith(flat(s.typed)));
        const k = i >= 0 ? i : ['a', 'p'].indexOf(c.toLowerCase());
        if (k >= 0) {
          s.value = k;
          s.typed = '';
          if (go(s, 1)) {
            paint(s);
            return push();
          }
        }
        continue;
      }
      if (!/\d/.test(c)) {
        if (sample.some((p) => p.type === 'literal' && p.value.includes(c)) && s.typed) go(s, 1);
        continue;
      }
      s.typed = Number(s.typed + c) > s.max ? c : s.typed + c;
      s.value = Number(s.typed);
      if (s.typed.length >= s.size || (s.value * 10 > s.max && s.value >= s.min)) {
        settle(s);
        if (go(s, 1)) return;
      }
    }
    paint(s);
    push(!!s.typed);
  };
  const step = (s: Segment, by: number) => {
    if (s.unit === 'day' && dayStep !== undefined) {
      settle(s);
      if (input.value) {
        input.valueAsNumber += by * dayStep * DAY;
        pull();
        return fire(input);
      }
    }
    s.typed = '';
    const jump = s.unit === 'minute' ? Math.max(1, Number(input.step) / 60 || 1) : 1;
    const year = dated ? number(input.value ? input.valueAsNumber : now(), 'year') : 0;
    const from = s.value ?? (s.unit === 'year' ? year - by : by > 0 ? s.min - 1 : s.max + 1);
    const span = s.max - s.min + 1;
    const next = jump > 1 && s.value !== undefined ? (by > 0 ? Math.floor(from / jump) + 1 : Math.ceil(from / jump) - 1) * jump : from + by;
    s.value = ((((next - s.min) % span) + span) % span) + s.min;
    paint(s);
    push();
  };
  /** Hands a key to the listeners the editor and its pickers have on the native input, not bubbling, so a host sees it once. False when they took it. */
  const relay = (e: KeyboardEvent) => input.dispatchEvent(new KeyboardEvent(e.type, { key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, cancelable: true }));
  for (const s of segments) {
    s.el.addEventListener('keyup', relay);
    s.el.addEventListener('focus', () => s.el.select());
    s.el.addEventListener('blur', (e) => {
      settle(s);
      // Kanban and Scheduler ask the focused input for its check with a `blur` of their own.
      if (!e.isTrusted) input.dispatchEvent(new FocusEvent('blur'));
    });
    s.el.addEventListener('pointerup', () => {
      run = '';
      s.el.select();
    });
    s.el.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || readOnly) return;
      if (e.key.length > 1 && e.key !== 'Shift') run = '';
      // Enter submits, and a host's shortcut or a grid cell's Tab saves, what is typed so far.
      if (e.key === 'Enter' || e.key === 'Tab' || ((e.metaKey || e.ctrlKey) && e.key.length === 1)) settle(s);
      if (!relay(e)) return e.preventDefault();
      const ahead = rtl ? -1 : 1;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') step(s, e.key === 'ArrowUp' ? 1 : -1);
      else if (e.key === 'ArrowLeft') go(s, -ahead);
      else if (e.key === 'ArrowRight') go(s, ahead);
      else if (e.key === 'Home' || e.key === 'End') {
        s.typed = '';
        s.value = e.key === 'Home' ? s.min : s.max;
        paint(s);
        push();
      } else return;
      e.preventDefault();
    });
    s.el.addEventListener('input', (e) => {
      e.stopPropagation();
      const { data, isComposing, inputType } = e as InputEvent;
      // `compositionend` types the text once the browser has committed it: Firefox sends its last `input` after that event.
      if (isComposing || inputType.includes('Composition')) return;
      if (inputType.startsWith('delete') || (!data && !s.el.value)) {
        s.typed = '';
        s.value = undefined;
        paint(s);
        push();
      } else type(s, data ?? s.el.value);
    });
    s.el.addEventListener('change', (e) => e.stopPropagation());
    s.el.addEventListener('compositionend', ({ data }) => setTimeout(() => type(s, data)));
  }
  group.addEventListener('copy', (e) => {
    if (!input.value) return;
    e.clipboardData?.setData('text/plain', format.format(input.valueAsNumber));
    e.preventDefault();
  });
  group.addEventListener('paste', (e) => {
    e.preventDefault();
    if (readOnly) return;
    const text = latin(e.clipboardData?.getData('text/plain').trim() ?? '');
    const iso = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d))?.*)?$/.exec(text);
    if (iso && dated) {
      const at = Date.parse(`${iso[1]}-${iso[2]}-${iso[3]}T${timed && iso[4] ? `${iso[4]}:${iso[5]}` : timed && input.value ? new Date(input.valueAsNumber).toISOString().slice(11, 16) : '00:00'}Z`);
      // A date the calendar does not have (31 February) leaves the value as it was.
      if (Number.isNaN(at)) return;
      input.valueAsNumber = at;
      pull();
      return fire(input);
    }
    const digits = text.match(/\d+/g) ?? [];
    const digit = segments.filter((s) => s.unit !== 'dayPeriod');
    if (digits.length !== digit.length) return;
    const was = segments.map((s) => s.value);
    digit.forEach((s, i) => (s.value = Number(digits[i])));
    const half = by('dayPeriod');
    if (half) half.value = periods.findIndex((p) => text.includes(latin(p)));
    if (wall() === undefined) segments.forEach((s, i) => (s.value = was[i]));
    for (const s of segments) paint(s);
    push();
  });

  // The native input's own focus (a picker's or the host's `focus()`, form validation) goes to the sections; the
  // editor's listeners see the group's focus and blur as the input's.
  let left = segments[0]!;
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.addEventListener('focus', (e) => {
    if (!e.isTrusted) return;
    e.stopImmediatePropagation();
    left.el.focus();
  });
  input.addEventListener('blur', (e) => e.isTrusted && e.stopImmediatePropagation());
  group.addEventListener('focusin', (e) => {
    left = segments.find((s) => s.el === e.target) ?? left;
    if (group.contains(e.relatedTarget as Node | null)) return;
    run = '';
    input.dispatchEvent(new FocusEvent('focus'));
  });
  group.addEventListener('focusout', (e) => {
    if (group.contains(e.relatedTarget as Node | null)) return;
    left = segments[0]!;
    input.dispatchEvent(new FocusEvent('blur'));
  });
  input.addEventListener('input', pull);
  const ALSO = ['aria-label', 'aria-busy', 'aria-describedby', 'aria-invalid', 'disabled'] as const;
  const mirror = () => {
    for (const a of ALSO) {
      // The group keeps the name it was made with where the store has none of its own: a label element names that one.
      const v = a === 'aria-label' ? (input.getAttribute(a) ?? label) : input.getAttribute(a);
      // The description goes on the group and the first section; what is wrong with the value, on every section.
      for (const el of a === 'aria-label' || a === 'aria-busy' ? [group] : a === 'aria-describedby' ? [group, segments[0]!.el] : segments.map((s) => s.el)) {
        if (v === null) el.removeAttribute(a);
        else el.setAttribute(a, v);
      }
    }
  };
  new MutationObserver(mirror).observe(input, { attributeFilter: [...ALSO] });
  // A form reset writes the input's default value with no `input` event of its own; the form is known once mounted.
  setTimeout(() => {
    const form = input.form;
    const back = () => (input.isConnected ? setTimeout(pull) : form!.removeEventListener('reset', back));
    form?.addEventListener('reset', back);
  });
  pull();
  mirror();
  return group;
};
