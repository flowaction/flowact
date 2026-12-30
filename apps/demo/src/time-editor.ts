/**
 * Time value editor, vanilla: the time value editor pages' values (time-editor-setup.ts) in the core editors, each in
 * the element with its key as id. Save reads every editor.
 * `?inline` adds a Visit section with the in-page date grid over two native date inputs the page owns, named by its
 * own `label` and described by the paragraph under it. `?inlineRange` picks a range over both inputs, `?inlineMonths=`
 * (default 2 with a range) sets the months side by side, `?inlineValue=` and `?inlineEnd=` fill the inputs,
 * `?inlineMin=`, `?inlineMax=` and `?inlineOff=` (a comma list of `YYYY-MM-DD`) set the limits, `?inlineDisabled` and
 * `?inlineReadOnly` turn them on, `?inlineUnbroken` lets no range run over a refused day, and `?inlineNoWeeks` leaves the week number column out. The grid takes the page's
 * `?locale=`, `?weekStart=` and `?weekNumbering=`. `window.setInlineLimits(limits)` changes the limits through
 * `update`, and `window.inlineGrid` is the grid itself.
 */
import { isoLocalDateTime, keyField, type TimeValue, type WallTime } from '@flowact/time';
import { createDurationEditor, createInlineDateGrid, createRangeEditor, createRecurrenceEditor, createTimeEditor, dateGrid, type DateGridLimits } from '@flowact/time-editor';
import { DURATION_KEYS, mountPage, options, RANGE_KEYS, retune, TIME_KEYS, values, type Options, type TimeEditorDemo, type Values } from './time-editor-setup.ts';

const slot = (key: string) => document.getElementById(key) as HTMLElement;
const map = <K extends string, T>(keys: readonly K[], f: (key: K) => T): Record<K, T> => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, T>;

performance.mark('fs:render-start');
const make = (o: Options, v: Values) => ({
  editors: map(TIME_KEYS, (k) => createTimeEditor(slot(k), { ...o.times[k], value: v.times[k] })),
  ranges: map(RANGE_KEYS, (k) => createRangeEditor(slot(k), { ...o.ranges[k], ...v.ranges[k] })),
  durations: map(DURATION_KEYS, (k) => createDurationEditor(slot(k), { ...o.durations[k], value: v.durations[k] })),
  repeat: createRecurrenceEditor(slot('repeat'), { ...o.repeat, value: v.repeat }),
});
let shown = make(options, values());
mountPage(() => ({
  times: map(TIME_KEYS, (k) => shown.editors[k].read()),
  ranges: map(RANGE_KEYS, (k) => shown.ranges[k].read()),
  durations: map(DURATION_KEYS, (k) => shown.durations[k].read()),
  repeat: shown.repeat.read(),
}));
const DAY = 86_400_000;
const params = new URLSearchParams(location.search);
const dayValue = (iso: string): TimeValue => ({ wall: Date.parse(`${iso}T00:00:00Z`) as WallTime, dateOnly: true });
const isoOf = (day: TimeValue) => new Date(day.wall).toISOString().slice(0, 10);

/** The in-page grid of the Visit section, over the two date inputs the page keeps. */
function mountInline() {
  const section = slot('inline-grid');
  section.hidden = false;
  const [from, to] = ['inline-start', 'inline-end'].map((id) => slot(id) as HTMLInputElement) as [HTMLInputElement, HTMLInputElement];
  const range = params.has('inlineRange');
  if (!range) slot('inline-end-field').hidden = true;
  from.value = params.get('inlineValue') ?? '';
  to.value = params.get('inlineEnd') ?? '';
  const off = new Set((params.get('inlineOff') ?? '').split(',').filter(Boolean));
  const [firstDay, minimalDays] = (params.get('weekNumbering') ?? '').split(',').map(Number);
  let limits: DateGridLimits = {
    ...(params.has('inlineMin') && { min: dayValue(params.get('inlineMin')!) }),
    ...(params.has('inlineMax') && { max: dayValue(params.get('inlineMax')!) }),
    ...(off.size > 0 && { unavailable: (day: TimeValue) => off.has(isoOf(day)) }),
    ...(params.has('inlineDisabled') && { disabled: true }),
    ...(params.has('inlineReadOnly') && { readOnly: true }),
    ...(params.has('inlineUnbroken') && { unbroken: true }),
  };
  // A grid in a shadow root reads focus from its own root, where document.activeElement is only the host.
  const box = slot('inline');
  const host = params.has('inlineShadow') ? (box.attachShadow({ mode: 'open' }).appendChild(document.createElement('div')) as HTMLElement) : box;
  const grid = createInlineDateGrid(host, {
    input: from,
    label: 'Visit',
    ...(range && { end: to, months: Number(params.get('inlineMonths') ?? 2) }),
    ...(!range && params.has('inlineMonths') && { months: Number(params.get('inlineMonths')) }),
    locale: params.get('locale') ?? 'en-US',
    ...(params.has('weekStart') && { weekStart: Number(params.get('weekStart')) }),
    ...(params.has('weekNumbering') && { weekNumbering: { firstDay: firstDay!, minimalDays: minimalDays! } }),
    ...(params.has('inlineNoWeeks') && { weekNumbers: false }),
    ...limits,
  });
  // The app names the grid's element and points at the text under it, as it does with any control.
  grid.element.id = 'visit-grid';
  grid.element.setAttribute('aria-describedby', 'inline-note');
  const log = slot('inline-log');
  const picks: string[] = [];
  for (const input of [from, to]) {
    input.addEventListener('change', () => {
      picks.push(`${from.value}${range ? `..${to.value}` : ''}`);
      log.textContent = picks.join(' ');
    });
  }
  Object.assign(window, {
    inlineGrid: grid,
    inlinePicks: () => picks,
    /** Changes the limits from outside, as an app does on a render, and draws them. */
    setInlineLimits: (next: DateGridLimits) => grid.update((limits = { ...limits, ...next })),
    /** Writes the value from outside and draws it, as an app does when the record changes. */
    setInlineValue: (start: string, end = '') => {
      from.value = start;
      to.value = end;
      grid.update();
    },
  });
}
if (params.has('inline')) mountInline();
performance.mark('fs:first-render');

const demo: Pick<TimeEditorDemo, 'retune'> = {
  retune: (change) => {
    [...Object.values(shown.editors), ...Object.values(shown.ranges), ...Object.values(shown.durations), shown.repeat].forEach((e) => e.destroy());
    shown = make(retune(change), values());
    Object.assign(window, shown);
  },
};
Object.assign(window, shown, { demo, createTimeEditor, createRangeEditor, createDurationEditor, createRecurrenceEditor, dateGrid, keyField, isoLocalDateTime });
