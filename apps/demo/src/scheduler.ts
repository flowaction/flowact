import { createScheduler } from '@flowact/scheduler';
import { WorkCalendar } from '@flowact/scheduling';
import { CALENDARS, LUNCH } from './scheduler-scenario.ts';
import { allowAll, appContent, contentLog, drops, editorLog, lunchAgain, navLog, opens, options, otherOptions, resources, richHeader, selections, store, titleHas, tooltipLog, txLog, vanillaContent, vanillaResource, type SchedulerDemo } from './scheduler-setup.ts';

performance.mark('fs:render-start');
const root = document.getElementById('root') as HTMLElement;
const host = (): HTMLElement => root.appendChild(document.createElement('div'));
const scheduler = createScheduler(otherOptions ? host() : root, { ...options, ...(appContent && { eventContent: vanillaContent }), ...(richHeader && { resourceContent: vanillaResource }) });
const other = otherOptions && createScheduler(host(), otherOptions);
performance.mark('fs:first-render');

const demo: SchedulerDemo = {
  show(view, date) {
    scheduler.setView(view);
    scheduler.setDate(date);
  },
  calendar: (same) => scheduler.setCalendars({ calendar: same ? lunchAgain() : LUNCH, ...(options.resources?.calendars && { calendars: options.resources.calendars }) }),
  filter: (text) => scheduler.setFilter(titleHas(text)),
  selection: (ids) => scheduler.setSelection(ids),
  collapsed: (rows) => scheduler.setCollapsed(rows),
  unmount: () => {
    scheduler.destroy();
    other?.destroy();
  },
};
Object.assign(window, { createScheduler, options, scheduler, store, resources, txLog, editorLog, navLog, contentLog, selections, opens, tooltipLog, demo, WorkCalendar, CALENDARS, drops, allowAll });
