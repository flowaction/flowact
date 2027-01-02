import type { BucketUnit, ColumnFilter, FilterSupport } from '@flowact/data';
import type { DateGrid, DateGridContext } from '@flowact/time-editor';
import { icon, type IconMap } from '@flowact/time-editor/icons';
import { COMPARE_OPS, TEXT_OPS, type ColumnDef, type LocalRead } from './columns.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';

const NEGATED: ReadonlySet<string> = new Set(['notContains', 'notEquals']);
/** The moving ranges a date filter offers: unit, first and last cell counted from the one that holds today. */
const RELATIVE: readonly (readonly [BucketUnit, number, number])[] = [
  ['day', 0, 0], ['day', -1, -1], ['day', 1, 1],
  ['week', 0, 0], ['week', -1, -1], ['week', 1, 1],
  ['month', 0, 0], ['month', -1, -1], ['month', 1, 1],
  ['quarter', 0, 0], ['year', 0, 0],
  ['day', -6, 0], ['day', -29, 0], ['day', 0, 6], ['day', 0, 29],
];
/** An operator that is a whole filter with no value beside it: empty, not empty, and a moving range. */
const isWhole = (op: string): boolean => op === 'blank' || op === 'filled' || op.includes(':');

/** The smallest a target may be with a mouse (WCAG 2.5.8). */
const TARGET_PX = 24;

/**
 * The filter group fitted to a grid row, for `FIELD_CSS` and `BASE_CSS` of @flowact/ui-css: xs height, at most the
 * row less 6px (control xs outside a grid) and at least 20px, which a 12px line needs. In a cell narrower than 15em a
 * text column's operator select lies over its icon and chevron, which then show alone. A number group narrower than
 * 7em, and a date group narrower than 14em, drop the icon (a date group its picker marks too) for the inputs.
 */
export const FILTER_STYLE = `.fs-field.fs-grid-ffield{--_h:clamp(20px,var(--fs-control-xs),calc(var(--fs-grid-rh,999px) - 6px));--_shadow:0 0 #0000;flex:1 1 0;box-sizing:border-box;min-width:0;height:var(--_h);gap:6px;padding:0;padding-inline:8px 4px;font-size:calc(var(--fs-control-font-size) - 1px);font-weight:400;line-height:normal}
.fs-grid-ffield .fs-icon,.fs-grid-ffield>.fs-btn .fs-icon{width:14px;height:14px}
.fs-grid-ffield input{text-overflow:ellipsis}
.fs-grid-ffield ::-webkit-calendar-picker-indicator{margin:0;padding:0;opacity:.6}
.fs-grid-ffield ::-webkit-datetime-edit{padding:0}
.fs-grid-ffield .fs-field-sep{height:12px}
.fs-grid-ffield>.fs-btn{--_h:18px;position:relative;box-sizing:border-box;margin-inline-end:-1px;color:var(--fs-muted-fg)}
/* WCAG 2.5.8. The group is as high as the row allows and its border takes 1px off each side, which leaves the
   controls under 24px with a mouse. An input and a select draw no box of their own in the group, so they take the
   border back and nothing drawn moves. A button draws its pill, so it keeps the size it draws and grows by a box
   that is not drawn, into the padding of the group, where no other target is. The box is an ::after: the ::before of
   .fs-btn is the hover layer, which is drawn and does not take pointer events. The operator group grows with its
   select, which lies over it in a narrow cell: the two are one target, and grid-preset-fit.test.mjs holds them equal. */
.fs-grid-ffield :is(.fs-grid-fedit:not(.fs-btn),.fs-grid-op){min-height:${TARGET_PX}px}
.fs-grid-ffield>.fs-btn::after{content:'';position:absolute;left:50%;top:50%;width:${TARGET_PX}px;height:${TARGET_PX}px;translate:-50% -50%}
.fs-grid-ffield [hidden]{display:none}
.fs-grid-ffield.fs-select{padding-inline-end:6px}
.fs-grid-ffield.fs-select>span{flex:1;text-align:start}
.fs-grid-op{position:relative;display:inline-flex;flex:none;align-items:center;gap:4px;align-self:center;padding-inline-end:7px;color:var(--fs-muted-fg)}
/* The operator group is a target and can be higher than the inside of its field: it sits in the middle, so its icons
   do too, and its line is as high as the inside. */
.fs-grid-op::after{content:'';position:absolute;top:50%;inset-inline-end:0;height:calc(var(--_h) - 2px);translate:0 -50%;border-inline-end:1px solid var(--fs-border);pointer-events:none}
.fs-grid-op>select{flex:none;width:auto;field-sizing:content;margin:0;padding:0;color:inherit;font-size:12px}
.fs-grid-op>.fs-icon.fs-select-chev{margin-inline-start:-2px}
/* An operator with no value beside it has the cell to itself, so its text shows in a narrow one too. */
.fs-grid-ffield[data-alone]>.fs-grid-op{flex:1;min-width:0;padding-inline-end:0}
.fs-grid-ffield[data-alone]>.fs-grid-op::after{display:none}
.fs-grid-ffield[data-alone]>.fs-grid-op>select{position:static;flex:1;width:0;min-width:0;opacity:1}
@container (max-width:15em){.fs-grid-op>select{position:absolute;inset:0;width:100%;opacity:0}}
@container (max-width:7em){.fs-grid-ffield:not(.fs-select)>.fs-icon:first-child{display:none}}
@container (max-width:14em){.fs-grid-ffield:has([type=date])>.fs-icon:first-child,.fs-grid-ffield [type=date]::-webkit-calendar-picker-indicator{display:none}}`;

