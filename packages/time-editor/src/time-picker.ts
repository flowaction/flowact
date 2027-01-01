import { activeIn } from '@flowact/dom/internal';
import { toWall, type Instant } from '@flowact/recurrence';
import { dateText, type DateFields, type DateTextOptions } from '@flowact/time';
import { adoptStyle, TIMELIST_CSS } from '@flowact/ui-css';
import { icon, type IconMap } from './icons.ts';
import type { TimeEditorMessages } from './messages.ts';
import { fire, listbox, popover } from './picker.ts';
import type { RecurrenceMessages } from './recurrence-messages.ts';

/** A time of day picker: a list of the times at the step, or a clock face with an hour and a minute hand. */
export type TimePicker = 'list' | 'clock';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const HALF_DAY = DAY / 2;
/** Interval of the list without a `step`: the one-minute default would list 1440 times. */
const LIST_INTERVAL = 30 * MINUTE;
/** The time list (`.fs-timelist`) and the clock face in the popover of `picker.ts`. */
const STYLE =
  '.fs-time-picker ul.fs-timelist{width:112px;max-height:min(264px,calc(100vh - 16px));padding:4px}' +
  '.fs-time-picker .fs-time[aria-selected=true]{background:var(--fs-primary);color:var(--fs-on-primary);font-weight:600}' +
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
  '@media (forced-colors:active){.fs-time-clock-hand:focus-visible{outline:2px solid Highlight}}';

const mod = (n: number, by: number) => ((n % by) + by) % by;
/** The next multiple of `by` past `value` in direction `dir`, so an off-step value moves onto the step first. */
const snap = (value: number, by: number, dir: 1 | -1) => (dir > 0 ? Math.floor(value / by) + 1 : Math.ceil(value / by) - 1) * by;

export interface TimePickerEnv {
  /** Where the editor is, which its styles go to. */
  readonly host: HTMLElement;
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
function timeText({ locale, hourCycle }: TimePickerEnv) {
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

/**
 * A button that opens `kind` in a popover, and the popover, to put after a time or date-and-time `input` named
 * `label`. A pick focuses the input and writes the picked time of day into it, on the date it shows (today in the
 * display zone when it shows none), then fires `input` and `change` as typing does. The input's `step` is not
 * touched: focusing it sets the step, and a write to it drops the digits typed so far.
 */
export function timePicker(env: TimePickerEnv, input: HTMLInputElement, label: string, kind: TimePicker, id: string): readonly HTMLElement[] {
  for (const css of [TIMELIST_CSS, STYLE]) adoptStyle(env.host, css);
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

interface View {
  readonly element: HTMLElement;
  /** Shows `value`, the input's time of day or undefined when empty, starting near `near`. */
  open(value: number | undefined, near: number): void;
}

/** A listbox of the times at the step from 00:00, in the locale's text and hour cycle. */
function timeList(env: TimePickerEnv, label: string, pick: (time: number) => void): View {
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
function timeClock(env: TimePickerEnv, label: string, pick: (time: number) => void): View {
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
