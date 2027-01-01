/** Two languages side by side: the same page twice, in Korean and, without a pack, in English. Shared by the four frameworks. */
import { createStore } from '@flowact/data';
import type { ColumnDef } from '@flowact/grid';
import { taskEditor, type GanttOptions } from '@flowact/gantt';
import { wallTime } from '@flowact/recurrence';
import { autoSchedule, minuteFromCivil, WorkCalendar } from '@flowact/scheduling';
import { isoDate, isoLocalDateTime, keyField } from '@flowact/time';
import { ko } from '@flowact/locales/ko';
import { mountPage } from './ui-basics-setup.ts';

export { ko, mountPage };

export interface Task {
  readonly id: string;
  readonly name: string;
  readonly start: string;
  readonly end: string;
  readonly cost: number;
  readonly after?: readonly { readonly source: string; readonly type: 'FS' }[];
}
interface Meeting {
  readonly id: string;
  readonly title: string;
  readonly start: string;
  readonly end: string;
}

const day = [[9 * 60, 17 * 60]] as const;
const calendar = new WorkCalendar({ week: [[], day, day, day, day, day, []] });

/** What one side of the page shows. `words` are the app's own texts, which no pack writes. */
function side(words: Readonly<Record<'survey' | 'wiring' | 'name' | 'start' | 'cost' | 'meeting' | 'tasks' | 'plan' | 'calendar' | 'status' | 'open' | 'done' | 'dialog' | 'show' | 'due' | 'created', string>>) {
  const store = createStore<Task>({
    getId: (task) => task.id,
    records: [
      { id: 'survey', name: words.survey, start: '2027-01-11', end: '2027-01-14', cost: 1200 },
      { id: 'wiring', name: words.wiring, start: '2027-01-15', end: '2027-01-22', cost: 3400, after: [{ source: 'survey', type: 'FS' }] },
    ],
  });
  const fields = { name: 'name', start: keyField<Task>('start', isoDate), end: keyField<Task>('end', isoDate), predecessors: 'after' } as const;
  const columns: readonly ColumnDef<Task>[] = [
    { id: 'name', header: words.name, value: (task) => task.name, width: 160 },
    { id: 'start', header: words.start, type: 'date', value: (task) => task.start, width: 120 },
    { id: 'cost', header: words.cost, type: 'number', value: (task) => task.cost, aggregate: 'sum', width: 120 },
  ];
  const meetings = createStore<Meeting>({ getId: (one) => one.id, records: [{ id: 'kickoff', title: words.meeting, start: '2027-01-13T10:00', end: '2027-01-13T11:00' }] });
  let made = 0;
  return {
    words,
    items: [
      { value: 'open', label: words.open },
      { value: 'done', label: words.done },
    ],
    grid: { source: store, columns, label: words.tasks },
    gantt: {
      store,
      fields,
      calendar,
      columns: columns.slice(0, 1),
      gridWidth: 160,
      label: words.plan,
      editor: taskEditor,
      scheduler: autoSchedule(store, fields, { calendar, project: { start: minuteFromCivil({ year: 2027, month: 1, day: 11 }) } }),
    } as Omit<GanttOptions<Task>, 'barContent' | 'tooltip' | 'layers' | 'onOpen' | 'onMenu'>,
    scheduler: {
      store: meetings,
      fields: { start: keyField<Meeting>('start', isoLocalDateTime), end: keyField<Meeting>('end', isoLocalDateTime) },
      writer: { write: (one: Meeting, { title = one.title }: { readonly title?: string }) => ({ ...one, title }), newId: () => `m${made++}` },
      title: (one: Meeting) => one.title,
      create: () => ({ id: `m${made++}`, title: words.created, start: '', end: '' }),
      label: words.calendar,
      view: 'week' as const,
      date: wallTime(2027, 1, 13),
    },
  };
}

export const korean = side({ survey: '현장 조사', wiring: '전기 공사', name: '작업', start: '시작', cost: '비용', meeting: '착수 회의', tasks: '작업 목록', plan: '공사 일정', calendar: '회의 일정', status: '상태', open: '진행 중', done: '끝남', dialog: '설정', show: '설정 열기', due: '기한', created: '회의' });
export const english = side({ survey: 'Site survey', wiring: 'Electrical work', name: 'Task', start: 'Start', cost: 'Cost', meeting: 'Kickoff', tasks: 'Tasks', plan: 'Plan', calendar: 'Meetings', status: 'Status', open: 'Open', done: 'Done', dialog: 'Settings', show: 'Open settings', due: 'Due', created: 'Meeting' });
export type Side = typeof korean;
