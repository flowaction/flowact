/**
 * Graph view demo data. 10,000 nodes with position values on a 100 x 100 grid, each waiting on its left and upper
 * neighbor (`after`, a `Relation` list), so 19,800 edges; edges from the upper neighbor have kind `up`. Edits pick
 * kinds from `['up', 'next']`. `?layered` instead gives 300 nodes without position values in chains of ten, which
 * `layered` places; with `?groups` the fourth to seventh node of each chain have its third node as `parent`, so each
 * third node is a group, and the palette also adds a task inside node 2; `&containers` draws the groups as containers.
 * `?layered&lanes` instead adds three lane nodes, 300 to 302, the first half of chain c in lane c % 3 and the second
 * half in the next lane. `?pert` instead gives the PERT network
 * (`pert`) of the Gantt pages' first `?tasks` (default 200) tasks under the same `autoSchedule`, `layered` with
 * `orthogonal` paths, its text in
 * `?locale`, `?hourCycle` and `?calendarSystem`; its edits pick the link types of `pert().options.kinds`, and its edge
 * editor sets an edge's type and lag, its lag and work lengths read as `lagOf` says (`?workDay`, `?units`). With `?axis=<zoom level name>` it is the time-axis layout, `?hide` hiding
 * non-working time as on the Gantt pages, `pert`'s own layout drawing its row paths. `&summaries` draws summary tasks as
 * containers (`summaries: 'container'`) with `pert`'s own layout on both. `?messages=custom` and `?locale=` reach the view on every page, and
 * `?dir=rtl` makes the page right to left. The grid pages also have a size field (`w`, `h`), a node editor of the
 * title, and a palette adding a task or a milestone.
 * Selecting and opening, for graph-selection.test.mjs: `?selection=1,2` starts a controlled selection, `&apply` makes
 * the page apply every reported one, `?open` adds an open handler and `?open=prevent` one that also stops the graph's
 * own action, and `?readonly` drops the node editor and the palette. `selections` and `opens` hold what the two
 * callbacks were given.
 * `?collapsed=2,12` starts with those groups collapsed, and `collapses` holds what `onCollapsedChange` was given.
 * `?edit` turns on undo, delete and copy by key; `&keep=5` refuses to delete those ids, and `&links` keeps the edges of the grid in a
 * store of their own, `window.links`, each with a `note` its copy gets too.
 * `?toolbar` has the toolbar of a node; `?toolbar=own` takes duplicate out of it and adds a button.
 * `?locked=5` makes those ids read only.
 * `?snap` lines nodes up, with `&grid=25` to a grid too; `?snap=grid` has no guides.
 * `?reconnect` lets the ends of edges be moved, and `&deny=5` refuses every edge to those ids, or `&deny=out` to a port of that name.
 * `?insert` lets a node be put into an edge, and `?insert=one` with one entry in the palette and no kinds.
 * `?animation` slides nodes and edges to their places after a layout.
 * `?later` has a layout that answers later: `layered`, when a test calls `resolve()` or `reject(message)` of the next of `window.answers`.
 * `?minimap` adds the minimap, and `?resize` the resize handles, with a least size of 80 x 32 and no node wider than 400. `?box` turns `boxSelection` on, and `views` holds what `onViewChange` was given.
 */
import { createStore, type Id, type Relation, type Store } from '@flowact/data';
import type { OpenInfo, OpenPart, SelectionChange } from '@flowact/dom';
import { graphAnimation, graphClipboard, graphHistory, graphInsert, graphMinimap, graphPorts, graphReconnect, graphSnap, graphToolbar, graphRemoval, graphResizeHandles, layered, listEdges, orthogonal, pert, PERT_MESSAGES, storeEdges, type CollapsedRows, type GraphLayout, type GraphMessages, type GraphOptions, type GraphView, type LayoutGraph } from '@flowact/graph';
import { autoSchedule } from '@flowact/scheduling';
import { ZOOM_LEVELS } from '@flowact/timeline';
import { calendar, calendars, fields as taskFields, lagOf, makeTasks, PROJECT_START, type Task } from './gantt-scenario.ts';
import { customMessages, GRAPH, LOCALE, PERT } from './messages.ts';
import { menuOption } from './menu-demo.ts';

export interface GridNode {
  readonly id: number;
  readonly title: string;
  readonly x?: number;
  readonly y?: number;
  readonly parent?: number;
  readonly w?: number;
  readonly h?: number;
  readonly after: readonly Relation[];
}

