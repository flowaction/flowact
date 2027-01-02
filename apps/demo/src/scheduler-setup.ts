/**
 * The scheduler pages' store and options from the page query. The vanilla, React, Vue, Angular, and Svelte pages show the
 * same scheduler from this module. `?locale=`, `?hourCycle=`, and `?calendarSystem=` set the date text and calendar, `?date=YYYY-MM-DD` the shown date.
 * `?weekStart=0` starts the week there.
 * `?calendar=1` shades the non-working time of `LUNCH`, `?blocked=1` blocks the `afternoons` (`?blocked=other` on the
 * `?between` page's second scheduler only). `?hours=8-18` shows those hours of each day. `?toolbar=0` leaves the
 * built-in toolbar out, as an app that draws its own does.
 * `?columns=date,3,80,hide` (order, days, least column width, hide empty) turns on the `units-period` view and
 * `?only=16,20` keeps those days of the month in it.
 * `?filter=<text>` shows only the events whose title holds it, which `demo.filter(text)` replaces later.
 * `?readonly` fixes every event through a read-only group, in place of the `?groups` list: the group rule, which
 * came first. `?lock=a,b` locks those records through the `readOnly` option and `?lock=all` passes `readOnly: true`,
 * the two the shared edit-guard rules read; `?nodrop=a,b` makes `canDrop` refuse those records at every place;
 * `?block=<wall minutes>` passes a `canDrop` refusing every place that
 * starts at or after it and logging what it was asked on `window.drops`.
 */
import { createStore, type Id, type Store } from '@flowact/data';
import type { OpenInfo, OpenPart, SelectionChange } from '@flowact/dom';
import type { WallTime } from '@flowact/recurrence';
import { schedulerGridView, schedulerMonthList, schedulerMonthScroll, schedulerLinks, type CollapsedRows, type EventContentFactory, type EventEditorFactory, type EventFields, type EventRange, type EventWriter, type SchedulerMessages, type SchedulerOptions, type SchedulerResourceContentFactory, type SchedulerResourcePeriod, type SchedulerUnitsPeriod, type SchedulerTooltipContext, type SchedulerView } from '@flowact/scheduler';
import { newTooltipLog, tooltipDemo } from './tooltip-demo.ts';
import { assignmentField, refuseOverlap, WorkCalendar, type AssignmentField, type CalendarSpec, type Minute } from '@flowact/scheduling';
import { valueLanes, type LaneField } from '@flowact/timeline';
import { listContainer, listPopup } from './dialog-list.ts';
import { JIRA_DATE, jiraFields, jiraIssues, jiraWriter, type JiraIssue } from './scheduler-jira.ts';
import { afternoons, ANCHOR, assign, bufferFields, CALENDARS, fields, LUNCH, makeEvents, makePeople, withBuffers, writer, type Ev, type Person } from './scheduler-scenario.ts';
import type { TimeEditorMessages } from '@flowact/time-editor';
import { customMessages, SCHEDULER, TIME } from './messages.ts';
import { dragInOption } from './drag-in-demo.ts';
import { menuOption } from './menu-demo.ts';

export type Row = Ev | JiraIssue;

/** A page without a query, such as one `check:demo` measures, gives its query in the root's `data-query`. */
const params = new URLSearchParams(location.search || document.getElementById('root')?.dataset.query);
const n = Number(params.get('events') ?? 2000);
/** `?format=jira` shows the Jira fixture's issues instead of the generated events. */
const jira = params.get('format') === 'jira';
/** The now line sits at 10:30 on the anchor Monday, so runs are reproducible. */
const now = () => (ANCHOR + 10.5 * 3_600_000) as WallTime;
/**
 * `?resources=N` turns on the resource views with N people, and puts the generated events in the anchor week, assigned to
 * them. Person 2 can take two events at once, the others one. There `?slots=1` shades each person's free time and
 * `?overlap=1` refuses a move that books a person past that at once (`SchedulerResources.slots`, `refuseOverlap`).
 * `?fill=1` draws the week's events over whole days (`SchedulerResources.fillDays`).
 * `?days=N` puts the events over N days instead of a week, and `?cells=<days>,<unit>,<step>` gives the
 * `resource-period` view that many days from the shown date in cells of that step (`SchedulerOptions.resourcePeriod`).
 * `?header=1` draws each person as initials, the name and a role (`SchedulerOptions.resourceContent`, which each page
 * renders with its framework) in rows of 46 px or more, beside two columns (`SchedulerResources.columns`).
 * `?refuse=store` refuses any write that does, from the store (`refuseOverlap` of `@flowact/scheduling`).
 */
