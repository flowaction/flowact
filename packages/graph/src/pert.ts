/// <reference lib="dom" />
// The lag editor reads text with `@flowact/time-editor`, whose types iterate DOM lists.
/// <reference lib="dom.iterable" />
/**
 * PERT dependency network: graph view options over the task store a Gantt shows. Each
 * record is a node, each `predecessors` entry an edge, and node values come from one scheduling pass over the store
 * with the input rules the Gantt uses for critical path and slack. PERT writes no dates: with `autoSchedule` on the
 * store it reads the dates that writes.
 */
import type { FieldOf, Id, RecordField, Relation, RelationField, Store } from '@flowact/data';
import {
  elapsedCalendar,
  isUnscheduled,
  readField,
  schedule,
  taskTimes,
  writeField,
  type Constraint,
  type LinkType,
  type Minute,
  type Predecessor,
  type ProjectAnchor,
  type ScheduledTask,
  type ScheduleLink,
  type ScheduleResult,
  type ScheduleTask,
  type TaskFieldMap,
  type TaskDurationUnit,
  type TaskKind,
  type WorkCalendar,
} from '@flowact/scheduling';
import { dateText, type DateTextOptions } from '@flowact/time';
import { formatLag, lagOf, parseLag, type DurationUnits, type Lag, type LagText } from '@flowact/time-editor';
import { icon } from '@flowact/time-editor/icons';
import { BADGE_CSS } from '@flowact/ui-css';
import { addUnits, timeScale, unitStart, xOf, type TimeScale, type ZoomLevel } from '@flowact/timeline';
import { edgeHomes, listEdgeId, listEdges, readGraph, type EdgeAccessor, type EdgeWrite, type GraphFields, type Point, type Size } from './contract.ts';
import { adoptStyle } from './adopt-style.ts';
import { containersOf, layered } from './layered.ts';
import { rowPaths } from './rows.ts';
import { CLEAR, STUB, type GraphLayout, type LayoutGraph, type NodeBox } from './layout.ts';
import { PERT_MESSAGES, type PertMessages } from './messages.ts';
import type { EdgeEditorFactory, GraphMarks, GraphOptions, NodeFactory } from './view/graph.ts';

/** The Gantt's task fields plus the node name. */
export type PertFields<R> = TaskFieldMap<R> & { readonly name?: FieldOf<R, string | undefined> | RecordField<R, string | undefined> };

export interface PertOptions<R> {
  /** The `getId` the store was made with. */
  readonly id: (record: R) => Id;
  /** The IANA zone time fields are read in. */
  readonly zone: string;
  readonly calendar: WorkCalendar;
  readonly calendars?: ReadonlyMap<string, WorkCalendar>;
  /** Default: plan forward from the earliest start. */
  readonly project?: ProjectAnchor;
  /** A schedule result to show instead of the pass PERT runs on each store change. */
  readonly result?: ScheduleResult<Id, string>;
  readonly locale?: string;
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  readonly calendarSystem?: string;
  readonly messages?: Partial<PertMessages>;
  /**
   * The work day of work-length text: lags the edge editor reads, and the durations and slacks `messages.duration`
   * writes. Default 8 hours, 5 days. Give the Gantt predecessor column's `workDay` so the same text is the same lag.
   */
  readonly workDay?: { readonly hoursPerDay: number; readonly daysPerWeek: number };
  /** The letters of that text, as the Gantt's `messages.units`; typed text also takes the English ones. Default `messages.units`. */
  readonly units?: DurationUnits;
  /** What an elapsed lag's unit letter starts with, as the Gantt's `messages.elapsed`. Default `messages.elapsed`; `e` is read whatever this says. */
  readonly elapsed?: string;
  /** Places each dated node at its start on a time scale (`options.fields.position`) instead of by `layered`. */
  readonly timeAxis?: PertTimeAxis;
  /**
   * How a summary task is drawn. `'node'` (default): one node, its children separate nodes. `'container'`: the `parent`
   * field is the graph hierarchy, read only, and a summary is a `'group'` container around its descendants, which the
   * view collapses with Space; on a time axis the box spans its children's x range.
   */
  readonly summaries?: 'node' | 'container';
}

