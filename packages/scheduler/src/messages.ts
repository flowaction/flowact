import type { Rule } from '@flowact/recurrence';
import type { EditScope } from './edit.ts';
import type { SchedulerView } from './nav.ts';

/** A repeat rule's parts, names and dates already in the scheduler's `locale`. */
export interface RepeatInfo {
  readonly freq: Rule['freq'];
  readonly interval: number;
  /** Weekdays; `nth` counts in the month or year, negative from its end. */
  readonly days: readonly { readonly name: string; readonly nth?: number }[];
  readonly monthDays: readonly number[];
  readonly count?: number;
  readonly until?: string;
}

/** What a keyboard move or create does with each key. */
export interface MoveKeys {
  /** `time`: up and down by `snap` minutes, left and right by a day. `month`: arrows by a day or a week. `days`: left and right by a day. */
  readonly layout: 'time' | 'month' | 'days';
  /** Resource timeline: left and right step in time, by `snap` minutes on the `time` layout. */
  readonly lane: boolean;
  readonly snap: number;
  /** Shift with an arrow changes the end. */
  readonly resize: boolean;
  /** Resource timeline: up and down change the resource. Units view: left and right change it. */
  readonly rows: boolean;
  /** Units view: up and down by `snap` minutes on the `time` layout, left and right to another resource. */
  readonly units: boolean;
  /** `units-period` view, with `units`: left and right go to the next column, with Ctrl or Cmd to the same column of the next group. */
  readonly columns?: boolean;
  /** Day timeline: left and right by `snap` minutes on the `time` layout, up and down by a day. */
  readonly days: boolean;
}

/**
 * Replaceable texts: every label, name, and announcement the scheduler shows. The defaults are English; a translation is
 * a table passed as `messages`, with the plural rules of its language in the functions that take a count. Dates and
 * times come formatted as the `locale`, `hourCycle` and `calendarSystem` options write them.
 */
