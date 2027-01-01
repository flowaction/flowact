/** What a user writes a formula in: the dialog, the column menu's items for calculated columns, and the pivot panel's list of calculated values. */
import type { AggregateFn, Expression } from '@flowact/data';
import { icon, type IconMap } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import { parseValues, type CalculatedColumn, type CalculatedValue, type Calculation } from '../calculated.ts';
import { screenText, type ColumnSetting } from '../columns.ts';
import { FUNCTION_NAMES, readFormula, TOTAL_NAMES, writeFormula } from '../formula.ts';
import { TOOLS, type Core } from '../grid.ts';
import type { GridPivot } from '../pivot.ts';
import type { Popup } from '../popup.ts';

const STYLE = `
.fs-grid-pop.fs-pop:has(>.fs-formula){width:min(420px,calc(100vw - 16px));max-width:none;max-height:none;overflow:visible}
.fs-formula{display:grid;gap:8px;padding:8px;line-height:1.4}
.fs-formula label{display:grid;gap:4px;font-size:calc(12px * var(--fs-text-scale,1));font-weight:500;color:var(--fs-muted-fg,#6b6b73)}
.fs-formula .fs-field{--_h:var(--fs-control-sm);box-sizing:border-box;height:var(--_h);color:var(--fs-fg,#1f2328);font-size:var(--fs-control-font-size,14px);font-weight:400}
.fs-formula .fs-field>.fs-icon{pointer-events:none}
.fs-formula-at{position:relative}
.fs-formula-at>[role=listbox]{position:absolute;z-index:1;inset-inline:0;top:calc(100% + 2px);box-sizing:border-box;max-height:180px;overflow:auto;padding:4px;border:1px solid var(--fs-border,#e4e4e7);border-radius:var(--fs-radius-field,4px);background:var(--fs-pop-bg,var(--fs-bg,#fff));box-shadow:var(--fs-elev-popover,none);font-weight:400}
.fs-grid-pop .fs-formula-at .fs-item:is(.is-active,:hover){background:var(--fs-item-active-bg,var(--fs-surface-3,#e4e4e7))}
.fs-formula-note{min-height:1.4em;text-align:match-parent;overflow-wrap:anywhere;font-size:calc(13px * var(--fs-text-scale,1))}
.fs-formula-note[data-error]{color:var(--fs-grid-error,var(--fs-danger,#b91c1c))}
.fs-formula-do{display:flex;flex-wrap:wrap;gap:8px}
.fs-formula-values{display:flex;flex-wrap:wrap;gap:4px}
@media (forced-colors:active){.fs-formula-at .is-active{outline:2px solid Highlight;outline-offset:-2px}}
@media (pointer:coarse){.fs-formula :is(input,select){font-size:max(16px,1em)}}
`;
const SAY_MS = 500;
let forms = 0;

interface Ui {
  readonly container: HTMLElement;
  readonly doc: Document;
  readonly pop: Popup;
  readonly icons: IconMap | undefined;
  readonly announce: (text: string) => void;
}
type Draft = Pick<CalculatedColumn, 'header' | 'total'> & { readonly expression?: Expression };
interface Form extends Ui {
  readonly anchor: Element;
  readonly label: string;
  readonly draft: Draft;
  /** The formula is of a pivot value. */
  readonly totals: boolean;
  /** The names of the aggregates, where a total can be chosen. */
  readonly aggregate?: (fn: AggregateFn) => string;
  readonly circular?: (id: string) => boolean;
  /** The value of an expression in the first row; undefined without a row. */
  readonly first?: (e: Expression) => string | undefined;
  readonly save: (made: Draft & { readonly expression: Expression }) => void;
  readonly remove?: (() => void) | undefined;
  /** Runs after the dialog closed without a change. */
  readonly closed: () => void;
}

/** The name or the bracket the caret stands in: from where, whether only columns fit, and the text so far. Null in a text in quotes. */
export function wordAt(text: string, caret: number): { readonly from: number; readonly column: boolean; readonly word: string } | null {
  let open = -1;
  let quoted = false;
  for (let i = 0; i < caret; i++) {
    const c = text[i];
    if (quoted) quoted = c !== '"';
    else if (open >= 0) {
      if (c !== ']') continue;
      if (text[i + 1] === ']' && i + 1 < caret) i++;
      else open = -1;
    } else if (c === '"') quoted = true;
    else if (c === '[') open = i;
  }
  if (quoted) return null;
  if (open >= 0) return { from: open, column: true, word: text.slice(open + 1, caret).replaceAll(']]', ']') };
  const word = /[\p{L}_][\p{L}\p{N}_]*$/u.exec(text.slice(0, caret))?.[0] ?? '';
  return { from: caret - word.length, column: false, word };
}

