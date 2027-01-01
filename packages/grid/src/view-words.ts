/**
 * A view from words: what a language model may change in a grid, its answer read as untrusted data, and a change in
 * words. Nothing here calls a model, sends anything, or reads a record. An app that does not import it does not carry it.
 *
 * An answer names only what it changes: each part it gives takes the place of the whole part, and `filters` and
 * `columns` change the columns they name alone. Every object of the schema lists all of its keys as required and takes
 * no other, with null for "not given", since that is the form the strict modes of model services share. `$ref` is not
 * recursive for the same reason, so the schema offers groups of conditions two deep.
 *
 * What a user cannot do from the grid, an answer cannot either: a column that is not sortable, filterable or groupable
 * stays so, and in range mode only what the server declares (`QuerySupport`) is offered and read.
 */
import { refuseWhere, type BucketUnit, type ColumnFilter, type FilterNode, type FilterSupport, type QuerySupport, type Scalar, type SortItem } from '@flowact/data';
import type { Calculate } from './calculated.ts';
import { COMPARE_OPS, groupings, isActive, localText, MAX_WHERE_DEPTH, normalizeState, optionText, parseFilter, resolveColumn, setFilter, setHidden, TEXT_OPS, type Column, type ColumnDef, type ColumnGroup, type ColumnState } from './columns.ts';
import { filterText, MAX_RULES, parseRule, ruleText, TONE_NAMES, type FormatRule } from './format-rules.ts';
import type { GridOptions } from './grid.ts';
import { DEFAULT_FORMAT_MESSAGES, DEFAULT_MESSAGES, DEFAULT_VIEW_MESSAGES, type FormatMessages, type GridMessages, type ViewMessages, type ViewPart, type ViewRefusalReason } from './messages.ts';

/** The options of the grid itself, and what of it may be changed. */
export interface ViewOptions<R> extends Pick<GridOptions<R>, 'calculatedColumns' | 'calendarSystem' | 'connection' | 'formatRules' | 'hourCycle' | 'locale' | 'pivot' | 'support' | 'timeEditorMessages' | 'zone'> {
  readonly columns: readonly ColumnDef<R>[];
  /** Replaces some of `DEFAULT_VIEW_MESSAGES`, and of the words the grid has for its filters and rules. */
  readonly messages?: Partial<GridMessages & FormatMessages & ViewMessages>;
  /** What may be changed. Default: all the grid has. */
  readonly parts?: readonly ViewPart[];
  /**
   * The values of a `set` column without `options`, by column id, for the schema to name. They come from records, so
   * they are in the schema, and with that in what is sent to a model, only when the app gives them here.
   */
  readonly values?: Readonly<Record<string, readonly Scalar[]>>;
}

/** A part of an answer that was not taken. */
export interface ViewRefusal {
  readonly part: ViewPart | 'answer';
  /** The column as the answer names it, which may be none there is. */
  readonly col?: string;
  readonly why: ViewRefusalReason;
  /** The same in words. Plain text: it may hold words of the answer. */
  readonly text: string;
}

export interface ReadView {
  /** The state to give the grid. The very object that was given when nothing in the answer changes it. */
  readonly state: ColumnState;
  readonly refused: readonly ViewRefusal[];
}

type Schema = Readonly<Record<string, unknown>>;
type Why = ViewRefusalReason;
const PARTS: readonly ViewPart[] = ['sort', 'filters', 'where', 'group', 'columns', 'formatRules'];
const UNITS: readonly BucketUnit[] = ['day', 'week', 'month', 'quarter', 'year'];
/** What a column's own filter editor makes, by type. */
const KINDS: Readonly<Record<NonNullable<ColumnDef<unknown>['type']>, readonly ColumnFilter['kind'][]>> = { text: ['text', 'blank'], number: ['number', 'compare', 'blank'], date: ['date', 'relative', 'blank'], set: ['set', 'blank'] };
/** Letters of an answer a refusal repeats. */
const MAX_TOLD = 100;

