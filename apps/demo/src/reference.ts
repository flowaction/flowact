/**
 * Reference scenario: one service's contract fixtures in one store, shown by the Grid, Gantt, Scheduler, Kanban and
 * Timeline view, and the Workload view at once. `?service=jira|clickup|monday|asana|icalendar` picks the profile (reference-profiles.ts),
 * `?zone=` the display zone of every view (default UTC). An edit in any view writes the service record through its
 * fields and shows in the others. The Timeline view's lanes are the Kanban columns: a field every profile has (Jira and
 * ClickUp status, monday group, Asana section, iCalendar STATUS), so a lane move is a column move. The service's links
 * are the Kanban's relations, shown and edited on the card, and those that order two records are the Gantt's and the
 * Timeline view's dependency lines, and the PERT network's edges; a dependency on a record the fixture does not hold has
 * no node to draw it from, so the network leaves it out and the line under it says how many. The Workload view's lanes
 * are the service's assignees and a move between them is a reassignment; monday's work schedule and time off are every lane's working time. The flow chart counts the records in
 * each Kanban column at the end of each week: from the column's history where the service's fixture keeps one (Jira,
 * ClickUp), and from a local change recorder, which takes the page's edits and, for a service without that history,
 * starts the count with every record in its column when the page loads. The bar plot under it counts the records in
 * each Kanban column now, from the store, and counts again on every store change. The Gantt's Export MSPDI button
 * saves the store's tasks, as the Gantt reads them, as a new MSPDI file. Its Export PDF button saves the Gantt's output scene, the whole
 * project range paged landscape, as a PDF in the font file picked next to it.
 */
import { bar, createChart, createPlot, type ChangeData } from '@flowact/chart';
import { createStore, recordChanges, type Id, type RecordField, type Scalar } from '@flowact/data';
import { paginate, readFont, toPdf, type Font } from '@flowact/export';
import { createGantt, ganttScene, type GanttFields } from '@flowact/gantt';
import { createGraph, pert, readGraph } from '@flowact/graph';
import { createGrid, type ColumnDef } from '@flowact/grid';
import { createKanban } from '@flowact/kanban';
import { mspdiTasks, writeMspdi } from '@flowact/mspdi';
import { wallTime, type Instant } from '@flowact/recurrence';
import { createScheduler, type EventWriter } from '@flowact/scheduler';
import { WorkCalendar } from '@flowact/scheduling';
import { assignmentLanes, valueLanes, type LaneField } from '@flowact/timeline';
import { createTimelineView } from '@flowact/timeline-view';
import asanaSubtasks from '../../../fixtures/contracts/asana/subtasks.json?url&inline';
import asana from '../../../fixtures/contracts/asana/tasks.json?url&inline';
import clickupHistory from '../../../fixtures/contracts/clickup/history.json?url&inline';
import clickup from '../../../fixtures/contracts/clickup/tasks.json?url&inline';
import events from '../../../fixtures/contracts/icalendar/events.ics?url&inline';
import todos from '../../../fixtures/contracts/icalendar/todos.ics?url&inline';
import jiraChangelog from '../../../fixtures/contracts/jira/changelog.json?url&inline';
import jira from '../../../fixtures/contracts/jira/issues.json?url&inline';
import mondayAvailability from '../../../fixtures/contracts/monday/availability.json?url&inline';
import monday from '../../../fixtures/contracts/monday/board.json?url&inline';
import { fromCreation } from './flow.ts';
import { COLUMN, PROFILES, SERVICES, shownText, type Profile, type Service } from './reference-profiles.ts';

/** The profile's files, in its order, as base64 data URLs: bytes, since an iCalendar fold may split a UTF-8 character. */
const FILES: Record<Service, readonly string[]> = { jira: [jira], clickup: [clickup], monday: [monday, mondayAvailability], asana: [asana, asanaSubtasks], icalendar: [events, todos] };
/** The files that hold the profile's `history`, in the order its `changes` takes them, the same way. */
const HISTORY: Partial<Record<Service, readonly string[]>> = { jira: [jiraChangelog], clickup: [clickupHistory] };
const bytesOf = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const params = new URLSearchParams(location.search);
const asked = params.get('service') as Service;
const service: Service = SERVICES.includes(asked) ? asked : 'jira';
const zone = params.get('zone') ?? 'UTC';
/** Every hour of every day is working time, so a bar spans exactly what the record says. */
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 1440]] as const) });
/** For a profile without a rank: cards keep store order and a move writes no rank. */
const NO_RANK: RecordField<unknown, string> = { read: () => undefined, write: (r) => r };

