/**
 * Interface style page of the UI kit design. `?ui=clean|tonal|crisp|soft` shows one interface style; without it the four
 * stand side by side, one row per primitive. Colors come from the theme preset (`?theme=`, applied by theme-query.ts; the
 * default preset when the query names none). The primitive rules are `@flowact/ui-css` and every token is
 * `resolvePreset` of `@flowact/theme`: one interface style is the preset with another `ui`, so one rule set serves all
 * four. `?single` shows the preset's own style alone, and `?section=<id>` one row. ui-kit.css holds only the page chrome and mock compositions.
 */
import { applyPreset, definePreset, resolvePreset, UI_STYLES, type UiName } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { BADGE_CSS, BASE_CSS, CALENDAR_CSS, CHOICE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TABS_CSS, TIMELIST_CSS, adoptStyle } from '@flowact/ui-css';
import { queried } from './theme-query.ts';
import { ICONS } from './ui-kit-icons.ts';
import PAGE_CSS from './ui-kit.css?inline';

export const UI_NAMES = UI_STYLES;

const ABOUT: Record<UiName, string> = {
  clean: 'Hairline borders, a faint shadow under fields, a soft halo on focus, neutral hovers.',
  tonal: 'Filled tonal containers, pill buttons, state layers on hover and press, round day cells.',
  crisp: 'Dense and square. 1px strokes, underline tabs, a double-stroke focus mark, compact controls.',
  soft: 'Borderless raised surfaces with layered shadows, sunken fields, a sliding segmented thumb.',
};

const root = document.documentElement;
// Page rules go last: adopted sheets follow the document's, and the page overrides primitives at equal specificity.
for (const css of [BASE_CSS, FIELD_CSS, MENU_CSS, CHOICE_CSS, SURFACE_CSS, TABS_CSS, CALENDAR_CSS, TIMELIST_CSS, BADGE_CSS, PAGE_CSS]) adoptStyle(root, css);
const base = queried ?? { preset: PRESETS.find((p) => p.name === 'default')!, display: { mode: (new URLSearchParams(location.search).get('mode') as 'dark' | null) ?? 'light' } };
if (!queried) applyPreset(root, base.preset, base.display);

const query = new URLSearchParams(location.search);
const only = UI_NAMES.find((n) => n === query.get('ui')) ?? (query.has('single') ? (base.preset.ui ?? 'clean') : undefined);
const section = query.get('section');
const tokensOf = new Map(UI_NAMES.map((ui) => [ui, resolvePreset(definePreset({ extends: base.preset, name: base.preset.name, ui }), base.display)]));

/** Sets the tokens of the page preset with interface style `ui` on `el` through CSSOM, which a strict CSP allows. */
function applyUi(el: HTMLElement, ui: UiName): void {
  for (const [name, value] of Object.entries(tokensOf.get(ui)!)) el.style.setProperty(name, value);
}