/** What the three functions read of a grid. */
interface Target<R> {
  /** As the app and the calculation gave them. */
  readonly defs: readonly ColumnDef<R>[];
  readonly columns: readonly Column<R>[];
  readonly find: (id: string) => Column<R> | undefined;
  readonly parts: ReadonlySet<ViewPart>;
  /** Range mode: the server sorts, filters and groups. */
  readonly open: boolean;
  readonly support: QuerySupport | undefined;
  readonly known: (c: Column<R>) => readonly Scalar[] | undefined;
  readonly msgs: Required<GridMessages> & FormatMessages & ViewMessages;
}

function targetOf<R>(options: ViewOptions<R>, state: ColumnState | undefined): Target<R> {
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const msgs = { ...DEFAULT_MESSAGES, ...DEFAULT_FORMAT_MESSAGES, ...DEFAULT_VIEW_MESSAGES, ...options.messages } as Target<R>['msgs'];
  const loc = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined ? localText(options) : undefined;
  const units = options.timeEditorMessages?.units;
  const made = (options.calculatedColumns as unknown as Calculate | undefined)?.(options.columns, state?.calculated, { zone, msgs, loc, units });
  const defs = made?.defs ?? options.columns;
  const columns = defs.map((c) => resolveColumn(c, zone, msgs, loc, units));
  const byId = new Map(columns.map((c) => [c.id, c]));
  const given = new Set(options.parts ?? PARTS);
  if (!options.formatRules) given.delete('formatRules');
  // The sort, the columns and the rules of a pivot name its cells, which depend on the records.
  if (options.pivot) for (const part of ['sort', 'group', 'columns', 'formatRules'] as const) given.delete(part);
  const { support } = options;
  return {
    defs,
    columns,
    find: (id) => byId.get(id),
    parts: given,
    open: !options.pivot && (support !== undefined || options.connection?.rows !== undefined),
    support: made ? made.support(support) : support,
    known: (c) => c.options ?? (options.values && Object.hasOwn(options.values, c.id) ? options.values[c.id] : undefined),
    msgs,
  };
}

/** Why a column does not sort, null when it does. */
function unsorted<R>(t: Target<R>, c: Column<R>): Why | null {
  if (c.sortable === false) return 'cannot';
  return t.open && (c.compare !== undefined || !t.support?.sort.includes(c.id)) ? 'server' : null;
}
const servedBy = <R>(t: Target<R>, c: Column<R>): readonly FilterSupport[] => (t.support && Object.hasOwn(t.support.filter, c.id) ? t.support.filter[c.id] : undefined) ?? [];
/** The filter kinds, and for a text its operators, a column takes. `local`: of the rows at hand, whatever the server does. */
function takes<R>(t: Target<R>, c: Column<R>, local = false): readonly (FilterSupport | 'relative')[] {
  if (c.filterable === false && !local) return [];
  const type = c.type ?? 'text';
  const all = KINDS[type].flatMap((kind): readonly (FilterSupport | 'relative')[] => (kind === 'text' ? TEXT_OPS : [kind as FilterSupport]));
  if (!t.open || local) return all;
  const served = servedBy(t, c);
  const own = all.filter((kind) => served.includes(kind === 'relative' ? 'date' : kind));
  // As in the grid, a column the server gives no filter of its own type has none.
  return own.some((kind) => (type === 'text' ? kind !== 'blank' : kind === type)) ? own : [];
}
const levelsOf = <R>(t: Target<R>, c: Column<R>): readonly (BucketUnit | undefined)[] => {
  const keys = t.support?.group?.keys;
  const served = keys && Object.hasOwn(keys, c.id) ? keys[c.id]! : [];
  return groupings(c).filter((unit) => !t.open || served.includes(unit ?? 'value'));
};
const sortLimit = <R>(t: Target<R>): number => (t.open ? (t.support?.maxSort ?? 0) : t.columns.length);
const groupLimit = <R>(t: Target<R>): number => (t.open ? (t.support?.group?.depth ?? 0) : t.columns.length);
/** In range mode the grid does not hold the rows that would say which number is the largest. */
const ruleKinds = <R>(t: Target<R>, c: Column<R>): readonly FormatRule['kind'][] => ['match', ...(c.type === 'number' && !t.open ? (['rank', 'average', 'scale', 'bar'] as const) : [])];