function mount<R>(p: Profile<R>, files: readonly Uint8Array[], history: readonly Uint8Array[]) {
  const trees = files.map((b) => p.parse(b));
  const records = trees.flatMap((t) => p.records(t));
  const store = createStore<R>({ getId: p.id, records });
  const { start, end } = p.times;
  const label = (id: Scalar) => p.column.columns.find((c) => c.id === id)?.label ?? String(id);
  const columns: ColumnDef<R>[] = [
    { id: 'id', header: 'ID', value: (r) => String(p.id(r)), width: 100 },
    { id: 'title', header: 'Title', value: p.title, width: 180 },
    { id: 'column', header: p.column.header, value: (r) => label(p.column.read(r)), width: 110 },
    ...Object.entries(p.times).map(([id, s]) => ({ id, header: s.header, time: s.field, width: 160 })),
    ...Object.entries(p.durations).map(([id, s]) => ({ id, header: s.header, value: (r: R) => s.field.read(r) ?? null, type: 'number' as const })),
  ];
  const el = (id: string) => document.getElementById(id) as HTMLElement;
  const grid = createGrid(el('grid'), { source: store, columns, zone, label: 'Records', query: { parent: (r) => p.gantt.parent.read(r) }, treeColumn: 'title' });
  const fields: GanttFields<R> = { start: start.field, end: end.field, predecessors: p.predecessors, ...p.gantt };
  const gantt = createGantt(el('gantt'), {
    store,
    fields,
    calendar: ALWAYS,
    columns: [{ id: 'title', header: 'Title', value: p.title, width: 220 }],
    label: 'Tasks',
    gridWidth: 220,
    zoom: 'week',
    zone,
    today: false,
  });
  // No parent: the profiles give no task kind, so a record with children is a task with its own dates, as the Gantt
  // draws it, and a schedule pass refuses a parent that is not a summary.
  const network = pert(store, { start: start.field, end: end.field, predecessors: p.predecessors, name: p.gantt.name }, { id: p.id, zone, calendar: ALWAYS, locale: 'en-US' });
  const graph = createGraph(el('network'), { ...network.options, node: network.node, label: 'Dependency network' });
  graph.fit();
  const outsideLine = () => {
    const n = readGraph(network.options.store, network.options.fields).outside.length;
    el('network-outside').textContent = n === 1 ? '1 dependency on a record outside the fixture is not drawn' : `${n} dependencies on records outside the fixture are not drawn`;
  };
  outsideLine();
  store.subscribe(outsideLine);
  const writer: EventWriter<R> = {
    newId: () => {
      throw new Error('the page shows no series, so no edit makes a record');
    },
    write: (r) => r,
  };
  const scheduler = createScheduler(el('scheduler'), {
    store,
    fields: { start: start.field, end: end.field },
    writer,
    title: p.title,
    view: 'month',
    date: wallTime(p.month.year, p.month.month, 1),
    now: () => wallTime(p.month.year, p.month.month, 1),
    zone,
    locale: 'en-US',
    maxLanes: 8,
    label: 'Calendar',
  });
  const fullest = Math.max(...p.column.columns.map((c) => store.ids().filter((id) => p.column.read(store.get(id) as R) === c.id).length));
  const kanban = createKanban(el('kanban'), {
    store,
    column: p.column,
    columns: p.column.columns,
    rank: p.rank?.field ?? (NO_RANK as RecordField<R, string>),
    cardHeight: 56,
    // Tall enough for the fullest column with a card to spare, so the board draws every card.
    laneHeight: Math.max(7, fullest + 1) * 64,
    columnWidth: 240,
    label: 'Board',
    relations: p.relations,
    // The key only names the editor's input: a relation field writes through its accessor.
    fields: [{ key: 'relations' as keyof R & string, label: 'Related', relations: p.relations, cardName: p.title }],
    card: (node) => {
      const title = document.createElement('div');
      const span = document.createElement('div');
      span.className = 'meta';
      const from = document.createElement('span');
      const to = document.createElement('span');
      from.dataset.field = 'start';
      to.dataset.field = 'end';
      span.append(from, ' to ', to);
      node.append(title, span);
      return {
        update(r) {
          title.textContent = p.title(r);
          from.textContent = shownText(start.field.read(r, zone));
          to.textContent = shownText(end.field.read(r, zone));
        },
        destroy() {},
      };
    },
  });
  // The column with no value (monday subitems, iCalendar no STATUS) is the "None" lane, named as the board names it.
  const none = p.column.columns.find((c) => c.id === null)?.label;
  const timeline = createTimelineView(el('timeline'), {
    store,
    fields: { start: start.field, end: end.field, predecessors: p.predecessors },
    title: p.title,
    lanes: {
      records: { ids: () => p.column.columns.flatMap((c) => (c.id === null ? [] : [c.id as Id])), get: (id) => id },
      name: label,
      field: valueLanes<R, Id>({ read: (r) => (p.column.read(r) ?? undefined) as Id | undefined, write: (r, id) => p.column.write(r, id ?? null) }),
    },
    date: wallTime(p.month.year, p.month.month, 1),
    zone,
    locale: 'en-US',
    // Every item drawn, none behind "+K".
    maxStack: store.ids().length,
    label: 'Lanes',
    ...(none !== undefined && { messages: { none } }),
  });
  const work = p.workload(records, trees);
  const byLane = assignmentLanes(work.field);
  // A move the adapter does not write (an iCalendar ATTENDEE) is not moved, and the view says so.
  const assignees: LaneField<R, Id> = {
    read: byLane.read,
    move(r, from, to) {
      const next = byLane.move!(r, from, to);
      return next === r ? undefined : next;
    },
  };
  const ofWork = work.calendar && (() => work.calendar);
  const workload = createTimelineView(el('workload'), {
    store,
    fields: { start: start.field, end: end.field },
    title: p.title,
    lanes: { records: { ids: () => work.resources.map((x) => x.id), get: (id) => work.resources.find((x) => x.id === id) }, name: (x) => x.name, field: assignees, ...(ofWork && { calendar: ofWork }) },
    load: { assignments: work.field, ...(ofWork && { calendar: ofWork }) },
    date: wallTime(p.month.year, p.month.month, 1),
    zone,
    locale: 'en-US',
    maxStack: store.ids().length,
    label: 'Assignees',
    messages: { none: 'Unassigned' },
  });
  const recorder = recordChanges(store, { fields: { [COLUMN]: p.column.read } });
  const made = p.history?.created;
  const entered = (r: R) => (made?.read(r, 'UTC')?.wall as number | undefined as Instant | undefined) ?? recorder.since;
  const past = fromCreation(records, COLUMN, { id: p.id, created: entered, value: p.column.read }, p.history?.changes(history.map((b) => p.parse(b))) ?? []);
  // A column id as a series key: JSON keeps a null id (no column) apart from any string id.
  const key = (id: unknown) => JSON.stringify(id);
  const names = new Map(p.column.columns.map((c) => [key(c.id), c.label]));
  const flowData = (): ChangeData => ({
    kind: 'changes',
    changes: [...past, ...recorder.changes].sort((a, b) => a.at - b.at),
    field: COLUMN,
    unit: 'week',
    series: key,
    order: p.column.columns.map((c) => key(c.id)),
  });
  const flow = createChart(el('flow'), {
    data: flowData(),
    zone,
    locale: 'en-US',
    label: `Records by ${p.column.header.toLowerCase()}`,
    messages: { series: (k) => names.get(k) ?? k },
    today: false,
  });
  recorder.subscribe(() => flow.setData(flowData()));
  const counted = () => {
    const values = store.ids().map((id) => p.column.read(store.get(id) as R));
    return p.column.columns.map((c) => ({ column: c.label, records: values.filter((v) => v === c.id).length }));
  };
  const counts = createPlot(el('counts'), {
    label: `Records per ${p.column.header.toLowerCase()}`,
    dataset: counted(),
    x: [{ field: 'column', label: p.column.header }],
    y: [{ label: 'Records', tickInterval: 1 }],
    series: [bar({ value: 'records', label: 'Records' })],
    locale: 'en-US',
    legend: false,
  });
  store.subscribe(() => counts.setDataset(counted()));
  return { store, ganttFields: fields, grid, gantt, network: graph, pert: network, scheduler, kanban, timeline, workload, flow, counts };
}

