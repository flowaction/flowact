/**
 * The Gantt pages' store, previewer, and options from the page query. The vanilla and wrapper pages
 * show the same Gantt from this module.
 */
import { connect, createStore, type Id, type RowRequest, type Store } from '@flowact/data';
import { assignmentColumn, baselineColumn, durationColumn, ganttBarJumps, ganttOverview, ganttTotals, predecessorColumn, taskClipboard, taskEditor, wbsColumn, type CollapsedRows, type GanttBaseline, type LoadSelection, type GanttLayer, type GanttLayerContext, type GanttLayerName, type GanttMarker, type GanttMessages, type GanttOptions, type GanttPreviewer, type GanttResources, type GanttTooltipContext, type UnloadedTask } from '@flowact/gantt';
import type { OpenInfo, OpenPart, SelectionChange } from '@flowact/dom';
import { dragInOption } from './drag-in-demo.ts';
import { menuOption } from './menu-demo.ts';
import { newTooltipLog, tooltipDemo } from './tooltip-demo.ts';
import type { ColumnDef, ColumnState } from '@flowact/grid';
import { autoSchedule, refuseOverlap, type LevelPlan, type LevelRequest, type Minute, type Preview, type ScheduleCalendars, type ScheduledTask, type ScheduleResult } from '@flowact/scheduling';
import { calendar, calendars, DAY, date, lagOf, makeResources, PROJECT_START, setupOf, type IsoTask, type Resource, type Task } from './gantt-scenario.ts';
import type { ToWorker } from './gantt-worker.ts';
// The worker's own chunk, as a URL. `new Worker(new URL(...))` would read the same chunk, but a page that enforces
// Trusted Types takes a worker URL only from a policy, and a policy needs the URL as a string.
import ganttWorker from './gantt-worker.ts?worker&url';
import { keyDuration, keyField, minutes } from '@flowact/time';
import { ZOOM_LEVELS, type ZoomLevel } from '@flowact/timeline';
import type { TimeEditorMessages } from '@flowact/time-editor';
import { customMessages, GANTT, GRID, LOCALE, TIME } from './messages.ts';

export type Row = Task | IsoTask;

const params = new URLSearchParams(location.search);
/** `?rtl` draws the page right to left; set before the Gantt reads its container's direction. */
if (params.has('rtl')) document.documentElement.dir = 'rtl';
const n = Number(params.get('tasks') ?? 10_000);
/** `?format=iso` stores dates as offset ISO strings and reads them through time fields. */
const format = params.get('format');
/** `?resources=N` assigns leaves to N resources, adds a Resource column, and shows the load panel. */
const resourceCount = Number(params.get('resources') ?? 0);
/** `?split` makes some tasks split tasks (`partsOf`). */
const split = params.has('split');
/** `?baselines=N` draws the baseline pair and N - 1 saved plans (`withPlans`); `?variance` adds the three difference columns. */
const baselineCount = Number(params.get('baselines') ?? 0);
/**
 * `?elapsed` keeps some task lengths in clock minutes (`withElapsed`), maps `fields.durationUnit`, and adds the
 * Duration column that shows and takes the unit. `?elapsed=noUnit` keeps the records and the column but maps no unit
 * field, so the column refuses an elapsed length instead of storing clock minutes as working minutes.
 */
const elapsed = params.has('elapsed') ? (params.get('elapsed') === 'noUnit' ? 'noUnit' : 'unit') : false;
const { records, fields, columns: taskColumns, zone } = setupOf(format, n, resourceCount, split, baselineCount > 0, elapsed);
const resources: GanttResources<Resource> | undefined =
  resourceCount > 0 ? { records: createStore<Resource>({ getId: (r) => r.id, records: makeResources(resourceCount) }), name: (r) => r.name } : undefined;