const object = (properties: Readonly<Record<string, Schema>>, description?: string): Schema => ({ type: 'object', ...(description && { description }), properties, required: Object.keys(properties), additionalProperties: false });
const array = (items: Schema, description?: string): Schema => ({ type: 'array', ...(description && { description }), items });
const oneOf = (...anyOf: readonly Schema[]): Schema => (anyOf.length === 1 ? anyOf[0]! : { anyOf });
const maybe = (schema: Schema, description?: string): Schema => ({ ...(description && { description }), anyOf: [schema, { type: 'null' }] });
const is = (value: string): Schema => ({ type: 'string', enum: [value] });
const among = (values: readonly Scalar[]): Schema => ({ enum: values });
const named = <R>(c: Column<R>): Schema => ({ ...is(c.id), description: c.header });
const listed = <R>(of: readonly Column<R>[]): Schema => ({ ...among(of.map((c) => c.id)), description: of.map((c) => `${c.id} is ${c.header}`).join(', ') });

function filterSchema<R>(t: Target<R>, c: Column<R>, kinds: readonly (FilterSupport | 'relative')[]): Schema {
  const ops = TEXT_OPS.filter((op) => kinds.includes(op));
  const known = t.known(c);
  const labels = (known ?? []).flatMap((v) => (optionText(c, v) === String(v) ? [] : [`${JSON.stringify(v)} is ${optionText(c, v)}`]));
  const day = { type: 'string', description: 'YYYY-MM-DD' };
  const schemas: Partial<Record<string, Schema>> = {
    number: object({ kind: is('number'), min: maybe({ type: 'number' }), max: maybe({ type: 'number' }) }, 'Between two numbers, both included. Null leaves an end open.'),
    compare: object({ kind: is('compare'), op: among(COMPARE_OPS), value: { type: 'number' } }),
    date: object({ kind: is('date'), from: maybe(day), to: maybe(day) }, 'Between two fixed dates, both included. Null leaves an end open.'),
    relative: object(
      { kind: is('relative'), unit: among(UNITS), from: { type: 'integer' }, to: { type: 'integer' } },
      'Dates that move with the day, for words such as today or last month: whole units counted from the one that holds today, which is 0, both ends included, -1000 to 1000. Last month is month -1 to -1, the last 30 days are day -29 to 0, and before today is day -1000 to -1.',
    ),
    set: object({ kind: is('set'), values: array(known ? among(known) : { type: ['string', 'number', 'boolean'] }) }, `One of these values.${labels.length ? ` ${labels.join(', ')}.` : ''}`),
    blank: object({ kind: is('blank'), blank: { type: 'boolean' } }, 'True for records with no value here, false for those with one.'),
  };
  const text = ops.length ? [object({ kind: is('text'), op: among(ops), value: { type: 'string' } }, 'Upper and lower case count the same.')] : [];
  return oneOf(...text, ...kinds.flatMap((kind) => (schemas[kind] ? [schemas[kind]] : [])));
}

/**
 * A JSON Schema of what may be changed in this grid now, for the structured output or the tool of a language model. It
 * names the columns, by id and header, and their `options`, and holds no value of a record unless `values` gives some.
 * `state` is the grid's, for the calculated columns in it.
 */