/** A grid's `dateGrid` for its date filters, with what the grid shows from the grid's options. */
export type FilterDateGrid = { readonly dateGrid: DateGrid } & Pick<DateGridContext, 'calendar' | 'locale' | 'calendarSystem' | 'weekStart' | 'messages' | 'zone'>;

let serial = 0;

/** Names the set filter button after its current selection: its label span shows the summary. */
export function labelSetButton(button: HTMLButtonElement, header: string, f: ColumnFilter | undefined, msgs: Required<GridMessages>): void {
  const summary = msgs.setFilter(f?.kind === 'set' ? f.values.length : null);
  button.querySelector('span')!.textContent = summary;
  button.setAttribute('aria-label', msgs.setFilterName(header, summary));
}

/**
 * The editors of one header filter cell, filled from `current`, as one input group (xs):
 * a leading filter icon, the inputs, and a clear button shown while the filter has a value. A text column's operator
 * select sits on the icon; a number or date column's two bounds share the group across a separator. A set column gets
 * a select trigger that calls `pick`. `change` gets every edit, inactive filters included (the state drops those).
 * With `ops`, only those operators are offered. A number or date column shows its operators with `choose`, or when
 * `current` is none of two bounds. `plain` leaves out the negated ones, for a host with a negation of its own. Every
 * control has the `fs-grid-fedit` class. With `dates`, a date column's two inputs share one two-month range date grid,
 * its popover after the group. `read` reads and writes the numbers, as in the cells. A text it does not take is marked and
 * filters nothing: the last filter stays while it is typed, and goes when it is left that way.
 */