/**
 * The time scale of the time-axis layout, built as the Gantt builds its own: from two cells of the zoom level's bottom
 * row before the earliest start, `hideNonWorking` folding away the non-working time of `PertOptions.calendar`. With the
 * same zoom level, `weekStart`, `calendarSystem` and calendar a node's x is the Gantt bar start x of its task, unless the
 * Gantt's scale starts earlier for a baseline or deadline before every start.
 */
export interface PertTimeAxis {
  readonly zoom: ZoomLevel;
  readonly hideNonWorking?: boolean;
  /** Default 1, Monday, as the Gantt's. */
  readonly weekStart?: number;
  /** Space between rows. Default 24. */
  readonly rowGap?: number;
}

/**
 * One node's values. A task the schedule places has its start, end and `scheduled`, the engine's values; any other
 * task has the dates it stores (a start an end and a duration imply is given, as the Gantt draws it), and an
 * unscheduled summary none.
 */
export interface PertNode {
  readonly kind: TaskKind;
  readonly start?: Minute;
  readonly end?: Minute;
  /** Work minutes from start to end on the task's calendar, 0 on a milestone. */
  readonly duration?: number;
  readonly scheduled?: ScheduledTask<string>;
}

/** A node's values as text: dates through `dateText`, work minutes through `messages.duration`. */
export interface PertText {
  readonly name: string;
  readonly kind: TaskKind;
  readonly scheduled: boolean;
  /** `ScheduledTask.critical`: the task is on the critical path. */
  readonly critical: boolean;
  readonly start?: string;
  readonly end?: string;
  readonly duration?: string;
  readonly totalSlack?: string;
  readonly freeSlack?: string;
}

export interface PertGraph<R> {
  /**
   * Spread into `createGraph` or a wrapper's `graph` component. Its `marks` name a critical task's node and a critical
   * link's edge `critical`, so the view sets `data-critical` on them and updates drawn nodes on every store change. Its
   * `nodeText` is the task name and `messages.values`, so edge names carry the name alone; on a time axis `undrawn`
   * lists the undated tasks, so the table alternative has their rows and their edges say `not scheduled`.
   */
  readonly options: Omit<GraphOptions<R>, 'node' | 'nodeSize' | 'layout'> & { readonly nodeSize?: Size; readonly layout?: (graph: LayoutGraph, previous: GraphLayout | null) => GraphLayout };
  /** The default node template: a card with the name, a duration badge, and the start and end; named by the name and `messages.values`. */
  readonly node: NodeFactory<R>;
  values(id: Id): PertNode | undefined;
  text(id: Id): PertText | undefined;
  /** The time-axis layout's scale, for a header drawn with `ticks`; undefined without `timeAxis` or a dated node. */
  scale(): TimeScale | undefined;
}

const KINDS: readonly LinkType[] = ['FS', 'SS', 'FF', 'SF'];
const LINK_TYPES: ReadonlySet<string> = new Set(KINDS);
const READ_ONLY: EdgeWrite = { kind: 'read-only' };
const CRITICAL: readonly string[] = ['critical'];
const NONE: readonly string[] = [];
/**
 * A container's header is one line, leading: the collapse button the view puts in its inline start corner, then the name
 * and badge, then the dates. No path crosses a header.
 */
const CONTAINER_CSS =
  '.fs-graph-node[data-container]{flex-direction:row;align-items:flex-start;gap:8px}.fs-graph-node[data-container] .fs-graph-pert-head{flex:0 1 auto;max-width:180px}.fs-graph-node[data-container] .fs-graph-pert-dates{margin-top:2px;max-width:112px}';
/** A container's header band in the layout, px: the card's 20px head line, the node padding and border, even. */
const HEAD = 32;
/** How far a time-axis container box reaches past its children's x range on each side, px per nesting level. */
const INSET = 12;

const linkType = (kind: string | undefined): LinkType => {
  if (kind === undefined || !LINK_TYPES.has(kind)) throw new RangeError(`not a link type: ${String(kind)}`);
  return kind as LinkType;
};

