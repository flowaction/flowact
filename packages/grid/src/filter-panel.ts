/**
 * The filter tree panel: the grid's columns as conditions joined with AND and OR, edited with native selects and
 * inputs. A component of its own beside the grid: `createGrid` does not reference it, so a bundle without
 * `createFilterPanel` holds none of it. What it builds goes to the grid as `ColumnState.where`.
 */
import { sameValue, type ColumnFilter, type FilterNode, type FilterSupport, type QuerySupport, type Scalar } from '@flowact/data';
import { BASE_CSS, FIELD_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { icon, ICON_STYLE, type IconMap } from '@flowact/time-editor/icons';
import { announce as sayIn } from '@flowact/dom/internal';
import { adoptStyle, THEME_FONT } from './adopt-style.ts';
import { isActive, localRead, MAX_WHERE_DEPTH, optionText, TEXT_OPS, type ColumnDef } from './columns.ts';
import { FILTER_STYLE, filterEditors } from './filters.ts';
import { DEFAULT_FILTER_PANEL_MESSAGES, DEFAULT_MESSAGES, type FilterPanelMessages, type GridMessages } from './messages.ts';

export interface FilterPanelOptions<R> {
  /** The grid's columns: each one that can be filtered is a choice, in this order. */
  readonly columns: readonly ColumnDef<R>[];
  /** The tree the panel shows and changes, the grid's `ColumnState.where`. */
  readonly where?: FilterNode;
  /**
   * Gets each tree the panel makes, to put in the grid's column state. A condition with no value yet shows in the
   * panel but is left out, and undefined means no condition has a value.
   */
  readonly onWhereChange?: (where: FilterNode | undefined) => void;
  /**
   * The grid's `support` in range mode. The panel then offers only the columns, operators, joins, nesting and
   * negation the server declared, so it cannot build a tree the grid would have to drop. Without it, everything.
   */
  readonly support?: QuerySupport;
  /**
   * Adds an Apply button, and holds every change until it is pressed, or Enter in a value field: for rows that are
   * slow to answer. Default false: each change goes out at once.
   */
  readonly apply?: boolean;
  /** The grid's `locale`, which says how a number is typed here. Without one it is plain, `1234.5`, as in the cells. */
  readonly locale?: string;
  /** Replaces some or all of `DEFAULT_FILTER_PANEL_MESSAGES`. */
  readonly messages?: Partial<FilterPanelMessages>;
  /** Replaces the icons of the value editors (`filter`, `x`, `chevron-down`) with SVG path data or markup. */
  readonly icons?: IconMap;
}

export interface FilterPanel<R> {
  /** Shows another tree. Does not fire `onWhereChange`. */
  setWhere(where: FilterNode | undefined): void;
  setColumns(columns: readonly ColumnDef<R>[]): void;
  destroy(): void;
}

/** A condition being edited: its filter may still have no value, which the panel keeps on screen and never sends. */
interface Editing {
  kind: 'condition';
  key: string;
  filter: ColumnFilter;
  not: boolean;
}
interface Joined {
  kind: 'and' | 'or';
  nodes: Node[];
}
type Node = Editing | Joined;

const JOINS = ['and', 'or'] as const;
type TextOp = (typeof TEXT_OPS)[number];
const isTextOp = (op: FilterSupport): op is TextOp => (TEXT_OPS as readonly string[]).includes(op);

/** Which filter a column takes, read as the grid reads it once `time` and `duration` are resolved. */
const kindOf = <R>(d: ColumnDef<R>): 'text' | 'number' | 'date' | 'set' => (d.time !== undefined || d.type === 'date' ? 'date' : d.duration !== undefined ? 'number' : (d.type ?? 'text'));

/** A set filter of no values keeps no row, which is never what an untouched condition means. */
const hasValue = (f: ColumnFilter): boolean => isActive(f) && !(f.kind === 'set' && f.values.length === 0);

/** The tree without the conditions that have no value, and without the groups they leave empty. */
function sentNode(n: Node): FilterNode | undefined {
  if (n.kind === 'condition') return hasValue(n.filter) ? { kind: 'condition', key: n.key, filter: n.filter, ...(n.not && { not: true }) } : undefined;
  const nodes = n.nodes.flatMap((c) => {
    const kept = sentNode(c);
    return kept ? [kept] : [];
  });
  return nodes.length ? { kind: n.kind, nodes } : undefined;
}

/**
 * A bare condition is shown inside a group, so one place adds, removes and joins. A join the server does not take,
 * the join of a tree that starts empty included, becomes the first one it does.
 */
function rootOf(where: FilterNode | undefined, joins: readonly ('and' | 'or')[]): Joined {
  const join = (k: 'and' | 'or'): 'and' | 'or' => (joins.includes(k) ? k : (joins[0] ?? 'and'));
  const edit = (n: FilterNode): Node => (n.kind === 'condition' ? { kind: 'condition', key: n.key, filter: n.filter, not: n.not === true } : { kind: join(n.kind), nodes: n.nodes.map(edit) });
  if (where === undefined) return { kind: join('and'), nodes: [] };
  return where.kind === 'condition' ? { kind: join('and'), nodes: [edit(where)] } : (edit(where) as Joined);
}

// Controls are the UI kit primitives of @flowact/ui-css: `.fs-field` selects and the header filter's input group.
const STYLE = `
.fs-filter-panel{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;padding:calc(8px * var(--fs-density,1));background:var(--fs-grid-bg,var(--fs-bg,#fff));color:var(--fs-grid-fg,var(--fs-fg,#1f2328));${THEME_FONT}}
.fs-filter-group{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;padding:calc(8px * var(--fs-density,1));border:1px solid var(--fs-border,#e4e4e7);border-radius:var(--fs-radius-field,8px);background:var(--fs-muted,#f4f4f5)}
.fs-filter-group .fs-filter-group{background:var(--fs-card-bg,var(--fs-bg,#fff))}
.fs-filter-head{display:flex;align-items:center;gap:6px;font-size:var(--fs-label-size,14px);font-weight:var(--fs-label-weight,500);line-height:1.3}
.fs-filter-nodes{display:flex;flex-direction:column;gap:6px;min-width:0}
.fs-filter-cond{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.fs-filter-panel .fs-field{--_h:var(--fs-control-sm);box-sizing:border-box;height:var(--_h);font-size:var(--fs-control-font-size,14px)}
.fs-filter-panel .fs-filter-pick{flex:0 1 auto;min-width:6em;padding-inline-end:6px}
.fs-filter-panel .fs-filter-pick>select{flex:1;min-width:0}
.fs-filter-panel .fs-select-chev{flex:none;pointer-events:none}
.fs-filter-value{display:flex;flex:1 1 14em;min-width:8em;container-type:inline-size}
.fs-filter-panel select[multiple]{--_h:auto;flex:1 1 auto;min-width:0;padding:2px}
.fs-filter-actions{display:flex;flex-wrap:wrap;gap:6px}
.fs-filter-apply{align-self:flex-start}
.fs-filter-empty{font-size:var(--fs-control-font-size,14px);color:var(--fs-muted-fg,#6b6b73)}
.fs-filter-panel .fs-btn[aria-disabled=true]{opacity:.4;cursor:default}
.fs-filter-panel .fs-btn[aria-disabled=true]::before{display:none}
.fs-filter-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;

export function createFilterPanel<R>(container: HTMLElement, options: FilterPanelOptions<R>): FilterPanel<R> {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, FILTER_STYLE, STYLE]) adoptStyle(container, css);
  // The value editors are the grid's, so one table holds their text and the panel's own.
  const msgs: Required<FilterPanelMessages & GridMessages> = { ...DEFAULT_MESSAGES, ...DEFAULT_FILTER_PANEL_MESSAGES, ...options.messages };
  const { support, locale } = options;
  const read = localRead(locale === undefined ? {} : { locale });
  /** The server's limits, or none at all when the grid is not in range mode. */
  const served = (id: string): readonly FilterSupport[] => (support && Object.hasOwn(support.filter, id) ? support.filter[id] : undefined) ?? [];
  const joins: readonly ('and' | 'or')[] = support ? (support.where?.groups ?? []) : JOINS;
  const maxDepth = support ? (support.where?.depth ?? 0) : MAX_WHERE_DEPTH;
  const allowNot = support ? support.where?.not === true : true;

  let defs = options.columns;
  let destroyed = false;

  /** The columns a condition may name: filterable, with values to choose from, and served by the server. */
  const pickable = (): readonly ColumnDef<R>[] =>
    defs.filter((d) => {
      if (d.filterable === false) return false;
      const kind = kindOf(d);
      if (kind === 'set' && !d.options?.length) return false;
      if (!support) return true;
      const ops = served(d.id);
      return kind === 'text' ? ops.some(isTextOp) : ops.includes(kind);
    });
  let root = rootOf(options.where, joins);

  const panel = doc.createElement('div');
  panel.className = 'fs-filter-panel';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', msgs.panel);
  const live = doc.createElement('div');
  live.className = 'fs-filter-live';
  live.setAttribute('role', 'status');
  panel.append(live);
  container.append(panel);

  const announce = (what: string): void => {
    sayIn(live, what);
  };
  const text = (s: string): HTMLElement => {
    const el = doc.createElement('span');
    el.textContent = s;
    return el;
  };
  /**
   * The tree the caller and the panel last agreed on. A caller that holds what `onWhereChange` gave it and passes it
   * back through `setWhere` changes nothing, so the panel is not rebuilt under the hands of whoever is typing in it.
   * Compared by content: the tree comes back through the grid's column state, which reads it into new objects.
   */
  let sent = options.where;
  /** With `apply`: the conditions as they stand are not those last given out. */
  const waits = (): boolean => !sameValue(sentNode(root), sent);
  const send = (): void => {
    sent = sentNode(root);
    options.onWhereChange?.(sent);
  };
  const emit = (): void => {
    if (apply) apply.setAttribute('aria-disabled', String(!waits()));
    else send();
  };
  const headerOf = (key: string): string => defs.find((d) => d.id === key)?.header ?? key;

  /** A native select in a field box, with the chevron the UI kit draws beside it. Returns the box, ready to place. */
  const picker = (label: string, values: readonly string[], text: (v: string) => string, current: string, change: (v: string) => void): HTMLElement => {
    const field = doc.createElement('span');
    field.className = 'fs-field fs-filter-pick';
    const box = doc.createElement('select');
    box.setAttribute('aria-label', label);
    for (const v of values) box.add(new Option(text(v), v, false, v === current));
    box.addEventListener('change', () => change(box.value));
    const chev = icon(container, 'chevron-down', options.icons);
    chev.classList.add('fs-select-chev');
    field.append(box, chev);
    return field;
  };

  const button = (label: string, run: () => void): HTMLButtonElement => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'fs-btn';
    b.dataset['variant'] = 'ghost';
    b.dataset['size'] = 'sm';
    b.textContent = label;
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') !== 'true') run();
    });
    return b;
  };

  /** A new condition on the first column that can take one, with a filter that holds no value yet. */
  const blankCondition = (def: ColumnDef<R>): Editing => ({ kind: 'condition', key: def.id, filter: blankFilter(def), not: false });
  const blankFilter = (def: ColumnDef<R>): ColumnFilter => {
    const kind = kindOf(def);
    if (kind === 'number') return { kind: 'number' };
    if (kind === 'date') return { kind: 'date' };
    if (kind === 'set') return { kind: 'set', values: [] };
    // With no declaration `served` is empty, and `contains` is what the grid's own text filter starts with.
    const op = served(def.id).find(isTextOp);
    return { kind: 'text', op: op ?? 'contains', value: '' };
  };

  /**
   * Whether a number or date condition shows its operators. A server that declares none beyond the two bounds of a
   * number leaves nothing to choose.
   */
  const offers = (def: ColumnDef<R>, kind: 'text' | 'number' | 'date'): boolean => !support || kind === 'date' || served(def.id).some((o) => o === 'compare' || o === 'blank');

  /** The value editors of one condition, rebuilt when its column changes. Set columns get a native multiple select. */
  const fillValue = (host: HTMLElement, cond: Editing): void => {
    const def = defs.find((d) => d.id === cond.key);
    if (!def) return host.replaceChildren();
    const kind = kindOf(def);
    if (kind === 'set') {
      const box = doc.createElement('select');
      box.multiple = true;
      box.className = 'fs-field';
      box.setAttribute('aria-label', msgs.values(def.header));
      const chosen = new Set<Scalar>(cond.filter.kind === 'set' ? cond.filter.values : []);
      // A saved condition may name a value the column no longer offers. It stays until the user takes it out.
      const values = [...new Set([...(def.options ?? []), ...chosen])];
      box.size = Math.min(4, values.length);
      // The labels the editor and the header set filter show, so one column reads the same in all three.
      for (const v of values) box.add(new Option(optionText(def, v), String(v), false, chosen.has(v)));
      box.addEventListener('change', () => {
        cond.filter = { kind: 'set', values: values.filter((_, i) => box.options[i]?.selected === true) };
        emit();
      });
      return host.replaceChildren(box);
    }
    const ops = support ? served(def.id) : undefined;
    const editors = filterEditors(container, { ...def, type: kind }, cond.filter, (f) => {
      cond.filter = f;
      emit();
    }, () => {}, msgs, read, ops, options.icons, undefined, offers(def, kind), allowNot);
    // In a header filter cell the grid moves focus between the editors itself; here they are ordinary tab stops.
    for (const el of editors) for (const c of el.querySelectorAll<HTMLElement>('.fs-grid-fedit')) c.tabIndex = 0;
    host.replaceChildren(...editors);
  };

  /** Renumbers a group's conditions after one is added or removed: each says its place in the group. */
  const renumber = (nodes: HTMLElement): void => {
    const rows = [...nodes.children].filter((el) => el.classList.contains('fs-filter-cond'));
    rows.forEach((el, i) => el.setAttribute('aria-label', msgs.condition(i + 1, rows.length)));
  };

  /** Focus after a removal: the condition that took its place, else the one before it, else the group's add button. */
  const focusAfter = (nodes: HTMLElement, at: number, fallback: HTMLElement): void => {
    const rows = [...nodes.children] as HTMLElement[];
    const next = rows[at] ?? rows[at - 1];
    (next?.querySelector<HTMLElement>('select,input,button') ?? fallback).focus();
  };

  const conditionEl = (cond: Editing, group: Joined, nodes: HTMLElement, add: HTMLButtonElement): HTMLElement => {
    const row = doc.createElement('div');
    row.className = 'fs-filter-cond';
    row.setAttribute('role', 'group');
    const columns = pickable();
    const remove = button(msgs.removeCondition, () => {
      const at = group.nodes.indexOf(cond);
      group.nodes.splice(at, 1);
      row.remove();
      renumber(nodes);
      announce(msgs.removed(headerOf(cond.key)));
      focusAfter(nodes, at, add);
      emit();
    });
    if (!columns.some((d) => d.id === cond.key)) {
      // A condition on a column this panel cannot offer stays in the tree and is sent as it came: dropping one
      // branch of an OR would narrow the rows without saying so. Only removing it takes it out.
      const why = text(msgs.notEditable);
      why.className = 'fs-filter-empty';
      row.append(text(headerOf(cond.key)), why, remove);
      return row;
    }
    const value = doc.createElement('span');
    value.className = 'fs-filter-value';
    const column = picker(msgs.column, columns.map((d) => d.id), (id) => headerOf(id), cond.key, (id) => {
      const def = defs.find((d) => d.id === id);
      if (!def) return;
      cond.key = id;
      cond.filter = blankFilter(def);
      fillValue(value, cond);
      emit();
    });
    row.append(column);
    if (allowNot) {
      const not = picker(msgs.compare, ['is', 'isNot'], (v) => (v === 'is' ? msgs.is : msgs.isNot), cond.not ? 'isNot' : 'is', (v) => {
        cond.not = v === 'isNot';
        emit();
      });
      row.append(not);
    }
    fillValue(value, cond);
    row.append(value, remove);
    return row;
  };

  const groupEl = (group: Joined, depth: number, parent: { readonly group: Joined; readonly nodes: HTMLElement; readonly add: HTMLButtonElement } | null): HTMLElement => {
    const section = doc.createElement('div');
    section.className = 'fs-filter-group';
    section.setAttribute('role', 'group');
    const name = (): void => section.setAttribute('aria-label', msgs.group(group.kind, depth));
    name();
    const head = doc.createElement('div');
    head.className = 'fs-filter-head';
    const nodes = doc.createElement('div');
    nodes.className = 'fs-filter-nodes';
    const actions = doc.createElement('div');
    actions.className = 'fs-filter-actions';
    const columns = pickable();
    const add = button(msgs.addCondition, () => {
      const def = pickable()[0];
      if (!def) return;
      const cond = blankCondition(def);
      group.nodes.push(cond);
      const row = conditionEl(cond, group, nodes, add);
      nodes.append(row);
      renumber(nodes);
      announce(msgs.added(headerOf(cond.key), group.nodes.length, group.nodes.length));
      row.querySelector<HTMLElement>('select')?.focus();
    });
    const addGroup = button(msgs.addGroup, () => {
      const child: Joined = { kind: joins[0] ?? 'and', nodes: [] };
      group.nodes.push(child);
      const el = groupEl(child, depth + 1, { group, nodes, add });
      nodes.append(el);
      announce(msgs.added(msgs.group(child.kind, depth + 1), group.nodes.length, group.nodes.length));
      el.querySelector<HTMLElement>('select')?.focus();
    });
    const join = picker(msgs.match, joins, (v) => msgs.join(v as 'and' | 'or'), group.kind, (v) => {
      group.kind = v as 'and' | 'or';
      name();
      announce(msgs.joined(msgs.join(group.kind)));
      emit();
    });
    head.append(text(msgs.match), join);
    actions.append(add, addGroup);
    if (parent) {
      actions.append(
        button(msgs.removeGroup, () => {
          const at = parent.group.nodes.indexOf(group);
          parent.group.nodes.splice(at, 1);
          section.remove();
          renumber(parent.nodes);
          announce(msgs.removed(msgs.group(group.kind, depth)));
          focusAfter(parent.nodes, at, parent.add);
          emit();
        }),
      );
    }
    if (!columns.length || !joins.length || maxDepth < 1) {
      const why = doc.createElement('div');
      why.className = 'fs-filter-empty';
      why.textContent = msgs.noColumns;
      nodes.append(why);
      for (const b of [add, addGroup]) b.setAttribute('aria-disabled', 'true');
    } else if (depth >= maxDepth) addGroup.setAttribute('aria-disabled', 'true');
    for (const node of group.nodes) nodes.append(node.kind === 'condition' ? conditionEl(node, group, nodes, add) : groupEl(node, depth + 1, { group, nodes, add }));
    renumber(nodes);
    section.append(head, nodes, actions);
    return section;
  };

  const apply = options.apply
    ? button(msgs.apply, () => {
        send();
        apply?.setAttribute('aria-disabled', 'true');
        announce(msgs.applied);
      })
    : null;
  if (apply) {
    apply.dataset['variant'] = 'outline';
    apply.classList.add('fs-filter-apply');
    apply.setAttribute('aria-disabled', 'true');
    panel.append(apply);
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || (e.target as Element).localName !== 'input') return;
      e.preventDefault();
      apply.click();
    });
  }

  let tree = groupEl(root, 1, null);
  panel.prepend(tree);
  const redraw = (): void => {
    const next = groupEl(root, 1, null);
    tree.replaceWith(next);
    tree = next;
  };

  return {
    setWhere(where) {
      if (destroyed || sameValue(where, sent)) return;
      sent = where;
      root = rootOf(where, joins);
      redraw();
      apply?.setAttribute('aria-disabled', 'true');
    },
    setColumns(columns) {
      if (destroyed || columns === defs) return;
      defs = columns;
      // The tree stays as it is, conditions with no value yet included: a new `columns` array is not an edit.
      redraw();
    },
    destroy() {
      destroyed = true;
      panel.remove();
    },
  };
}