/** `?create` turns on the input row. Task takes typed text, Start is a time cell, and `created` logs each call. */
const creating = params.has('create');
export const created: Partial<Row>[] = [];
const create = (values: Partial<Row>): Row | null => {
  created.push(values);
  return values.name === 'Refused' ? null : ({ id: `new${created.length}`, kind: 'task', ...values } as Row);
};
Object.assign(globalThis, { created });
let copies = 0;
const asked: unknown[] = [];
Object.assign(globalThis, { asked });
const named = (c: ColumnDef<Row>): ColumnDef<Row> => (creating && c.id === 'name' ? { ...c, value: (r) => r.name ?? null, set: (r, v) => (typeof v === 'string' && v !== '' ? { ...r, name: v } : r) } : c);
/** `?messages=custom` edits Start through the time editor, so its texts show; `?create` does too, in the page's format. */
const startTime = (customMessages && format !== 'iso') || creating ? (typeof fields.start === 'string' ? keyField<Row>('start', minutes) : fields.start) : undefined;
/** `?bands` puts a Plan header band over Start and End, so the task table has a header row the chart head must cover. */
const banded = (c: ColumnDef<Row>): ColumnDef<Row> => (params.has('bands') && (c.id === 'start' || c.id === 'end') ? { ...c, headerBands: ['Plan'] } : c);
const timed = taskColumns.map((c) => banded(c.id === 'start' && startTime ? { id: 'start', header: 'Start', time: startTime, width: 140 } : named(c)));
/**
 * `?branch` keeps the projects in the store and the rest on an in-page server that `loadRows` answers by the `parent`
 * filter, so expanding a summary loads its children. `branchServer` delays or fails answers and logs requests.
 */
const branch = params.has('branch');
export const branchServer = { delay: 0, fail: false, requests: [] as Omit<RowRequest, 'cursor'>[] };
/**
 * `?unloaded` gives one task a predecessor whose record the store does not hold (`away`), the case of a plan loaded
 * in parts. The page answers for that id through this holder, so a test can add the name, the dates and the limit
 * one at a time and watch the mark, the column and the schedule follow.
 */
export const away: { task?: UnloadedTask } = {};
const AWAY = 'away';
/** The reader the page hands the Gantt, so a test can pass the same function back to `update` after it changes `away`. */
export const unloadedReader = (id: Id): UnloadedTask | undefined => (id === AWAY ? away.task : undefined);
Object.assign(globalThis, { away, unloadedReader });
/** The first leaf that already has predecessors, so the unloaded one stands beside a loaded one. */
const waiter = params.has('unloaded') ? records.find((r) => (r as Task).preds?.length) : undefined;
const withAway = waiter === undefined ? records : records.map((r) => (r === waiter ? { ...r, preds: [...((r as Task).preds ?? []), { source: AWAY, type: 'FS' as const }] } : r));
export const store = createStore<Row>({ getId: (r) => r.id, records: branch ? withAway.filter((r) => r.parent === undefined) : withAway, historyLimit: 20 });
export const waitingTask = waiter?.id;
Object.assign(globalThis, { waitingTask });
const connection = branch
  ? connect(
      store,
      {
        save: async () => ({}),
        async loadRows({ query, start, count, signal }) {
          branchServer.requests.push({ query, start, count, signal });
          await new Promise((r) => setTimeout(r, branchServer.delay));
          if (branchServer.fail) throw new Error('branch server failed');
          const parent = query.filters.parent?.kind === 'set' ? query.filters.parent.values[0] : undefined;
          const kids = records.filter((r) => r.parent !== undefined && r.parent === parent);
          return { records: kids.slice(start, start + count), end: start + count >= kids.length };
        },
      },
      { getId: (r) => r.id },
    )
  : undefined;
Object.assign(globalThis, { branchServer, connection });
/** `?wbs` puts a WBS code column first; the tree toggle stays on Task. */
const wbs = params.has('wbs');
/** `?decimal=d` or `?decimal=h` writes work lengths with a decimal fraction and adds a Work column on the duration field. */
const decimal = params.get('decimal') as 'd' | 'h' | null;
const work: ColumnDef<Row> = { id: 'work', header: 'Work', duration: keyDuration<Row>('duration', { parse: (raw) => raw, format: Math.round }, 'work'), workDay: { hoursPerDay: 8, daysPerWeek: 5 }, width: 80, align: 'end' };
/** `?preds` adds a Predecessors column that edits the predecessors as text, naming tasks by WBS code with `?wbs`, its lags read as `lagOf` says. */
const { workDay, units } = lagOf(params);
const preds = params.has('preds') ? [predecessorColumn(store, fields, { ...(params.has('unloaded') && { unloaded: unloadedReader }), ...(wbs && { refs: 'wbs' as const }), ...(workDay && { workDay }), ...((customMessages || units) && { messages: { ...(customMessages && GANTT), ...(units && { units }) } }) })] : [];
/**
 * `?schedule` adds the Total slack and Late start columns, which read the Gantt's own pass through this holder: the
 * page sets it once `createGantt` has answered, and the Gantt draws the grid again after each later pass.
 */