function openForm<R>(calc: Calculation<R>, f: Form): void {
  const { doc, container, pop, msgs } = { ...f, msgs: calc.msgs };
  adoptStyle(container, STYLE);
  const uid = `fs-formula-${++forms}`;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const field = (label: string, control: HTMLInputElement | HTMLSelectElement): HTMLElement => {
    const row = el('label', '', label);
    const box = el('span', 'fs-field');
    box.append(control);
    if (control instanceof doc.defaultView!.HTMLSelectElement) box.append(icon(container, 'chevron-down', f.icons));
    row.append(box);
    return row;
  };
  const input = (value: string): HTMLInputElement => {
    const i = el('input');
    i.type = 'text';
    i.value = value;
    i.autocomplete = 'off';
    i.spellcheck = false;
    return i;
  };
  const box = el('div', 'fs-formula');
  const name = input(f.draft.header);
  name.maxLength = 200;
  name.dir = 'auto';
  const formula = input(f.draft.expression ? writeFormula(f.draft.expression, calc.names) : '');
  // Operators and brackets keep their order whatever way the page reads.
  formula.dir = 'ltr';
  const list = el('div');
  const note = el('div', 'fs-formula-note');
  note.id = `${uid}-note`;
  note.dir = 'auto';
  list.id = `${uid}-list`;
  list.hidden = true;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', msgs.suggestions);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': list.id, 'aria-describedby': note.id })) formula.setAttribute(k, v);
  const total = el('select');
  if (f.aggregate) for (const t of ['', 'sum', 'avg', 'min', 'max', 'count', 'totals'] as const) total.add(new Option(t === '' ? msgs.noTotal : t === 'totals' ? msgs.fromTotals : f.aggregate(t), t, false, t === (f.draft.total ?? '')));

  const read = () => readFormula(formula.value, calc.names, f.totals, f.circular);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Says what the formula gives or what is wrong with it; a screen reader hears it once the typing rests. */
  const check = (): void => {
    const made = read();
    const bad = 'error' in made;
    const value = bad ? undefined : f.first?.(made.expression);
    const text = bad ? msgs.formulaError(made.error) : value === undefined ? msgs.formulaComplete : msgs.firstRow(value);
    note.textContent = text;
    note.toggleAttribute('data-error', bad && made.error.kind !== 'empty');
    formula.removeAttribute('aria-invalid');
    formula.parentElement!.classList.remove('is-invalid');
    const numeric = !bad && calc.kind(made.expression) === 'number';
    for (const o of total.options) o.disabled = !bad && !numeric && o.value !== '' && o.value !== 'count';
    clearTimeout(timer);
    timer = setTimeout(() => f.announce(text), SAY_MS);
  };

  // The suggestions. `at` is the option the arrows reached, -1 while the focus is in the text alone.
  let offered: readonly { readonly text: string; readonly insert: string }[] = [];
  let at = -1;
  const shut = (): void => {
    list.hidden = true;
    at = -1;
    formula.setAttribute('aria-expanded', 'false');
    formula.removeAttribute('aria-activedescendant');
  };
  const point = (to: number): void => {
    at = to;
    [...list.children].forEach((o, i) => {
      o.classList.toggle('is-active', i === at);
      o.setAttribute('aria-selected', String(i === at));
    });
    list.children[at]?.scrollIntoView({ block: 'nearest' });
    if (at < 0) formula.removeAttribute('aria-activedescendant');
    else formula.setAttribute('aria-activedescendant', `${list.id}-${at}`);
  };
  /** Opens the list for the word at the caret; `all` for an empty word too. */
  const suggest = (all: boolean): void => {
    const where = wordAt(formula.value, formula.selectionStart ?? 0);
    if (!where || (!where.word && !where.column && !all)) return shut();
    const low = where.word.toLowerCase();
    const columns = calc.names.list().filter(([id, n]) => n.toLowerCase().includes(low) && !f.circular?.(id));
    columns.sort(([, a], [, b]) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low)));
    const calls = where.column ? [] : [...new Set([...(f.totals ? TOTAL_NAMES : []), ...FUNCTION_NAMES])].filter((n) => n.toLowerCase().startsWith(low));
    offered = [...columns.map(([id, n]) => ({ text: n, insert: calc.names.write(id) })), ...calls.map((n) => ({ text: `${n}()`, insert: `${n}(` }))];
    if (!offered.length) return shut();
    list.replaceChildren(
      ...offered.map(({ text }, i) => {
        const o = el('div', 'fs-item', text);
        o.id = `${list.id}-${i}`;
        o.dir = 'auto';
        o.setAttribute('role', 'option');
        return o;
      }),
    );
    list.hidden = false;
    formula.setAttribute('aria-expanded', 'true');
    point(-1);
  };
  const take = (i: number): void => {
    const caret = formula.selectionStart ?? 0;
    const where = wordAt(formula.value, caret);
    if (!where || !offered[i]) return;
    // What is left of the name after the caret goes with it.
    const rest = (where.column ? /^(?:[^\][]|\]\])*\]/ : /^[\p{L}\p{N}_]*\(?/u).exec(formula.value.slice(caret))?.[0].length ?? 0;
    formula.setRangeText(offered[i].insert, where.from, caret + rest, 'end');
    shut();
    check();
  };
  list.addEventListener('pointerdown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => take([...list.children].indexOf((e.target as Element).closest('[role=option]')!)));
  formula.addEventListener('input', () => {
    check();
    suggest(false);
  });
  formula.addEventListener('blur', shut);

  let saved = false;
  const save = (): void => {
    const made = read();
    if ('error' in made) {
      const { from, to } = made.error;
      clearTimeout(timer);
      shut();
      formula.setAttribute('aria-invalid', 'true');
      formula.parentElement!.classList.add('is-invalid');
      formula.focus();
      formula.setSelectionRange(from, to);
      note.textContent = msgs.formulaError(made.error);
      note.toggleAttribute('data-error', true);
      return f.announce(note.textContent);
    }
    saved = true;
    pop.close();
    const choice = total.selectedOptions[0];
    f.save({
      header: name.value.trim() || writeFormula(made.expression, calc.names).slice(0, 200),
      expression: made.expression,
      ...(choice && choice.value && !choice.disabled && { total: choice.value as NonNullable<CalculatedColumn['total']> }),
    });
  };
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const listed = e.target === formula && !list.hidden;
    const step = e.target === formula ? ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key] : undefined;
    if (e.key === 'Escape') {
      if (listed) shut();
      else pop.close();
    } else if (step) {
      if (!listed) suggest(true);
      if (!list.hidden) point(at < 0 ? (step > 0 ? 0 : offered.length - 1) : (at + step + offered.length) % offered.length);
    } else if (e.key === 'Enter' && e.target instanceof doc.defaultView!.HTMLInputElement) {
      if (listed && at >= 0 && !e.ctrlKey && !e.metaKey) take(at);
      else save();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  const button = (label: string, variant: string, run: () => void): HTMLElement => {
    const b = el('button', 'fs-btn', label);
    b.type = 'button';
    b.dataset.variant = variant;
    b.dataset.size = 'sm';
    b.addEventListener('click', run);
    return b;
  };
  const acts = el('div', 'fs-formula-do');
  acts.append(button(msgs.saveFormula, 'primary', save), button(msgs.cancelFormula, 'ghost', () => pop.close()));
  if (f.remove)
    acts.append(
      button(msgs.deleteFormula, 'ghost', () => {
        saved = true;
        pop.close();
        f.remove!();
      }),
    );
  const line = field(msgs.formula, formula);
  const place = el('div', 'fs-formula-at');
  // The list stands outside the label, whose text would be read with every option.
  place.append(line, list);
  box.append(field(msgs.formulaName, name), place, note, ...(f.aggregate ? [field(msgs.formulaTotal, total)] : []), acts);
  pop.open(f.anchor, 'dialog', f.label, [box], () => {
    clearTimeout(timer);
    if (!saved) f.closed();
  });
  // Inside the page, as the dialog is wider than the menu it came from.
  const { el: p } = pop;
  const r = p.getBoundingClientRect();
  const page = doc.documentElement;
  const side = p.style.right ? 'right' : 'left';
  const out = side === 'right' ? -r.left : r.right - page.clientWidth;
  if (out > 0) p.style[side] = `${Math.max(0, parseFloat(p.style[side]) - out - 8)}px`;
  if (r.bottom > page.clientHeight) p.style.top = `${Math.max(0, page.clientHeight - r.height - 8)}px`;
  check();
}

