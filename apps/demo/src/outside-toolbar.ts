/**
 * Outside toolbar demo, vanilla: the Scheduler and the Timeline view made with `toolbar: false`, driven by the
 * controls at the head of each section. The page draws them with its own classes (`demo-btn`, `demo-select`), as a
 * consumer draws them with its UI kit: the range title comes from `getRangeTitle()` after every call, Previous, Today,
 * Next, the view or preset select and New event call the methods, and `onViewChange`, `onDateChange` and
 * `onPresetChange` bring the controls back in step when the user navigates inside the component. The scheduler shows
 * the scheduler page's events (scheduler-setup.ts) and the view the Timeline view page's tasks
 * (timeline-view-setup.ts).
 */
import { createScheduler, type SchedulerView } from '@flowact/scheduler';
import { createTimelineView, type TimelinePreset } from '@flowact/timeline-view';
import { options as schedulerOptions, store as events } from './scheduler-setup.ts';
import { options as timelineOptions, store as tasks } from './timeline-view-setup.ts';

const pick = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E;
const fill = (select: HTMLSelectElement, values: readonly string[], shown: string): void => {
  select.replaceChildren(...values.map((v) => new Option(v, v, false, v === shown)));
};
/** Runs each id's control and then reads the component back, as a consumer's handler does. */
const wire = (buttons: readonly (readonly [string, () => void])[], read: () => void): void => {
  for (const [id, run] of buttons)
    pick(id).addEventListener('click', () => {
      run();
      read();
    });
};

const SCHEDULER_VIEWS: readonly SchedulerView[] = ['day', 'week', 'month', 'year', 'agenda'];
const TIMELINE_PRESETS: readonly TimelinePreset[] = ['day', 'week', 'month', 'quarter'];

performance.mark('fs:render-start');
const scheduler = createScheduler(pick('scheduler'), {
  ...schedulerOptions,
  views: SCHEDULER_VIEWS,
  toolbar: false,
  onViewChange: (v) => {
    schedulerOptions.onViewChange?.(v);
    showScheduler();
  },
  onDateChange: (d) => {
    schedulerOptions.onDateChange?.(d);
    showScheduler();
  },
});
const timeline = createTimelineView(pick('timeline'), {
  ...timelineOptions,
  toolbar: false,
  onPresetChange: (p) => {
    timelineOptions.onPresetChange?.(p);
    showTimeline();
  },
  onDateChange: (d) => {
    timelineOptions.onDateChange?.(d);
    showTimeline();
  },
});
performance.mark('fs:first-render');

const schedulerTitle = pick('sched-title');
const schedulerView = pick<HTMLSelectElement>('sched-view');
/** What the scheduler shows now: the title after every call, and the select after the user navigated inside. */
function showScheduler(): void {
  schedulerTitle.textContent = scheduler.getRangeTitle();
  schedulerView.value = scheduler.getView();
}
fill(schedulerView, SCHEDULER_VIEWS, scheduler.getView());
schedulerView.addEventListener('change', () => {
  scheduler.setView(schedulerView.value as SchedulerView);
  showScheduler();
});
wire(
  [
    ['sched-previous', () => scheduler.previous()],
    ['sched-today', () => scheduler.today()],
    ['sched-next', () => scheduler.next()],
    ['sched-new', () => void scheduler.createEvent()],
  ],
  showScheduler,
);
showScheduler();

const timelineTitle = pick('tl-title');
const timelinePreset = pick<HTMLSelectElement>('tl-preset');
function showTimeline(): void {
  timelineTitle.textContent = timeline.getRangeTitle();
  timelinePreset.value = timeline.getPreset();
}
fill(timelinePreset, TIMELINE_PRESETS, timeline.getPreset());
timelinePreset.addEventListener('change', () => {
  timeline.setPreset(timelinePreset.value as TimelinePreset);
  showTimeline();
});
wire(
  [
    ['tl-previous', () => timeline.previous()],
    ['tl-today', () => timeline.today()],
    ['tl-next', () => timeline.next()],
  ],
  showTimeline,
);
showTimeline();

Object.assign(window, { scheduler, timeline, events, tasks });