export const plan: { read?: () => ScheduleResult<Id, string> | null } = {};
Object.assign(globalThis, { plan });
const placed = (r: Row): ScheduledTask<string> | undefined => {
  const now = plan.read?.();
  return now?.ok ? now.tasks.get(r.id) : undefined;
};
const scheduleColumns: ColumnDef<Row>[] = params.has('schedule')
  ? [
      { id: 'slack', header: 'Total slack', width: 96, align: 'end', type: 'number', value: (r) => { const t = placed(r); return t === undefined || !Number.isFinite(t.totalSlack) ? null : t.totalSlack / DAY; } },
      { id: 'lateStart', header: 'Late start', width: 102, type: 'date', value: (r) => date(placed(r)?.lateStart) },
    ]
  : [];
/** The baselines `?baselines=N` draws: the `baseStart` and `baseEnd` pair, then the saved plans `1` to `N - 1`. */
export const BASELINES: readonly GanttBaseline[] = [{}, ...Array.from({ length: 10 }, (_, i) => ({ key: String(i + 1), name: `Plan ${i + 1}` }))];
Object.assign(globalThis, { BASELINES });
const variance = params.has('variance')
  ? (['start', 'end', 'duration'] as const).map((side) => baselineColumn(store, fields, { side, calendar, calendars, ...(zone && { zone }), inheritCalendar: params.has('inherit'), baseline: BASELINES[Number(params.get('variance')) || 0]! }))
  : [];
/** `?elapsed` puts the Duration column, which shows and takes the unit, where the plain Days column was. */
const lengths = elapsed
  ? timed.map((c) => (c.id === 'duration' ? durationColumn(fields, { ...(workDay && { workDay }), ...((customMessages || units) && { messages: { ...(customMessages && GANTT), ...(units && { units }) } }) }) : c))
  : timed;
const columns = [...(wbs ? [wbsColumn(store, fields)] : []), ...lengths, ...scheduleColumns, ...(decimal ? [work] : []), ...preds, ...variance, ...(resources ? [{ ...assignmentColumn(fields, resources), width: 110 }] : [])];
/** `?scheduler=0` leaves the store without `autoSchedule` and the Gantt without a previewer. */
const scheduled = params.get('scheduler') !== '0';
/** `?inherit` turns on `inheritCalendar` for the Gantt and `autoSchedule`. */
const inheritCalendar = params.has('inherit');
/** `?onConflict=accept` commits an edit that adds a conflict, here and on the preview worker. */
const onConflict = params.get('onConflict') === 'accept' ? 'accept' : undefined;
/** Where a calendar change, and the undo or redo of one, goes. The calendar page listens; the other pages leave it. */
export const onCalendars = { changed: (_now: ScheduleCalendars): void => {} };
export const scheduler = scheduled
  ? autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar, calendars, inheritCalendar, ...(zone && { zone }), ...(resources && { resources }), ...(onConflict && { onConflict }), onCalendarsChange: (now) => onCalendars.changed(now) })
  : undefined;
/** The calendars the `calendar` and `calendars` props take instead: every day worked, so no cell is shaded non-working. */
export const ALL_DAY: ScheduleCalendars = { calendar: calendars.get('all-day')!, calendars };
/** The same default calendar with the map's `all-day` entry taken over by it, which moves the tasks keyed to it. */
export const ONE_CALENDAR: ScheduleCalendars = { calendar, calendars: new Map([['all-day', calendar]]) };
Object.assign(globalThis, { ALL_DAY, ONE_CALENDAR });
/**
 * `?refuse=store` (with `?resources`) refuses any write that books a resource past its capacity at once, from the store
 * (`refuseOverlap` of `@flowact/scheduling`), after the auto scheduler moved what it moves. A task books its own calendar's working time.
 */