export interface SchedulerMessages {
  /** Region name without a `label`. */
  readonly scheduler: string;
  readonly viewGroup: string;
  /** Name of the record group checkbox list. */
  readonly groups: string;
  /** Read after a record group's name in its checkbox name. */
  readonly readOnlyGroup: string;
  /** Announced when a move, resize, edit, or delete of a read-only event is refused, by its group or by `readOnly`. */
  readOnly(title: string): string;
  /** Also the preview's text: a drop or keyboard step `canDrop` refused. Nothing is written. */
  cannotDrop(title: string): string;
  /** Announced when the grid view refuses a time edit of a recurring series, which moves in the other views. */
  repeating(title: string): string;
  readonly today: string;
  view(view: SchedulerView): string;
  previous(view: SchedulerView, agendaDays: number): string;
  next(view: SchedulerView, agendaDays: number): string;
  /**
   * With `SchedulerOptions.monthWeeks`, in place of `view`, `previous` and `next` for the month view: the name of the
   * view, its button's, or the name of the button that goes `count` weeks back or on.
   */
  weeks?(count: number, part: 'view' | 'previous' | 'next'): string;
  /** With `monthWeeks`, in place of `edge` for the month view. */
  weeksEdge?(side: 'start' | 'end', count: number, title: string, when: string): string;
  /** Announced after navigation; `title` is the shown range. */
  viewShown(view: SchedulerView, title: string): string;
  /** Keyboard help of the grid or the agenda list, by layout; `create` when Enter on a slot starts a new event. */
  help(layout: 'time' | 'month' | 'year' | 'timeline' | 'units' | 'units-period' | 'day-timeline' | 'agenda', snap: number, create: boolean): string;
  readonly time: string;
  readonly times: string;
  readonly allDay: string;
  period(from: string, to: string): string;
  allDayPeriod(days: string): string;
  /** Added to the name of every box and agenda row of a selected record. */
  readonly selected: string;
  slot(when: string, resource?: string): string;
  /** A total in the row of a resource with others under it: the hour or day, and what `SchedulerResources.total` says of it. */
  total(when: string, total: string): string;
  /** Announced when the group of a resource is folded or opened; `count` is the resources right under it. */
  folded(resource: string, collapsed: boolean, count: number): string;
  /** Added to `help` in a resource timeline whose resources have groups. */
  readonly foldKeys: string;
  /** Month cell overflow button. */
  more(count: number): string;
  moreEvents(count: number, when: string): string;
  moreOnDay(count: number, day: string): string;
  /** A year view day: its date and how many events overlap it. */
  yearDay(day: string, count: number): string;
  /** With `SchedulerOptions.monthList`: the keys of the days of its month, and the text under a day without events. */
  monthListKeys?: string;
  /** With `SchedulerOptions.monthScroll`: added to `help` of the month view. */
  monthScrollKeys?: string;
  noEvents?: string;
  until(time: string): string;
  /** A day timeline row's part of an event that starts before the row's `day` or ends after it. */
  continues(day: string, before: boolean, after: boolean): string;
  ends(day: string): string;
  readonly unassigned: string;
  readonly resource: string;
  /** null when the rule does not parse. */
  repeats(rule: RepeatInfo | null): string;
  readonly newEvent: string;
  keys(keys: MoveKeys): string;
  moving(title: string, keys: string): string;
  creating(when: string, keys: string, resource?: string): string;
  /** A keyboard step stopped at the edge of the shown range. */
  edge(side: 'start' | 'end', view: SchedulerView, title: string, when: string): string;
  readonly createCancelled: string;
  readonly moveCancelled: string;
  /** No longer said: an occurrence of a recurring event moves to another resource. Kept so that a translation with it still fits. */
  keepsResources(title: string): string;
  /** `refused` names the resource the event could not be assigned to. */
  created(when: string, resource?: string, refused?: string): string;
  moved(title: string, when: string, resource?: string): string;
  /** How many events a copy took, said after Ctrl/Cmd+C and after a cut. */
  copied(count: number): string;
  /** How many events a paste added. */
  pasted(count: number): string;
  /** A paste the clipboard held no event for. */
  readonly pasteNothing: string;
  /**
   * Names a group edit where one event's title would go: the event the gesture holds and how many selected ones
   * went with it. Read by every announcement of a move, a delete and their refusals, and by the scope prompt.
   */
  group(title: string, others: number): string;
  notMoved(title: string, resource: string): string;
  /** Announced under `SchedulerResources.refuseOverlap` when a move or resize would book `resource` past its capacity at once over `when`. */
  overlap(title: string, resource: string, when: string): string;
  /** Announced when a create, move, resize, or keyboard step would overlap the blocked span `when` (`SchedulerOptions.blocked`). */
  blocked(when: string): string;
  /** Announced when the store refused the write of a move, resize, create, save, or delete of `title`: a `beforeCommit` hook threw. */
  refused(title: string): string;
  recurring(action: 'edit' | 'delete'): string;
  scopePrompt(action: 'edit' | 'delete', title: string): string;
  scope(scope: EditScope): string;
  scopeRefused(label: string): string;
  /** A "This and following events" or "All events" choice refused on a series with added dates (RDATE). */
  rdateRefused(label: string): string;
  /** Shown in the scope dialog when the choice `label` would remove `count` occurrences edited on their own, as a new repeat rule leaves them out. The same choice again goes on. */
  exceptionsLost(label: string, count: number): string;
  editEvent(title: string): string;
  saved(title: string): string;
  deleted(title: string): string;
  readonly delete: string;
  readonly cancel: string;
  readonly save: string;
  readonly loading: string;
  loadError(message: string): string;
  readonly retry: string;
  /** Default editor fields. A single-time event has one `date` or `time` field in place of `start` and `end`. */
  readonly titleField: string;
  readonly startField: string;
  readonly endField: string;
  readonly dateField: string;
  readonly timeField: string;
  readonly allDayField: string;
  /** The default editor's place fields, shown only when the scheduler has resources, or another member on its store. */
  readonly resourceField: string;
  readonly memberField: string;
  /** Legend of the default editor's repeat rule group. */
  readonly recurrenceField: string;
  /**
   * Read after an event's accessible name when it holds travel or setup time around itself
   * (`EventFields.bufferBefore`), in minutes; a side without a buffer comes as 0.
   */
  buffers(before: number, after: number): string;
  /** The default editor's buffer fields, shown only when `EventFields.bufferBefore` and `bufferAfter` are read. */
  readonly bufferBeforeField: string;
  readonly bufferAfterField: string;
  /** Header of the zone column of `schedulerSheet`. */
  readonly zoneField: string;
}

