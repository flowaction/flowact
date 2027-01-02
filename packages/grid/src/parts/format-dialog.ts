/** The dialog for the formatting rules of one column: their list, each with what it looks like, and a form for a new one. */
import type { ColumnFilter, Scalar } from '@flowact/data';
import { icon } from '@flowact/time-editor/icons';
import { adoptStyle } from '../adopt-style.ts';
import { isActive, localRead, optionText } from '../columns.ts';
import { filterEditors } from '../filters.ts';
import { MAX_RULES, paintCss, TONE_NAMES, type FormatColor, type FormatDialog, type FormatDialogHost, type FormatRule, type FormatRulesDialog, type FormatTone } from '../format-rules.ts';
import { DEFAULT_FORMAT_DIALOG_MESSAGES, DEFAULT_FORMAT_MESSAGES } from '../messages.ts';

const STYLE = `
.fs-grid-pop.fs-pop:has(>.fs-format){width:min(400px,calc(100vw - 16px));max-width:none;max-height:min(640px,calc(100dvh - 16px))}
.fs-format{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:8px;line-height:1.4}
.fs-format-list,.fs-format-form{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0;padding:0;border:0;min-width:0;list-style:none}
.fs-format-list>li{display:flex;align-items:center;gap:4px}
.fs-format-list>li>span:last-of-type{flex:1;min-width:0;margin-inline-start:4px;overflow-wrap:anywhere}
.fs-format-form>legend{margin-bottom:8px;padding:0;font-weight:600}
.fs-format label{display:grid;gap:4px;min-width:0;font-size:calc(12px * var(--fs-text-scale,1));font-weight:500;color:var(--fs-muted-fg,#6b6b73)}
.fs-format .fs-field{--_h:var(--fs-control-sm);box-sizing:border-box;min-width:0;height:var(--_h);color:var(--fs-fg,#1f2328);font-size:var(--fs-control-font-size,14px);font-weight:400}
.fs-format .fs-field:has([multiple]){height:auto}
.fs-format .fs-field>.fs-icon{pointer-events:none}
.fs-format-look{flex:none;box-sizing:border-box;width:48px;height:24px;border:1px solid var(--fs-border,#e4e4e7);border-radius:4px;color:var(--fs-fg,#1f2328);font-size:12px;line-height:22px;text-align:center}
.fs-format-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end}
.fs-format-row>*{flex:1 1 120px}
.fs-format-do{display:flex;flex-wrap:wrap;gap:8px}
.fs-format-note{color:var(--fs-grid-error,var(--fs-danger,#b91c1c))}
.fs-format-note:empty{display:none}
.fs-format [aria-disabled=true]{opacity:.4}
@media (pointer:coarse){.fs-format :is(input,select){font-size:max(16px,1em)}}
`;

type Kind = Parameters<typeof DEFAULT_FORMAT_DIALOG_MESSAGES.formatKindName>[0];
const COUNT = 10;
const MAX_COUNT = 1000;

/** A rule's look beside its text. */
const sample = (rule: FormatRule): string => {
  if (rule.kind === 'scale') return `linear-gradient(to right,${rule.colors.map((c) => paintCss([c])).join()})`;
  return rule.kind === 'bar' ? `linear-gradient(to right,${paintCss([rule.color])} 70%,transparent 70%)` : paintCss([rule.color]);
};