if (resources && format !== 'iso' && params.get('refuse') === 'store') {
  refuseOverlap(store as Store<Task>, {
    resources,
    assignments: 'assigned',
    calendar: (t) => calendars.get(t.calendar ?? '') ?? calendar,
    span: (t) => (t.start === undefined || t.end === undefined ? undefined : { start: t.start as Minute, end: t.end as Minute }),
  });
}
/** `?markers` draws a line two weeks before the first task, a line with a description, and a three-day band. */
export const MARKERS: readonly GanttMarker[] = [
  { at: (PROJECT_START - 14 * 1440) as Minute, label: 'Kickoff' },
  { at: (PROJECT_START + 9 * 1440 + 4 * 60) as Minute, label: 'Design freeze', description: 'No scope change after this time' },
  { at: (PROJECT_START + 16 * 1440 - 8 * 60) as Minute, end: (PROJECT_START + 19 * 1440 - 8 * 60) as Minute, label: 'Release window', className: 'demo-release' },
];
/** What each call of a `demoLayer` render got; its size only on the call that first drew into its element. */
export const layerCalls: (Omit<GanttLayerContext, 'el' | 'xOf'> & { readonly after: GanttLayerName; readonly attached: boolean; readonly size?: readonly [number, number] })[] = [];
/** A layer that draws a translucent box around each bar, from the context alone. */
export const demoLayer = (after: GanttLayerName): GanttLayer => ({
  after,
  render({ el, tasks, range }) {
    layerCalls.push({ after, tasks, range, attached: el.isConnected, ...(!el.firstChild && { size: [el.offsetWidth, el.offsetHeight] as const }) });
    while (el.childElementCount > tasks.length) el.lastElementChild!.remove();
    tasks.forEach((t, k) => {
      let box = el.children[k] as HTMLElement | undefined;
      if (!box) {
        box = el.appendChild(document.createElement('div'));
        box.className = 'demo-layer-box';
        box.style.cssText = 'background:rgba(234,179,8,.35);border-radius:4px';
      }
      box.dataset.id = String(t.id);
      box.style.left = `${t.x - 3}px`;
      box.style.top = `${t.barTop - 3}px`;
      box.style.width = `${t.width + 6}px`;
      box.style.height = `${t.barHeight + 6}px`;
    });
  },
});
Object.assign(globalThis, { layerCalls, demoLayer });
/** An alternative schedule as the Gantt shows it: `Preview.tasks` or `planLevel(...).tasks`. */
export type Alternative = ReadonlyMap<Id, { readonly start: Minute; readonly end: Minute }>;
/** `?alternative` opens with the first 1,000 dated tasks two days later as the alternative. */
const alternative: Alternative | null = params.has('alternative')
  ? new Map(
      records
        .flatMap((r) => (typeof r.start === 'number' && typeof r.end === 'number' ? [[r.id, { start: (r.start + 2 * 1440) as Minute, end: (r.end + 2 * 1440) as Minute }] as const] : []))
        .slice(0, 1000),
    )
  : null;
/** Day cells over 400 days from the first project day, past the end of all 10,000 tasks with room to delay. `?branch` data is partial, so it is refused. */
const LEVEL: LevelRequest<Row> = {
  periods: Array.from({ length: 400 }, (_, i) => ({ start: (PROJECT_START - 480 + i * 1440) as Minute, end: (PROJECT_START - 480 + (i + 1) * 1440) as Minute })),
  ...(connection && { connection }),
};
/** The plan the Gantt shows as its alternative, for the browser test. */
export const whatIf: { plan: (LevelPlan & { ok: true }) | null } = { plan: null };
Object.assign(globalThis, { whatIf });
/**
 * The leveling buttons. Level shows `planLevel` as the Gantt's alternative and writes
 * nothing; Apply writes it with `level`, one transaction; Discard clears it. A store change clears a shown alternative,
 * which was planned from the dates before it. `show` passes the alternative to the Gantt, by setter or prop.
 */
export function levelButtons(show: (tasks: Alternative | null) => void): void {
  const button = (id: string): HTMLButtonElement => document.getElementById(id) as HTMLButtonElement;
  const [level, apply, discard] = [button('level'), button('apply'), button('discard')];
  const status = document.getElementById('level-status')!;
  const unresolved = (ids: readonly Id[]): string => (ids.length ? `; not resolved: ${ids.map((id) => store.get(id)?.name ?? id).join(', ')}` : '');
  const shown = (plan: typeof whatIf.plan, text: string): void => {
    whatIf.plan = plan;
    apply.disabled = discard.disabled = !plan;
    status.textContent = text;
    show(plan?.tasks ?? null);
  };
  level.disabled = !scheduler;
  apply.disabled = discard.disabled = true;
  level.addEventListener('click', () => {
    const plan = scheduler!.planLevel(LEVEL);
    if (plan.ok) shown(plan, `Leveling would move ${plan.tasks.size} ${plan.tasks.size === 1 ? 'task' : 'tasks'}${unresolved(plan.unresolved)}`);
    else shown(null, `Not leveled: ${plan.refusal.kind}`);
  });
  apply.addEventListener('click', () => {
    const r = scheduler!.level(LEVEL);
    shown(null, r.ok ? `Moved ${r.moved.length} ${r.moved.length === 1 ? 'task' : 'tasks'}${unresolved(r.unresolved)}` : `Not leveled: ${r.refusal.kind}`);
  });
  discard.addEventListener('click', () => shown(null, 'Alternative discarded'));
  store.subscribe(() => void (whatIf.plan && shown(null, 'Alternative cleared: the schedule changed')));
}