export function filterEditors<R>(host: Element, def: ColumnDef<R>, current: ColumnFilter | undefined, change: (f: ColumnFilter) => void, pick: (button: HTMLButtonElement) => void, msgs: Required<GridMessages>, read: LocalRead, ops?: readonly FilterSupport[], icons?: IconMap, dates?: FilterDateGrid, choose = false, plain = false): HTMLElement[] {
  const doc = host.ownerDocument;
  const editor = <K extends 'input' | 'select' | 'button'>(tag: K, label: string): HTMLElementTagNameMap[K] => {
    const el = doc.createElement(tag);
    el.className = 'fs-grid-fedit';
    el.tabIndex = -1;
    el.setAttribute('aria-label', label);
    return el;
  };
  const input = (type: string, label: string, value: string, placeholder = ''): HTMLInputElement => {
    const el = editor('input', label);
    el.type = type;
    el.value = value;
    el.placeholder = placeholder;
    return el;
  };
  const name = def.header;
  const filterIcon = (): SVGSVGElement => icon(host, 'filter', icons);
  const chevron = (): SVGSVGElement => {
    const svg = icon(host, 'chevron-down', icons);
    svg.classList.add('fs-select-chev');
    return svg;
  };
  const takes = (kind: FilterSupport): boolean => !ops || ops.includes(kind);
  /** The operator select on the filter icon, offering `choices` by value and text. */
  const operator = (choices: readonly (readonly [string, string])[], value: string): { readonly op: HTMLSelectElement; readonly lead: HTMLElement } => {
    const op = editor('select', msgs.filterOperator(name));
    for (const [v, text] of choices) op.add(new Option(text, v, false, v === value));
    const lead = doc.createElement('span');
    lead.className = 'fs-grid-op';
    lead.append(filterIcon(), op, chevron());
    return { op, lead };
  };
  const blanks = (empty: string, rest: string): readonly (readonly [string, string])[] => (takes('blank') ? [['blank', empty], ['filled', rest]] : []);
  /**
   * The group of `lead`, `fields` and a clear button. `emit` sends the filter as the controls stand. An operator that
   * takes no value of its own hides the fields and is the whole filter, so the clear button goes back to the first one.
   * `fields` past the first `one` are those of a second bound, which only the operator '' has.
   */
  const group = (lead: Element, fields: HTMLElement[], emit: (e?: Event) => void, op?: HTMLSelectElement, one = fields.length): HTMLElement => {
    const field = doc.createElement('span');
    field.className = 'fs-field fs-grid-ffield';
    const inputs = fields.filter((f): f is HTMLInputElement => f.localName === 'input');
    const clear = editor('button', msgs.clearFilter(name));
    clear.type = 'button';
    clear.className += ' fs-btn fs-grid-fclear';
    clear.dataset['variant'] = 'ghost';
    clear.dataset['size'] = 'xs';
    clear.dataset['icon'] = '';
    clear.append(icon(host, 'x', icons));
    const sync = (): void => {
      const alone = op !== undefined && isWhole(op.value);
      field.toggleAttribute('data-alone', alone);
      fields.forEach((f, i) => (f.hidden = alone || (i >= one && !!op?.value)));
      clear.hidden = !alone && inputs.every((i) => i.hidden || i.value === '');
    };
    const send = (e?: Event): void => {
      sync();
      emit(e);
    };
    clear.addEventListener('click', () => {
      for (const i of inputs) i.value = '';
      if (op && isWhole(op.value)) op.selectedIndex = 0;
      send();
      inputs[0]?.focus();
    });
    for (const i of inputs) i.addEventListener('input', send);
    op?.addEventListener('change', send);
    field.append(lead, ...fields, clear);
    sync();
    return field;
  };
  const sep = (): HTMLElement => {
    const s = doc.createElement('span');
    s.className = 'fs-field-sep';
    return s;
  };
  const blankOf = (op: string): ColumnFilter => ({ kind: 'blank', blank: op === 'blank' });
  const held = current?.kind === 'blank' ? (current.blank ? 'blank' : 'filled') : undefined;
  switch (def.type ?? 'text') {
    case 'text': {
      const f = current?.kind === 'text' ? current : undefined;
      const choices = TEXT_OPS.filter((v) => takes(v) && !(plain && NEGATED.has(v) && v !== f?.op)).map((v) => [v, msgs.operator(v) ?? DEFAULT_MESSAGES.operator(v)] as const);
      const { op, lead } = operator([...choices, ...blanks(msgs.isBlank, msgs.isNotBlank)], f?.op ?? held ?? choices[0]?.[0] ?? '');
      const q = input('text', msgs.filter(name), f?.value ?? '', msgs.filterPlaceholder);
      return [group(lead, [q], () => change(isWhole(op.value) ? blankOf(op.value) : { kind: 'text', op: op.value as (typeof TEXT_OPS)[number], value: q.value }), op)];
    }
    case 'number': {
      const f = current?.kind === 'number' ? current : undefined;
      const c = current?.kind === 'compare' ? current : undefined;
      const choices = [
        ...(takes('compare') ? COMPARE_OPS.filter((v) => !(plain && NEGATED.has(v) && v !== c?.op)).map((v) => [v, msgs.compareNumber(v)] as const) : []),
        ...blanks(msgs.isBlank, msgs.isNotBlank),
      ];
      const { op, lead } = choices.length && (choose || c || held) ? operator([['', msgs.numberRange], ...choices], c?.op ?? held ?? '') : { op: undefined, lead: filterIcon() };
      const number = (label: string, n: number | undefined, placeholder?: string): HTMLInputElement => {
        const el = input('text', label, n === undefined ? '' : read.write(n), placeholder);
        el.inputMode = 'decimal';
        el.autocomplete = 'off';
        return el;
      };
      const lo = number('', c?.value ?? f?.min);
      const hi = number(msgs.maximum(name), f?.max, '≤');
      /** The number in `el`, NaN for a text that is none, which is marked. */
      const entered = (el: HTMLInputElement): number | undefined => {
        const n = el.value.trim() === '' ? undefined : (read.number(el.value, def) ?? Number.NaN);
        const wrong = Number.isNaN(n);
        el.title = wrong ? msgs.notNumber(el.value) : '';
        if (wrong) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
        return n;
      };
      // One field is the lower bound and the value an operator compares with, so what was typed stays when that changes.
      const label = (): void => {
        lo.setAttribute('aria-label', op?.value ? msgs.filter(name) : msgs.minimum(name));
        lo.placeholder = op?.value ? '' : '≥';
      };
      label();
      op?.addEventListener('change', label);
      const emit = (e?: Event): void => {
        if (op && isWhole(op.value)) return change(blankOf(op.value));
        const [min, max] = [entered(lo), op?.value ? undefined : entered(hi)];
        if (e?.type === 'input' && (Number.isNaN(min) || Number.isNaN(max))) return;
        const bound = (key: 'min' | 'max', n: number | undefined) => (n === undefined || Number.isNaN(n) ? {} : { [key]: n });
        if (op?.value) change(min === undefined || Number.isNaN(min) ? { kind: 'number' } : { kind: 'compare', op: op.value as (typeof COMPARE_OPS)[number], value: min });
        else change({ kind: 'number', ...bound('min', min), ...bound('max', max) });
      };
      for (const el of [lo, hi]) el.addEventListener('change', () => el.hasAttribute('aria-invalid') && emit());
      return [group(lead, [lo, sep(), hi], emit, op, 1)];
    }
    case 'date': {
      const f = current?.kind === 'date' ? current : undefined;
      const r = current?.kind === 'relative' ? current : undefined;
      const lo = input('date', msgs.from(name), f?.from ?? '');
      const hi = input('date', msgs.to(name), f?.to ?? '');
      const fields: HTMLElement[] = [lo, sep(), hi];
      // The select shows once the column menu asked for it or the filter is none of two dates, so the dates of any
      // other cell never give up width to it. '' is between the dates; the clear button picks that back.
      const mine = r && RELATIVE.every((c) => c.join() !== [r.unit, r.from, r.to].join()) ? [[r.unit, r.from, r.to] as const] : [];
      const { op, lead } =
        choose || r || (held && takes('blank'))
          ? operator(
              [['', msgs.dateRange], ...[...mine, ...RELATIVE].map(([unit, from, to]) => [`${unit}:${from}:${to}`, msgs.relativeDates(unit, from, to)] as const), ...blanks(msgs.noDate, msgs.hasDate)],
              r ? `${r.unit}:${r.from}:${r.to}` : (held ?? ''),
            )
          : { op: undefined, lead: filterIcon() };
      const emit = (): void => {
        const [unit, from, to] = op?.value.split(':') ?? [];
        if (to !== undefined) change({ kind: 'relative', unit: unit as BucketUnit, from: Number(from), to: Number(to) });
        else change(unit ? blankOf(unit) : { kind: 'date', ...(lo.value ? { from: lo.value } : {}), ...(hi.value ? { to: hi.value } : {}) });
      };
      /** Back between the two dates: focus goes to them, and a select nobody asked for gives them its width. */
      const between = (field: HTMLElement): HTMLElement => {
        const back = (): void => {
          if (!op || op.value) return;
          lo.focus();
          if (!choose) lead.replaceWith(filterIcon());
        };
        op?.addEventListener('change', back);
        field.querySelector('.fs-grid-fclear')!.addEventListener('click', back);
        return field;
      };
      if (!dates) return [between(group(lead, fields, emit, op))];
      const [button, ...rest] = dates.dateGrid({ ...dates, input: lo, label: name, weekNumbering: undefined, icons, id: `fs-grid-fdate${++serial}`, range: { end: hi, months: 2 } });
      button!.classList.add('fs-grid-fedit');
      button!.tabIndex = -1;
      const field = between(group(lead, [...fields, button!], emit, op));
      // The button ends the group, after the clear button.
      field.append(button!);
      // The grid's own keys (Tab between the cell's editors, Escape to the cell) stay out of the open grid.
      for (const el of rest) el.addEventListener('keydown', (e) => e.stopPropagation());
      return [field, ...rest];
    }
    case 'set': {
      const b = editor('button', '');
      b.type = 'button';
      b.className += ' fs-field fs-select fs-grid-ffield';
      b.setAttribute('aria-haspopup', 'dialog');
      b.append(filterIcon(), doc.createElement('span'), chevron());
      labelSetButton(b, name, current, msgs);
      b.addEventListener('click', () => pick(b));
      return [b];
    }
  }
}