function open<R>({ core, part, key, def, anchor, text }: FormatDialogHost<R>): void {
  const { announce, container, doc, pop } = core;
  const msgs = { ...DEFAULT_FORMAT_MESSAGES, ...DEFAULT_FORMAT_DIALOG_MESSAGES, ...core.msgs };
  adoptStyle(container, STYLE);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', words = ''): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    e.textContent = words;
    return e;
  };
  const button = (label: string, variant: string, run: () => void): HTMLButtonElement => {
    const b = el('button', 'fs-btn', label);
    b.type = 'button';
    b.dataset.variant = variant;
    b.dataset.size = 'sm';
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') run();
    });
    return b;
  };
  const field = (label: string, control: HTMLInputElement | HTMLSelectElement): HTMLElement => {
    const row = el('label', '', label);
    const box = el('span', 'fs-field');
    box.append(control);
    if (control instanceof doc.defaultView!.HTMLSelectElement && !control.multiple) box.append(icon(container, 'chevron-down', core.options.icons));
    row.append(box);
    return row;
  };
  const select = <T extends string>(all: readonly (readonly [T, string])[], now: T): HTMLSelectElement => {
    const s = el('select');
    for (const [value, name] of all) s.add(new Option(name, value, false, value === now));
    return s;
  };
  const nameOf = (rule: FormatRule): string => rule.name ?? (rule.kind === 'scale' || rule.kind === 'bar' || rule.color.startsWith('#') ? text(rule) : msgs.formatCell(msgs.formatTone(rule.color as FormatTone), text(rule)));

  const list = el('ul', 'fs-format-list');
  list.setAttribute('aria-label', msgs.formatRulesOf(def.header));
  /** Puts the column's rules in this order, in the places its rules had among those of the others. */
  const put = (next: readonly FormatRule[]): void => {
    const rest = [...next];
    const all = part.rules.flatMap((r) => (r.col === key ? rest.splice(0, 1) : [r]));
    const { formatRules: _, ...state } = core.state;
    const rules = [...all, ...rest];
    core.commit(rules.length ? { ...state, formatRules: rules } : state);
    draw();
  };
  const draw = (): void => {
    const own = part.rulesOf(key);
    list.replaceChildren(
      ...own.map((rule, i) => {
        const row = el('li');
        const look = el('span', 'fs-format-look', rule.kind === 'scale' || rule.kind === 'bar' ? '' : '123');
        look.setAttribute('aria-hidden', 'true');
        look.style.background = sample(rule);
        const said = el('span', '', nameOf(rule));
        said.dir = 'auto';
        const act = (kind: 'earlier' | 'later' | 'delete', drawn: 'arrow-up' | 'arrow-down' | 'x', off: boolean, run: () => void): HTMLButtonElement => {
          const b = button('', 'ghost', run);
          b.dataset.icon = '';
          b.dataset.act = kind;
          b.append(icon(container, drawn, core.options.icons));
          b.setAttribute('aria-label', msgs.formatAct(kind, nameOf(rule)));
          if (off) b.setAttribute('aria-disabled', 'true');
          return b;
        };
        const focus = (at: number, kind: string): void => (list.children[at]?.querySelector<HTMLElement>(`[data-act=${kind}]`) ?? kinds).focus();
        const move = (to: number, kind: 'earlier' | 'later'): void => {
          put(own.flatMap((r) => (r === rule ? [] : [r])).toSpliced(to, 0, rule));
          focus(to, kind);
          announce(msgs.formatSaid('moved', nameOf(rule), to + 1, own.length));
        };
        row.append(
          look,
          said,
          act('earlier', 'arrow-up', i === 0, () => move(i - 1, 'earlier')),
          act('later', 'arrow-down', i === own.length - 1, () => move(i + 1, 'later')),
          act('delete', 'x', false, () => {
            put(own.filter((r) => r !== rule));
            focus(Math.min(i, own.length - 2), 'delete');
            announce(msgs.formatSaid('deleted', nameOf(rule), i + 1, own.length - 1));
          }),
        );
        return row;
      }),
    );
    if (!own.length) list.append(el('li', '', msgs.formatNoRules));
  };

  const numeric = def.type === 'number' && (!core.open || core.pivot !== undefined);
  const kinds = select<Kind>((numeric ? (['match', 'largest', 'smallest', 'over', 'under', 'scale', 'bar'] as const) : (['match'] as const)).map((k) => [k, msgs.formatKindName(k)]), 'match');
  const form = el('fieldset', 'fs-format-form');
  const what = el('div', 'fs-format-row');
  const look = el('div', 'fs-format-row');
  const name = el('input');
  name.type = 'text';
  name.maxLength = 200;
  name.dir = 'auto';
  name.autocomplete = 'off';
  const note = el('div', 'fs-format-note');
  const tones = TONE_NAMES.map((t) => [t, msgs.formatTone(t)] as const);
  let filter: ColumnFilter | undefined;
  const count = el('input');
  count.type = 'number';
  count.min = '1';
  count.max = String(MAX_COUNT);
  count.value = String(COUNT);
  let chosen: HTMLSelectElement[] = [];
  /** The fields of the kind chosen. */
  const fields = (): void => {
    const kind = kinds.value as Kind;
    note.textContent = '';
    filter = undefined;
    if (kind === 'match' && def.options?.length) {
      const box = el('select');
      box.multiple = true;
      box.size = Math.min(4, def.options.length);
      const values: readonly Scalar[] = def.options;
      for (const v of values) box.add(new Option(optionText(def, v), String(v)));
      box.addEventListener('change', () => (filter = { kind: 'set', values: values.filter((_, i) => box.options[i]?.selected === true) }));
      what.replaceChildren(field(core.msgs.filter(def.header), box));
    } else if (kind === 'match') {
      what.replaceChildren(...filterEditors(container, def, undefined, (f) => (filter = f), () => {}, core.msgs, localRead(core.options), undefined, core.options.icons, undefined, true));
      // In a header filter cell the grid moves the focus between them; here they are tab stops of their own.
      for (const c of what.querySelectorAll<HTMLElement>('.fs-grid-fedit')) c.tabIndex = 0;
    } else what.replaceChildren(...(kind === 'largest' || kind === 'smallest' ? [field(msgs.formatCount, count)] : []));
    if (kind === 'scale') {
      const none = ['none', msgs.formatNoTone] as const;
      chosen = [select<string>([none, ...tones], 'none'), select<string>([['', msgs.formatNoMiddle], none, ...tones], ''), select<string>([none, ...tones], 'info')];
      look.replaceChildren(...(['smallest', 'middle', 'largest'] as const).map((place, i) => field(msgs.formatMeaningAt(place), chosen[i]!)));
    } else {
      chosen = [select<string>(tones, kind === 'bar' ? 'info' : 'danger')];
      look.replaceChildren(field(msgs.formatMeaning, chosen[0]!));
    }
  };
  kinds.addEventListener('change', fields);

  const refuse = (why: 'value' | 'count' | 'many', at?: HTMLElement | null): void => {
    note.textContent = msgs.formatRefused(why, why === 'count' ? MAX_COUNT : MAX_RULES);
    announce(note.textContent);
    at?.focus();
  };
  const add = (): void => {
    const kind = kinds.value as Kind;
    const head = { col: key, ...(name.value.trim() && { name: name.value.trim() }) };
    const color = chosen[0]!.value as FormatColor;
    if (part.rules.length >= MAX_RULES) return refuse('many');
    let rule: FormatRule;
    if (kind === 'match') {
      if (!filter || !isActive(filter)) return refuse('value', what.querySelector<HTMLElement>('input,select'));
      rule = { ...head, kind, filter, color };
    } else if (kind === 'largest' || kind === 'smallest') {
      const n = Number(count.value);
      if (!Number.isInteger(n) || n < 1 || n > MAX_COUNT) return refuse('count', count);
      rule = { ...head, kind: 'rank', count: n, ...(kind === 'smallest' && { pick: kind }), color };
    } else if (kind === 'over' || kind === 'under') rule = { ...head, kind: 'average', side: kind, color };
    else if (kind === 'scale') rule = { ...head, kind, colors: chosen.flatMap((s) => (s.value ? [s.value as FormatColor | 'none'] : [])) };
    else rule = { ...head, kind, color };
    const own = [...part.rulesOf(key), rule];
    put(own);
    name.value = '';
    fields();
    kinds.focus();
    announce(msgs.formatSaid('added', nameOf(rule), own.length, own.length));
  };
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !(e.target instanceof doc.defaultView!.HTMLInputElement)) return;
    e.preventDefault();
    add();
  });

  const acts = el('div', 'fs-format-do');
  acts.append(button(msgs.formatAdd, 'primary', add), button(msgs.formatDone, 'ghost', () => pop.close()));
  form.append(el('legend', '', msgs.formatNewRule), field(msgs.formatKind, kinds), what, look, field(msgs.formatName, name), note, acts);
  const box = el('div', 'fs-format');
  box.append(list, form);
  fields();
  draw();
  pop.open(anchor, 'dialog', msgs.formatRulesOf(def.header), [box], core.backToCell);
  kinds.focus();
}

const dialog: FormatDialog = { label: (msgs) => ({ ...DEFAULT_FORMAT_DIALOG_MESSAGES, ...msgs }).formatRules, open };
/** `gridFormatRules({ dialog: formatRulesDialog })`: the user adds, orders and deletes the rules of a column from its menu. */
export const formatRulesDialog = dialog as unknown as FormatRulesDialog;