performance.mark('fs:render-start');
const profile = PROFILES[service] as Profile<unknown>;
const views = mount(profile, FILES[service].map(bytesOf), (HISTORY[service] ?? []).map(bytesOf));
performance.mark('fs:first-render');
Object.assign(window, { ...views, service, zone });

// Gantt MSPDI export: the store's records, read through the Gantt's fields in the display zone, as a new MSPDI file.
document.getElementById('gantt-mspdi')!.addEventListener('click', () => {
  const records = views.store.ids().map((id) => views.store.get(id)!);
  const text = writeMspdi(mspdiTasks<unknown>(records, views.ganttFields, { id: profile.id, zone, calendar: ALWAYS }));
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/xml' })), download: `${service}.xml` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// Gantt PDF export: the PDF draws its text in a font the user picks, as on gantt-output.html, so the button
// waits for one.
let fonts: Font[] = [];
const pdfButton = document.getElementById('gantt-pdf') as HTMLButtonElement;
const pdfStatus = document.getElementById('gantt-pdf-status')!;
document.getElementById('gantt-font')!.addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    fonts = [readFont(new Uint8Array(await file.arrayBuffer()))];
    pdfStatus.textContent = '';
  } catch (e) {
    fonts = [];
    pdfStatus.textContent = `PDF font not read: ${String(e)}`;
  }
  pdfButton.disabled = fonts.length === 0;
});
pdfButton.addEventListener('click', async () => {
  pdfStatus.textContent = '';
  try {
    const pages = paginate(ganttScene(views.gantt, { fonts }), { orientation: 'landscape' });
    const bytes = (await toPdf(pages)) as Uint8Array<ArrayBuffer>;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), download: `${service}-gantt.pdf` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    pdfStatus.textContent = pages.length === 1 ? 'PDF saved, 1 page' : `PDF saved, ${pages.length} pages`;
  } catch (e) {
    pdfStatus.textContent = `PDF not saved: ${String(e)}`;
  }
});