export function viewSchema<R>(options: ViewOptions<R>, state?: ColumnState): Schema {
  const t = targetOf(options, state);
  const defs: Record<string, Schema> = {};
  /** Columns are numbered, since an id may hold letters a reference would have to escape. */
  const ref = (c: Column<R>, kinds: readonly (FilterSupport | 'relative')[], local = false): Schema => {
    const key = `${local ? 'cells' : 'filter'}${t.columns.indexOf(c)}`;
    defs[key] ??= filterSchema(t, c, kinds);
    return { $ref: `#/$defs/${key}` };
  };
  const parts: Partial<Record<ViewPart, Schema>> = {};
  const put = (part: ViewPart, description: string, when: unknown, schema: () => Schema): void => {
    if (when && t.parts.has(part)) parts[part] = maybe(schema(), `${description} Null leaves it as it is.`);
  };

  const sortable = t.columns.filter((c) => unsorted(t, c) === null);
  const most = sortLimit(t);
  put('sort', `The whole order of the rows, the first key first${t.open ? `, at most ${most}` : ''}. An empty list takes it away.`, sortable.length && most, () => array(object({ col: listed(sortable), dir: among(['asc', 'desc']) })));

  const filters = t.columns.flatMap((c) => {
    const kinds = takes(t, c);
    return kinds.length ? [{ c, kinds }] : [];
  });
  put('filters', 'Column filters, which all have to hold. Columns not listed keep theirs, and null takes the filter of a column away.', filters.length, () => array(oneOf(...filters.map(({ c, kinds }) => object({ col: named(c), filter: maybe(ref(c, kinds)) })))));

  const where = t.open ? t.support?.where : ({ groups: ['and', 'or'], depth: MAX_WHERE_DEPTH, not: true } as const);
  put('where', 'Conditions on top of the column filters, for what those cannot say, such as one column or another. It takes the place of the conditions there are, and an empty list of nodes takes them away.', filters.length && where?.groups.length && where.depth > 0, () => {
    const turn = where!.not && { not: { type: 'boolean', description: 'True turns the condition around.' } };
    defs.condition = oneOf(...filters.map(({ c, kinds }) => object({ kind: is('condition'), key: named(c), filter: ref(c, kinds), ...turn })));
    const group = (...inside: readonly Schema[]): Schema => object({ kind: among(where!.groups), nodes: array(oneOf({ $ref: '#/$defs/condition' }, ...inside)) });
    if (where!.depth < 2) return group();
    defs.group = group();
    return group({ $ref: '#/$defs/group' });
  });

  const groups = t.columns.flatMap((c) => {
    const levels = levelsOf(t, c);
    return levels.length ? [object({ col: named(c), unit: oneOf(...(levels.includes(undefined) ? [{ type: 'null' }] : []), ...(levels.some((u) => u) ? [among(levels.filter((u) => u !== undefined))] : [])) })] : [];
  });
  put('group', `All the levels the rows are grouped by, the outermost first${t.open ? `, at most ${groupLimit(t)}` : ''}. An empty list ends the grouping.`, groups.length && groupLimit(t), () => array(oneOf(...groups)));

  put('columns', 'Columns to hide or to show. The others stay as they are.', true, () => array(object({ col: listed(t.columns), hidden: { type: 'boolean' } })));

  const color = { ...among(TONE_NAMES), description: 'What the cells mean.' };
  const name = maybe({ type: 'string' }, 'What the cell says to a screen reader, such as Over budget.');
  put(
    'formatRules',
    'All the rules that give cells a look by their value. The first that fits a cell fills it. An empty list takes them away.',
    true,
    () => array(
      oneOf(
        ...t.columns.flatMap((c) => {
          const col = { col: named(c), name };
          return [
            ...(takes(t, c, true).length ? [object({ ...col, kind: is('match'), filter: ref(c, takes(t, c, true), t.open), color })] : []),
            ...(ruleKinds(t, c).length > 1
              ? [
                  object({ ...col, kind: is('rank'), count: { type: 'integer' }, pick: among(['largest', 'smallest']), color }),
                  object({ ...col, kind: is('average'), side: among(['over', 'under']), color }),
                  object({ ...col, kind: is('scale'), colors: array(among([...TONE_NAMES, 'none']), 'Two or three, from the smallest number to the largest.') }),
                  object({ ...col, kind: is('bar'), color }),
                ]
              : []),
          ];
        }),
      ),
    ),
  );
  return { ...object(parts as Readonly<Record<string, Schema>>, 'What to change in the table.'), ...(Object.keys(defs).length && { $defs: defs }) };
}