const people = Number(params.get('resources') ?? 0);
/**
 * `?teams=N` puts the people in N teams, each a resource above its people (`SchedulerResources.parent`); `?folded=t0,t1`
 * starts with those folded.
 */
const teams = Number(params.get('teams') ?? 0);
export const resources = createStore<Person>({
  getId: (p) => p.id,
  records: teams ? [...Array.from({ length: teams }, (_, i) => ({ id: `t${i}`, name: `Team ${i + 1}` })), ...makePeople(people).map((p, i) => ({ ...p, team: `t${i % teams}` }))] : makePeople(people),
});
/**
 * `?buffers=1` reads travel and setup time around each event (`EventFields.bufferBefore`): the generated events take
 * some, the default editor shows the two minute fields, and `?refuse=store` gives the store hook the held span.
 */
const buffers = params.get('buffers') === '1';
const generated = (people ? assign(makeEvents(n, [0, Number(params.get('days') ?? 7) - 1]), people) : makeEvents(n)).map((e, i, all) => (i > 0 && i <= Number(params.get('links') ?? 0) ? { ...e, predecessors: [{ source: all[i - 1]!.id }] } : e));
export const store = createStore<Row>({ getId: (r) => r.id, records: jira ? jiraIssues : buffers ? withBuffers(generated) : generated });
let created = 0;
/** `?create=refuse` makes `create` return null, so drawing on empty time or days makes nothing; `?create=none` leaves the option out. */
const refuse = params.get('create') === 'refuse';
const noCreate = params.get('create') === 'none';

/**
 * `?editor=custom` replaces the event editor with one text area of the title: the wrapper pages pass a component of their
 * framework as `editor`, and with `&factory` this module's core factory as `editorFactory`.
 */
export const customEditor = params.get('editor') === 'custom';
export const factoryEditor = customEditor && params.has('factory');
/** Closes of the `?editor=custom` event editor. */
export const editorLog = { destroyed: 0 };
export const domEditor: EventEditorFactory<Row> = (el, { record }) => {
  const text = document.createElement('textarea');
  text.name = 'title';
  text.setAttribute('aria-label', 'Title');
  text.value = 'fields' in record ? String(record.fields.summary) : record.title;
  el.append(text);
  return { read: () => ({ title: text.value }), destroy: () => void editorLog.destroyed++ };
};

/** Titles the `?editor=list` popup offers. */
export const LIST_TITLES = ['Design review', 'Standup', 'Retrospective'] as const;

/** `?editor=list` replaces the event editor with a popup list of titles; `?editor=list-body` draws that list under `body`. */
export const listEditor = params.get('editor') === 'list' || params.get('editor') === 'list-body';

/** The `?editor=list` editor: a trigger the dialog focuses, and a list drawn in the dialog, or under `body` with `list-body`. */
export const domListEditor: EventEditorFactory<Row> = (el, { record }) => {
  const title = 'fields' in record ? String(record.fields.summary) : record.title;
  const popup = listPopup(el, { label: 'Title', items: LIST_TITLES, value: title, container: listContainer(el, params.get('editor') === 'list-body') });
  return {
    read: () => ({ title: popup.value() }),
    destroy: () => {
      popup.destroy();
      editorLog.destroyed++;
    },
  };
};

/**
 * `?between` puts a second scheduler on `store` beside the first: the first shows the events of `group` `a`, the second
 * those of `b` in the view `?other` names (default week), and events move between them by drag. `?between=refuse` gives
 * the second a field without `move`, so it takes no event.
 */
const between = params.has('between');
const calendar = valueLanes<Ev, string>('group') as LaneField<Row, string>;
if (between) document.getElementById('root')?.classList.add('between');

/** Navigation the scheduler reported, in order: `view <name>` and `date <wall time>`. */
export const navLog: string[] = [];

/** `?tooltip`, and `?tooltip=own` for an app that opens its own kit's box; see `tooltip-demo.ts`. */
export const tooltipLog = newTooltipLog();
export const ownTooltip = params.get('tooltip') === 'own';

