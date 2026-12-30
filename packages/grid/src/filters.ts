import type { ColumnFilter, FilterSupport } from '@flowact/data';
import type { DateGrid, DateGridContext } from '@flowact/time-editor';
import { icon, type IconMap } from '@flowact/time-editor/icons';
import type { ColumnDef } from './columns.ts';
import type { GridMessages } from './messages.ts';

const TEXT_OPS = ['contains', 'equals', 'startsWith'] as const;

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
.fs-grid-ffield [type=number]{appearance:textfield}
.fs-grid-ffield ::-webkit-inner-spin-button{appearance:none}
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
.fs-grid-op>select{flex:none;width:auto;margin:0;padding:0;color:inherit;font-size:12px}
.fs-grid-op>.fs-icon.fs-select-chev{margin-inline-start:-2px}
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
 * With `ops`, a text column offers only those operators, and a date column keeps a blank `current` only when they hold
 * `'blank'`. Every control has the `fs-grid-fedit` class. With `dates`, a date column's two inputs share one
 * two-month range date grid, its popover after the group.
 */
export function filterEditors<R>(host: Element, def: ColumnDef<R>, current: ColumnFilter | undefined, change: (f: ColumnFilter) => void, pick: (button: HTMLButtonElement) => void, msgs: Required<GridMessages>, ops?: readonly FilterSupport[], icons?: IconMap, dates?: FilterDateGrid): HTMLElement[] {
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
  /** The group around `parts`, its clear button emptying `inputs` and sending `empty`. */
  const group = (lead: Element, parts: readonly Element[], inputs: readonly (HTMLInputElement | HTMLSelectElement)[], empty: () => void): HTMLElement => {
    const field = doc.createElement('span');
    field.className = 'fs-field fs-grid-ffield';
    const clear = editor('button', msgs.clearFilter(name));
    clear.type = 'button';
    clear.className += ' fs-btn fs-grid-fclear';
    clear.dataset['variant'] = 'ghost';
    clear.dataset['size'] = 'xs';
    clear.dataset['icon'] = '';
    clear.append(icon(host, 'x', icons));
    const sync = (): void => {
      clear.hidden = inputs.every((i) => i.value === '');
    };
    clear.addEventListener('click', () => {
      for (const i of inputs) i.value = '';
      sync();
      empty();
      inputs[0]?.focus();
    });
    for (const i of inputs) i.addEventListener('input', sync);
    sync();
    field.append(lead, ...parts, clear);
    return field;
  };
  const filterIcon = (): SVGSVGElement => icon(host, 'filter', icons);
  const chevron = (): SVGSVGElement => {
    const svg = icon(host, 'chevron-down', icons);
    svg.classList.add('fs-select-chev');
    return svg;
  };
  const sep = (): HTMLElement => {
    const s = doc.createElement('span');
    s.className = 'fs-field-sep';
    return s;
  };
  switch (def.type ?? 'text') {
    case 'text': {
      const f = current?.kind === 'text' ? current : undefined;
      const op = editor('select', msgs.filterOperator(name));
      for (const value of TEXT_OPS) if (!ops || ops.includes(value)) op.add(new Option(msgs.operator(value), value));
      op.value = f?.op ?? op.options[0]?.value ?? 'contains';
      const q = input('text', msgs.filter(name), f?.value ?? '', msgs.filterPlaceholder);
      const emit = (): void => change({ kind: 'text', op: op.value as (typeof TEXT_OPS)[number], value: q.value });
      const lead = doc.createElement('span');
      lead.className = 'fs-grid-op';
      lead.append(filterIcon(), op, chevron());
      op.addEventListener('change', emit);
      q.addEventListener('input', emit);
      return [group(lead, [q], [q], emit)];
    }
    case 'number': {
      const f = current?.kind === 'number' ? current : undefined;
      const lo = input('number', msgs.minimum(name), f?.min?.toString() ?? '', '≥');
      const hi = input('number', msgs.maximum(name), f?.max?.toString() ?? '', '≤');
      const emit = (): void =>
        change({
          kind: 'number',
          ...(Number.isNaN(lo.valueAsNumber) ? {} : { min: lo.valueAsNumber }),
          ...(Number.isNaN(hi.valueAsNumber) ? {} : { max: hi.valueAsNumber }),
        });
      lo.addEventListener('input', emit);
      hi.addEventListener('input', emit);
      return [group(filterIcon(), [lo, sep(), hi], [lo, hi], emit)];
    }
    case 'date': {
      const f = current?.kind === 'date' ? current : undefined;
      const lo = input('date', msgs.from(name), f?.from ?? '');
      const hi = input('date', msgs.to(name), f?.to ?? '');
      const between: HTMLElement[] = [lo, sep(), hi];
      // The column menu sets a blank filter, and only then does the cell show this select, in the dates' place, so
      // the dates never give up width to it. '' is between the dates; the clear button, emptying it, picks that back.
      const op = current?.kind === 'blank' && (!ops || ops.includes('blank')) ? editor('select', msgs.filterOperator(name)) : null;
      const opParts: Element[] = [];
      const show = (): void => {
        if (!op) return;
        for (const el of between) el.hidden = !!op.value;
        for (const el of opParts) el.toggleAttribute('hidden', !op.value);
      };
      const emit = (): void => {
        show();
        change(op?.value ? { kind: 'blank', blank: op.value === 'blank' } : { kind: 'date', ...(lo.value ? { from: lo.value } : {}), ...(hi.value ? { to: hi.value } : {}) });
      };
      if (op) {
        op.add(new Option(msgs.dateRange, ''));
        op.add(new Option(msgs.noDate, 'blank'));
        op.add(new Option(msgs.hasDate, 'filled'));
        op.value = current?.kind === 'blank' && current.blank ? 'blank' : 'filled';
        op.addEventListener('change', () => {
          emit();
          if (!op.value) lo.focus();
        });
        opParts.push(op, chevron());
      }
      lo.addEventListener('input', emit);
      hi.addEventListener('input', emit);
      const field = group(filterIcon(), [...opParts, ...between], op ? [lo, hi, op] : [lo, hi], emit);
      if (dates) {
        const [button, ...rest] = dates.dateGrid({ ...dates, input: lo, label: name, weekNumbering: undefined, icons, id: `fs-grid-fdate${++serial}`, range: { end: hi, months: 2 } });
        button!.classList.add('fs-grid-fedit');
        button!.tabIndex = -1;
        between.push(button!);
        field.append(button!);
        // The grid's own keys (Tab between the cell's editors, Escape to the cell) stay out of the open grid.
        for (const el of rest) el.addEventListener('keydown', (e) => e.stopPropagation());
        show();
        return [field, ...rest];
      }
      show();
      return [field];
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
