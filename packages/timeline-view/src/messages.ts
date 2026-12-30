import type { TimelinePreset } from './range.ts';

/** Replaceable texts: every label and name the timeline view shows. Dates and times come formatted in `locale`, `hourCycle` and `calendarSystem`. */
export interface TimelineViewMessages {
  /** Region name without a `label`. */
  readonly timeline: string;
  /** Header of the lane name column. */
  readonly lane: string;
  /** The lane of records with no lane, or none in the lane list. */
  readonly none: string;
  readonly today: string;
  /** Buttons that move by one range of `preset`. */
  previous(preset: TimelinePreset): string;
  next(preset: TimelinePreset): string;
  /** Name of the button that shows `preset`. */
  preset(preset: TimelinePreset): string;
  /** Name of the group of preset buttons. */
  readonly presets: string;
  /** Name of an item: its title, its dates as the record has them, and its lane. */
  item(title: string, when: string, lane: string): string;
  /** Added to the name of every box and undated entry of a selected record. */
  readonly selected: string;
  /** Description of an item with predecessors in the store: their titles, in the order the record lists them. */
  predecessors(titles: readonly string[]): string;
  /** A record with an empty title. */
  readonly untitled: string;
  /** Name of a "+K" button for `count` items not drawn in `lane` over `when`. */
  more(count: number, lane: string, when: string): string;
  /** Header of the band row of `periods`. */
  readonly periods: string;
  /** Text of a band: its name and its dates as the record has them. */
  period(name: string, when: string): string;
  /** Description of the grid and the undated list: how keys move between items and pick one up. */
  readonly keys: string;
  /** Announced when an item is picked up to move by keys, with the keys; `periods` when Up from the top lane reaches the band row. */
  moving(title: string, periods: boolean): string;
  /** Announced when a keyboard step would take the item out of the shown range of `preset`: the side it stopped at, its title and dates. */
  edge(side: 'start' | 'end', preset: TimelinePreset, title: string, when: string): string;
  /** Announced when Shift with Left or Right leaves the end as it is: the item has no end to move, or is one step long. */
  endUnchanged(title: string, when: string): string;
  /** Announced when Alt with Left or Right leaves the start as it is: the item has no end to keep, or is one step long. */
  startUnchanged(title: string, when: string): string;
  /** Name of the list of records with no dates, which a drop on a lane schedules. */
  readonly undated: string;
  /** Announced when a keyboard move ends without a write. */
  readonly moveCancelled: string;
  /** Announced when a dropped item moved: its title, its new dates as the record has them, and the lane or period it went to. */
  moved(title: string, when: string, to: string): string;
  /**
   * Announced when an item dropped on lane or period `to` was not moved: the lane field or the membership field refused,
   * or the item is in two or more periods.
   */
  notMoved(title: string, to: string): string;
  /** Read when a move or resize of a record `readOnly` locks is refused. */
  readOnly(title: string): string;
  /** Read when a drop or a keyboard step lands where `canDrop` refuses it. Nothing is written. */
  cannotDrop(title: string): string;
  /** The editor's button that empties the item's dates and lane, which moves it to the list of records with no dates. */
  readonly unschedule: string;
  /** Announced when an item dropped on that list lost its dates and its lane. */
  unscheduled(title: string): string;
  /** Announced when a time field kept its value instead of emptying, so the item stays where it is. Nothing is written. */
  cannotClear(title: string): string;
  /** Announced when the store refused the write of an item dropped on lane or period `to`, as an auto scheduler hook can. */
  refused(title: string, to: string): string;
  /**
   * Announced when a time field refused a dropped item's new time (`AmbiguousTimeError` of `@flowact/time`): it occurs
   * twice in `zone`, and the field's wall clock with no offset names the first.
   */
  ambiguousTime(zone: string): string;
  /**
   * Announced under `TimelineLoad.refuseOverlap` when an item dropped on lane `to` was not moved: its new times would book
   * resource lane `lane` past its capacity over `when`.
   */
  overlap(title: string, lane: string, when: string): string;
  /** Name of a Workload mode load cell: the lane, the cell start, its booked and available work minutes, and whether it is over-allocated. */
  load(lane: string, when: string, load: number, available: number, over: boolean): string;
  /** Name of a Workload mode cell under `TimelineLoad.sum`: the lane, the cell start, and the sum of its records formatted in `locale`. */
  sum(lane: string, when: string, sum: string): string;
  /** Announced after a drop that changed how many load cells of the shown range of `lane` are over-allocated, with the new `count`. */
  overCount(lane: string, count: number): string;
  /** Added to the name of a Workload mode item whose assignment to the lane works over `when`, not over the item's dates. */
  assigned(when: string): string;
  /** Heading of the editor dialog of one item. */
  editItem(title: string): string;
  /** Name of the editor's date inputs, for an item whose record holds dates alone. */
  readonly dateField: string;
  /** Name of the editor's date and time inputs. */
  readonly timeField: string;
  /** The editor's buttons. */
  readonly save: string;
  readonly cancel: string;
  /** Header text while the shown range loads in period mode. */
  readonly loading: string;
  /** Header text and announcement when the shown range did not load, with the provider's error message. */
  loadError(message: string): string;
  /** The button that asks for the shown range again. */
  readonly retry: string;
}