// ---------------------------------------------------------------------------------------------------------------- markup

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&${({ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' } as Record<string, string>)[c]};`);
const icon = (name: string, cls = ''): string =>
  `<svg class="fs-icon${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;

interface Btn { label?: string; variant?: string; size?: string; lead?: string; trail?: string; state?: string; aria?: string; disabled?: boolean; busy?: boolean; pressed?: boolean; extra?: string }
function btn(o: Btn): string {
  const attrs = [
    'type="button"', `class="fs-btn${o.state ? ` is-${o.state}` : ''}"`,
    o.variant ? `data-variant="${o.variant}"` : '', o.size ? `data-size="${o.size}"` : '',
    o.label ? '' : 'data-icon', o.aria ? `aria-label="${esc(o.aria)}"` : '', o.disabled ? 'disabled' : '',
    o.busy ? 'aria-busy="true"' : '', o.pressed === undefined ? '' : `aria-pressed="${o.pressed}"`,
  ].filter(Boolean).join(' ');
  const lead = o.busy ? icon('loader-circle', 'fs-spin') : o.lead ? icon(o.lead) : '';
  return `<button ${attrs}>${lead}${o.label ? `<span>${esc(o.label)}</span>` : ''}${o.extra ?? ''}${o.trail ? icon(o.trail) : ''}</button>`;
}

const badge = (label: string, tone = '', lead = ''): string =>
  `<span class="fs-badge"${tone ? ` data-tone="${tone}"` : ''}>${lead === 'dot' ? '<i class="fs-dot"></i>' : lead ? icon(lead) : ''}${esc(label)}</span>`;
const kbd = (...keys: string[]): string => `<span class="fs-kbds">${keys.map((k) => `<kbd class="fs-kbd">${esc(k)}</kbd>`).join('')}</span>`;
const avatar = (initials: string, color: string, size = ''): string =>
  `<span class="fs-avatar"${size ? ` data-size="${size}"` : ''} data-style="--_c: var(--fs-item-${color}); --_on: var(--fs-item-${color}-fg)" role="img" aria-label="${esc(initials)}">${esc(initials)}</span>`;
const spec = (label: string, body: string, wide = false, stack = false): string =>
  `<figure class="uk-spec${wide ? ' is-wide' : ''}"><div class="uk-spec-body${stack ? ' is-stack' : ''}">${body}</div><figcaption>${esc(label)}</figcaption></figure>`;

/** One field: label, the control, then helper or error text. `n` keeps ids unique when the page repeats a style. */
function field(n: string, o: { id: string; label: string; value?: string; placeholder?: string; lead?: string; trail?: string; clear?: boolean; invalid?: string; help?: string; disabled?: boolean; state?: string; prefix?: string; suffix?: string; kbd?: string; mono?: boolean }): string {
  const id = `${o.id}-${n}`;
  const desc = o.invalid ?? o.help;
  const input = `<input id="${id}"${o.value ? ` value="${esc(o.value)}"` : ''}${o.placeholder ? ` placeholder="${esc(o.placeholder)}"` : ''}${o.disabled ? ' disabled' : ''}${o.invalid ? ' aria-invalid="true"' : ''}${desc ? ` aria-describedby="${id}-d"` : ''}${o.mono ? ' class="is-num"' : ''}>`;
  const box = `<div class="fs-field${o.state ? ` is-${o.state}` : ''}${o.invalid ? ' is-invalid' : ''}${o.disabled ? ' is-disabled' : ''}${o.prefix || o.suffix ? ' has-addon' : ''}">` +
    (o.prefix ? `<span class="fs-addon">${esc(o.prefix)}</span>` : '') + (o.lead ? icon(o.lead) : '') + input +
    (o.kbd ? kbd(...o.kbd.split(' ')) : '') + (o.clear ? btn({ variant: 'ghost', size: 'xs', lead: 'x', aria: `Clear ${o.label}` }) : '') +
    (o.trail ? btn({ variant: 'ghost', size: 'xs', lead: o.trail, aria: `Open ${o.label} picker` }) : '') + (o.suffix ? `<span class="fs-addon">${esc(o.suffix)}</span>` : '') + '</div>';
  return `<div class="fs-form-item"><label class="fs-label" for="${id}">${esc(o.label)}</label>${box}` +
    (desc ? `<p class="fs-help${o.invalid ? ' is-error' : ''}" id="${id}-d">${o.invalid ? icon('circle-alert') : ''}${esc(desc)}</p>` : '') + '</div>';
}

const check = (label: string, state: 'off' | 'on' | 'mixed', o: { disabled?: boolean; focus?: boolean } = {}): string =>
  `<label class="fs-choice${o.disabled ? ' is-disabled' : ''}"><span class="fs-check${o.focus ? ' is-focus' : ''}" role="checkbox" aria-checked="${state === 'on' ? 'true' : state === 'mixed' ? 'mixed' : 'false'}"${o.disabled ? ' aria-disabled="true"' : ''} tabindex="0" aria-label="${esc(label)}">${state === 'on' ? icon('check') : state === 'mixed' ? icon('minus') : ''}</span><span aria-hidden="true">${esc(label)}</span></label>`;
const radio = (label: string, on: boolean, o: { disabled?: boolean } = {}): string =>
  `<label class="fs-choice${o.disabled ? ' is-disabled' : ''}"><span class="fs-radio" role="radio" aria-checked="${on}"${o.disabled ? ' aria-disabled="true"' : ''} tabindex="${on ? 0 : -1}" aria-label="${esc(label)}"></span><span aria-hidden="true">${esc(label)}</span></label>`;
const toggle = (label: string, on: boolean, o: { disabled?: boolean; focus?: boolean } = {}): string =>
  `<label class="fs-choice${o.disabled ? ' is-disabled' : ''}"><span class="fs-switch${o.focus ? ' is-focus' : ''}" role="switch" aria-checked="${on}"${o.disabled ? ' aria-disabled="true"' : ''} tabindex="0" aria-label="${esc(label)}"><i></i></span><span aria-hidden="true">${esc(label)}</span></label>`;

function seg(label: string, items: string[], active: number, icons?: string[]): string {
  return `<div class="fs-seg" role="radiogroup" aria-label="${esc(label)}">${items.map((t, i) =>
    `<button type="button" class="fs-seg-item" role="radio" aria-checked="${i === active}"${icons && !t ? ` aria-label="${esc(icons[i]!)}"` : ''}>${i === active ? icon('check', 'fs-seg-check') : ''}${icons ? icon(icons[i]!) : ''}${t ? `<span>${esc(t)}</span>` : ''}</button>`).join('')}</div>`;
}

function tabs(n: string, items: [string, string?][], active: number): string {
  return `<div class="fs-tabs" role="tablist" aria-label="Task sections ${n}">${items.map(([t, count], i) =>
    `<button type="button" class="fs-tab" role="tab" aria-selected="${i === active}" tabindex="${i === active ? 0 : -1}"><span>${esc(t)}</span>${count ? `<span class="fs-tab-count">${count}</span>` : ''}</button>`).join('')}</div>`;
}

interface Item { label?: string; icon?: string; kbd?: string; selected?: boolean; active?: boolean; danger?: boolean; sub?: boolean; group?: string; sep?: boolean; avatar?: [string, string]; hint?: string; disabled?: boolean; match?: number }
function menu(label: string, items: Item[], role: 'menu' | 'listbox' = 'menu', id = ''): string {
  const itemRole = role === 'menu' ? 'menuitem' : 'option';
  const rows = items.map((it) => {
    if (it.sep) return '<div class="fs-sep" role="separator"></div>';
    if (it.group) return `<div class="fs-menu-label" role="presentation">${esc(it.group)}</div>`;
    const text = it.match ? `<mark>${esc(it.label!.slice(0, it.match))}</mark>${esc(it.label!.slice(it.match))}` : esc(it.label!);
    return `<div class="fs-item${it.active ? ' is-active' : ''}${it.danger ? ' is-danger' : ''}" role="${itemRole}"${role === 'listbox' ? ` aria-selected="${!!it.selected}"` : ''}${it.disabled ? ' aria-disabled="true"' : ''}>` +
      (it.avatar ? avatar(it.avatar[0], it.avatar[1], 'xs') : it.icon ? icon(it.icon) : '') + `<span class="fs-item-label">${text}</span>` +
      (it.hint ? `<span class="fs-item-hint">${esc(it.hint)}</span>` : '') + (it.kbd ? kbd(...it.kbd.split(' ')) : '') +
      (it.sub ? icon('chevron-right', 'fs-item-end') : '') + (role === 'listbox' ? (it.selected ? icon('check', 'fs-item-end') : '<span class="fs-item-end"></span>') : '') + '</div>';
  }).join('');
  return `<div class="fs-menu" role="${role}"${id ? ` id="${id}"` : ''} aria-label="${esc(label)}">${rows}</div>`;
}

/** Month grid for December 2026, weeks from Monday with ISO week numbers. Today is the 20th. */
function calendar(o: { range?: [number, number]; single?: number; weeks?: boolean; caption?: 'label' | 'dropdown'; n: string }): string {
  const first = new Date(Date.UTC(2026, 11, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const start = Date.UTC(2026, 11, 1 - lead);
  const isoWeek = (t: number): number => {
    const d = new Date(t);
    d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
    const w1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((d.getTime() - w1.getTime()) / 86_400_000 - 3 + ((w1.getUTCDay() + 6) % 7)) / 7);
  };
  const rows: string[] = [];
  for (let w = 0; w < 6; w++) {
    const cells: string[] = [];
    if (o.weeks) cells.push(`<th scope="row" class="fs-cal-week" aria-label="Week ${isoWeek(start + w * 7 * 86_400_000)}">${isoWeek(start + w * 7 * 86_400_000)}</th>`);
    for (let d = 0; d < 7; d++) {
      const date = new Date(start + (w * 7 + d) * 86_400_000);
      const day = date.getUTCDate();
      const inMonth = date.getUTCMonth() === 11;
      const [a, b] = o.range ?? [0, 0];
      const inRange = inMonth && o.range && day >= a && day <= b;
      const cls = [
        !inMonth && 'is-outside', inMonth && day === 20 && 'is-today', inMonth && day === 25 && 'is-disabled',
        inRange && 'in-range', inRange && day === a && 'is-start', inRange && day === b && 'is-end',
        inMonth && (day === o.single) && 'is-selected', inMonth && day === 9 && 'is-focus',
      ].filter(Boolean).join(' ');
      const selected = (inRange && (day === a || day === b)) || (inMonth && day === o.single);
      cells.push(`<td class="${cls}"><button type="button" class="fs-day" tabindex="-1"${selected ? ' aria-pressed="true"' : ''}${inMonth && day === 25 ? ' disabled' : ''}${inMonth && day === 20 ? ' aria-current="date"' : ''} aria-label="${date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })}">${day}</button></td>`);
    }
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  const caption = o.caption === 'dropdown'
    ? `<div class="fs-cal-caption"><button type="button" class="fs-btn" data-variant="ghost" data-size="sm"><span>December</span>${icon('chevron-down')}</button><button type="button" class="fs-btn" data-variant="ghost" data-size="sm"><span>2026</span>${icon('chevron-down')}</button></div>`
    : '<div class="fs-cal-caption"><span class="fs-cal-title">December 2026</span></div>';
  return `<div class="fs-cal"><div class="fs-cal-head">${btn({ variant: 'ghost', size: 'sm', lead: 'chevron-left', aria: 'Previous month' })}${caption}${btn({ variant: 'ghost', size: 'sm', lead: 'chevron-right', aria: 'Next month' })}</div>` +
    `<table class="fs-cal-grid" role="grid" aria-label="December 2026 ${o.n}"><thead><tr>${o.weeks ? '<th scope="col" class="fs-cal-week"><span class="uk-sr">Week</span></th>' : ''}${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function timeList(selected: string): string {
  const times = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00'];
  return `<div class="fs-timelist" role="listbox" aria-label="Start time" tabindex="0">${times.map((t) => `<div class="fs-time${t === selected ? ' is-selected' : ''}" role="option" aria-selected="${t === selected}">${t}</div>`).join('')}</div>`;
}

const PRESET_RANGES: Item[] = [
  { label: 'Today', hint: 'Sun 20' }, { label: 'Tomorrow', hint: 'Mon 21' }, { label: 'This week', hint: '14 to 18', selected: true },
  { label: 'Next week', hint: '21 to 25' }, { label: 'End of month', hint: 'Thu 31' }, { label: 'In 2 weeks', hint: 'Jan 1' },
];

function timeEditor(n: string, full: boolean): string {
  const fieldBox = `<div class="fs-form-item"><label class="fs-label" for="te-${n}">Planned window</label>` +
    `<div class="fs-field is-focus te-field">${icon('calendar-range')}<span class="te-range"><input id="te-${n}" class="is-num" value="Dec 14, 09:30" size="13" aria-label="Planned window start">` +
    `<span class="te-end">${icon('arrow-right', 'te-arrow')}<input class="is-num" value="Dec 18, 17:00" size="13" aria-label="Planned window end"></span></span>` +
    `${btn({ variant: 'ghost', size: 'xs', lead: 'x', aria: 'Clear planned window' })}<span class="fs-field-sep"></span>${btn({ variant: 'ghost', size: 'xs', lead: 'calendar', aria: 'Open calendar', pressed: true })}</div></div>`;
  const pop = `<div class="fs-pop te-pop" role="dialog" aria-label="Choose planned window ${n}">` +
    (full ? `<div class="te-presets">${menu('Quick ranges', [{ group: 'Quick ranges' }, ...PRESET_RANGES], 'listbox')}</div>` : '') +
    `<div class="te-main">${calendar({ range: [14, 18], weeks: full, caption: 'dropdown', n })}` +
    `<div class="te-foot"><span class="te-sum">${icon('timer')}<span><b>5 days</b>, 39.5 h of work</span></span>` +
    `<span class="te-actions">${btn({ label: 'Cancel', variant: 'ghost', size: 'sm' })}${btn({ label: 'Apply', size: 'sm' })}</span></div></div>` +
    (full ? `<div class="te-times"><div class="fs-menu-label">Start</div>${timeList('09:30')}</div>` : '') + '</div>';
  return `<div class="te">${fieldBox}${pop}</div>`;
}

function kanbanCard(o: { key: string; title: string; labels: [string, string][]; due: string; dueTone?: string; priority: 'high' | 'medium' | 'low'; people: [string, string][]; progress: number; sub: string; comments: number; selected?: boolean }): string {
  const prio = { high: 'High priority', medium: 'Medium priority', low: 'Low priority' }[o.priority];
  return `<article class="fs-card kb-card${o.selected ? ' is-selected' : ''}" aria-label="${esc(o.title)}">` +
    `<div class="kb-top"><span class="kb-key">${o.key}</span><span class="kb-prio" data-level="${o.priority}" role="img" aria-label="${prio}">${icon('flag')}</span>` +
    `${btn({ variant: 'ghost', size: 'xs', lead: 'ellipsis', aria: `More actions for ${o.key}` })}</div>` +
    `<h3 class="kb-title">${esc(o.title)}</h3>` +
    `<div class="kb-labels">${o.labels.map(([t, c]) => `<span class="fs-badge kb-label" data-style="--_c: var(--fs-item-${c})"><i class="fs-dot"></i>${esc(t)}</span>`).join('')}</div>` +
    `<div class="kb-progress" role="progressbar" aria-label="Subtasks done" aria-valuenow="${o.progress}" aria-valuemin="0" aria-valuemax="100"><i data-style="width:${o.progress}%"></i></div>` +
    `<div class="kb-meta"><span class="fs-badge kb-due"${o.dueTone ? ` data-tone="${o.dueTone}"` : ''}>${icon('calendar')}${esc(o.due)}</span>` +
    `<span class="kb-stat" aria-label="Subtasks ${o.sub}">${icon('circle-check')}${o.sub}</span><span class="kb-stat" aria-label="${o.comments} comments">${icon('message-square')}${o.comments}</span>` +
    `<span class="fs-avatars">${o.people.map(([i, c]) => avatar(i, c, 'sm')).join('')}</span></div></article>`;
}

function schedulerDay(): string {
  const hours = ['09:00', '10:00', '11:00', '12:00', '13:00'];
  const ev = (o: { title: string; time: string; color: string; top: number; h: number; col: number; repeat?: boolean; selected?: boolean; cols?: number }): string =>
    `<div class="fs-event${o.selected ? ' is-selected' : ''}${o.h < 40 ? ' is-short' : ''}" data-style="--_c: var(--fs-item-${o.color}); --_on: var(--fs-item-${o.color}-fg); top:${o.top}px; height:${o.h}px; inset-inline-start: calc(${o.col} * 50% + 2px); width: calc(${o.cols ?? 1} * 50% - 4px)" role="button" tabindex="0">` +
    `<i class="fs-event-dot"></i><span class="fs-event-title">${esc(o.title)}${o.repeat ? icon('repeat') : ''}</span><span class="fs-event-time">${o.time}</span></div>`;
  return `<div class="sd"><div class="sd-head"><span></span><span class="is-today" aria-current="date">Mon 14</span><span>Tue 15</span></div>` +
    `<div class="sd-allday"><span>All day</span><div class="fs-event is-allday" data-style="--_c: var(--fs-item-teal); --_on: var(--fs-item-teal-fg)" role="button" tabindex="0"><i class="fs-event-dot"></i><span class="fs-event-title">Release freeze</span></div></div>` +
    `<div class="sd-body"><div class="sd-hours">${hours.map((h) => `<span>${h}</span>`).join('')}</div><div class="sd-cols">` +
    ev({ title: 'Standup', time: '09:00', color: 'blue', top: 0, h: 22, col: 0, repeat: true }) +
    ev({ title: 'Standup', time: '09:00', color: 'blue', top: 0, h: 22, col: 1, repeat: true }) +
    ev({ title: 'Design review', time: '10:00 to 11:30', color: 'violet', top: 48, h: 70, col: 0, selected: true }) +
    ev({ title: 'Vendor call', time: '10:30 to 11:30', color: 'orange', top: 72, h: 46, col: 1 }) +
    ev({ title: 'Sprint planning', time: '12:00 to 13:00', color: 'green', top: 144, h: 46, col: 0, cols: 2 }) +
    `<i class="sd-now" data-style="top:110px" aria-hidden="true"></i></div></div></div>`;
}

function toolbar(n: string, wide: boolean): string {
  return `<div class="fs-toolbar" role="toolbar" aria-label="Schedule view ${n}">` +
    `<div class="fs-group">${btn({ variant: 'outline', size: 'sm', lead: 'chevron-left', aria: 'Previous week' })}${btn({ label: 'Today', variant: 'outline', size: 'sm' })}${btn({ variant: 'outline', size: 'sm', lead: 'chevron-right', aria: 'Next week' })}</div>` +
    `<span class="fs-toolbar-title">Dec 14 to 20</span><span class="fs-toolbar-fill"></span>` +
    (wide ? `${seg(`View ${n}`, ['Day', 'Week', 'Month', 'Timeline'], 1)}<span class="fs-vsep" role="separator" aria-orientation="vertical"></span>` : '') +
    `${btn({ variant: 'ghost', size: 'sm', lead: 'list-filter', aria: 'Filter, 2 active', extra: '<span class="fs-btn-count">2</span>' })}${btn({ variant: 'ghost', size: 'sm', lead: 'zoom-out', aria: 'Zoom out' })}${btn({ variant: 'ghost', size: 'sm', lead: 'zoom-in', aria: 'Zoom in' })}` +
    (wide ? `<span class="fs-vsep" role="separator" aria-orientation="vertical"></span>${btn({ label: 'New event', size: 'sm', lead: 'plus' })}` : '') + '</div>';
}

// ---------------------------------------------------------------------------------------------------------------- sections

interface Section { id: string; title: string; about: string; body: (n: string, wide: boolean) => string }

const SECTIONS: Section[] = [
  {
    id: 'context', title: 'In context', about: 'The time value editor with its picker open, a board card, and a scheduler day. Every part below is built from the primitives on this page.',
    body: (n, wide) => `<div class="uk-context">${timeEditor(n, wide)}<div class="uk-stack">${kanbanCard({ key: 'FS-142', title: 'Move invoice export to the nightly batch window', labels: [['Billing', 'violet'], ['Backend', 'teal']], due: 'Dec 18', dueTone: 'warning', priority: 'high', people: [['MK', 'orange'], ['JS', 'blue']], progress: 60, sub: '3/5', comments: 4, selected: true })}` +
      `${kanbanCard({ key: 'FS-157', title: 'Audit holiday calendars for 2027', labels: [['Ops', 'yellow']], due: 'Jan 8', priority: 'low', people: [['AL', 'green']], progress: 20, sub: '1/5', comments: 0 })}</div>${schedulerDay()}</div>`,
  },
  {
    id: 'buttons', title: 'Button', about: 'Six variants for six levels of emphasis. One primary action per view; destructive actions say what they remove.',
    body: (n, wide) => spec('Variants', [btn({ label: 'Save changes' }), btn({ label: 'Duplicate', variant: 'secondary' }), btn({ label: 'Export', variant: 'outline', lead: 'download' }), btn({ label: 'Cancel', variant: 'ghost' }), btn({ label: 'Delete task', variant: 'destructive', lead: 'trash-2' }), btn({ label: 'View history', variant: 'link' })].join(''), true) +
      spec('Primary states: rest, hover, pressed, focus, disabled, loading', [btn({ label: 'Schedule' }), btn({ label: 'Schedule', state: 'hover' }), btn({ label: 'Schedule', state: 'press' }), btn({ label: 'Schedule', state: 'focus' }), btn({ label: 'Schedule', disabled: true }), btn({ label: 'Scheduling', busy: true })].join(''), true) +
      spec('Outline states', [btn({ label: 'Export', variant: 'outline' }), btn({ label: 'Export', variant: 'outline', state: 'hover' }), btn({ label: 'Export', variant: 'outline', state: 'press' }), btn({ label: 'Export', variant: 'outline', state: 'focus' }), btn({ label: 'Export', variant: 'outline', disabled: true })].join(''), true) +
      spec('Sizes xs, sm, md, lg', [btn({ label: 'Add', size: 'xs', lead: 'plus' }), btn({ label: 'Add task', size: 'sm', lead: 'plus' }), btn({ label: 'Add task', lead: 'plus' }), btn({ label: 'Add task', size: 'lg', lead: 'plus' })].join('')) +
      spec('Icon only, same sizes', [btn({ size: 'xs', lead: 'plus', aria: 'Add' }), btn({ size: 'sm', variant: 'outline', lead: 'settings-2', aria: 'Settings' }), btn({ variant: 'secondary', lead: 'copy', aria: 'Copy' }), btn({ size: 'lg', variant: 'ghost', lead: 'bell', aria: 'Notifications' })].join('')) +
      (wide ? spec('Icon and label, trailing icon, count', [btn({ label: 'Filter', variant: 'outline', lead: 'list-filter', extra: '<span class="fs-btn-count">3</span>' }), btn({ label: 'Assign', variant: 'secondary', lead: 'users', trail: 'chevron-down' }), btn({ label: 'Open in timeline', variant: 'ghost', trail: 'arrow-right' })].join('')) : ''),
  },
  {
    id: 'groups', title: 'Group, segmented, toggle', about: 'Attached buttons act on one object. A segmented control picks one of a few views. A toggle holds an on or off state.',
    body: (n) => spec('Button group', `<div class="fs-group">${btn({ variant: 'outline', lead: 'undo-2', aria: 'Undo' })}${btn({ variant: 'outline', lead: 'redo-2', aria: 'Redo' })}</div><div class="fs-group">${btn({ label: 'Week', variant: 'outline' })}${btn({ variant: 'outline', lead: 'chevron-down', aria: 'More ranges' })}</div>`) +
      spec('Segmented', seg(`Zoom level ${n}`, ['Day', 'Week', 'Month'], 1)) +
      spec('Icon segmented', seg(`Layout ${n}`, ['', ''], 0, ['layout-grid', 'columns-3'])) +
      spec('Toggle off, on, focus', [btn({ label: 'Critical path', variant: 'ghost', lead: 'flag', pressed: false }), btn({ label: 'Baseline', variant: 'ghost', lead: 'gantt-chart', pressed: true }), btn({ variant: 'ghost', lead: 'repeat', pressed: true, aria: 'Show repeats', state: 'focus' })].join('')),
  },
  {
    id: 'fields', title: 'Input', about: 'Fields keep one height with their buttons. Leading icons say what goes in; trailing actions clear or open a picker. Errors say how to fix the value.',
    body: (n) => spec('Leading icon and shortcut', field(n, { id: 'q', label: 'Search tasks', placeholder: 'Name, key or label', lead: 'search', kbd: '⌘ K' })) +
      spec('Value and clear', field(n, { id: 'own', label: 'Owner', value: 'Mina Kang', lead: 'user', clear: true })) +
      spec('Focus', field(n, { id: 'loc', label: 'Location', value: 'Room 4B', lead: 'map-pin', state: 'focus', help: 'Shown on the event card.' })) +
      spec('Invalid', field(n, { id: 'est', label: 'Estimate', value: '3x', invalid: 'Use a number with h, d or w, like 3d.', mono: true })) +
      spec('Disabled', field(n, { id: 'cal', label: 'Calendar', value: 'Company holidays', disabled: true, lead: 'calendar' })) +
      spec('Input group with addons', field(n, { id: 'cap', label: 'Capacity', value: '8', suffix: 'h per day', mono: true }) + field(n, { id: 'tz', label: 'Start', value: '09:30', prefix: 'UTC+09:00', mono: true, trail: 'clock' })),
  },
  {
    id: 'select', title: 'Select and menu', about: 'A select trigger reads like a field and opens a listbox. Menus group actions, show shortcuts, and keep destructive items last.',
    body: (n) => spec('Select trigger and open listbox', `<div class="fs-form-item"><span class="fs-label" id="ws-${n}">Week starts on</span><button type="button" class="fs-field fs-select is-focus" aria-labelledby="ws-${n} wsv-${n}" aria-expanded="true"><span id="wsv-${n}">Monday</span>${icon('chevrons-up-down', 'fs-select-chev')}</button></div>` +
      `<div class="fs-pop fs-pop-menu">${menu(`Week starts on ${n}`, [{ label: 'Saturday' }, { label: 'Sunday', active: true }, { label: 'Monday', selected: true }], 'listbox')}</div>`, false, true) +
      spec('Combobox with matches', `<div class="fs-form-item"><label class="fs-label" for="cb-${n}">Assign people</label><div class="fs-field is-focus">${icon('users')}<input id="cb-${n}" value="Ma" role="combobox" aria-expanded="true" aria-controls="cbl-${n}"></div></div>` +
        `<div class="fs-pop fs-pop-menu">${menu(`People ${n}`, [{ label: 'Mark Ito', avatar: ['MI', 'orange'], match: 2, active: true, hint: 'Design' }, { label: 'Maya Lund', avatar: ['ML', 'green'], match: 2, selected: true, hint: 'Ops' }, { label: 'Manuel Ruiz', avatar: ['MR', 'blue'], match: 2, hint: 'Backend' }], 'listbox', `cbl-${n}`)}</div>`, false, true) +
      spec('Context menu', `<div class="fs-pop fs-pop-menu">${menu(`Task actions ${n}`, [{ label: 'Open', icon: 'arrow-right', kbd: '↵' }, { label: 'Duplicate', icon: 'copy', kbd: '⌘ D', active: true }, { label: 'Move to', icon: 'calendar-clock', sub: true }, { sep: true }, { label: 'Convert to milestone', icon: 'flag', disabled: true }, { sep: true }, { label: 'Delete', icon: 'trash-2', kbd: '⌫', danger: true }])}</div>`),
  },
  {
    id: 'choice', title: 'Checkbox, radio, switch', about: 'Checkboxes pick many, radios pick one, a switch applies at once. The label is part of the hit area.',
    body: () => spec('Checkbox', `<div class="uk-col">${check('Include weekends', 'off')}${check('Skip holidays', 'on')}${check('All subtasks', 'mixed')}${check('Lock baseline', 'on', { focus: true })}${check('Archived', 'off', { disabled: true })}</div>`) +
      spec('Radio', `<div class="uk-col" role="radiogroup" aria-label="Dependency type">${radio('Finish to start', true)}${radio('Start to start', false)}${radio('Finish to finish', false)}${radio('Start to finish', false, { disabled: true })}</div>`) +
      spec('Switch', `<div class="uk-col">${toggle('Auto schedule', true)}${toggle('Show weekends', false)}${toggle('Snap to day', true, { focus: true })}${toggle('Sync calendar', false, { disabled: true })}</div>`),
  },
  {
    id: 'badges', title: 'Badge', about: 'Status badges pair a color with a word, so color is never the only signal. Labels take the 16 item colors.',
    body: () => spec('Neutral, outline, primary', [badge('Draft'), badge('v2.4', 'outline'), badge('New', 'primary')].join('')) +
      spec('Status', [badge('Done', 'success', 'circle-check'), badge('At risk', 'warning', 'triangle-alert'), badge('Blocked', 'danger', 'circle-alert'), badge('In review', 'info', 'dot')].join('')) +
      spec('Item colors', ['blue', 'violet', 'teal', 'orange', 'pink', 'lime'].map((c) => `<span class="fs-badge kb-label" data-style="--_c: var(--fs-item-${c})"><i class="fs-dot"></i>${c[0]!.toUpperCase() + c.slice(1)}</span>`).join('')),
  },
  {
    id: 'tabs', title: 'Tabs', about: 'Tabs switch panels of one object. The active tab is marked by fill, raise, or underline depending on the style.',
    body: (n, wide) => spec('Tabs with a count', tabs(n, [['Overview'], ['Schedule'], ['Resources', '4'], ...(wide ? [['History'] as [string]] : [])], 1), true),
  },
  {
    id: 'toolbar', title: 'Toolbar', about: 'Navigation on the left, view and zoom on the right, one primary action at the end. Separators split groups, not buttons.',
    body: (n, wide) => spec('Scheduler toolbar', toolbar(n, wide), true),
  },
  {
    id: 'calendar', title: 'Calendar', about: 'Weekday header, ISO week numbers, today marked apart from the selection, a range band with rounded ends, muted days outside the month, a disabled holiday.',
    body: (n) => spec('Range, with week numbers', `<div class="fs-pop fs-pop-cal">${calendar({ range: [14, 18], weeks: true, n: `${n}-r` })}</div>`) +
      spec('Single date, caption dropdowns', `<div class="fs-pop fs-pop-cal">${calendar({ single: 22, caption: 'dropdown', n: `${n}-s` })}</div>`) +
      spec('Time list', `<div class="fs-pop fs-pop-times">${timeList('10:00')}</div>`),
  },
  {
    id: 'card', title: 'Card', about: 'Header with title, description and an action; content; a footer for the decisions.',
    body: () => spec('Card', `<article class="fs-card uk-card"><header class="fs-card-head"><div><h3 class="fs-card-title">Q1 platform release</h3><p class="fs-card-desc">Jan 5 to Mar 27, 2027. 48 tasks in 6 phases.</p></div>${btn({ variant: 'ghost', size: 'sm', lead: 'ellipsis', aria: 'Release actions' })}</header>` +
      `<div class="fs-card-body"><div class="uk-meter"><span>Progress</span><b class="is-num">62%</b></div><div class="kb-progress" role="progressbar" aria-label="Release progress" aria-valuenow="62" aria-valuemin="0" aria-valuemax="100"><i data-style="width:62%"></i></div>` +
      `<dl class="uk-facts"><div><dt>Critical path</dt><dd>14 tasks</dd></div><div><dt>Slack</dt><dd class="is-num">3 d</dd></div><div><dt>Owner</dt><dd>${avatar('MK', 'orange', 'xs')} Mina Kang</dd></div></dl></div>` +
      `<footer class="fs-card-foot">${btn({ label: 'Open timeline', variant: 'outline', size: 'sm' })}${btn({ label: 'Share', size: 'sm' })}</footer></article>`),
  },
  {
    id: 'overlay', title: 'Popover, tooltip, dialog', about: 'Popovers hold small forms tied to a spot. Tooltips name a control and its shortcut. Dialogs ask for one decision.',
    body: (n) => spec('Popover', `<div class="fs-pop fs-pop-content"><p class="fs-pop-title">Shift 3 tasks</p><p class="fs-pop-desc">Moves start and finish together, keeping dependencies.</p>${field(n, { id: 'shift', label: 'By', value: '2', suffix: 'working days', mono: true })}<div class="fs-pop-actions">${btn({ label: 'Cancel', variant: 'ghost', size: 'sm' })}${btn({ label: 'Shift tasks', size: 'sm' })}</div></div>`) +
      spec('Tooltip', `<div class="uk-tip-demo">${btn({ variant: 'outline', lead: 'zoom-in', aria: 'Zoom in', state: 'hover' })}<span class="fs-tooltip" role="tooltip">Zoom in ${kbd('⌘', '+')}</span></div>`) +
      spec('Dialog', `<div class="uk-scrim"><div class="fs-dialog" role="dialog" aria-label="Reschedule task ${n}"><header class="fs-dialog-head"><h3 class="fs-card-title">Reschedule task</h3>${btn({ variant: 'ghost', size: 'sm', lead: 'x', aria: 'Close' })}</header><p class="fs-card-desc">FS-142 moves to the next free window. 2 dependent tasks follow.</p>` +
        `${field(n, { id: 'newstart', label: 'New start', value: 'Dec 21, 09:30', trail: 'calendar', mono: true })}<footer class="fs-dialog-foot">${btn({ label: 'Cancel', variant: 'outline' })}${btn({ label: 'Reschedule' })}</footer></div></div>`, true),
  },
  {
    id: 'parts', title: 'Small parts', about: 'Keyboard hints, separators, avatars and the empty state finish the set.',
    body: () => spec('Kbd', `<div class="uk-col"><span class="uk-line">Search ${kbd('⌘', 'K')}</span><span class="uk-line">Today ${kbd('T')}</span><span class="uk-line">Next week ${kbd('⇧', '→')}</span></div>`) +
      spec('Separator', `<div class="uk-col uk-sep-demo"><span>Planned</span><div class="fs-sep" role="separator"></div><div class="uk-line"><span>Actual</span><span class="fs-vsep" role="separator" aria-orientation="vertical"></span><span>Forecast</span></div></div>`) +
      spec('Avatar', `<div class="uk-col"><span class="uk-line">${avatar('MK', 'orange', 'xs')}${avatar('JS', 'blue', 'sm')}${avatar('AL', 'green')}${avatar('RT', 'violet', 'lg')}</span><span class="fs-avatars">${avatar('MK', 'orange')}${avatar('JS', 'blue')}${avatar('AL', 'green')}<span class="fs-avatar is-more" role="img" aria-label="3 more">+3</span></span></div>`) +
      spec('Empty state', `<div class="fs-empty">${icon('inbox', 'fs-empty-icon')}<p class="fs-empty-title">No tasks in this window</p><p class="fs-empty-desc">Widen the dates or clear the owner filter.</p><div class="fs-empty-actions">${btn({ label: 'Clear filter', variant: 'outline', size: 'sm' })}${btn({ label: 'Add task', size: 'sm', lead: 'plus' })}</div></div>`),
  },
];

// ---------------------------------------------------------------------------------------------------------------- page

const link = (ui: string): string => {
  const q = new URLSearchParams(location.search);
  if (ui) q.set('ui', ui); else q.delete('ui');
  return `?${q}`;
};
const header = document.getElementById('uk-head')!;
const presetName = query.get('theme') ?? 'default';
const mode = root.dataset.fsMode ?? 'light';
header.innerHTML = `<div class="uk-brand"><h1>Interface styles</h1><p>${only ? esc(ABOUT[only]) : 'Four interface styles, one set of controls. Colors come from the theme preset; shape, depth and motion come from the style.'}</p></div>` +
  `<nav class="fs-seg uk-nav" aria-label="Interface style">${[['', 'All four'], ...UI_NAMES.map((u) => [u, u[0]!.toUpperCase() + u.slice(1)])].map(([u, t]) =>
    `<a class="fs-seg-item" href="${link(u!)}"${(only ?? '') === u ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>` +
  `<div class="uk-pick"><label class="fs-label" for="uk-theme">Preset</label><div class="fs-field fs-select"><select id="uk-theme">${PRESETS.map((p) => `<option${p.name === presetName ? ' selected' : ''}>${p.name}</option>`).join('')}</select>${icon('chevrons-up-down', 'fs-select-chev')}</div>` +
  `<label class="fs-label" for="uk-mode">Mode</label><div class="fs-field fs-select"><select id="uk-mode">${['light', 'dark', 'dim', 'black'].map((m) => `<option${m === mode ? ' selected' : ''}>${m}</option>`).join('')}</select>${icon('chevrons-up-down', 'fs-select-chev')}</div></div>`;
for (const id of ['uk-theme', 'uk-mode']) {
  document.getElementById(id)!.addEventListener('change', (e) => {
    const q = new URLSearchParams(location.search);
    q.set(id === 'uk-theme' ? 'theme' : 'mode', (e.target as HTMLSelectElement).value);
    location.search = String(q);
  });
}
if (!only) applyUi(header, 'clean');

const main = document.getElementById('uk-main')!;
main.classList.toggle('is-single', !!only);
header.hidden = !!section;
const shown = only ? [only] : [...UI_NAMES];
if (!only) {
  main.insertAdjacentHTML('beforeend', `<div class="uk-row uk-colheads"><span></span>${shown.map((u) => `<div class="uk-colhead"><h2>${u[0]!.toUpperCase() + u.slice(1)}</h2><p>${esc(ABOUT[u])}</p></div>`).join('')}</div>`);
}
for (const s of SECTIONS.filter((s) => !section || s.id === section)) {
  const row = document.createElement('section');
  row.className = 'uk-row';
  row.setAttribute('aria-labelledby', `s-${s.id}`);
  row.innerHTML = `<div class="uk-row-head"><h2 id="s-${s.id}">${esc(s.title)}</h2><p>${esc(s.about)}</p></div>`;
  for (const ui of shown) {
    const cell = document.createElement('div');
    cell.className = 'uk-cell';
    if (!only) applyUi(cell, ui);
    cell.innerHTML = s.body(`${ui}-${s.id}`, !!only);
    row.append(cell);
  }
  main.append(row);
}
// Inline styles go in through CSSOM, which a strict CSP (style-src 'self') allows; a style attribute in markup is blocked.
for (const el of main.querySelectorAll<HTMLElement>('[data-style]')) {
  el.style.cssText = el.dataset.style!;
  el.removeAttribute('data-style');
}
performance.mark('fs:first-render');