/** `?summaryDates=stored|rollup` sets the Gantt option; absent, the Gantt default. */
const summaryDates = params.get('summaryDates') as GanttOptions<Row>['summaryDates'] | null;

/** Drag previews run on a worker's copy of the store unless `?preview=sync`. Counts calls for the browser test. */
export const previews = { calls: 0 };
let previewer: GanttPreviewer<Row> | undefined = scheduler;
if (scheduled && params.get('preview') !== 'sync') {
  // The policy is the demo app's own: the suite's own code reaches no markup or script sink, so a page that holds
  // only its views needs none. TypeScript's DOM library does not declare Trusted Types yet.
  const tt = (window as unknown as { trustedTypes?: { createPolicy(name: string, rules: object): { createScriptURL(url: string): string } } }).trustedTypes;
  const worker = new Worker(tt ? tt.createPolicy('fs-demo-worker', { createScriptURL: (u: string) => u }).createScriptURL(ganttWorker) : ganttWorker, { type: 'module' });
  const send = (m: ToWorker): void => worker.postMessage(m);
  send({ tasks: n, format, resources: resourceCount, split, ...(onConflict && { onConflict }) });
  store.subscribe((tx) => send({ changes: tx.changes.map((c): [Id, Row | null] => [c.id, c.after ?? null]) }));
  const waiting = new Map<number, (p: Preview) => void>();
  let seq = 0;
  worker.addEventListener('message', (e: MessageEvent<{ seq: number; preview: Preview }>) => {
    waiting.get(e.data.seq)?.(e.data.preview);
    waiting.delete(e.data.seq);
  });
  previewer = {
    preview(write) {
      const edited = new Map<Id, Row>();
      write({
        get: (id) => edited.get(id) ?? store.get(id),
        update(id, patch) {
          const old = edited.get(id) ?? store.get(id)!;
          edited.set(id, typeof patch === 'function' ? patch(old) : ({ ...old, ...patch } as Row));
        },
      });
      return new Promise((resolve) => {
        waiting.set(++seq, resolve);
        send({ seq, records: [...edited.values()] });
      });
    },
  };
}

/** Column states the Gantt reported, in order. */
export const columnStates: ColumnState[] = [];
export const onColumnStateChange = (state: ColumnState): void => void columnStates.push(state);

/** Zoom levels the Gantt reported the user moving to, in order. */
export const zooms: string[] = [];
export const onZoomChange = (zoom: string): void => void zooms.push(zoom);

/**
 * Selections the Gantt reported, in order. With `?selection=A,B&apply` the page is the one that applies them, through
 * the same hook a test uses, so a controlled Gantt follows the user.
 */
export const selections: Id[][] = [];
export const onSelectionChange = (change: SelectionChange): void => {
  selections.push([...change.ids]);
  if (params.has('apply')) (window as unknown as { demo?: GanttDemo }).demo?.selection(change.ids);
};

/**
 * Opens the Gantt reported: the task, the part hit, the gesture, and the record's name, so a test sees the record
 * came with it. `?selection=A,B` starts a controlled selection of those ids, and with `&apply` the page applies
 * every reported one. `?open=prevent` also stops the Gantt's own action for the gesture.
 */
