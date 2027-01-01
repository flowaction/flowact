/**
 * Server-computed Gantt page: the `link-violation` fixture (fixtures/server-computed), 1,000 records whose dates a server
 * sent and local scheduling would place elsewhere. `autoSchedule` keeps them as sent; only the Recalculate button, a full
 * scheduling pass, rewrites the records that disagree with the schedule.
 */
import { createStore } from '@flowact/data';
import { createGantt, type GanttFields, type GanttOptions } from '@flowact/gantt';
import type { ColumnDef } from '@flowact/grid';
import { asMinute, autoSchedule, WorkCalendar } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField, type TimeValue } from '@flowact/time';
import raw from '../../../fixtures/server-computed/link-violation.json?raw';

interface Item {
  readonly id: string;
  readonly name: string;
  readonly kind: 'task' | 'milestone' | 'summary';
  readonly parent?: string;
  readonly start: string;
  readonly end: string;
  readonly duration: number;
  readonly predecessors?: readonly { readonly source: string; readonly type?: 'FS' | 'SS' | 'FF' | 'SF'; readonly lag?: number }[];
}

// The fixture's plan (fixtures/server-computed/generate.ts): this zone, these work hours Monday to Friday, these holidays.
const ZONE = 'America/New_York';
const HOURS = [[540, 720], [780, 1080]] as const;
const HOLIDAYS = ['2026-11-26', '2026-12-25', '2027-01-01'];
const DAY_MS = 86_400_000;
const calendar = new WorkCalendar({ week: [[], HOURS, HOURS, HOURS, HOURS, HOURS, []], exceptions: HOLIDAYS.map((d) => [Date.parse(d) / DAY_MS, []] as const) });

/** Dates stay dates and date-times stay date-times, each written back in its own notation. */
const DATE = /^\d{4}-\d\d-\d\d$/;
const time = {
  parse: (s: string, zone: string) => (DATE.test(s) ? isoDate : isoDateTime).parse(s, zone),
  format: (v: TimeValue, zone: string, prev: string | undefined) => (v.dateOnly ? isoDate : isoDateTime).format(v, zone, prev),
};
const fields: GanttFields<Item> = { start: keyField('start', time), end: keyField('end', time), duration: 'duration', kind: 'kind', parent: 'parent', predecessors: 'predecessors', name: 'name' };
const columns: readonly ColumnDef<Item>[] = [
  { id: 'name', header: 'Item', value: (r) => r.name, width: 140 },
  { id: 'start', header: 'Start', value: (r) => r.start.slice(0, 16).replace('T', ' '), width: 130 },
  { id: 'end', header: 'End', value: (r) => r.end.slice(0, 16).replace('T', ' '), width: 130 },
];

const records = JSON.parse(raw) as Item[];
const project = { start: asMinute(Math.floor(Math.min(...records.map((r) => time.parse(r.start, ZONE)!.wall)) / 60_000)) };
const store = createStore<Item>({ getId: (r) => r.id, historyLimit: 20 });
const scheduler = autoSchedule(store, fields, { project, calendar, zone: ZONE });
store.transact((d) => records.forEach((r) => d.add(r)), { origin: 'load' });

const ganttOptions: GanttOptions<Item> = { store, fields, calendar, columns, zone: ZONE, project, scheduler, label: 'Items', gridWidth: 400, today: false };
performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root') as HTMLElement, ganttOptions);
performance.mark('fs:first-render');

document.getElementById('recalculate')!.addEventListener('click', () => gantt.recalculate());
Object.assign(window, { gantt, store, createGantt, ganttOptions });