const params = new URLSearchParams(location.search);
if (params.get('dir') === 'rtl') document.documentElement.dir = 'rtl';
const layeredPage = params.has('layered');
const lanes = layeredPage && params.has('lanes');
const groups = layeredPage && !lanes && params.has('groups');
/** `?ports` gives every node three ports, and the links along a row (or down a layered chain) start and end at them. */
const ports = params.has('ports');
const joint = ports ? { sourcePort: layeredPage ? 'else' : 'out', targetPort: 'in' } : {};
const LANES = 3;
const SIDE = 100;
/** `?late` starts with no records; `window.arrive()` adds them, as an app whose data loads after the view does. */
const late = params.has('late');

/** `?size=auto` makes nodes as tall as their text, `?size=both` as wide too; `&most=100` is the tallest. `?long` gives every third node a long text. */
const long = params.has('long');
const size = params.get('size');
const sizing = size ? { nodeSize: { width: size === 'both' ? 'auto' as const : 160, height: 'auto' as const }, ...(params.has('most') && { maxNodeSize: { height: Number(params.get('most')) } }) } : {};
const titleOf = (i: number): string => `Node ${i}${long && i % 3 === 1 ? ' has a name so long that it needs more than one line to be read whole' : ''}`;

function records(): GridNode[] {
  const out: GridNode[] = [];
  if (layeredPage) {
    for (let i = 0; i < 300; i++) {
      const inGroup = groups && i % 10 >= 3 && i % 10 <= 6;
      const lane = 300 + ((Math.floor(i / 10) + (i % 10 >= 5 ? 1 : 0)) % LANES);
      out.push({ id: i, title: titleOf(i), after: i % 10 ? [{ source: i - 1, ...joint }] : [], ...(inGroup && { parent: i - (i % 10) + 2 }), ...(lanes && { parent: lane }) });
    }
    if (lanes) for (let k = 0; k < LANES; k++) out.push({ id: 300 + k, title: `Lane ${String.fromCharCode(65 + k)}`, after: [] });
    return out;
  }
  for (let i = 0; i < SIDE * SIDE; i++) {
    const col = i % SIDE;
    const after: Relation[] = [];
    if (col > 0) after.push({ source: i - 1, ...joint });
    if (i >= SIDE) after.push({ source: i - SIDE, kind: 'up' });
    out.push({ id: i, title: titleOf(i), x: col * 240, y: Math.floor(i / SIDE) * 120, after });
  }
  return out;
}

export type Node = GridNode | Task;

const tasks = params.has('pert') ? createStore<Task>({ getId: (t) => t.id, records: makeTasks(Number(params.get('tasks') ?? 200)) }) : undefined;
if (tasks) autoSchedule(tasks, taskFields, { project: { start: PROJECT_START }, calendar, calendars });
const pertMessages = customMessages ? { ...PERT_MESSAGES, ...PERT } : PERT_MESSAGES;
const zoom = ZOOM_LEVELS.find((z) => z.name === params.get('axis'));
const timeAxis = zoom && { zoom, hideNonWorking: params.has('hide') };
export const pertView = tasks && pert(tasks, taskFields, { id: (t) => t.id, zone: 'UTC', calendar, calendars, ...LOCALE, messages: pertMessages, ...(timeAxis && { timeAxis }), ...(params.has('summaries') && { summaries: 'container' as const }), ...lagOf(params) });
const view = { ...(LOCALE.locale !== undefined && { locale: LOCALE.locale }), ...(customMessages && { messages: GRAPH }) };
const grid = tasks ? undefined : createStore<GridNode>({ getId: (n) => n.id, records: late ? [] : records() });
if (late) Object.assign(window, { arrive: () => grid!.transact((d) => records().forEach((r) => d.add(r))) });
let added = grid?.ids().length ?? 0;
interface Link { readonly id: string; readonly from: Id; readonly to: Id; readonly kind?: string; readonly note: string }
let linked = 0;
const links = grid && params.has('links')
  ? createStore<Link>({ getId: (l) => l.id, records: records().flatMap((r) => r.after.map((a) => ({ id: `l${linked++}`, from: a.source, to: r.id, ...(a.kind && { kind: a.kind }), note: `${a.source}-${r.id}` }))) })
  : undefined;