export const opens: { id: Id; part: OpenPart; type: string; name: string }[] = [];
export const onOpen = (open: OpenInfo<Row>): void => {
  opens.push({ id: open.id, part: open.part, type: open.event.type, name: open.record.name });
  if (params.get('open') === 'prevent') open.event.preventDefault();
};
/** What the Gantt reported of folded rows, and of links and load cells the user chose (`?links`), by name, in order. */
export const signals: [name: 'collapsed' | 'links' | 'load', value: CollapsedRows | SelectionChange | LoadSelection | null][] = [];
export const onCollapsedChange = (rows: CollapsedRows): void => void signals.push(['collapsed', rows]);
export const onLinkSelectionChange = (change: SelectionChange): void => void signals.push(['links', change]);
export const onLoadSelectionChange = (cell: LoadSelection | null): void => void signals.push(['load', cell]);
Object.assign(window, { signals });
/** `?selection=A,B`: the ids the page holds as the controlled selection, undefined without it. */
export const startSelection = params.has('selection') ? (params.get('selection') as string).split(',').filter(Boolean) : undefined;

/** `?constraint=copy` reads constraints through an accessor that builds a new object on every read (`ASAP` when unset), counted in `constraintReads`. */
export const constraintReads = { n: 0 };
Object.assign(globalThis, { constraintReads });
const copied = params.get('constraint') === 'copy' && {
  constraint: { read: (r: Row) => (constraintReads.n++, r.constraint ? { ...r.constraint } : { type: 'ASAP' as const }), write: (r: Row, constraint: NonNullable<Row['constraint']>) => ({ ...r, constraint }) },
};

/**
 * `?barColor`: three colors by the record's id, one of each kind the option takes, so a test reads an item color name,
 * a hex, and an rgb() through the same code; `?barColor=<CSS color>` gives every bar that one. `?barContent` draws the task's name and its progress in every bar and
 * counts the views it makes, updates, and destroys, so a test sees a recycled bar torn down.
 */
const BAR_COLORS = ['violet', '#b45309', 'rgb(13, 148, 136)'] as const;
const barColor = (r: Row): string | undefined => params.get('barColor') || BAR_COLORS[Number(r.id.replace(/\D/g, '')) % 3];
export const barContentLog = { made: 0, updates: 0, destroyed: 0, last: '' };
/** What a bar says, so the wrapper pages draw what the vanilla page draws. */
export const barText = (ctx: { record: Row; info: { progress?: number } }): string => `${ctx.record.name} ${Math.round((ctx.info.progress ?? 0) * 100)}%`;

/** `?tooltip`, and `?tooltip=own` for an app that opens its own kit's box; see `tooltip-demo.ts`. */
export const tooltipLog = newTooltipLog();
export const ownTooltip = params.get('tooltip') === 'own';
/** What a bar's box says, so the wrapper pages draw what the vanilla page draws. */
export const tooltipText = (ctx: GanttTooltipContext<Row>): string => `${ctx.record.name}, ${ctx.info.kind}`;