const hours = (minutes: number): string => `${Math.round((minutes / 60) * 10) / 10}h`;

export const DEFAULT_MESSAGES: Required<TimelineViewMessages> = {
  timeline: 'Timeline',
  lane: 'Lane',
  none: 'None',
  today: 'Today',
  previous: (preset) => `Previous ${preset}`,
  next: (preset) => `Next ${preset}`,
  preset: (preset) => ({ day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter' })[preset],
  presets: 'Time unit',
  item: (title, when, lane) => `${title}, ${when}, ${lane}`,
  selected: 'selected',
  predecessors: (titles) => `After ${titles.join(', ')}`,
  untitled: 'Untitled',
  more: (count, lane, when) => `${count} more ${count === 1 ? 'item' : 'items'}, ${lane}, ${when}`,
  periods: 'Periods',
  period: (name, when) => `${name}, ${when}`,
  keys: 'Arrow keys move between items, Home and End to the first and last in a lane or list, Page Up and Page Down a page away. Space selects an item, Enter picks it up to move it, F2 edits its dates and lane.',
  moving: (title, periods) =>
    `Moving ${title}. Left and Right move it, with Shift its end, with Alt its start. Up and Down change the lane${periods ? ', and Up from the top lane goes to the periods' : ''}. Enter drops, Escape cancels.`,
  edge: (side, preset, title, when) => `${side === 'start' ? 'Start' : 'End'} of the ${preset}. ${title}, ${when}`,
  endUnchanged: (title, when) => `End not changed: ${title}, ${when}`,
  startUnchanged: (title, when) => `Start not changed: ${title}, ${when}`,
  undated: 'No dates',
  moveCancelled: 'Move cancelled',
  moved: (title, when, to) => `Moved: ${title}, ${when}, ${to}`,
  notMoved: (title, to) => `Not moved: ${title} can't go to ${to}`,
  readOnly: (title) => `${title} is read only`,
  cannotDrop: (title) => `${title} cannot go here`,
  unschedule: 'Remove dates',
  unscheduled: (title) => `Moved: ${title} has no dates`,
  cannotClear: (title) => `Not moved: ${title} keeps its dates`,
  refused: (title, to) => `Not moved: ${title} was refused for ${to}`,
  ambiguousTime: (zone) => `This time occurs twice in ${zone} and this field can save only the earlier one`,
  overlap: (title, lane, when) => `Not moved: ${title} would overlap on ${lane}, ${when}`,
  load: (lane, when, load, available, over) => `${lane}, ${when}, ${hours(load)} of ${hours(available)}${over ? ', over-allocated' : ''}`,
  sum: (lane, when, sum) => `${lane}, ${when}, total ${sum}`,
  overCount: (lane, count) => `${lane} has ${count} over-allocated ${count === 1 ? 'cell' : 'cells'}`,
  assigned: (when) => `assigned ${when}`,
  editItem: (title) => `Edit ${title}`,
  dateField: 'Dates',
  timeField: 'Times',
  save: 'Save',
  cancel: 'Cancel',
  loading: 'Loading items…',
  loadError: (message) => `Items did not load: ${message}`,
  retry: 'Retry',
};