/** The items of a column's menu: add one beside it, and for a calculated one edit and remove. */
export function formulaItems<R>(core: Core<R>, calc: Calculation<R>, id: string, anchor: Element): [string, () => void][] {
  if (calc.locked || TOOLS.has(id)) return [];
  const { msgs } = calc;
  const { announce, backToCell, source } = core;
  /** The state now with these calculated columns; `added` gets its place after the column the menu is of. */
  const put = (calculated: readonly CalculatedColumn[], added?: string): void => {
    const { state } = core;
    const columns: ColumnSetting[] = [...state.columns];
    const beside = columns.findIndex((c) => c.id === id);
    // No number of its own, so the column starts as wide as its header.
    if (added) columns.splice(beside + 1, 0, { id: added, width: NaN, pin: columns[beside]?.pin ?? null, hidden: false });
    core.commit({ ...state, columns, calculated });
  };
  const open = (own: CalculatedColumn | undefined): void => {
    let n = 1;
    while (core.defOf(own?.id ?? `calculated-${n}`) && !own) n++;
    const key = own?.id ?? `calculated-${n}`;
    const withIt = (c: CalculatedColumn): readonly CalculatedColumn[] => (own ? calc.columns.map((x) => (x === own ? c : x)) : [...calc.columns, c]);
    openForm(calc, {
      container: core.container,
      doc: core.doc,
      pop: core.pop,
      icons: core.options.icons,
      announce,
      anchor,
      label: own ? msgs.editCalculated : msgs.addCalculated,
      draft: own ?? { header: '' },
      totals: false,
      // A server sends the totals of its rows, and knows none of this column.
      ...(!core.open && { aggregate: core.msgs.aggregate }),
      ...(own && { circular: (x: string) => calc.leadsTo(x, own.id) }),
      first(expression) {
        const row = core.derived.rows.find((r) => r?.kind === 'record');
        const record = row?.kind === 'record' ? source.get(row.id) : undefined;
        if (record === undefined) return undefined;
        const def = calc.tried(withIt({ id: key, header: '', expression }), key);
        return screenText(def, def.value(record), record) || core.msgs.empty;
      },
      save({ header, expression, total }) {
        put(withIt({ id: key, header, expression, ...(total && { total }) }), own ? undefined : key);
        core.focusHead(key);
        announce(msgs.calculatedSaved(header));
      },
      closed: backToCell,
    });
  };
  const own = calc.columns.find((c) => c.id === id);
  const items: [string, () => void][] = [[msgs.addCalculated, () => open(undefined)]];
  if (own)
    items.unshift(
      [msgs.editCalculated, () => open(own)],
      [
        msgs.removeCalculated,
        () => {
          const filtered = core.state.where !== undefined;
          put(calc.columns.filter((c) => c !== own));
          backToCell();
          announce([msgs.calculatedRemoved(own.header), filtered && !core.state.where ? core.msgs.whereRefused : ''].join(' ').trim());
        },
      ],
    );
  return items;
}