/** `p` with `type` and `lag`, the Gantt predecessor column's shape for an entry it changes: no `lag` or `lagUnit` key for 0. */
const retyped = ({ lag: _, lagUnit: __, ...rest }: Predecessor, type: LinkType, { lag, lagUnit }: Lag = { lag: 0, lagUnit: 'work' }): Predecessor => ({
  ...rest,
  type,
  ...(lag ? { lag, ...(lagUnit !== 'work' && { lagUnit }) } : {}),
});

/**
 * Edges from `predecessors`, as `listEdges` reads a `Relation` list: id `listEdgeId` (the Gantt link id), kind
 * the link type, FS when unset. An entry an edit leaves alone is written back as the same object; a new or retyped one
 * is `retyped`, the Gantt link edit's shape. Refuses a cycle; read-only when `predecessors` is a function.
 */
function predecessorEdges<R>(store: Store<R>, id: (record: R) => Id, field: NonNullable<TaskFieldMap<R>['predecessors']>, list: (r: R) => readonly Predecessor[] | undefined): EdgeAccessor {
  const writable = typeof field !== 'function';
  const entry = new WeakMap<Relation, Predecessor>();
  const relations: RelationField<R> = {
    read: (r) =>
      (list(r) ?? []).map((p) => {
        const rel = { ...p, kind: p.type ?? 'FS' };
        entry.set(rel, p);
        return rel;
      }),
    write: (r, rels) =>
      writeField<R, readonly Predecessor[]>(
        r,
        field as Exclude<typeof field, (x: R) => unknown>,
        rels.map((rel) => {
          const { kind, ...rest } = rel as Relation & Predecessor;
          return entry.get(rel) ?? retyped(rest, kind as LinkType, lagOf(rest));
        }),
      ),
  };
  const base = listEdges(store, id, relations, { acyclic: true });
  const accessor: EdgeAccessor = {
    read: base.read,
    subscribe: base.subscribe,
    writable,
    connect: (source, target, kind = 'FS') => (writable ? base.connect(source, target, linkType(kind)) : READ_ONLY),
    disconnect: (eid) => (writable ? base.disconnect(eid) : READ_ONLY),
    setKind: (eid, kind) => (writable ? base.setKind(eid, linkType(kind)) : READ_ONLY),
  };
  edgeHomes.set(accessor, edgeHomes.get(base)!);
  return accessor;
}

/**
 * Graph view options for the PERT network of `store`, read through the same `fields` and calendars as its Gantt. Node
 * values are `ScheduledTask` values of a `schedule()` pass with the Gantt's critical path input: dates as stored,
 * `gaps: 'preserve'`, links whose source is in the store, a task `isUnscheduled` judges so or inactive
 * (`TaskTimes.active`) left out. The pass runs at most once per store version, when a value is read.
 */
