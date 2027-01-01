/**
 * Timeline view demo, vanilla: the Timeline view pages' tasks and options (timeline-view-setup.ts, which lists the query
 * parameters) in the engine. Drag a task onto a band to put it in that period, or a task with no dates from the list at
 * the start side onto a lane to schedule it. `window.remount({ zone })` makes the view again on the same connection.
 */
import { WorkCalendar } from '@flowact/scheduling';
import { createTimelineView, type TimelineViewOptions } from '@flowact/timeline-view';
import type { Period, Task } from './timeline-view-scenario.ts';
import { ALL_DAY, allDayAgain, allowAll, changes, connection, drops, itemContentLog, opens, options, periods, persons, selections, server, store, titleHas, tooltipLog, type TimelineViewDemo } from './timeline-view-setup.ts';

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
let timeline = createTimelineView(root, options);
// Laid out before the mark, so the first render budget covers the boxes the view draws, not only making them.
void root.offsetHeight;
performance.mark('fs:first-render');
const remount = (o: Partial<TimelineViewOptions<Task, unknown, Period>>): void => {
  timeline.destroy();
  timeline = createTimelineView(root, { ...options, ...o });
  Object.assign(window, { timeline });
};
const demo: TimelineViewDemo = {
  show(preset, date) {
    timeline.setPreset(preset);
    // As the wrappers do: a date already shown, here the one the preset change moved to, is not set again.
    if (date !== timeline.getDate()) timeline.setDate(date);
  },
  allDay: (same) => timeline.setCalendars({ calendar: same ? allDayAgain() : ALL_DAY }),
  filter: (text) => timeline.setFilter(titleHas(text)),
  selection: (ids) => timeline.setSelection(ids),
  unmount: () => timeline.destroy(),
};
Object.assign(window, { timeline, store, persons, periods, changes, selections, opens, server, connection, remount, demo, WorkCalendar, tooltipLog, itemContentLog, drops, allowAll });
