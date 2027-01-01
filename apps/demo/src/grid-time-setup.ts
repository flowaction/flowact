/**
 * The time column pages' store and grid options. The vanilla and wrapper pages show the same grid from this module:
 * Jira issues from the service fixture whose date columns read and write through time fields. Start and due
 * are date-only, created and resolved are offset date-times shown in `ZONE`. The summary row shows the earliest start,
 * the latest due date, and how many issues have a created time.
 */
import { createStore } from '@flowact/data';
import type { ColumnDef, GridOptions } from '@flowact/grid';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import raw from '../../../fixtures/contracts/jira/issues.json?raw';
import { CALENDAR, customMessages, LOCALE, TIME } from './messages.ts';

export interface Issue {
  readonly id: string;
  readonly key: string;
  readonly fields: Readonly<Record<string, unknown>>;
}

export const ZONE = 'America/Los_Angeles';
const data = JSON.parse(raw) as { readonly names: Readonly<Record<string, string>>; readonly issues: readonly Issue[] };
const startField = Object.keys(data.names).find((k) => data.names[k] === 'Start date') as string;

const columns: readonly ColumnDef<Issue>[] = [
  { id: 'key', header: 'Key', value: (r) => r.key, width: 220, pin: 'start' },
  { id: 'summary', header: 'Summary', value: (r) => String(r.fields.summary), width: 220 },
  { id: 'start', header: 'Start', time: keyField(['fields', startField], isoDate), width: 290, aggregate: 'min' },
  { id: 'due', header: 'Due', time: keyField(['fields', 'duedate'], isoDate), width: 290, aggregate: 'max' },
  { id: 'created', header: 'Created', time: keyField(['fields', 'created'], isoDateTime), width: 290, aggregate: 'count' },
  { id: 'resolved', header: 'Resolved', time: keyField(['fields', 'resolutiondate'], isoDateTime), width: 290 },
];
export const store = createStore<Issue>({ getId: (r) => r.id, records: data.issues });

export const options = {
  source: store,
  columns,
  zone: ZONE,
  label: 'Issues',
  headerFilters: true,
  ...(customMessages && { calendar: CALENDAR, timeEditorMessages: TIME }),
  ...LOCALE,
} satisfies GridOptions<Issue>;

export interface GridTimeDemo {
  /** Shows and writes the times in another zone, through the `zone` prop on the wrapper pages. */
  zone(next: string): void;
  /** Replaces the time cell editors' texts, through the `timeEditorMessages` prop on the wrapper pages. */
  timeEditorMessages(next: GridOptions<Issue>['timeEditorMessages']): void;
}