export const options: GanttOptions<Row, Resource> & { readonly zoom: string } = {
  ...(params.has('tooltip') && { tooltip: tooltipDemo(tooltipLog, ownTooltip, tooltipText) }),
  ...(params.has('barColor') && { barColor }),
  ...(params.has('barContent') && {
    barContent: (el: HTMLElement, ctx: { record: Row; info: { progress?: number } }) => {
      barContentLog.made++;
      const write = (c: { record: Row; info: { progress?: number } }): void => {
        barContentLog.updates++;
        barContentLog.last = c.record.id;
        const text = barText(c);
        if (el.textContent !== text) el.textContent = text;
      };
      write(ctx);
      return {
        update: write,
        destroy: () => {
          barContentLog.destroyed++;
          el.textContent = '';
        },
      };
    },
  }),
  store,
  /** `?rollup` draws every milestone on the summary rows above it as well. */
  /** `?projects` names each top-level summary a project of its own, so `critical` and `slack` are per project. */
  fields: { ...fields, ...(params.has('rollup') && { rollup: (r: Row) => r.kind === 'milestone' }), ...(branch && { hasUnloadedChildren: (r: Row) => r.kind === 'summary' }), ...(params.has('projects') && { projectKey: (r: Row) => (r.parent === undefined && r.kind === 'summary' ? r.id : undefined) }), ...copied },
  calendar,
  calendars,
  ...(resources && { resources }),
  inheritCalendar,
  columns,
  ...(wbs && { treeColumn: 'name' }),
  label: 'Tasks',
  // `?gridWidth=`: px of the table side.
  gridWidth: Number(params.get('gridWidth') ?? 460),
  /** `?rowHeight=` px of a row, for a compact Gantt; absent, the density default. */
  ...(params.has('rowHeight') && { rowHeight: Number(params.get('rowHeight')) }),
  zoom: params.get('zoom') ?? 'day',
  critical: params.get('critical') !== '0',
  slack: params.has('slack'),
  /** `?constraints` marks constraint dates and conflicted bars. */
  ...(params.has('constraints') && { constraints: true }),
  /** `?unloaded`: what the page knows about the predecessor the store does not hold, as the test sets it. */
  ...(params.has('unloaded') && { unloaded: unloadedReader }),
  /** `?conflictChoices` asks to remove or move a constraint a drop breaks. */
  ...(params.has('conflictChoices') && { conflictChoices: true }),
  /** `?hide` draws non-working cells zero wide. */
  ...(params.has('hide') && { hideNonWorking: true }),
  ...(decimal && { decimalDuration: decimal }),
  /** `?workday=6`: names count a day of that many work hours. */
  ...(params.has('workday') && { workDay: { hoursPerDay: Number(params.get('workday')), daysPerWeek: 5 } }),
  project: { start: PROJECT_START },
  ...(zone && { zone }),
  now: () => (PROJECT_START + 4 * 1440) as Minute,
  ...(params.has('markers') && { markers: MARKERS }),
  /** `?layer` adds a `demoLayer` over the grid lines, under the bars. */
  ...(params.has('layer') && { layers: [demoLayer('lines')] }),
  ...(alternative && { alternative }),
  ...(baselineCount > 0 && { baselines: BASELINES.slice(0, baselineCount) }),
  ...(scheduled && {
    scheduler: {
      preview(write) {
        previews.calls++;
        return previewer!.preview(write);
      },
    },
  }),
  ...(summaryDates && { summaryDates }),
  /** `?group` groups the projects into three teams by a value read from the record, never written. */
  ...(params.has('group') && { groupBy: [{ value: (r: Row) => `Team ${Number(r.id.replace(/\D/g, '')) % 3}`, order: ['Team 0', 'Team 1', 'Team 2'] }] }),
  onColumnStateChange,
  onZoomChange,
  ...(startSelection && { selection: startSelection }),
  onSelectionChange,
  onOpen,
  onCollapsedChange,
  onLinkSelectionChange,
  onLoadSelectionChange,
  ...(params.has('links') && { linkSelection: true, loadSelection: true }),
  ...menuOption,
  ...(creating && { create }),
  /** `?jumps` has buttons to the bars out of view, and keeps the text of a long bar in view. */
  ...(params.has('jumps') && { barJumps: ganttBarJumps, stickyContent: true }),
  /** `?overview` marks the milestones and draws the tasks of each period. */
  ...(params.has('overview') && { overview: ganttOverview<Row>({ marks: (r) => r.kind === 'milestone', bars: (list) => list.length }) }),
  /** `?totals`: the tasks of each period against a need of 3, and the name of a task that is alone in one; `?totals=all` counts the filtered out ones too. */
  ...(params.has('totals') && {
    totals: ganttTotals<Row>(
      [
        { label: 'Tasks', value: (list) => list.length || null, need: 3 },
        { label: 'Names', value: (list) => (list.length === 1 ? list[0]!.name : null) },
      ],
      { all: params.get('totals') === 'all' },
    ),
  }),
  /** `?clip` copies and pastes tasks: a copy is `copy1` and on, and one of the task `?nocopy=` names is refused. */
  ...(params.has('clip') && {
    clipboard: taskClipboard,
    createCopy: (task: Row) => (task.id === params.get('nocopy') ? null : ({ ...task, id: `copy${++copies}`, name: `${task.name} copy` } as Row)),
  }),
  // `?dragin`: every place the page was asked about is in `asked`; `?noparent` refuses a parent, `?lock=` a job.
  ...dragInOption(({ id, title }) => ({ id, name: title, kind: 'task' }) as Row, asked),
  ...(params.has('noparent') && { canDrop: ({ to }) => !to.parent }),
  ...(params.has('lock') && { readOnly: (r) => r.id === params.get('lock') }),
  ...(params.has('editor') && { editor: taskEditor }),
  ...(connection && { connection }),
  ...(params.has('readonly') && { readOnly: true }),
  ...(customMessages && { messages: GANTT, gridMessages: GRID, timeEditorMessages: TIME }),
  ...LOCALE,
};

