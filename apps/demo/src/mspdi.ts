/**
 * MSPDI page: an MSPDI file read by @flowact/mspdi into one store, shown by a Gantt whose `fields` are
 * `mspdiFields` as is, a Grid and a Timeline view whose lanes are the file's resources. No autoSchedule and stored
 * summary dates, so every view shows the dates the file holds. `?file=` picks the contract fixture of
 * fixtures/contracts/mspdi shown first (default hierarchy.xml). The work calendars are the file's own: the
 * project calendar shades non-working time and each task's `CalendarUID` calendar counts its duration. `Baseline`
 * numbers 0 to 2 are drawn under the bars, so a file that saves its plans shows them (`baselines.xml`).
 * The file input is the import recipe: the page reads the picked file's bytes and hands them to `readMspdi`. Export
 * MSPDI writes the store back with `writeMspdi`, so an unedited file saves as the bytes it was read from.
 */
import { createStore, type Store } from '@flowact/data';
import { createGantt, formatMinute } from '@flowact/gantt';
import { createGrid } from '@flowact/grid';
import { mspdiCalendars, mspdiFields, mspdiText, readMspdi, writeMspdi, type MspdiFile, type MspdiTask } from '@flowact/mspdi';
import { type WallTime } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';
import { createTimelineView } from '@flowact/timeline-view';

const DIR = '../../../fixtures/contracts/mspdi/';
const FILES = import.meta.glob<string>('../../../fixtures/contracts/mspdi/*.xml', { query: '?raw', import: 'default', eager: true });
const names = Object.keys(FILES).map((p) => p.slice(DIR.length));
const asked = new URLSearchParams(location.search).get('file') ?? '';
const first = names.includes(asked) ? asked : 'hierarchy.xml';
const ZONE = 'UTC';

const el = (id: string) => document.getElementById(id) as HTMLElement;
const links = el('files');
for (const n of names) {
  const a = Object.assign(document.createElement('a'), { href: `?file=${n}`, textContent: n, className: 'demo-btn' });
  if (n === first) a.setAttribute('aria-current', 'page');
  links.append(a, ' ');
}

let shown: { readonly file: MspdiFile; readonly name: string; readonly store: Store<MspdiTask>; readonly views: readonly { destroy(): void }[] } | undefined;

/** Builds the new views before it drops the shown ones, so a file the views refuse leaves the shown document as it was. */
function show(file: MspdiFile, name: string): void {
  const fields = mspdiFields(file);
  const store = createStore<MspdiTask>({ getId: (r) => r.id, records: file.tasks });
  const { calendar, calendars } = mspdiCalendars(file);
  const title = (r: MspdiTask) => fields.name.read(r) ?? '';
  const constraint = (r: MspdiTask) => {
    const c = fields.constraint.read(r);
    return c === undefined ? '' : 'date' in c ? `${c.type} ${formatMinute(c.date)}` : c.type;
  };
  let date: WallTime | undefined;
  for (const t of file.tasks) {
    const w = fields.start.read(t, ZONE)?.wall;
    if (w !== undefined && (date === undefined || w < date)) date = w;
  }
  const views: { destroy(): void }[] = [];
  try {
    views.push(createGantt(el('gantt'), {
      store,
      fields,
      calendar,
      calendars,
      zone: ZONE,
      today: false,
      summaryDates: 'stored',
      // `mspdiFields.baselines` is a Gantt baseline field as is; a file with no Baseline element draws none.
      baselines: [0, 1, 2].map((n) => ({ key: String(n), name: `Baseline ${n}` })),
      label: `Tasks of ${name}`,
      treeColumn: 'name',
      gridWidth: 560,
      columns: [
        { id: 'name', header: 'Name', value: title, width: 200 },
        { id: 'start', header: 'Start', time: fields.start, width: 160 },
        { id: 'finish', header: 'Finish', time: fields.end, width: 160 },
        { id: 'constraint', header: 'Constraint', value: constraint, width: 150 },
      ],
    }));
    views.push(createGrid(el('grid'), {
      source: store,
      zone: ZONE,
      label: `Task table of ${name}`,
      query: { parent: (r) => r.parent },
      treeColumn: 'name',
      columns: [
        { id: 'name', header: 'Name', value: title, width: 220 },
        { id: 'start', header: 'Start', time: fields.start, width: 160 },
        { id: 'finish', header: 'Finish', time: fields.end, width: 160 },
      ],
    }));
    views.push(createTimelineView(el('timeline'), {
      store,
      fields: { start: fields.start, end: fields.end, predecessors: fields.predecessors },
      title,
      lanes: {
        records: { ids: () => file.resources.map((r) => r.id), get: (id) => file.resources.find((r) => r.id === id) },
        name: (r) => mspdiText(r, 'Name') ?? `Resource ${r.id}`,
        field: assignmentLanes(fields.assignments),
      },
      calendar,
      preset: 'month',
      ...(date !== undefined && { date }),
      zone: ZONE,
      locale: 'en-US',
      maxStack: Math.max(1, file.tasks.length),
      label: `Tasks of ${name} by resource`,
      messages: { none: 'Unassigned' },
    }));
  } catch (e) {
    for (const v of views) v.destroy();
    throw e;
  }
  for (const v of shown?.views ?? []) v.destroy();
  shown = { file, name, store, views };
  const [gantt, grid, timeline] = views;
  Object.assign(window, { gantt, grid, timeline, store, file });
}

show(readMspdi(FILES[DIR + first]!), first);

const status = el('file-status');
const input = el('import') as HTMLInputElement;
input.addEventListener('change', async () => {
  const picked = input.files?.[0];
  if (!picked) return;
  try {
    show(readMspdi(new Uint8Array(await picked.arrayBuffer())), picked.name);
  } catch (e) {
    status.textContent = `${picked.name} is not read: ${(e as Error).message}`;
    return;
  }
  links.querySelector('[aria-current]')?.removeAttribute('aria-current');
  status.textContent = `${picked.name} imported`;
});

el('export').addEventListener('click', () => {
  const { file, name, store } = shown!;
  const text = writeMspdi(file, { tasks: store.ids().map((id) => store.get(id)!) });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/xml' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