/**
 * Selecting and opening (`apps/demo/test/selection-open.mjs`). `?selection=e6,e4` starts a controlled selection,
 * `&apply` makes the page apply every reported one through the same hook a wrapper prop uses, `?open` adds an open
 * handler and `?open=prevent` one that also calls `preventDefault()`.
 */
export const selections: Id[][] = [];
export const onSelectionChange = ({ ids }: SelectionChange): void => {
  selections.push([...ids]);
  if (params.has('apply')) (window as unknown as { demo?: SchedulerDemo }).demo?.selection(ids);
};
/** Every open the scheduler reported: the record, the part hit, the gesture, the occurrence start, and the title. */
export const opens: { id: Id; part: OpenPart; type: string; start?: number; name: string }[] = [];
export const onOpen = (open: OpenInfo<Row>): void => {
  opens.push({ id: open.id, part: open.part, type: open.event.type, ...(open.start !== undefined && { start: open.start }), name: options.title(open.record) });
  if (params.get('open') === 'prevent') open.event.preventDefault();
};
/** `?selection=e6,e4`: the ids the page holds as the controlled selection, undefined without it. */
export const startSelection = params.has('selection') ? (params.get('selection') as string).split(',').filter(Boolean) : undefined;

/** `?lock=a,b` or `?lock=all`: the `readOnly` option, a function over those ids or `true` for the whole view. */
const lock = params.get('lock');
/** Every `{ record, to }` a `?block` page's `canDrop` was asked, so a check can count how often a drag asks. */
export const drops: { record: Id; to: unknown }[] = [];
let blockFrom = params.has('block') ? Number(params.get('block')) : undefined;
/** `?nodrop=a,b`: the same `canDrop` refuses those records at every place, whatever `?block` says. */
const noDrop = params.get('nodrop');
/** `?links=N` draws links between events and makes each of the first N wait for the one before it; `&nolink=a,b` makes `canLink` refuse a link to those records. */
const noLink = params.get('nolink');
/** Makes `canDrop` answer true from now on, so a check can see whether a view kept an answer past its gesture. */
export const allowAll = (): void => void (blockFrom = undefined);

/** The filter `SchedulerDemo.filter` sets; `?filter=<text>` shows only the events whose title holds it from the start. */
export const titleHas = (text: string | undefined): ((r: Row) => boolean) | undefined => (text ? (r) => options.title(r).includes(text) : undefined);
/** `?filter=<text>`: the text the page filters by at the start, which `SchedulerDemo.filter` then replaces. */
export const filterText = params.get('filter') ?? undefined;

/** `?readonly`: one group every record is in, marked read only, in place of the `?groups` list. */
const readOnlyGroups = params.has('readonly') ? { field: { read: (): readonly Id[] => ['all'] }, list: [{ key: 'all', name: 'All', readOnly: true }] } : undefined;

/** `?header=1`: resources drawn by the app, and columns beside them. */
export const richHeader = params.get('header') === '1';
/** What each page draws for a person: initials, the name and a role. */
export const resourceText = (resource: unknown): string => {
  const p = resource as Person;
  return `${p.name.split(' ').map((w) => w[0]).join('')} ${p.name}, ${p.id.startsWith('t') ? 'team' : 'planner'}`;
};
export const vanillaResource: SchedulerResourceContentFactory<unknown> = (el, ctx) => {
  const box = document.createElement('span');
  box.dataset.parent = APP_VALUE;
  el.append(box);
  const update = ({ resource }: typeof ctx): void => void (box.textContent = resourceText(resource));
  update(ctx);
  return { update, destroy: () => box.remove() };
};