/** Days cell component mounts and unmounts on the wrapper pages. */
export const log = { mounted: 0, unmounted: 0 };

/**
 * `?live`: the wrapper pages pass `critical` from state and `barColor` as a new inline function on every render, so a
 * test can toggle an option and hand over a new function without the page changing anything else.
 */
export const livePage = params.has('live');
/** Every `barColor` and `readOnly` call of the live pages, so a test counts the draws a run of parent renders cost. */
export const liveLog = { colors: 0, locks: 0 };
/** What `?live` passes as `barColor`: a new function on every render, answering with the colour the page holds. */
export const liveColor =
  (color: string) =>
  (_record: Row): string => (liveLog.colors++, color);
/**
 * What `?live` passes as `readOnly`: a new function on every render, locking the tasks the page names. `readOnly` is
 * an `update` key, so this is the one inline function that goes through the engine's `update()` rather than a stable
 * wrapper. A new one every render must cost a draw, not a new Gantt.
 */
export const liveLock =
  (ids: readonly string[]) =>
  (record: Row): boolean => (liveLog.locks++, ids.includes(String(record.id)));

/**
 * `?inline`: the wrapper pages pass `zoomLevels`, an option whose change recreates the Gantt, as a new array holding
 * the same levels on every render, as an app that writes the option in its markup does. `bump` is the render.
 */
export const inlinePage = params.has('inline');
/** The default levels with the day level drawn twice as wide, built again each call: equal in content to the ones before, and unlike the levels the Gantt uses without the option. */
export const inlineZoomLevels = (): readonly ZoomLevel[] => ZOOM_LEVELS.map((level) => ({ ...level, rows: level.rows.map((row) => ({ ...row })), ...(level.name === 'day' && { pxPerDay: 2 * level.pxPerDay }) }));

/** The Days cell text, as the grid shows the value. */
export const daysText = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export interface GanttDemo {
  /** Shows this zoom level, through the `zoom` prop on the wrapper pages. */
  zoom(name: string): void;
  /** Applies this column state, through the `columnState` prop on the wrapper pages. */
  columnState(state: ColumnState): void;
  /** Shows these tasks as selected, through the `selection` prop on the wrapper pages. */
  selection(ids: readonly Id[]): void;
  /** Shows these markers, through the `markers` prop on the wrapper pages. */
  markers(list: readonly GanttMarker[]): void;
  /** Draws the status date line, or none, through the `statusDate` prop on the wrapper pages. */
  statusDate(at: Minute | null): void;
  /** Shows these layers, through the `layers` prop on the wrapper pages. */
  layers(list: readonly GanttLayer[]): void;
  /** Shows this alternative schedule, or none, through the `alternative` prop on the wrapper pages. */
  alternative(tasks: Alternative | null): void;
  /** Folds these rows and opens the rest, through the `collapsed` prop on the wrapper pages. */
  collapsed(rows: CollapsedRows): void;
  /** Draws these baselines, or the date pair alone with undefined, through the `baselines` prop on the wrapper pages. */
  baselines(list: readonly GanttBaseline[] | undefined): void;
  /** Draws on these calendars, through the `calendar` and `calendars` props on the wrapper pages. */
  calendars(next: ScheduleCalendars): void;
  /** Wrapper pages only: passes the first `n` task grid columns as a new `columns` prop. */
  columns?(n: number): void;
  /** Wrapper pages only: passes these texts as a new `timeEditorMessages` prop. */
  timeEditorMessages?(messages: Partial<TimeEditorMessages>): void;
  /** Wrapper pages only: passes these texts as a new `messages` prop. */
  messages?(messages: Partial<GanttMessages>): void;
  /** Wrapper pages only, `?live`: marks the critical path, or stops, through the `critical` prop. */
  critical?(on: boolean): void;
  /** Wrapper pages only, `?live`: hides the non-working time, or stops, through the `hideNonWorking` prop. */
  hideNonWorking?(on: boolean): void;
  /** Wrapper pages only, `?live`: answers `barColor` with this colour from now on. */
  barColor?(color: string): void;
  /** Wrapper pages only, `?live`: answers `readOnly` by locking these task ids from now on. */
  readOnly?(ids: readonly string[]): void;
  /** Wrapper pages only: renders the parent again with no prop value changed, only new inline functions (`?live`) or a new `zoomLevels` array (`?inline`). */
  bump?(): void;
  unmount(): void;
}