if (links) Object.assign(window, { links });
const edit = params.has('edit') && grid && {
  history: graphHistory,
  removal: graphRemoval,
  clipboard: graphClipboard<GridNode>({ copy: (r) => ({ ...r, id: added, title: `Copy ${added++}` }) }),
  ...(params.has('keep') && { canRemove: (q: { records: readonly GridNode[] }) => !q.records.some((r) => params.get('keep')!.split(',').includes(String(r.id))) }),
};
/** The node editor: one input for the title; Save writes the title alone, and nothing when it is unchanged. */
const nodeEditor: GraphOptions<GridNode>['nodeEditor'] = (el, record) => {
  const input = document.createElement('input');
  input.setAttribute('aria-label', 'Title');
  input.value = record.title;
  el.append(input);
  return { save: () => void (input.value !== record.title && grid!.transact((d) => d.update(record.id, (r) => ({ ...r, title: input.value })), { origin: 'user' })) };
};
const palette = [
  { label: 'Task', create: (): GridNode => ({ id: added, title: `Node ${added++}`, after: [] }) },
  { label: 'Milestone', create: (): GridNode => ({ id: added, title: `Milestone ${added++}`, w: 80, h: 48, after: [] }) },
  ...(groups ? [{ label: 'Grouped task', create: (): GridNode => ({ id: added, title: `Node ${added++}`, parent: 2, after: [] }) }] : []),
];

export const store = (tasks ?? grid) as unknown as Store<Node>;

/** Selections the graph reported, in order; with `&apply` the page applies each through the same hook a test uses. */
export const selections: Id[][] = [];
export const onSelectionChange = ({ ids }: SelectionChange): void => {
  selections.push([...ids]);
  if (params.has('apply')) (window as unknown as { demo?: GraphDemo }).demo?.selection(ids);
};
/** Opens the graph reported: the node, the part hit, the gesture, and the record's text, so a test sees it came with it. */
export const opens: { id: Id; part: OpenPart; type: string; name: string }[] = [];
export const onOpen = (open: OpenInfo<Node>): void => {
  opens.push({ id: open.id, part: open.part, type: open.event.type, name: nodeText(open.record) });
  if (params.get('open') === 'prevent') open.event.preventDefault();
};
/** The collapsed groups the graph reported, in order. */
export const collapses: CollapsedRows[] = [];
/** Views the graph reported, in order. */
export const views: GraphView[] = [];
/** `?node=controls`: the vanilla page draws a button and a text field in every node, as an app with its own controls does. */
export const nodeControls = params.get('node') === 'controls';
/** `?selection=1,2`: the ids the page holds as the controlled selection, undefined without it. */
export const startSelection = params.has('selection') ? params.get('selection')!.split(',').filter(Boolean).map((id) => (grid ? Number(id) : id)) : undefined;
/** `?lock=all` locks every record, `?lock=1,2` those ids, as the shared edit-guard rules ask of every view. */
const lock = params.get('lock');
const readOnly = lock === null ? undefined : lock === 'all' ? true : ((r: Node) => lock.split(',').includes(String((r as GridNode).id)));
const deny = params.get('deny')?.split(',');
const joins = {
  ...(params.has('reconnect') && { reconnect: graphReconnect }),
  ...(params.has('toolbar') && {
    nodeToolbar: graphToolbar<GridNode>(params.get('toolbar') === 'own'
      ? { actions: (own, records) => [...own.filter((a) => a.id !== 'duplicate'), { id: 'title', label: `Shout ${records.length}`, run: (ids) => grid!.transact((d) => ids.forEach((id) => d.update(id, (r) => ({ ...r, title: r.title.toUpperCase() }))), { origin: 'user' }) }] }
      : {}),
  }),
  ...(params.has('animation') && { animation: graphAnimation() }),
  ...(params.has('insert') && { insert: graphInsert }),
  ...(params.has('locked') && { readOnly: (r: GridNode) => params.get('locked')!.split(',').includes(String(r.id)) }),
  ...(params.has('snap') && { snap: graphSnap({ guides: params.get('snap') !== 'grid', ...(params.has('grid') && { grid: Number(params.get('grid')) }) }) }),
  ...(deny && { canConnect: (q: { target: Node; targetPort?: string }) => !deny.includes(String((q.target as GridNode).id)) && !deny.includes(q.targetPort ?? '') }),
};
/** What every page passes besides its own data: the texts, the selection and open signals, and the edit guard. */
const answers: { resolve(): void; reject(message: string): void }[] = [];
if (params.has('later')) Object.assign(window, { answers });
const signals = {
  ...(params.has('later') && {
    layout: (g: LayoutGraph, previous: GraphLayout | null) => new Promise<GraphLayout>((done, fail) => void answers.push({ resolve: () => done(layered(g, { ...(previous && { previous }), ...(groups && params.has('containers') && { container: () => 'group' as const }) })), reject: (message) => fail(new Error(message)) })),
  }),
  ...(startSelection && { selection: startSelection }),
  onSelectionChange,
  ...(params.has('collapsed') && { collapsed: { ids: params.get('collapsed')!.split(',').map(Number) } }),
  onCollapsedChange: (c: CollapsedRows) => void collapses.push(c),
  onViewChange: (view: GraphView) => void views.push(view),
  ...(params.has('box') && { boxSelection: true }),
  ...(ports && { ports: graphPorts<Node>(() => [{ id: 'in', side: 'left', label: 'In' }, { id: 'out', side: 'right', label: 'Out' }, { id: 'else', side: 'bottom', at: 0.75, label: 'Else' }]) }),
  ...(params.has('minimap') && { minimap: graphMinimap }),
  ...(params.has('resize') && { resizeHandles: graphResizeHandles, minNodeSize: { width: 80, height: 32 }, canResize: ({ size }: { size: { width: number } }) => size.width <= 400 }),
  ...(params.has('open') && { onOpen }),
  ...menuOption,
  ...(readOnly !== undefined && { readOnly }),
  ...joins,
  ...sizing,
  // `?fit` leaves the fitting to the view, on the first draw and on every resize of the box.
  ...(params.has('fit') && { fit: true }),
};