const VIEWS: Record<SchedulerView, string> = { day: 'Day', week: 'Week', 'week-agenda': 'Week agenda', 'day-timeline': 'Day timeline', month: 'Month', 'month-list': 'Month list', year: 'Year', agenda: 'Agenda', grid: 'Grid', 'resource-day': 'Resource day', 'resource-week': 'Resource week', 'resource-two-weeks': 'Resource 2 weeks', 'resource-month': 'Resource month', 'resource-period': 'Resource period', units: 'Units', 'units-period': 'Resource columns', period: 'Period' };
const unit = (view: SchedulerView, agendaDays: number): string => (view === 'agenda' ? `${agendaDays} days` : view === 'units' ? 'day' : view === 'grid' ? 'month' : view === 'day-timeline' ? 'week' : view === 'resource-two-weeks' ? '2 weeks' : view.replace(/resource-|units-|-agenda|-list/, ''));
const FREQ: Record<Rule['freq'], readonly [string, string]> = {
  YEARLY: ['yearly', 'years'],
  MONTHLY: ['monthly', 'months'],
  WEEKLY: ['weekly', 'weeks'],
  DAILY: ['daily', 'days'],
  HOURLY: ['hourly', 'hours'],
  MINUTELY: ['every minute', 'minutes'],
};
const ordinal = (n: number): string => (n === -1 ? 'last' : n < 0 ? `${-n}th last` : `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`);
const SCOPES: Record<EditScope, string> = { this: 'Only this event', following: 'This and following events', all: 'All events' };
const SHIFT = ', with Shift they change the end';
const weeks = (count: number): string => (count === 1 ? 'week' : `${count} weeks`);
const events = (count: number): string => (count === 1 ? 'event' : 'events');
const minutes = (count: number): string => (count === 1 ? 'minute' : 'minutes');