export function pert<R>(store: Store<R>, fields: PertFields<R>, options: PertOptions<R>): PertGraph<R> {
  // Without kinds every task is a plain task, and the schedule refuses a parent that is not a summary.
  if (fields.parent !== undefined && fields.kind === undefined) throw new RangeError('pert: fields.parent needs fields.kind, a parent being a summary task');
  const { calendar, calendars } = options;
  const units = options.units ?? options.messages?.units;
  const elapsed = options.elapsed ?? options.messages?.elapsed;
  const workDay = { basis: 'work', hoursPerDay: 8, daysPerWeek: 5, ...options.workDay } as const;
  const how: LagText = { hoursPerDay: workDay.hoursPerDay, daysPerWeek: workDay.daysPerWeek, ...(units && { units }), ...(elapsed !== undefined && { elapsed }) };
  const msg = { ...PERT_MESSAGES, ...options.messages };
  const duration = (work: number): string => msg.duration(work, workDay.hoursPerDay * 60, units);
  /** Whether `r` is a task whose length is clock time, which schedules around the clock and names no calendar. */
  const clocked = (r: R) => readField<R, TaskDurationUnit>(r, fields.durationUnit) === 'elapsed' && (readField<R, TaskKind>(r, fields.kind) ?? 'task') === 'task';
  const calendarOf = (r: R): WorkCalendar => {
    // A task whose length is clock time is measured around the clock, as the engine schedules and the Gantt draws it.
    if (clocked(r)) return elapsedCalendar;
    const key = readField<R, string>(r, fields.calendar);
    return (key === undefined ? undefined : calendars?.get(key)) ?? calendar;
  };
  const times = taskTimes(fields, options.zone, calendarOf);
  const kindOf = (r: R): TaskKind => readField<R, TaskKind>(r, fields.kind) ?? 'task';
  const boxed = options.summaries === 'container' && fields.parent !== undefined;

  const run = (): ScheduleResult<Id, string> | null => {
    const tasks: ScheduleTask<Id>[] = [];
    const links: ScheduleLink<Id, string>[] = [];
    const linkIds = new Set<string>();
    let first = Infinity;
    for (const id of store.ids()) {
      const r = store.get(id)!;
      const start = times.start(r);
      const end = times.end(r);
      const parent = readField<R, Id>(r, fields.parent);
      const constraint = readField<R, Constraint>(r, fields.constraint);
      const secondConstraint = readField<R, Constraint>(r, fields.secondConstraint);
      const key = readField<R, string>(r, fields.calendar);
      const kind = kindOf(r);
      // Only a task has a length to measure, so only a task carries the unit it is measured in.
      const unit = clocked(r) ? ({ durationUnit: 'elapsed' } as const) : {};
      let duration = times.duration(r);
      if (start !== undefined) first = Math.min(first, start);
      const base = {
        id,
        ...(parent !== undefined && { parent }),
        ...(constraint !== undefined && { constraint }),
        ...(secondConstraint !== undefined && { secondConstraint }),
        ...(key !== undefined && { calendar: key }),
        ...(start !== undefined && { start }),
        ...(end !== undefined && { end }),
        ...((!times.active(r, store.get) || isUnscheduled(kind, start, end, duration)) && { unscheduled: true }),
        ...(start !== undefined && times.manual(r) && { fixedStart: start }),
      };
      (times.predecessors(r) ?? []).forEach((p, i) => {
        const link = listEdgeId(linkIds, id, i);
        linkIds.add(link);
        if (store.get(p.source) !== undefined) links.push({ id: link, source: p.source, target: id, type: p.type ?? 'FS', ...(p.lag ? { lag: p.lag, ...(p.lagUnit && p.lagUnit !== 'work' && { lagUnit: p.lagUnit }) } : {}) });
      });
      if (kind !== 'task') {
        tasks.push(kind === 'summary' && duration !== undefined ? { ...base, kind, duration } : { ...base, kind });
        continue;
      }
      const split = fields.segments === undefined ? undefined : times.segments(r)?.segments;
      if (split) {
        tasks.push({ ...base, kind, ...unit, segments: split });
        continue;
      }
      if (duration === undefined && start !== undefined && end !== undefined) duration = Math.max(0, calendarOf(r).workBetween(start, end));
      tasks.push({ ...base, kind, ...unit, duration: duration ?? 0 });
    }
    const project = options.project ?? (Number.isFinite(first) ? { start: first as Minute } : null);
    if (!project) return null;
    return schedule({ tasks, links, project, calendar, ...(calendars && { calendars }), gaps: 'preserve' });
  };
  let version = -1;
  let last: ScheduleResult<Id, string> | null = null;
  const result = (): ScheduleResult<Id, string> | null => {
    if (options.result) return options.result;
    if (store.version !== version) {
      last = run();
      version = store.version;
    }
    return last;
  };

  const values = (id: Id): PertNode | undefined => {
    const r = store.get(id);
    if (r === undefined) return undefined;
    const kind = kindOf(r);
    const cal = calendarOf(r);
    const res = result();
    const s = res?.ok ? res.tasks.get(id) : undefined;
    if (s) {
      const work = s.segments ? s.segments.reduce((sum, g) => sum + cal.workBetween(g.start, g.end), 0) : cal.workBetween(s.start, s.end);
      return { kind, start: s.start, end: s.end, duration: kind === 'milestone' ? 0 : work, scheduled: s };
    }
    if (kind === 'summary') return { kind };
    const due = times.end(r);
    const length = times.duration(r);
    const start = times.start(r) ?? (kind === 'task' && due !== undefined && length !== undefined ? cal.add(due, -length) : undefined);
    const to = kind === 'milestone' && start !== undefined ? start : (due ?? (start !== undefined && length !== undefined ? cal.add(start, length) : undefined));
    const end = to !== undefined && start !== undefined && to < start ? start : to;
    return {
      kind,
      ...(start !== undefined && { start }),
      ...(end !== undefined && { end }),
      ...(start !== undefined && end !== undefined && { duration: kind === 'milestone' ? 0 : cal.workBetween(start, end) }),
    };
  };

  const format = dateText(
    { ...(options.locale !== undefined && { locale: options.locale }), ...(options.hourCycle && { hourCycle: options.hourCycle }), ...(options.calendarSystem !== undefined && { calendarSystem: options.calendarSystem }) },
    { dateStyle: 'medium', timeStyle: 'short' },
  );
  const date = (t: Minute): string => format.format(t * 60_000);
  const text = (id: Id): PertText | undefined => {
    const v = values(id);
    if (v === undefined) return undefined;
    const s = v.scheduled;
    return {
      name: readField<R, string>(store.get(id)!, fields.name) ?? String(id),
      kind: v.kind,
      scheduled: s !== undefined,
      critical: s?.critical === true,
      ...(v.start !== undefined && { start: date(v.start) }),
      ...(v.end !== undefined && { end: date(v.end) }),
      ...(v.duration !== undefined && { duration: duration(v.duration) }),
      ...(s && { totalSlack: duration(s.totalSlack), freeSlack: duration(s.freeSlack) }),
    };
  };

  /** The card's dates: month and day, the year and time left to the accessible name and the table. */
  const short = dateText(
    { ...(options.locale !== undefined && { locale: options.locale }), ...(options.hourCycle && { hourCycle: options.hourCycle }), ...(options.calendarSystem !== undefined && { calendarSystem: options.calendarSystem }) },
    { month: 'short', day: 'numeric' },
  );
  const shortDate = (t: Minute | undefined): string => (t === undefined ? '' : short.format(t * 60_000));

  /**
   * A card: the name and the duration badge on one line, the start and end under them. The node's
   * name is its text without those two, which are hidden from it: the name and `messages.values` in a visually hidden
   * span, the full text the card shortens.
   */
  const node: NodeFactory<R> = (el) => {
    const doc = el.ownerDocument;
    adoptStyle(el, BADGE_CSS);
    if (boxed) adoptStyle(el, CONTAINER_CSS);
    const head = doc.createElement('div');
    const name = doc.createElement('div');
    const full = doc.createElement('span');
    const badge = doc.createElement('span');
    const dates = doc.createElement('div');
    const from = doc.createElement('span');
    const arrow = icon(el, 'chevron-right');
    const to = doc.createElement('span');
    head.className = 'fs-graph-pert-head';
    name.className = 'fs-graph-pert-name';
    full.className = 'fs-graph-pert-values';
    badge.className = 'fs-badge is-num';
    dates.className = 'fs-graph-pert-dates';
    badge.setAttribute('aria-hidden', 'true');
    dates.setAttribute('aria-hidden', 'true');
    head.append(name, full, badge);
    dates.append(from, arrow, to);
    el.append(head, dates);
    return {
      update(record) {
        const id = options.id(record);
        const t = text(id);
        const v = values(id);
        if (t === undefined || v === undefined) return;
        name.textContent = t.name;
        full.textContent = msg.values(t);
        const point = t.kind === 'milestone';
        badge.textContent = point ? '' : (t.duration ?? '');
        badge.style.display = badge.textContent ? '' : 'none';
        if (t.kind === 'summary') badge.dataset['tone'] = 'outline';
        else delete badge.dataset['tone'];
        const dated = v.start !== undefined || v.end !== undefined;
        // A milestone is a point; a task missing an end or a start, or both, shows what `values` says of it.
        const one = point || v.start === undefined || v.end === undefined || shortDate(v.start) === shortDate(v.end);
        from.textContent = v.start !== undefined && v.end !== undefined ? shortDate(v.start) : point && v.start !== undefined ? shortDate(v.start) : msg.values(t);
        to.textContent = one ? '' : shortDate(v.end);
        arrow.style.display = one ? 'none' : '';
        if (!dated) el.dataset['unscheduled'] = '';
        else delete el.dataset['unscheduled'];
      },
      destroy() {},
    };
  };
  // Slack and critical change with other records. Given marks, the view updates every drawn node on a store change, so
  // the default template and wrapper templates showing `text` follow them.
  const marks: GraphMarks = {
    node: (id) => {
      const r = result();
      return r?.ok && r.tasks.get(id)?.critical ? CRITICAL : NONE;
    },
    edge: (id) => {
      const r = result();
      return r?.ok && r.criticalLinks.has(id) ? CRITICAL : NONE;
    },
  };

  const predecessors = fields.predecessors;
  const edges = predecessors === undefined ? undefined : predecessorEdges(store, options.id, predecessors, times.predecessors);
  // The card's 20px head line and 16px date line, 4px apart, inside the view's 4px node padding and 1px border, with
  // room for a larger text scale. Even, so a line from a side's middle lands on a whole px.
  const nodeSize = { width: 240, height: 72 };

  /**
   * The edge editor: the link type and lag of one `predecessors` entry, saved as the Gantt predecessor column saves an
   * item whose type or lag changed (`retyped`), in one transaction. The lag is text as the column reads it
   * (`parseLag` on `workDay`, `units` and `elapsed`): `1d 4h`, `24eh`, `50%`, `-` for a lead; text left as shown
   * keeps the stored lag.
   */
  const edgeEditor: EdgeEditorFactory = (el, edge) => {
    const doc = el.ownerDocument;
    const field = predecessors as Exclude<typeof predecessors, undefined | ((r: R) => unknown)>;
    /** The entry's index now: edge ids are list places, so it is found among the target's edges in read order. */
    const place = (): number => edges!.read().filter((e) => e.target === edge.target).findIndex((e) => e.id === edge.id);
    const was = times.predecessors(store.get(edge.target)!)![place()]!;
    const label = (text: string, control: HTMLElement): void => {
      const l = doc.createElement('label');
      l.append(text, control);
      el.append(l);
    };
    const type = doc.createElement('select');
    for (const k of KINDS) type.add(new Option(k, k, false, k === (was.type ?? 'FS')));
    label(msg.type, type);
    const lag = doc.createElement('input');
    lag.autocomplete = 'off';
    // Without the `+` of the Gantt column: the box holds one lag, and a sign only marks a lead.
    const shown = formatLag(lagOf(was), how).replace(/^\+/, '');
    lag.value = shown;
    const read = (): Lag | undefined => {
      if (lag.value === shown) return lagOf(was);
      const v = parseLag(lag.value, how);
      return v === undefined ? undefined : (v ?? { lag: 0, lagUnit: 'work' });
    };
    lag.addEventListener('input', () => lag.setCustomValidity(read() === undefined ? msg.notLag : ''));
    label(msg.lag, lag);
    return {
      save() {
        const at = place();
        const r = store.get(edge.target)!;
        const list = times.predecessors(r)!;
        const p = list[at]!;
        const t = type.value as LinkType;
        const value = read()!;
        const now = lagOf(p);
        if (t === (p.type ?? 'FS') && value.lag === now.lag && value.lagUnit === now.lagUnit) return null;
        if (list.some((q, i) => i !== at && q.source === p.source && (q.type ?? 'FS') === t)) return { kind: 'duplicate' };
        const next = list.map((q, i) => (i === at ? retyped(q, t, value) : q));
        store.transact((d) => d.update(edge.target, (x) => writeField<R, readonly Predecessor[]>(x, field, next)));
        return null;
      },
    };
  };

  // Time-axis layout: x is the start's x on the scale (the end's for a node with an end only), y the node's row. Rows
  // follow `layered`'s reading order (layer, then place in the layer), one node per row as in the Gantt, so no two
  // boxes overlap. An undated node has no place on a time axis, so the view's store leaves it out, and with it its
  // edges, as the Gantt draws no bar or link line for it.
  const axis = options.timeAxis;
  let axisVersion = -1;
  let axisScale: TimeScale | undefined;
  let points = new Map<Id, Point>();
  let dated: readonly Id[] = [];
  const timeLayout = (): void => {
    if (!axis || store.version === axisVersion) return;
    axisVersion = store.version;
    const read = readGraph(store, { id: options.id, ...(edges && { edges }) });
    let lo = Infinity;
    let hi = -Infinity;
    for (const id of read.nodes) {
      const v = values(id);
      lo = Math.min(lo, v?.start ?? v?.end ?? Infinity);
      hi = Math.max(hi, v?.end ?? v?.start ?? -Infinity);
    }
    hi = Math.max(lo, hi);
    points = new Map();
    dated = [];
    axisScale = undefined;
    if (!Number.isFinite(lo)) return;
    // Gantt `buildScale`: two bottom cells of margin on each side.
    const { zoom, weekStart = 1 } = axis;
    const { calendarSystem } = options;
    const bottom = zoom.rows.at(-1) ?? { unit: 'day' as const };
    const start = addUnits(bottom, unitStart(bottom, lo as Minute, weekStart, calendarSystem), -2, calendarSystem);
    const endCell = unitStart(bottom, hi as Minute, weekStart, calendarSystem);
    const end = addUnits(bottom, endCell === hi ? endCell : addUnits(bottom, endCell, 1, calendarSystem), 2, calendarSystem);
    const scale = timeScale({ start, end, zoom, weekStart, ...(calendarSystem !== undefined && { calendarSystem }), ...(axis.hideNonWorking && { hideNonWorking: calendar }) });
    axisScale = scale;
    const laid = layered({ nodes: read.nodes.map((id) => ({ id, ...nodeSize })), edges: read.edges });
    const order = [...laid.nodes].sort(([, a], [, b]) => a.y - b.y || a.x - b.x);
    const pitch = nodeSize.height + (axis.rowGap ?? 24);
    let row = 0;
    for (const [id] of order) {
      const v = values(id);
      const t = v?.start ?? v?.end;
      if (t !== undefined) points.set(id, { x: xOf(scale, t), y: row++ * pitch });
    }
    dated = read.nodes.filter((id) => points.has(id));
  };
  const datedIds = (): readonly Id[] => {
    timeLayout();
    return dated;
  };
  const shown: Store<R> = axis
    ? {
        get: (id) => store.get(id),
        has: (id) => store.has(id),
        ids: datedIds,
        get size() {
          return datedIds().length;
        },
        get version() {
          return store.version;
        },
        transact: (write, o) => store.transact(write, o),
        subscribe: (listener) => store.subscribe(listener),
        beforeCommit: (hook) => store.beforeCommit(hook),
        undo: () => store.undo(),
        redo: () => store.redo(),
        forget: (tx) => store.forget(tx),
        get canUndo() {
          return store.canUndo;
        },
        get canRedo() {
          return store.canRedo;
        },
      }
    : store;
  const position: RecordField<R, Point | undefined> = {
    read: (r) => {
      timeLayout();
      return points.get(options.id(r));
    },
    // The x is a date, edited in the Gantt, so a move writes nothing.
    write: (r) => r,
  };

  // Summary containers. The parent field is read only: PERT writes dependencies alone, and a task moved
  // under a plain task would make the schedule throw.
  const parent: GraphFields<R>['parent'] = boxed ? { read: (r) => readField<R, Id>(r, fields.parent), write: (r) => r } : undefined;
  const container = (id: Id): 'group' | undefined => {
    const r = store.get(id);
    return r !== undefined && kindOf(r) === 'summary' ? 'group' : undefined;
  };
  /**
   * The time-axis layout with containers: each node at its time-axis x, one row each in `layered` reading order, a
   * container's descendants in the rows under its own, its box from its children's first x to their last right edge,
   * its own height a header and `rowGap / 2` around what it holds, as `layered` pads a container.
   */
  const boxLayout = (g: LayoutGraph): GraphLayout => {
    timeLayout();
    const gap = axis!.rowGap ?? 24;
    const boxes = containersOf(g, container);
    const up = new Map(g.nodes.map((n) => [n.id, n.parent]));
    const held = new Map<Id | undefined, Id[]>();
    for (const n of g.nodes) {
      let p = n.parent;
      while (p !== undefined && !boxes.has(p)) p = up.get(p);
      if (held.has(p)) held.get(p)!.push(n.id);
      else held.set(p, [n.id]);
    }
    // A container's rows go where the first row of it and what it holds would be in reading order.
    const first = new Map<Id, number>();
    const rank = (id: Id): number => {
      let r = first.get(id);
      if (r === undefined) first.set(id, (r = Math.min(points.get(id)!.y, ...(held.get(id) ?? []).map(rank))));
      return r;
    };
    const byRank = (ids: readonly Id[]): Id[] => [...ids].sort((a, b) => rank(a) - rank(b));
    const size = new Map(g.nodes.map((n) => [n.id, n]));
    const nodes = new Map<Id, NodeBox>();
    let y = 0;
    let right = 0;
    const place = (id: Id): [number, number] => {
      const { x } = points.get(id)!;
      const { width, height } = size.get(id)!;
      const top = y;
      if (!boxes.has(id)) {
        nodes.set(id, { x, y, width, height });
        y += height + gap;
        right = Math.max(right, x + width);
        return [x, x + width];
      }
      y += height + Math.max(gap / 2, CLEAR + STUB);
      let lo = Infinity;
      let hi = -Infinity;
      for (const [a, b] of byRank(held.get(id)!).map(place)) [lo, hi] = [Math.min(lo, a - INSET), Math.max(hi, b + INSET)];
      const bottom = y - gap / 2;
      nodes.set(id, { x: lo, y: top, width: hi - lo, height: bottom - top });
      y = bottom + gap;
      return [lo, hi];
    };
    for (const id of byRank(held.get(undefined) ?? [])) place(id);
    return { nodes, edges: new Map(), parents: new Map(), width: right, height: Math.max(0, y - gap) };
  };
  /** A container's own size in the layout input: its header band. */
  const headed = (g: LayoutGraph): LayoutGraph => {
    const boxes = containersOf(g, container);
    return { nodes: g.nodes.map((n) => (boxes.has(n.id) ? { ...n, height: HEAD } : n)), edges: g.edges };
  };
  /**
   * The container layout with right-angled paths that cross no card and no header: `layered`'s own on the network, and
   * on the time axis `rowPaths` over the cards and the container headers, each a row of its own.
   */
  const boxedLayout = (g: LayoutGraph, previous: GraphLayout | null): GraphLayout => {
    const h = headed(g);
    if (!axis) return layered(h, { container, ...(previous && { previous }) });
    const laid = boxLayout(h);
    const boxes = containersOf(h, container);
    const rows = new Map([...laid.nodes].map(([id, b]) => [id, boxes.has(id) ? { ...b, height: HEAD } : b]));
    return { ...laid, edges: rowPaths(rows, h.edges, INSET, new Map([...boxes.keys()].map((id) => [id, laid.nodes.get(id)!]))) };
  };
  /** The time-axis layout without containers: each node at its position, `rowPaths` between them. */
  const rowLayout = (g: LayoutGraph): GraphLayout => {
    const nodes = new Map(g.nodes.map((n) => [n.id, { ...n.fixed!, width: n.width, height: n.height }]));
    const boxes = [...nodes.values()];
    const [width, height] = [Math.max(0, ...boxes.map((b) => b.x + b.width)), Math.max(0, ...boxes.map((b) => b.y + b.height))];
    return { nodes, edges: rowPaths(nodes, g.edges, INSET), parents: new Map(), width, height };
  };

  return {
    options: {
      store: shown,
      fields: {
        id: options.id,
        ...(edges && { edges }),
        ...(fields.kind !== undefined && { kind: fields.kind as GraphFieldKind<R> }),
        ...(axis && !boxed && { position }),
        ...(parent && { parent }),
      },
      ...(boxed && { container }),
      ...((boxed || axis) && { layout: boxed ? boxedLayout : rowLayout }),
      nodeSize,
      marks,
      kinds: KINDS,
      ...(edges?.writable && { edgeEditor }),
      nodeText: (id) => {
        const t = text(id);
        return t && { name: t.name, values: msg.values(t) };
      },
      ...(axis && {
        undrawn: () => {
          timeLayout();
          return store.ids().filter((id) => !points.has(id));
        },
      }),
    },
    node,
    values,
    text,
    scale: () => {
      timeLayout();
      return axisScale;
    },
  };
}

type GraphFieldKind<R> = NonNullable<GraphOptions<R>['fields']['kind']>;
