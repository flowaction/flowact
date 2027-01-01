/**
 * Leveling that says why an overload stays, with or without the finish date held, and who could take the task over, in
 * order. `?rtl`, `?mode=dark`, and `?lang=ko` work as on the other pages.
 */
import { createStore, type Id } from '@flowact/data';
import { createGantt, DEFAULT_PLAN_MESSAGES, type GanttFields } from '@flowact/gantt';
import { ko } from '@flowact/locales/ko';
import { autoSchedule, explainLevel, minuteFromCivil, suggestAssignees, WorkCalendar, type Assignment, type DayHours, type Minute, type Predecessor } from '@flowact/scheduling';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';

const params = new URLSearchParams(location.search);
if (params.has('rtl')) document.documentElement.dir = 'rtl';
if (params.get('mode') === 'dark') applyPreset(document.documentElement, PRESETS[0]!, { mode: 'dark' });
const lang = params.get('lang') === 'ko' ? ko : undefined;
const messages = lang?.gantt ?? DEFAULT_PLAN_MESSAGES;

interface Task {
  readonly id: string;
  readonly name: string;
  readonly start: Minute;
  readonly end: Minute;
  readonly duration: number;
  readonly actualStart?: Minute;
  readonly skill: string;
  readonly preds?: readonly Predecessor[];
  readonly team: readonly Assignment[];
}
interface Person {
  readonly id: string;
  readonly name: string;
  readonly skills: readonly string[];
}
const office: DayHours = [[480, 720], [780, 1020]];
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []] });
const at = (day: number, hour = 8): Minute => minuteFromCivil({ year: 2026, month: 11, day: 2 + day, hour });
const task = (id: string, name: string, day: number, days: number, who: string, skill: string, more: Partial<Task> = {}): Task => ({ id, name, start: at(day), end: calendar.add(at(day), days * 480), duration: days * 480, team: [{ resource: who }], skill, ...more });
const store = createStore<Task>({
  getId: (r) => r.id,
  records: [
    task('survey', 'Survey the site', 0, 2, 'ann', 'plan', { actualStart: at(0) }),
    task('permit', 'Get the permit', 0, 1, 'ann', 'plan'),
    task('frames', 'Remove the frames', 0, 3, 'bo', 'build'),
    task('paint', 'Paint the walls', 0, 4, 'bo', 'build'),
    task('glass', 'Install the glass', 3, 3, 'bo', 'build', { preds: [{ source: 'frames' }] }),
  ],
});
const people = createStore<Person>({
  getId: (r) => r.id,
  records: [
    { id: 'ann', name: 'Ann', skills: ['plan'] },
    { id: 'bo', name: 'Bo', skills: ['build'] },
    { id: 'cy', name: 'Cy', skills: ['build'] },
    { id: 'di', name: 'Di', skills: ['plan', 'build'] },
  ],
});
store.transact((d) => d.add(task('wire', 'Wire the office', 0, 3, 'cy', 'build')), { origin: 'load' });
const fields: GanttFields<Task> = { start: 'start', end: 'end', duration: 'duration', predecessors: 'preds', name: 'name', assignments: 'team', actualStart: 'actualStart' };
const resources = { records: people, name: (r: Person) => r.name };
const scheduler = autoSchedule(store, fields, { project: { start: at(0) }, calendar, resources, zone: 'UTC' });
const periods = Array.from({ length: 14 }, (_, i) => ({ start: at(i, 0), end: at(i + 1, 0) }));
const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const name = (id: Id): string => store.get(id)!.name;

performance.mark('fs:render-start');
const gantt = createGantt<Task, Person>(el('root'), {
  store,
  fields,
  calendar,
  scheduler,
  resources,
  columns: [{ id: 'name', header: lang?.gantt.taskField ?? 'Task', value: (r) => r.name, width: 180 }],
  gridWidth: matchMedia('(max-width: 600px)').matches ? 140 : 180,
  label: 'Plan',
  today: false,
  zone: 'UTC',
  locale: lang?.locale ?? 'en-US',
  ...(lang && { messages: lang.gantt, gridMessages: lang.grid }),
});

const day = new Intl.DateTimeFormat(lang?.locale ?? 'en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** Who could take `task` over from `from`, each as a button that gives it to them. */
function offer(task: Id | undefined, from?: Id): void {
  const list = task === undefined ? [] : suggestAssignees({ store, fields, scheduler, resources, calendar, zone: 'UTC', task, from: from!, periods, eligible: (p, t) => p.skills.includes(t.skill) });
  el('whose').textContent = task === undefined ? 'Nothing to take over' : `Who could take over: ${name(task)}`;
  el('who').replaceChildren(
    ...list.map(({ resource, end, over, moved }) => {
      const row = document.createElement('li');
      const give = Object.assign(document.createElement('button'), { type: 'button', textContent: `Give to ${people.get(resource)!.name}` });
      give.addEventListener('click', () => {
        store.transact((d) => d.update(task!, (r) => ({ ...r, team: r.team.map((a) => (a.resource === from ? { ...a, resource } : a)) })));
        level();
        el('level').focus();
      });
      row.append(give, ` ends ${day.format((end - 1) * 60_000)}, ${over ? `${over / 60} hours too much` : 'has the time'}${moved.length ? `, moves ${moved.length}` : ''}`);
      return row;
    }),
  );
}
function level(): void {
  const result = scheduler.level({ periods, withinSlack: el<HTMLInputElement>('slack').checked, explain: explainLevel });
  if (!result.ok) return;
  const { overloads = [], reasons = new Map() } = result;
  el('said').textContent = `${result.moved.length} moved, ${overloads.length} ${overloads.length === 1 ? 'day' : 'days'} with too much`;
  el('left').replaceChildren(...[...reasons].map(([id, why]) => Object.assign(document.createElement('li'), { textContent: messages.levelReason(why, name(id)) })));
  // The first one that has not started.
  const over = overloads.flatMap(({ tasks, resource }) => tasks.map((id) => ({ id, resource }))).find(({ id }) => reasons.has(id) && reasons.get(id) !== 'started');
  offer(over?.id, over?.resource);
}
el('level').addEventListener('click', level);
el('undo').addEventListener('click', () => {
  store.undo();
  el('said').textContent = '';
  el('left').replaceChildren();
  offer(undefined);
});
offer(undefined);
performance.mark('fs:first-render');
Object.assign(window, { store, gantt, scheduler });