export const DEFAULT_MESSAGES: Required<SchedulerMessages> = {
  scheduler: 'Scheduler',
  viewGroup: 'View',
  groups: 'Groups',
  readOnlyGroup: 'read only',
  readOnly: (title) => `${title} is read only`,
  cannotDrop: (title) => `${title} cannot go here`,
  repeating: (title) => `${title} repeats; change its times in a calendar view`,
  today: 'Today',
  view: (view) => VIEWS[view],
  previous: (view, agendaDays) => `Previous ${unit(view, agendaDays)}`,
  next: (view, agendaDays) => `Next ${unit(view, agendaDays)}`,
  weeks: (count, part) => (part === 'previous' ? `Previous ${weeks(count)}` : part === 'next' ? `Next ${weeks(count)}` : count === 1 ? '1 week' : weeks(count)),
  weeksEdge: (side, count, title, when) => `${side === 'start' ? 'Start' : 'End'} of the ${weeks(count)}. ${title}, ${when}`,
  viewShown: (view, title) => `${VIEWS[view]} view, ${title}`,
  help(layout, snap, create) {
    switch (layout) {
      case 'time':
        return `Arrow keys move between events, across days and into the all-day row. Space on an event selects it, Enter picks it up to move, F2 edits it, Delete deletes it. Escape on an event goes to its time slot, where arrows move by ${snap} minutes or a day${create ? ', Enter starts a new event' : ''}, and E or Shift+E goes to the next or previous event.`;
      case 'month':
        return `Arrow keys move between days, or between the events of a day and across days; Home and End go to the first and last event of the day. Space on an event selects it, Enter picks it up to move, F2 edits it, Delete deletes it; while moving, Shift with an arrow changes its end. Escape on an event goes to its day, where E or Shift+E goes to the next or previous event${create ? ' and Enter starts a new event' : ''}.`;
      case 'year':
        return 'Arrow keys move between days, Page Up and Page Down between months. Enter or Space on a day lists its events.';
      case 'timeline':
        return `Left and right arrows move between the events of a resource, up and down arrows to the nearest event of another resource. Space on an event selects it, Enter picks it up to move: left and right arrows move it in time, with Shift they change its end, up and down arrows move it to another resource. F2 edits it, Delete deletes it. Escape on an event goes to its time slot, where arrows move by a step or a resource${create ? ', Enter starts a new event' : ''}, and E or Shift+E goes to the next or previous event.`;
      case 'units':
        return `Up and down arrows move between the events of a resource and into the all-day row, left and right arrows to the nearest event of another resource. Space on an event selects it, Enter picks it up to move: up and down arrows move it by ${snap} minutes, with Shift they change its end, left and right arrows move it to another resource. F2 edits it, Delete deletes it. Escape on an event goes to its time slot, where up and down arrows move by ${snap} minutes and left and right arrows to another resource${create ? ', Enter starts a new event' : ''}, and E or Shift+E goes to the next or previous event.`;
      case 'units-period':
        return `Each column is one resource on one day. Up and down arrows move between the events of a column and into the all-day row, left and right arrows to the nearest event of another column, with Control or Command to the same column of the next day or resource. Space on an event selects it, Enter picks it up to move: up and down arrows move it by ${snap} minutes, with Shift they change its end, left and right arrows move it to another column. F2 edits it, Delete deletes it. Escape on an event goes to its time slot, where the arrows move the same way${create ? ', Enter starts a new event' : ''}, and E or Shift+E goes to the next or previous event.`;
      case 'day-timeline':
        return `Left and right arrows move between the events of a day, up and down arrows to the nearest event of another day. Space on an event selects it, Enter picks it up to move: left and right arrows move it by ${snap} minutes, with Shift they change its end, up and down arrows move it by a day. F2 edits it, Delete deletes it. Escape on an event goes to its time slot, where left and right arrows move by ${snap} minutes and up and down arrows by a day${create ? ', Enter opens the editor on a new event' : ''}, and E or Shift+E goes to the next or previous event.`;
      case 'agenda':
        return 'Up and down arrows move between events. Space selects an event, Enter or F2 edits it, Delete deletes it.';
    }
  },
  time: 'Time',
  times: 'Times',
  allDay: 'All day',
  period: (from, to) => `${from} to ${to}`,
  allDayPeriod: (days) => `${days}, all day`,
  selected: 'selected',
  total: (when, total) => `${when}, total ${total}`,
  folded: (resource, collapsed, count) => `${resource} ${collapsed ? 'collapsed' : 'expanded'}, ${count} ${count === 1 ? 'resource' : 'resources'}`,
  foldKeys: 'Minus collapses the group of the row, Plus expands it.',
  slot: (when, resource) => `Time slot, ${resource === undefined ? '' : `${resource}, `}${when}`,
  more: (count) => `+${count} more`,
  moreEvents: (count, when) => `+${count} more ${events(count)}, ${when}`,
  moreOnDay: (count, day) => `${count} more ${events(count)} on ${day}`,
  yearDay: (day, count) => `${day}, ${count} ${events(count)}`,
  monthListKeys: 'Arrow keys choose a day, Home and End the first and last day of its week, Page Up and Page Down the same day of another month. Enter goes to the events of the day, and Escape goes back.',
  monthScrollKeys: 'Page Up and Page Down go to the same day of another month. The weeks go on without an end.',
  noEvents: 'No events',
  until: (time) => `Until ${time}`,
  continues: (day, before, after) => `${day} part, continues ${before && after ? 'from the previous day and to the next day' : before ? 'from the previous day' : 'to the next day'}`,
  ends: (day) => `Ends ${day}`,
  unassigned: 'Unassigned',
  resource: 'Resource',
  repeats(r) {
    if (!r) return 'repeats';
    const [one, many] = FREQ[r.freq];
    let out = r.interval === 1 ? `repeats ${one}` : `repeats every ${r.interval} ${many}`;
    if (r.days.length) out += ` on ${r.days.map((d) => (d.nth === undefined ? d.name : `the ${ordinal(d.nth)} ${d.name}`)).join(', ')}`;
    if (r.monthDays.length) out += ` on day ${r.monthDays.join(', ')}`;
    if (r.count !== undefined) out += r.count === 1 ? ', once' : `, ${r.count} times`;
    else if (r.until !== undefined) out += `, until ${r.until}`;
    return out;
  },
  newEvent: 'New event',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    if (k.units) {
      const across = k.rows ? (k.columns ? 'left and right arrows move to the next column, with Control or Command to the same column of the next day or resource' : 'left and right arrows move to another resource') : '';
      if (k.layout !== 'time') return across ? `L${across.slice(1)}` : 'Arrow keys do not move it';
      return `Up and down arrows move by ${k.snap} minutes${shift}${across ? `, ${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `Left and right arrows move by ${k.snap} minutes${shift}, up and down arrows move by a day` : `Arrow keys move by a day${shift}`;
    if (k.lane) return `Left and right arrows move by ${k.layout === 'time' ? `${k.snap} minutes` : 'a day'}${shift}${k.rows ? ', up and down arrows move to another resource' : ''}`;
    if (k.layout === 'time') return `Up and down arrows move by ${k.snap} minutes${shift}, left and right arrows move by a day`;
    if (k.layout === 'month') return `Arrow keys move by a day or a week${shift}`;
    return `Left and right arrows move by a day${shift}`;
  },
  moving: (title, keys) => `Moving ${title}. ${keys}. Enter to drop, Escape to cancel.`,
  creating: (when, keys, resource) => `New event, ${resource === undefined ? '' : `${resource}, `}${when}. ${keys}. Enter to create, Escape to cancel.`,
  edge: (side, view, title, when) => `${side === 'start' ? 'Start' : 'End'} of the ${view} view. ${title}, ${when}`,
  createCancelled: 'Create cancelled',
  moveCancelled: 'Move cancelled',
  keepsResources: (title) => `${title} repeats, so it keeps its resources`,
  created: (when, resource, refused) => `Created event, ${resource === undefined ? '' : `${resource}, `}${when}${refused === undefined ? '' : `, not assigned to ${refused}`}`,
  moved: (title, when, resource) => `Moved ${title} to ${resource === undefined ? '' : `${resource}, `}${when}`,
  copied: (count) => `Copied ${count} ${count === 1 ? 'event' : 'events'}`,
  pasted: (count) => `Pasted ${count} ${count === 1 ? 'event' : 'events'}`,
  pasteNothing: 'Nothing to paste',
  group: (title, others) => `${title} and ${others} more`,
  notMoved: (title, resource) => `Not moved: ${title} can't go to ${resource}`,
  overlap: (title, resource, when) => `Not moved: ${title} would overlap on ${resource}, ${when}`,
  blocked: (when) => `Not available: ${when} is blocked`,
  refused: (title) => `Not saved: the change to ${title} was refused`,
  recurring: (action) => (action === 'edit' ? 'Edit recurring event' : 'Delete recurring event'),
  scopePrompt: (action, title) => (action === 'edit' ? `Apply the change to ${title}:` : `Delete ${title}:`),
  scope: (scope) => SCOPES[scope],
  scopeRefused: (label) => `"${label}" can't be applied: the repeat rule can't express this move, for example the second Tuesday moved by one day. Choose another option or cancel.`,
  rdateRefused: (label) => `"${label}" can't be applied: the series also repeats on added dates, which this option can't change. Choose another option or cancel.`,
  exceptionsLost: (label, n) => `"${label}" removes ${n === 1 ? '1 event you changed on its own, which' : `${n} events you changed on their own, which`} the new rule leaves out. Choose it again to go on.`,
  editEvent: (title) => `Edit ${title}`,
  saved: (title) => `Saved ${title}`,
  deleted: (title) => `Deleted ${title}`,
  delete: 'Delete',
  cancel: 'Cancel',
  save: 'Save',
  loading: 'Loading events…',
  loadError: (message) => `Events did not load: ${message}`,
  retry: 'Retry',
  titleField: 'Title',
  startField: 'Start',
  endField: 'End',
  dateField: 'Date',
  timeField: 'Time',
  allDayField: 'All day',
  resourceField: 'Resource',
  memberField: 'Calendar',
  recurrenceField: 'Repeat rule',
  buffers: (before, after) => [before && `${before} ${minutes(before)} before`, after && `${after} ${minutes(after)} after`].filter(Boolean).join(', '),
  bufferBeforeField: 'Minutes before',
  bufferAfterField: 'Minutes after',
  zoneField: 'Time zone',
};