export const options = (
  grid
    ? {
        store: grid,
        fields: { id: (n: GridNode) => n.id, edges: links ? storeEdges(links, { id: (l) => l.id, source: 'from', target: 'to', kind: 'kind', create: ({ source, target, kind }, copied) => ({ note: '', ...copied, id: `l${linked++}`, from: source, to: target, ...(kind !== undefined && { kind }) }) }) : listEdges(grid, (n) => n.id, 'after'), position: { x: 'x', y: 'y' }, size: { width: 'w', height: 'h' }, ...((groups || lanes) && { parent: 'parent' as const }) },
        label: 'Task network',
        ...(params.get('insert') !== 'one' && { kinds: ['up', 'next'] }),
        nodeText: (id: number) => grid.get(id) && { name: grid.get(id)!.title },
        // `?readonly` leaves both out, so the page has no editing for a selection or an open gesture to run into.
        ...(params.has('readonly') ? {} : { nodeEditor, palette: params.get('insert') === 'one' ? palette.slice(0, 1) : palette }),
        ...(groups && params.has('containers') && { container: () => 'group' as const }),
        ...(lanes && { container: (id: number) => (id >= 300 ? ('lane' as const) : undefined) }),
        ...edit,
        ...view,
        ...signals,
      }
    : {
        ...pertView!.options,
        label: 'Task dependency network',
        // Orthogonal paths around the task boxes on the layered network. The time axis and containers bring `pert`'s
        // own layout.
        ...(!timeAxis && !params.has('summaries') && { layout: (g: LayoutGraph, previous: GraphLayout | null) => orthogonal(g, layered(g, previous ? { previous } : {})) }),
        ...view,
        ...signals,
      }
) as unknown as Omit<GraphOptions<Node>, 'node' | 'label'> & { readonly label: string };

/** What a node template shows: a grid node's title, a PERT node's name and values. */
export function nodeText(n: Node): string {
  if ('title' in n) return n.title;
  const t = pertView!.text(n.id)!;
  return `${t.name} ${pertMessages.values(t)}`;
}

/** Template views created and destroyed, counted by the page's node template. */
export const log = { created: 0, destroyed: 0 };

/** Each sets an option whose change recreates the view, except `selection`, which goes through the `selection` prop. */
export interface GraphDemo {
  label(label: string): void;
  messages(messages: Partial<GraphMessages>): void;
  locale(locale: string): void;
  /** Shows these nodes as selected, through the `selection` prop on the wrapper pages. */
  selection(ids: readonly Id[]): void;
  /** Sets these as an app does, through the props on the wrapper pages. */
  set(props: Pick<GraphOptions<Node>, 'collapsed' | 'filter' | 'view'>): void;
  unmount(): void;
}
