/** Reads a file of the visitor in the browser into what one of the views draws. Nothing is sent. */
import { createStore, type Store } from '@flowact/data';
import { parseCsv, readXlsx, toCsv, toXlsx, type Cell, type CellValue } from '@flowact/export';
import { icsTasks, readIcs, writeIcs, type IcsRecord } from '@flowact/icalendar';
import { mspdiCalendars, mspdiFields, mspdiTasks, mspdiText, readMspdi, writeMspdi, type MspdiFile, type MspdiTask } from '@flowact/mspdi';
import { calendar, daysOf, fields, isTask, projectName, tasks, dayText } from './views/plan-data.ts';

export interface Line { readonly id: string; readonly cells: readonly CellValue[] }
export interface Save { readonly label: string; readonly name: string; readonly make: () => BlobPart | Promise<BlobPart> }
export type Opened = { readonly name: string; readonly said: string; readonly saves: readonly Save[] } & (
  | { readonly as: 'plan'; readonly file: MspdiFile; readonly store: Store<MspdiTask> }
  | { readonly as: 'calendar'; readonly store: Store<IcsRecord>; readonly first: number }
  | { readonly as: 'table'; readonly store: Store<Line>; readonly heads: readonly string[]; readonly numbers: readonly boolean[] }
);

const all = <R>(store: Store<R>): R[] => store.ids().map((id) => store.get(id)!);
const plain = (cell: Cell): CellValue => (cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell);
const counted = (n: number, one: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : `${one}s`}`;

function plan(name: string, bytes: Uint8Array): Opened {
  const file = readMspdi(bytes);
  if (!file.tasks.length) throw new Error('it has no tasks');
  const store = createStore<MspdiTask>({ getId: (task) => task.id, records: file.tasks });
  const own = mspdiFields(file, { zone: 'UTC' });
  const { calendar: work } = mspdiCalendars(file);
  return {
    as: 'plan', name, file, store, said: `${counted(file.tasks.length, 'task')}, drawn as a Gantt chart`,
    saves: [
      { label: 'Project XML', name: 'plan.xml', make: () => writeMspdi(file, { tasks: all(store) }) },
      { label: 'Calendar file', name: 'plan.ics', make: () => writeIcs({ calendars: [] }, icsTasks(all(store), { ...own, name: { read: (task: MspdiTask) => mspdiText(task, 'Name') } }, { uid: (task) => `${task.id}@flowact`, zone: 'UTC', ...(work && { calendar: work }) })) },
    ],
  };
}

function events(name: string, bytes: Uint8Array): Opened {
  const file = readIcs(bytes);
  if (!file.records.length) throw new Error('it has no events');
  const store = createStore<IcsRecord>({ getId: (event) => event.id, records: file.records });
  // The first day of the file, read from its text: enough to open the calendar on it.
  const days = [...new TextDecoder().decode(bytes).matchAll(/^DTSTART[^:\r\n]*:(\d{4})(\d\d)(\d\d)/gm)].map(([, y, m, d]) => Date.UTC(Number(y), Number(m) - 1, Number(d))).filter((day) => day > Date.UTC(1980)).sort((a, b) => a - b);
  return { as: 'calendar', name, store, first: days[0] ?? Date.now(), said: `${counted(file.records.length, 'event')}, drawn as a calendar`, saves: [{ label: 'Calendar file', name: 'events.ics', make: () => writeIcs(file, all(store)) }] };
}

function table(name: string, rows: readonly (readonly CellValue[])[]): Opened {
  const [heads = [], ...body] = rows.filter((row) => row.some((cell) => cell !== null && cell !== ''));
  if (!body.length) throw new Error('it has no rows under the first one');
  const width = Math.max(heads.length, ...body.slice(0, 1000).map((row) => row.length));
  const names = Array.from({ length: width }, (_, i) => String(heads[i] ?? '') || `Column ${i + 1}`);
  const numbers = names.map((_, i) => body.every((row) => row[i] == null || row[i] === '' || (typeof row[i] !== 'object' && typeof row[i] !== 'boolean' && Number.isFinite(Number(row[i])))) && body.some((row) => row[i] != null && row[i] !== ''));
  const records = body.map((row, n): Line => ({ id: String(n), cells: names.map((_, i) => (numbers[i] && row[i] != null && row[i] !== '' ? Number(row[i]) : (row[i] ?? null))) }));
  const store = createStore<Line>({ getId: (line) => line.id, records });
  const out = () => [names, ...all(store).map((line) => line.cells)];
  return {
    as: 'table', name, store, heads: names, numbers, said: `${counted(records.length, 'row')} and ${counted(width, 'column')}, drawn as a grid`,
    saves: [
      { label: 'Excel', name: 'table.xlsx', make: async () => (await toXlsx({ sheets: [{ name: 'Table', rows: out(), freeze: { rows: 1 } }] })) as BlobPart },
      { label: 'CSV', name: 'table.csv', make: () => toCsv(out(), { bom: true }) },
    ],
  };
}

export async function openFile(file: File): Promise<Opened> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = file.name.toLowerCase().split('.').at(-1);
  if (kind === 'xml') return plan(file.name, bytes);
  if (kind === 'ics') return events(file.name, bytes);
  if (kind === 'xlsx') return table(file.name, ((await readXlsx(bytes)).sheets[0]?.rows ?? []).map((row) => ('cells' in row ? row.cells : row).map(plain)));
  if (kind === 'csv' || kind === 'tsv' || kind === 'txt') return table(file.name, parseCsv(new TextDecoder().decode(bytes)).rows);
  throw new Error(`a .${kind} file is not one of the four kinds`);
}

/** The plan of the front page as a file of each kind, for a visitor who has none at hand. */
export const EXAMPLES: readonly { readonly label: string; readonly make: () => Promise<File> }[] = [
  { label: 'A Project file', make: async () => new File([writeMspdi(mspdiTasks(tasks(), fields as Parameters<typeof mspdiTasks<ReturnType<typeof tasks>[number]>>[1], { id: (task) => task.id, zone: 'UTC', calendar }))], 'three-projects.xml') },
  { label: 'A calendar file', make: async () => new File([writeIcs({ calendars: [] }, icsTasks(tasks().filter(isTask), { name: 'name' as const, start: fields.start, end: fields.end! }, { uid: (task) => `${task.id}@flowact`, zone: 'UTC', calendar }))], 'three-projects.ics') },
  { label: 'An Excel file', make: async () => new File([(await toXlsx({ sheets: [{ name: 'Tasks', rows: [['Task', 'Project', 'Start', 'End', 'Days', 'Done, %'], ...tasks().filter(isTask).map((task) => [task.name, projectName(task), dayText(task.start), dayText(task.end), daysOf(task), Math.round((task.progress ?? 0) * 100)])] }] })) as BlobPart], 'three-projects.xlsx') },
];