export const options: SchedulerOptions<Row> & { readonly view: SchedulerView; readonly date: WallTime } = {
  ...(params.has('tooltip') && { tooltip: tooltipDemo(tooltipLog, ownTooltip, (ctx: SchedulerTooltipContext<Row>) => tooltipText(ctx)) }),
  store,
  fields: { ...((jira ? jiraFields : buffers ? bufferFields : fields) as EventFields<Row>), ...(params.has('links') && { predecessors: 'predecessors' as never }) },
  writer: (jira ? jiraWriter : writer()) as EventWriter<Row>,
  title: (r) => ('fields' in r ? String(r.fields.summary) : r.title),
  // A paste hands `create` the record it copies, and an app keeps what the scheduler knows nothing of by spreading it.
  ...(noCreate ? {} : { create: ({ start, end, allDay }: EventRange, copied?: Row): Row | null => (refuse ? null : jira ? { id: `new${created}`, key: `NEW-${created++}`, fields: { summary: 'New issue' } } : copied ? ({ ...copied, id: `new${created++}` } as Row) : { id: `new${created++}`, title: 'New event', start, end, ...(allDay && { allDay }) }) }),
  view: (params.get('view') ?? 'week') as SchedulerView,
  date: params.has('date') ? (Date.parse(`${params.get('date')}T00:00Z`) as WallTime) : jira ? JIRA_DATE : ANCHOR,
  now,
  locale: params.get('locale') ?? 'en-US',
  ...(params.has('hourCycle') && { hourCycle: params.get('hourCycle') as NonNullable<SchedulerOptions<Row>['hourCycle']> }),
  ...(params.has('calendarSystem') && { calendarSystem: params.get('calendarSystem') as string }),
  label: 'Team calendar',
  ...(params.has('weekStart') && { weekStart: Number(params.get('weekStart')) }),
  ...(params.get('toolbar') === '0' && { toolbar: false }),
  ...(params.get('calendar') === '1' && { calendar: LUNCH }),
  ...(params.get('blocked') === '1' && { blocked: afternoons }),
  ...(params.has('views') && { views: (params.get('views') ?? '').split(',').filter(Boolean) as SchedulerView[] }),
  ...(params.has('hide') && { hiddenWeekdays: (params.get('hide') ?? '').split(',').map(Number) }),
  ...(params.has('hours') && { hours: { from: Number(params.get('hours')!.split('-')[0]), to: Number(params.get('hours')!.split('-')[1]) } }),
  ...(params.has('period') && {
    period: (d: WallTime) => {
      const from = Math.floor(d / 86_400_000) * 86_400_000;
      return { from: from as WallTime, to: (from + Number(params.get('period')) * 86_400_000) as WallTime };
    },
  }),
  ...(params.has('cells') && {
    resourcePeriod: ((): SchedulerResourcePeriod => {
      const [days, unit, step] = params.get('cells')!.split(',');
      return {
        range: (d) => {
          const from = Math.floor(d / 86_400_000) * 86_400_000;
          return { from: from as WallTime, to: (from + Number(days) * 86_400_000) as WallTime };
        },
        step: { unit: unit as SchedulerResourcePeriod['step']['unit'], step: Number(step ?? 1) },
      };
    })(),
  }),
  ...(params.has('columns') && {
    unitsPeriod: ((): SchedulerUnitsPeriod => {
      const [order, days, px, empty] = params.get('columns')!.split(',');
      const only = params.get('only')?.split(',').map(Number);
      return {
        order: order as 'date' | 'resource',
        ...(Number(days) > 0 && {
          range: (d) => {
            const from = Math.floor(d / 86_400_000) * 86_400_000;
            return { from: from as WallTime, to: (from + Number(days) * 86_400_000) as WallTime };
          },
        }),
        ...(Number(px) > 0 && { minColumnWidth: Number(px) }),
        ...(empty === 'hide' && { hideEmpty: true }),
        ...(only && { showDay: (d) => only.includes(new Date(d).getUTCDate()) }),
      };
    })(),
  }),
  ...(params.has('groups') && {
    groups: {
      field: { read: (r: Row) => ('group' in r && r.group ? [r.group] : []) },
      list: [
        { key: 'home', name: 'Home', color: '#c2410c' },
        { key: 'team', name: 'Team', color: '#15803d', readOnly: true },
        { key: 'trips', name: 'Trips' },
      ],
      hidden: ['trips'],
      color: (r: Row) => ('color' in r ? r.color : undefined),
      onHiddenChange: (hidden) => void navLog.push(`hidden ${hidden.join(',')}`),
    },
  }),
  ...(readOnlyGroups && { groups: readOnlyGroups }),
  ...(lock !== null && { readOnly: lock === 'all' ? true : (r: Row): boolean => lock.split(',').includes(String((r as { id: Id }).id)) }),
  ...((params.has('block') || noDrop !== null) && {
    canDrop: ({ record, to }: { record: Row; to: { start?: number } }): boolean => {
      const id = (record as { id: Id }).id;
      drops.push({ record: id, to });
      if (noDrop !== null && noDrop.split(',').includes(String(id))) return false;
      return blockFrom === undefined || to.start === undefined || to.start < blockFrom;
    },
  }),
  ...(filterText && { filter: titleHas(filterText)! }),
  ...(startSelection && { selection: startSelection }),
  onSelectionChange,
  ...(params.has('links') && {
    links: schedulerLinks<Row>,
    onLinkSelectionChange: ({ ids }: { readonly ids: readonly string[] }) => void navLog.push(`links ${ids.join(',')}`),
    ...(noLink !== null && { canLink: ({ target }: { target: Row }) => !noLink.split(',').includes(String((target as { id: Id }).id)) }),
  }),
  ...(params.has('open') && { onOpen }),
  ...menuOption,
  ...(params.has('weeks') && { monthWeeks: Number(params.get('weeks')) }),
  ...(params.has('turn') && { turnAtEdge: { delay: Number(params.get('turn')) } }),
  ...(params.has('monthlist') && { monthList: schedulerMonthList({ marks: params.get('monthlist') as 'dots' }) }),
  ...(params.has('monthscroll') && { monthScroll: schedulerMonthScroll({ weeks: Number(params.get('monthscroll')) || 6 }) }),
  ...(params.has('narrow') && { narrow: { width: Number(params.get('narrow')!.split(',')[0]), view: params.get('narrow')!.split(',')[1] as SchedulerView } }),
  ...dragInOption(({ id, title }) => ({ id, title }) as Row),
  ...(params.has('grid') && { gridView: schedulerGridView<Row>(jira ? [{ id: 'key', header: 'Key', width: 100, value: (r) => ('key' in r ? r.key : r.id) }] : []) }),
  ...(between && { member: { field: calendar, key: 'a' } }),
  ...(customMessages && { messages: SCHEDULER, timeEditorMessages: TIME }),
  onViewChange: (v) => void navLog.push(`view ${v}`),
  onDateChange: (d) => void navLog.push(`date ${d}`),
  ...(params.has('folded') && { collapsed: { ids: params.get('folded')!.split(',') } }),
  onCollapsedChange: ({ ids }) => void navLog.push(`collapsed ${ids.join(',')}`),
  ...(customEditor && { editor: domEditor }),
  ...(listEditor && { editor: domListEditor }),
  ...(people > 0 && {
    resources: {
      records: resources,
      assignments: assignmentField<Ev>('assignees') as AssignmentField<Row>,
      name: (p: Person) => p.name,
      calendar: (p: Person) => p.calendar,
      calendars: CALENDARS,
      capacity: (p: Person) => (p.id === 'p2' ? 2 : 1),
      slots: params.get('slots') === '1',
      refuseOverlap: params.get('overlap') === '1',
      fillDays: params.get('fill') === '1',
      ...(richHeader && {
        minRowHeight: 46,
        columns: [
          { header: 'Hours', width: 64, text: (p: Person) => p.calendar ?? '' },
          { header: 'Seat', text: (p: Person) => `S${p.id.slice(1)}` },
        ],
      }),
      ...(teams > 0 && {
        parent: (p: Person) => p.team,
      }),
    },
  }),
};

