/**
 * The Gantt page's scenario (gantt-setup.ts) with the work calendar editor beside it, wired as an app wires them:
 * the editor writes to the schedule (`AutoScheduler.setCalendars`), and what the schedule puts in force comes back
 * through `onCalendarsChange` to the Gantt (`setCalendars`) and, on an undo or a redo, to the editor. The page takes
 * the Gantt page's query; `?tasks=` is the one worth lowering here. `?scheduler=0` leaves the store without a
 * schedule, so the editor reaches the Gantt alone and no date moves.
 */
import { readFont } from '@flowact/export';
import { createGantt, DEFAULT_MESSAGES, ganttScene } from '@flowact/gantt';
import { WorkCalendar, type CalendarSpec, type ScheduleCalendars } from '@flowact/scheduling';
import { changedCalendar, createWorkCalendarEditor, type WorkCalendarEditor } from '@flowact/time-editor';
import { onCalendars, options, scheduler, store } from './gantt-setup.ts';

const panel = document.getElementById('panel') as HTMLElement;
const status = document.getElementById('calendar-status') as HTMLElement;

performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root') as HTMLElement, options);

/** The spec the editor shows. Comparing by contents, not by object, keeps the editor and the focus through a Set. */
let shown: CalendarSpec = options.calendar.spec;
let editor: WorkCalendarEditor | undefined;
/** How often the schedule announced the calendars in force, so a test sees one call per change and no loop. */
export const announced = { calls: 0 };
/** Shows `spec` in a new editor, which is how any editor takes a value from outside (undo and redo). */
const show = (spec: CalendarSpec): void => {
  editor?.destroy();
  shown = spec;
  editor = createWorkCalendarEditor(panel, { label: 'Working time', locale: 'en-US', value: spec, onChange: apply });
  Object.assign(window, { editor });
};
/** Puts the entered calendar in force. The schedule owns the dates, so it writes them and this page draws them. */
function apply(spec: CalendarSpec): void {
  shown = spec;
  const next: ScheduleCalendars = { calendar: new WorkCalendar(spec), ...(options.calendars && { calendars: options.calendars }) };
  if (!scheduler) {
    gantt.setCalendars(next);
    status.textContent = 'Calendar changed';
    return;
  }
  const result = scheduler.setCalendars(next);
  status.textContent = result.ok
    ? `Calendar changed, ${result.moved.length} ${result.moved.length === 1 ? 'task' : 'tasks'} moved${result.conflicts.length ? `, ${result.conflicts.length} over a bound` : ''}`
    : DEFAULT_MESSAGES.refused(result.refusal, (id) => store.get(id)?.name ?? String(id));
}
onCalendars.changed = (now) => {
  announced.calls++;
  gantt.setCalendars(now);
  // Only an undo or a redo brings a spec the editor is not showing; a Set of its own leaves it alone, focus and all.
  if (changedCalendar(now.calendar.spec, shown)) show(now.calendar.spec);
};
show(shown);
performance.mark('fs:first-render');

/** What a test drives in place of the editor's own controls; `set` is the path `onChange` takes. */
const demo = { set: apply, spec: (): CalendarSpec => shown, status: (): string => status.textContent ?? '' };
Object.assign(window, { gantt, store, scheduler, demo, announced, ganttOptions: options, ganttScene, readFont, WorkCalendar });