const entry = (v: unknown): Readonly<Record<string, unknown>> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const shown = (v: unknown): string | undefined => (typeof v === 'string' ? v.slice(0, MAX_TOLD) : undefined);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A filter of an answer, or why the column does not take it. */
function readFilter<R>(t: Target<R>, c: Column<R>, input: unknown, local = false): ColumnFilter | Why {
  const given = entry(input);
  const filter = parseFilter(input);
  // A bound that is there and was not understood would leave the filter wider than it was meant.
  if (!filter || !isActive(filter) || ['min', 'max', 'from', 'to'].some((k) => given[k] != null && !(k in filter))) return 'shape';
  if (filter.kind === 'set' && (!filter.values.length || filter.values.length !== (given['values'] as unknown[]).length)) return 'shape';
  const kind = filter.kind === 'text' ? filter.op : filter.kind;
  if (!takes(t, c, local).includes(kind)) return takes({ ...t, open: false }, c).includes(kind) ? 'server' : 'cannot';
  const known = t.known(c);
  return filter.kind === 'set' && known && filter.values.some((v) => v !== null && !known.includes(v)) ? 'value' : filter;
}

/**
 * An answer to `viewSchema` as the state to give the grid. The answer is read as untrusted data, a value or its JSON
 * text: what it says that the schema does not allow is left out and told in `refused`, and the rest is applied. The
 * conditions of `where` go as a whole, since an `or` without one of its branches would find fewer rows and not say so.
 */
export function readView<R>(options: ViewOptions<R>, state: ColumnState, answer: unknown): ReadView {
  const t = targetOf(options, state);
  const refused: ViewRefusal[] = [];
  const refuse = (part: ViewPart, why: Why, col?: unknown): void => {
    const id = shown(col);
    refused.push({ part, ...(id !== undefined && { col: id }), why, text: t.msgs.viewRefused(part, why, id === undefined ? null : (t.find(id)?.header ?? id)) });
  };
  let given = answer;
  if (typeof answer === 'string') {
    try {
      given = JSON.parse(answer);
    } catch {
      given = null;
    }
  }
  if (typeof given !== 'object' || given === null || Array.isArray(given)) return { state, refused: [{ part: 'answer', why: 'shape', text: t.msgs.viewRefused('answer', 'shape', null) }] };
  const raw = entry(given);
  let next = state;
  /** The entries of a part, each as `read` takes it. Null when the part is not given, or when none of its entries stands. */
  const list = <T>(part: ViewPart, max: number, read: (item: Readonly<Record<string, unknown>>, taken: readonly T[]) => T | null): readonly T[] | null => {
    const items = raw[part];
    if (items == null) return null;
    if (!t.parts.has(part) || !Array.isArray(items)) return refuse(part, Array.isArray(items) ? 'cannot' : 'shape'), null;
    const out: T[] = [];
    for (const item of items) {
      if (out.length >= max) {
        refuse(part, t.open && max === 0 ? 'server' : 'many', entry(item)['col']);
        break;
      }
      const one = read(entry(item), out);
      if (one !== null) out.push(one);
    }
    return out.length || !items.length ? out : null;
  };
  /** The column an entry names. */
  const column = (part: ViewPart, id: unknown): Column<R> | null => {
    const c = typeof id === 'string' ? t.find(id) : undefined;
    if (!c) refuse(part, typeof id === 'string' ? 'column' : 'shape', id);
    return c ?? null;
  };

  const sort = list<SortItem>('sort', sortLimit(t), ({ col, dir }, taken) => {
    const c = column('sort', col);
    if (!c) return null;
    const why = dir !== 'asc' && dir !== 'desc' ? 'shape' : taken.some((s) => s.col === c.id) ? 'many' : unsorted(t, c);
    return why ? (refuse('sort', why, c.id), null) : { col: c.id, dir: dir as 'asc' };
  });
  if (sort && !same(sort, state.sort)) next = { ...next, sort };

  list<true>('filters', Infinity, ({ col, filter: input }) => {
    const c = column('filters', col);
    if (!c) return null;
    const filter = input === null ? null : readFilter(t, c, input);
    if (typeof filter === 'string') return refuse('filters', filter, c.id), null;
    if (!same(filter, Object.hasOwn(next.filters, c.id) ? next.filters[c.id] : null)) next = setFilter(next, c.id, filter);
    return true;
  });

  if (raw['where'] != null) {
    const where = t.parts.has('where') ? readWhere(t, raw['where']) : ({ why: 'cannot' } as const);
    if ('why' in where) refuse('where', where.why, where.col);
    else if (!same(where.node, state.where)) {
      const { where: _, ...rest } = next;
      next = where.node ? { ...rest, where: where.node } : rest;
    }
  }

  const group = list<ColumnGroup>('group', groupLimit(t), ({ col, unit }, taken) => {
    const c = column('group', col);
    if (!c) return null;
    const own = groupings(c);
    // A date column that groups by one unit alone leaves no choice, so an answer without one means that.
    const by = (unit ?? (own.length === 1 ? own[0] : undefined)) as BucketUnit | undefined;
    const why = taken.some((g) => g.col === c.id) ? 'many' : !own.includes(by) ? 'cannot' : levelsOf(t, c).includes(by) ? null : 'server';
    return why ? (refuse('group', why, c.id), null) : { col: c.id, ...(by && { unit: by }) };
  });
  if (group && !same(group, state.group ?? [])) {
    const { group: _, ...rest } = next;
    next = group.length ? { ...rest, group } : rest;
  }

  const columns = list<readonly [string, boolean]>('columns', Infinity, ({ col, hidden }) => {
    const c = column('columns', col);
    if (c && typeof hidden !== 'boolean') refuse('columns', 'shape', c.id);
    return c && typeof hidden === 'boolean' ? [c.id, hidden] : null;
  });
  // Shown first, so that swapping one column for another works with the last one there is.
  if (columns?.some(([id]) => !next.columns.some((c) => c.id === id))) next = { ...next, columns: normalizeState(t.defs, next).columns };
  for (const [id, hidden] of [...(columns ?? [])].sort((a, b) => Number(a[1]) - Number(b[1]))) {
    if (hidden && !next.columns.some((c) => c.id !== id && !c.hidden && t.find(c.id))) refuse('columns', 'cannot', id);
    else next = setHidden(next, id, hidden);
  }

  const rules = list<FormatRule>('formatRules', MAX_RULES, (item) => {
    const c = column('formatRules', item['col']);
    if (!c) return null;
    const rule = parseRule(item);
    let why: Why | null = rule ? (ruleKinds(t, c).includes(rule.kind) ? null : t.open && c.type === 'number' ? 'server' : 'cannot') : 'shape';
    if (item['kind'] === 'match') {
      const filter = readFilter(t, c, item['filter'], true);
      if (typeof filter === 'string') why = filter;
    }
    return why || !rule ? (refuse('formatRules', why ?? 'shape', c.id), null) : rule;
  });
  if (rules && !same(rules, state.formatRules ?? [])) {
    const { formatRules: _, ...rest } = next;
    next = rules.length ? { ...rest, formatRules: rules } : rest;
  }
  return { state: next, refused };
}