if (params.get('refuse') === 'store' && people > 0 && !jira) {
  // The hook keeps a record's held span, so an event's travel time books the resource too.
  refuseOverlap(store as Store<Ev>, { resources: options.resources!, calendars: CALENDARS, assignments: 'assignees', span: (r) => ({ start: ((r.start - (r.before ?? 0) * 60_000) / 60_000) as Minute, end: ((r.end + (r.after ?? 0) * 60_000) / 60_000) as Minute }) });
}

/** `?groups` only: the same groups as a new object whose `onHiddenChange` logs `regrouped <keys>` instead. */
export const regrouped = options.groups && { ...options.groups, onHiddenChange: (hidden: readonly unknown[]) => void navLog.push(`regrouped ${hidden.join(',')}`) };
/** `regrouped` with no hidden group: a new value of one of the parts that recreate the scheduler. */
export const unhidden = regrouped && { ...regrouped, hidden: [] };

/** The `?between` page's second scheduler. */
export const otherOptions = between
  ? { store, fields: options.fields, writer: options.writer, title: options.title, ...(options.canDrop && { canDrop: options.canDrop }), view: (params.get('other') ?? 'week') as SchedulerView, date: options.date, now, locale: 'en-US', label: 'Other calendar', member: { field: params.get('between') === 'refuse' ? { read: calendar.read } : calendar, key: 'b' }, ...(params.get('blocked') === 'other' && { blocked: afternoons }) }
  : undefined;