/** The pivot panel's calculated values: a button each, which opens its formula, and one that adds another. */
export function valueList<R>(ui: Ui & { readonly calc: () => Calculation<R>; readonly pivot: () => GridPivot; readonly change: (next: GridPivot, said: string) => void }): { readonly el: HTMLElement; draw(): void } {
  const { doc } = ui;
  adoptStyle(ui.container, STYLE);
  const el = doc.createElement('div');
  el.className = 'fs-formula-values';
  el.setAttribute('role', 'group');
  const button = (label: string, icons: readonly Element[], run: (b: HTMLElement) => void): HTMLElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'fs-btn';
    b.dataset.variant = 'outline';
    b.dataset.size = 'xs';
    b.append(...icons, label);
    b.addEventListener('click', () => run(b));
    return b;
  };
  /** Draws the list again and gives the focus to the button of a value, the last one being the add button. */
  const draw = (focus?: number): void => {
    const calc = ui.calc();
    const { msgs } = calc;
    el.setAttribute('aria-label', msgs.calculatedValues);
    const made: readonly CalculatedValue[] = parseValues(ui.pivot().calculated);
    const open = (k: number, anchor: HTMLElement): void => {
      const own = made[k];
      const put = (calculated: readonly CalculatedValue[], said: string, at: number): void => {
        const { calculated: _, ...rest } = ui.pivot();
        ui.change(calculated.length ? { ...rest, calculated } : rest, said);
        draw(at);
      };
      openForm(calc, {
        ...ui,
        anchor,
        label: own ? msgs.editCalculated : msgs.addCalculatedValue,
        draft: own ?? { header: '' },
        totals: true,
        save: ({ header, expression }) => put(own ? made.map((v) => (v === own ? { header, expression } : v)) : [...made, { header, expression }], msgs.calculatedSaved(header), k),
        ...(own && { remove: () => put(made.filter((v) => v !== own), msgs.calculatedRemoved(own.header), Math.min(k, made.length - 1)) }),
        closed: () => anchor.focus({ preventScroll: true }),
      });
    };
    el.replaceChildren(...made.map((v, k) => button(v.header, [], (b) => open(k, b))), button(msgs.addCalculatedValue, [icon(ui.container, 'plus', ui.icons)], (b) => open(made.length, b)));
    if (focus !== undefined) (el.children[focus] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  draw();
  return { el, draw: () => draw() };
}