/** The conditions of an answer, undefined for none, or why they do not stand. */
function readWhere<R>(t: Target<R>, input: unknown): { readonly node: FilterNode | undefined } | { readonly why: Why; readonly col?: unknown } {
  let fault: { readonly why: Why; readonly col?: unknown } | undefined;
  const fail = (why: Why, col?: unknown): undefined => void (fault ??= { why, col });
  const walk = (node: unknown, depth: number): FilterNode | undefined => {
    const o = entry(node);
    if (o['kind'] === 'and' || o['kind'] === 'or') {
      if (!Array.isArray(o['nodes'])) return fail('shape');
      if (depth > MAX_WHERE_DEPTH) return fail('many');
      const nodes = o['nodes'].flatMap((child) => walk(child, depth + 1) ?? []);
      return nodes.length ? { kind: o['kind'], nodes } : undefined;
    }
    if (o['kind'] !== 'condition' || typeof o['key'] !== 'string' || (o['not'] != null && typeof o['not'] !== 'boolean')) return fail('shape');
    const c = t.find(o['key']);
    if (!c) return fail('column', o['key']);
    const filter = readFilter(t, c, o['filter']);
    return typeof filter === 'string' ? fail(filter, c.id) : { kind: 'condition', key: c.id, filter, ...(o['not'] === true && { not: true }) };
  };
  const node = walk(input, 1);
  if (fault) return fault;
  if (!node || !t.open) return { node };
  // A server is asked for the two dates of a moving range.
  const dated = (n: FilterNode): FilterNode => (n.kind === 'condition' ? (n.filter.kind === 'relative' ? { ...n, filter: { kind: 'date' } } : n) : { ...n, nodes: n.nodes.map(dated) });
  const refusal = refuseWhere(dated(node), t.support);
  return refusal ? { why: 'server', col: refusal.key } : { node };
}