/**
 * `?content=app` draws each event's content as a span of its title holding `APP_VALUE`. The vanilla page writes the value
 * from this module; the React, Vue, Angular, and Svelte pages render the span as a component that reads the value from app
 * context.
 */
export const appContent = params.get('content') === 'app';
export const APP_VALUE = 'parent';
/** Content views created and released, counted by the vanilla factory or by the framework components. */
export const contentLog = { mounted: 0, unmounted: 0 };
export const vanillaContent: EventContentFactory<Row> = (el, ctx) => {
  const span = document.createElement('span');
  span.dataset.parent = APP_VALUE;
  el.append(span);
  contentLog.mounted++;
  const update = ({ record }: typeof ctx): void => void (span.textContent = options.title(record));
  update(ctx);
  return { update, destroy: () => void contentLog.unmounted++ };
};

/** What an event's box says, so the wrapper pages draw what the vanilla page draws. */
export const tooltipText = (ctx: SchedulerTooltipContext<Row>): string => `${options.title(ctx.record)}, ${ctx.surface}`;

/** Changed record count per store transaction, for the one-commit-one-transaction check. */
export const txLog: number[] = [];
store.subscribe((tx) => void txLog.push(tx.changes.length));

/** `options.resources` with upper-case row headers: the new `resources` prop value the wrapper pages pass on `demo.shout()`. */
export const shoutedResources = options.resources && { ...options.resources, name: (p: Person) => p.name.toUpperCase() };

/** Another calendar holding the working time of `LUNCH`, as an app that rebuilds one from its spec on every render passes. */
export const lunchAgain = (): WorkCalendar => new WorkCalendar(JSON.parse(JSON.stringify(LUNCH.spec)) as CalendarSpec);

/**
 * `?inline`: the wrapper pages pass `views` and `hours`, two options whose change recreates the scheduler, as a new
 * array and a new object of the same content on every render, as an app that writes them in its markup does. `bump`
 * is the render.
 */
export const inlinePage = params.has('inline');
/** The views the toolbar offers, built again each call. */
export const inlineViews = (): readonly SchedulerView[] => ['week', 'day', 'month'];
/** The hours of each day shown, built again each call. */
export const inlineHours = (): NonNullable<SchedulerOptions<Row>['hours']> => ({ from: 1, to: 23 });

export interface SchedulerDemo {
  /** Shows this view and date, through the `view` and `date` props on the wrapper pages. */
  show(view: SchedulerView, date: WallTime): void;
  /**
   * Shades the non-working time of `LUNCH`, through `setCalendars` on the vanilla page and the `calendar` prop on the
   * wrapper pages. `same` passes `lunchAgain()` instead, which must change nothing on screen.
   */
  calendar(same?: boolean): void;
  /** Shows only the events whose title holds `text`, every event without one: `setFilter`, or the `filter` prop. */
  filter(text?: string): void;
  /** Shows these records as selected: `setSelection`, or the `selection` prop on the wrapper pages. */
  selection(ids: readonly Id[]): void;
  /** The folded resource groups: `setCollapsed`, or the `collapsed` prop on the wrapper pages. */
  collapsed(rows: CollapsedRows): void;
  /** Wrapper pages only: passes `shoutedResources` as a new `resources` prop. */
  shout?(): void;
  /** Wrapper pages only: passes these texts as a new `timeEditorMessages` prop. */
  timeEditorMessages?(messages: Partial<TimeEditorMessages>): void;
  /** Wrapper pages only: passes these texts as a new `messages` prop. */
  messages?(messages: Partial<SchedulerMessages>): void;
  /** Wrapper pages only: passes `regrouped`, or `unhidden` when `unhide` is true, as a new `groups` prop. */
  regroup?(unhide?: boolean): void;
  /** Wrapper pages only: passes `on` as a new `toolbar` prop, an option with no setter. */
  toolbar?(on: boolean): void;
  /** Wrapper pages only, `?inline`: renders the parent again with no prop value changed, only a new `views` array and `hours` object. */
  bump?(): void;
  unmount(): void;
}