/** What changed from one state of a grid to another, a line each, in the words of `messages`. Empty when nothing did. */
export function describeView<R>(options: ViewOptions<R>, before: ColumnState, after: ColumnState): readonly string[] {
  const t = targetOf(options, { ...after, calculated: [...(after.calculated ?? []), ...(before.calculated ?? []).filter((c) => !after.calculated?.some((d) => d.id === c.id))] });
  const { msgs } = t;
  const header = (id: string): string => t.find(id)?.header ?? id;
  const inWords = (id: string, filter: ColumnFilter): string => {
    const c = t.find(id);
    return c ? filterText(filter, c, msgs) : '';
  };
  const tree = (node: FilterNode): string => (node.kind === 'condition' ? msgs.viewCondition(header(node.key), inWords(node.key, node.filter), node.not === true) : msgs.viewJoined(node.kind, node.nodes.map(tree)));
  const out: string[] = [];

  for (const id of new Set([...Object.keys(after.filters), ...Object.keys(before.filters)])) {
    const [was, now] = [before, after].map((s) => (Object.hasOwn(s.filters, id) ? s.filters[id] : undefined));
    if (!same(was, now)) out.push(msgs.viewFilter(header(id), now ? inWords(id, now) : null));
  }
  if (!same(before.where, after.where)) out.push(msgs.viewConditions(after.where ? tree(after.where) : null));
  if (!same(before.group ?? [], after.group ?? [])) out.push(msgs.viewGrouped((after.group ?? []).map(({ col, unit }) => ({ column: header(col), ...(unit && { unit }) }))));
  if (!same(before.sort, after.sort)) out.push(msgs.viewSorted(after.sort.map(({ col, dir }) => ({ column: header(col), dir }))));

  const hiddenIn = (s: ColumnState): ReadonlySet<string> => new Set(s.columns.flatMap((c) => (c.hidden ? [c.id] : [])));
  const [was, now] = [hiddenIn(before), hiddenIn(after)];
  const names = (ids: ReadonlySet<string>, not: ReadonlySet<string>): readonly string[] => [...ids].filter((id) => !not.has(id) && t.find(id)).map(header);
  for (const [act, columns] of [['hidden', names(now, was)], ['shown', names(was, now)]] as const) if (columns.length) out.push(msgs.viewColumns(act, columns));

  const [old, fresh] = [before.formatRules ?? [], after.formatRules ?? []];
  const ruled = (act: 'added' | 'removed', rules: readonly FormatRule[], others: readonly FormatRule[]): void => {
    for (const rule of rules) {
      const c = t.find(rule.col);
      if (!others.some((other) => same(other, rule))) out.push(msgs.viewRule(act, header(rule.col), rule.name ?? (c ? ruleText(rule, c, msgs) : '')));
    }
  };
  ruled('added', fresh, old);
  ruled('removed', old, fresh);
  if (!same(old, fresh) && old.length === fresh.length && old.every((rule) => fresh.some((other) => same(other, rule)))) out.push(msgs.viewOther('rules'));

  // A state given before the grid filled it in names no columns, or some: only those in both are compared.
  const placed = (s: ColumnState, other: ColumnState): unknown => s.columns.filter((c) => other.columns.some((d) => d.id === c.id)).map(({ id, width, pin }) => [id, width, pin]);
  if (!same(placed(before, after), placed(after, before))) out.push(msgs.viewOther('layout'));
  if (!same(before.calculated ?? [], after.calculated ?? [])) out.push(msgs.viewOther('calculated'));
  return out;
}
