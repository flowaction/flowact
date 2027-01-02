import type { Id } from '@flowact/data';
import type { Constraint, DatedConstraintType, Minute } from '@flowact/scheduling';
import type { ItemDragMode } from '@flowact/timeline';
import type { BaselineSide } from './baseline.ts';
import type { GanttRefusal, RowPlace } from './edit.ts';
import type { BarInfo, LinkInfo, LoadInfo, SegmentInfo } from './gantt.ts';
import type { PredecessorProblem } from './predecessors.ts';
import { DEFAULT_MESSAGES as TIME_MESSAGES, type DurationUnits } from '@flowact/time-editor';
import { formatWorkDuration, formatMinute, type GanttLink } from './tasks.ts';

/** Replaceable texts. Dates in them are `formatMinute` text; the scale and the grid's date cells follow `GanttOptions.locale`. */
/** The marks an output explains in its legend. */
export type LegendPart = 'task' | 'critical' | 'summary' | 'milestone' | 'progress' | 'actual' | 'baseline' | 'alternative' | 'slack' | 'deadline' | 'link' | 'today' | 'statusDate' | 'progressLine';

const LEGEND: Record<LegendPart, string> = {
  task: 'Task',
  critical: 'Critical task',
  summary: 'Summary',
  milestone: 'Milestone',
  progress: 'Progress',
  actual: 'Work done',
  baseline: 'Baseline',
  alternative: 'Alternative schedule',
  slack: 'Slack',
  deadline: 'Deadline',
  link: 'Dependency',
  today: 'Today',
  statusDate: 'Status date',
  progressLine: 'Progress line',
};

/** How the Gantt writes lengths, for the messages that hold one: after `workDay`, `decimalDuration` and `units`. */
export interface LengthText {
  /** Work minutes, in days of `workDay`. */
  work(minutes: number): string;
  /** Clock minutes of elapsed time, in days of 24 hours. */
  clock(minutes: number): string;
}

export interface GanttMessages {
  readonly timeline: string;
  readonly splitter: string;
  bar(info: BarInfo, lengths?: LengthText): string;
  /** Accessible name of one segment of a split task, inside the group named after the task. Optional like `moved`. */
  segment?(info: SegmentInfo, lengths?: LengthText): string;
  /** Description of a bar's dependencies; empty for none. */
  links(predecessors: readonly LinkInfo[], successors: readonly LinkInfo[], lengths?: LengthText): string;
  /** Badge beside a dragged bar: how many other tasks the edit moves. */
  affected(count: number): string;
  /** Live-region texts of an edit. `affected` counts the other tasks it moves. */
  moveMode(bar: BarInfo): string;
  /** `mode` is the edge that moved: a `resize-end` names the end first, a `resize-start` the start with the duration. */
  editAt(bar: BarInfo, affected: number, mode: ItemDragMode, lengths?: LengthText): string;
  saved(bar: BarInfo, affected: number): string;
  /**
   * Appended to a keyboard move step and to a saved edit's text when the edit moves the project finish, the latest end
   * of the dated tasks, from `before` to `after` (`formatMinute` text). Optional like `moved`.
   */
  finishMoved?(before: string, after: string): string;
  linked(source: string, target: string, type: GanttLink['type']): string;
  /** The link just chosen (`GanttOptions.linkSelection`). Optional like `moved`. */
  linkSelected?(source: string, target: string, type: GanttLink['type']): string;
  /** The tasks of the load cell just chosen (`GanttOptions.loadSelection`). Optional like `moved`. */
  loadSelected?(tasks: readonly string[], info: LoadInfo): string;
  /** `count` links deleted, the first from `source` to `target`. Optional like `moved`. */
  unlinked?(count: number, source: string, target: string, type: GanttLink['type']): string;
  /** The button on a chosen link that deletes it. Optional like `moved`. */
  readonly unlink?: string;
  /** What a mark of the drawing is called in the legend of an output (`Scene.legend`). Optional like `moved`. */
  legend?(part: LegendPart): string;
  cancelled(name: string): string;
  /** A keyboard link from the task named `source` started. Optional like `moved`. */
  linkMode?(source: string): string;
  /** The target and type a keyboard link would save now. Optional like `moved`. */
  linkAt?(source: string, target: string, type: GanttLink['type']): string;
  /**
   * Spoken description of the status date line (`GanttOptions.statusDate`), with the `fields.projectKey` of the project
   * whose own it is (`statusDates`). Optional like `moved`.
   */
  statusDate?(at: Minute, project?: string | number): string;
  /** A keyboard progress change started; `progress` is 0..1. Optional like `moved`. */
  progressMode?(bar: BarInfo, progress: number): string;
  /** Each step of a keyboard progress change. Optional like `moved`. */
  progressAt?(progress: number): string;
  /** A progress change was saved, by pointer or keyboard. Optional like `moved`. */
  progressSaved?(name: string, progress: number): string;
  /** A grid row dropped `place` the row named `target`. Optional, so a table written before it existed still fits; the default is used. */
  moved?(name: string, place: RowPlace, target: string): string;
  /** `count` tasks copied, the ones under them included (`GanttOptions.clipboard`). Optional like `moved`. */
  copied?(count: number): string;
  /** `count` tasks cut: the next paste moves them. Optional like `moved`. */
  cut?(count: number): string;
  /** `count` tasks pasted, with `links` links between them, 0 for tasks a cut moved. Optional like `moved`. */
  pasted?(count: number, links: number): string;
  /** A paste with no tasks to paste. Optional like `moved`. */
  readonly pasteNothing?: string;
  /** Ctrl/Cmd+Z or redo on the timeline. Optional like `moved`. */
  history?(kind: 'undo' | 'redo'): string;
  /** The zoom level a `+` or `-` key on the timeline shows, by its name in `zoomLevels`. Optional like `moved`. */
  zoom?(level: string): string;
  /** A double click on the task named `name` found no work on one side of the cut, so nothing was split. Optional like `moved`. */
  cannotSplit?(name: string): string;
  /** `setAlternative` showed an alternative schedule of `count` tasks. Optional like `moved`. */
  alternativeShown?(count: number): string;
  /** `setAlternative(null)` cleared it. Optional like `moved`. */
  readonly alternativeCleared?: string;
  /** `recalculate()` finished; `count` records changed. Optional like `moved`. */
  recalculated?(count: number): string;
  /** Accessible name of the resource load panel. Optional like `moved`. */
  loadPanel?: string;
  /** Accessible name of one load bucket. Optional like `moved`. */
  load?(info: LoadInfo, lengths?: LengthText): string;
  /** A quarter cell of the scale: its number, and its year, a fiscal one as `2026/27`, both in the scale's digits. Optional like `moved`. */
  quarter?(quarter: string, year: string): string;
  /**
   * Appended to a group row's text and title: the span of its dated members. The dates of a task in the first view too.
   * With `dateOnly` they are dates without a time and `end` is the minute after the last day, as in `BarInfo`. Optional like `moved`.
   */
  groupDates?(start: Minute, end: Minute, dateOnly?: boolean): string;
  /** Default header of `assignmentColumn`. Optional like `moved`. */
  readonly resourceColumn?: string;
  /** Default header of `wbsColumn`. Optional like `moved`. */
  readonly wbsColumn?: string;
  /** Default header of `predecessorColumn`. Optional like `moved`. */
  readonly predecessorColumn?: string;
  /** Default header of `durationColumn`. Optional like `moved`. */
  readonly durationColumn?: string;
  /** `durationColumn` text, as typed, that is no length at all. Optional like `moved`. */
  notDuration?(text: string): string;
  /** `durationColumn` text, as typed, that is a clock length where nothing holds the unit (no `fields.durationUnit`). Optional like `moved`. */
  notElapsed?(text: string): string;
  /** Default header of `baselineColumn`, for the side it shows and the name of the baseline it compares with. Optional like `moved`. */
  baselineColumn?(side: BaselineSide, name: string | undefined): string;
  /** Tree cell text of the task grid's input row; its other cells are empty. Optional like `moved`. */
  readonly newTask?: string;
  /** Tree cell text of the row under a branch whose subtasks are loading. Optional like `moved`. */
  readonly branchLoading?: string;
  /** That row's text, and the live text, once they failed to load; expanding again retries. Optional like `moved`. */
  readonly branchFailed?: string;
  /** Why item `item` (from 1) of predecessor text, `text` as typed, does not read. Optional like `moved`. */
  notPredecessor?(item: number, text: string, problem: PredecessorProblem): string;
  /** An item of `assignmentListColumn` text names no resource; `name` is that item as typed. Optional like `moved`. */
  unknownResource?(name: string): string;
  /** An item of that text ends in a percentage that is not a number; `text` is that word as typed. Optional like `moved`. */
  notUnits?(text: string): string;
  /**
   * The letters of work lengths, as the time editor's `messages.units`: in these texts, in the duration cells and their
   * editors unless `timeEditorMessages.units` is given, and in `predecessorColumn` lags. Typed lengths take them and
   * the English letters. Default: `timeEditorMessages.units`, else English. Optional like `moved`.
   */
  readonly units?: DurationUnits;
  /**
   * What an elapsed lag's unit letter starts with, in `predecessorColumn` and the PERT edge editor: `24eh` is 24
   * elapsed hours. English `e` is read whatever this says. Default `e`. Optional like `moved`.
   */
  readonly elapsed?: string;
  /** Also the badge text on the refused bar. `name` resolves task ids in the refusal. */
  refused(refusal: GanttRefusal, name: (id: Id) => string): string;
  /** A keyboard edit of a task `readOnly` locks. Nothing changes. */
  readOnly(name: string): string;
  /** Also the badge text: a keyboard step or a drop `canDrop` refused. Nothing is written. */
  cannotDrop(name: string): string;
  /**
   * Shown like `refused` when a `refuseOverlap` hook of `@flowact/scheduling` refused the write: it would book `resource`
   * past its capacity at once from `start` to `end`. Optional like `moved`.
   */
  overlap?(task: string, resource: string, start: Minute, end: Minute): string;
  /** Title of the `conflictChoices` dialog. Optional like `moved`. */
  readonly conflictTitle?: string;
  /**
   * One sentence of that dialog's text per task whose dated `constraint` the drop breaks; the drop puts the constrained
   * date (its start for SNET, SNLT, MSO, else its end) `to`. Optional like `moved`.
   */
  conflictText?(task: string, constraint: { readonly type: DatedConstraintType; readonly date: Minute }, to: Minute): string;
  /** The dialog's button that writes nothing, focused when it opens. Optional like `moved`. */
  readonly conflictCancel?: string;
  /** The button that saves the drop and removes the `count` broken constraints. Optional like `moved`. */
  conflictRemove?(count: number): string;
  /** The button that saves the drop and moves the `count` broken constraints to the dates the drop gives. Optional like `moved`. */
  conflictMove?(count: number): string;
  /** Title of the task detail dialog (`GanttOptions.editor`). Optional like `moved`. */
  editTask?(name: string): string;
  /** Its save button; Cancel takes `conflictCancel`. Optional like `moved`. */
  readonly save?: string;
  /** Its name field. Optional like `moved`. */
  readonly nameField?: string;
  /** Its start and end field, which names one input where the task maps one date. Optional like `moved`. */
  readonly datesField?: string;
  /** Its progress field, in whole percent. Optional like `moved`. */
  readonly progressField?: string;
  /** Its constraint field, and the option of that field for a task under no constraint. Optional like `moved`. */
  readonly constraintField?: string;
  readonly noConstraint?: string;
  /** The date a dated constraint holds, in the field beside the type. Optional like `moved`. */
  readonly constraintDate?: string;
  /** The field of the second constraint and its date, with `fields.secondConstraint`. Optional like `moved`. */
  readonly secondConstraintField?: string;
  readonly secondConstraintDate?: string;
  /** One constraint type as the field names it. Optional like `moved`. */
  constraintName?(type: Constraint['type']): string;
  /** A dialog save of a task with no bar to name, such as one that still has no dates. Optional like `moved`. */
  editSaved?(name: string, affected: number): string;
  /** Titles of the sections of `taskSections`. Optional like `moved`. */
  readonly generalSection?: string;
  readonly assignmentSection?: string;
  readonly linkSection?: string;
  readonly calendarSection?: string;
  /** The fields of one assignment: its units as a percentage, and its work. The resource takes `resourceColumn`. Optional like `moved`. */
  readonly unitsField?: string;
  readonly workField?: string;
  /** The work of every assignment of a task together: a field of the assignment section and a column of `workGrid`. Optional like `moved`. */
  readonly totalWork?: string;
  /** The task of a link, its type and its lag, and the task column of `workGrid`. Optional like `moved`. */
  readonly taskField?: string;
  readonly linkTypeField?: string;
  readonly lagField?: string;
  /** One link type as the field names it. Optional like `moved`. */
  linkTypeName?(type: GanttLink['type']): string;
  /** The links out of a task, over their list; those into it take `predecessorColumn`. Optional like `moved`. */
  readonly successorField?: string;
  /** The buttons that add a row to a section, and the one that takes the row of `name` away. Optional like `moved`. */
  readonly addAssignment?: string;
  readonly addPredecessor?: string;
  readonly addSuccessor?: string;
  removeRow?(name: string): string;
  /** The calendar of a task, the choice of none of its own, and the name of the calendar at `key` in `calendars`. Optional like `moved`. */
  readonly calendarField?: string;
  readonly ownCalendarNone?: string;
  calendarName?(key: string): string;
  /** What a save of the dialog would do, said before it. Optional like `moved`. */
  saveEffect?(effect: SaveEffect): string;
  /** Typed or pasted text in `workGrid` that is no number of hours. Optional like `moved`. */
  notHours?(text: string): string;
}

/** What saving the task dialog would do, for `GanttMessages.saveEffect`. */
export interface SaveEffect {
  /** The dates the task would have; absent for a task with none, and without a `scheduler`. */
  readonly dates?: { readonly start: string; readonly end: string };
  /** The project finish before and after, where the save moves it. */
  readonly finish?: { readonly before: string; readonly after: string };
  /** The names of the other tasks the schedule would move. */
  readonly moves: readonly string[];
  /** The names of the other tasks whose own links the save writes. */
  readonly writes: readonly string[];
}

/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`;
const LINK_WORDS: Record<GanttLink['type'], string> = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
/** A bar's start and end as its cells show them: dates without a time name the day, and the end its last day. */
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
/** Another date of the task: a day where the task holds dates without a time and this one is a midnight, else the minute. */
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? `${b.single} ${b.single === 'end' ? endText(b) : startText(b)}` : b.kind === 'milestone' ? startText(b) : `start ${startText(b)}, end ${endText(b)}`);
const lacks = (b: BarInfo): string => (b.single === 'end' ? 'start' : 'end');
const deadlineText = (b: BarInfo): string => (b.deadline === undefined ? '' : `, deadline ${dateText(b, b.deadline, true)}${b.late ? ', late' : ''}`);
/** What has happened: a finished task names both of its actual dates, one under way its start and the work it has left. */
const actualText = (b: BarInfo, write: LengthText): string =>
  b.actualStart === undefined
    ? ''
    : b.actualEnd !== undefined
      ? `, started ${dateText(b, b.actualStart)}, finished ${dateText(b, b.actualEnd, true)}`
      : `, started ${dateText(b, b.actualStart)}${b.remaining === undefined ? '' : `, ${write.work(b.remaining)} remaining`}`;
const CONSTRAINT_WORDS = { ASAP: 'as soon as possible', ALAP: 'as late as possible', SNET: 'start no earlier than', SNLT: 'start no later than', FNET: 'finish no earlier than', FNLT: 'finish no later than', MSO: 'must start on', MFO: 'must finish on' } as const;
const constraintText = (b: BarInfo): string =>
  `${[b.constraint, b.secondConstraint]
    .map((c) => (c && c.type !== 'ASAP' ? `, ${CONSTRAINT_WORDS[c.type]}${'date' in c ? ` ${dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO')}` : ''}` : ''))
    .join('')}${b.conflict ? ', schedule conflict' : ''}`;
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `, ${word} ${b.kind === 'milestone' ? dateText(b, start) : `${dateText(b, start)} to ${dateText(b, end, true)}`}`;
/**
 * The active baseline keeps today's wording; each one after it is named, drawn or past the row's limit. A task without
 * the active one has no `baselineStart`, and then every baseline it does have is named.
 */
const baselineText = (b: BarInfo): string =>
  planText('baseline', b, b.baselineStart, b.baselineEnd) +
  (b.baselines ?? [])
    .slice(b.baselineStart === undefined ? 0 : 1)
    .reduce((text, x) => text + planText(x.name === undefined ? 'baseline' : `baseline ${x.name}`, b, x.start, x.end), '') +
  planText('alternative', b, b.alternativeStart, b.alternativeEnd);
const rollupText = (b: BarInfo): string =>
  b.rollup?.length ? `, includes ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : `${dateText(b, r.start)} to ${dateText(b, r.end, true)}`}`).join(', ')}` : '';
/**
 * Predecessors the store does not hold. The name the app gives, else the id the record names, with the dates when
 * the app gives them, so a reader hears what the task waits for and that it is not on the screen.
 */
const unloadedText = (b: BarInfo): string =>
  b.unloaded?.length
    ? `, waits for ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${formatMinute(u.start)} to ${formatMinute(u.end)}`}`).join(', ')}, not loaded`
    : '';
const stateText = (b: BarInfo): string => `${b.inactive ? ', inactive' : ''}${b.manual ? ', manual' : ''}${b.critical ? ', critical' : ''}${unloadedText(b)}${b.selected ? ', selected' : ''}`;
const percent = (p: number): string => `${Math.round(p * 100)}%`;
/** A lag in its own unit: work as a work length, elapsed as a clock length said to be one, a percentage as a percentage. */
const lagText = (l: LinkInfo, write: LengthText): string =>
  l.lagUnit === 'percent' ? `${l.lag}%` : l.lagUnit === 'elapsed' ? `${write.clock(l.lag)} elapsed` : write.work(l.lag);
/** A length in its own unit, as a lag's is: a work length, or a clock length said to be one. */
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: LengthText): string =>
  b.elapsed ? `${write.clock(b.duration)} elapsed` : write.work(b.duration);
/** How much of the bar's own time the axis folds away under `hideNonWorking`; nothing where it shows all of it. */
const hiddenText = (b: BarInfo, write: LengthText): string => (b.hidden ? `, ${write.clock(b.hidden)} not shown` : '');
const linkText = (l: LinkInfo, write: LengthText): string =>
  `${l.name} (${LINK_WORDS[l.type]}${l.lag ? `, lag ${lagText(l, write)}` : ''}${l.unscheduled ? ', not scheduled' : ''})`;

/** Lengths as they are without a Gantt around them: a day of 8 working hours, and English letters. */
const LENGTHS: LengthText = { work: (m) => formatWorkDuration(m), clock: (m) => formatWorkDuration(m, 24 * 60) };

export const DEFAULT_MESSAGES: Required<GanttMessages> = {
  timeline: 'Timeline',
  splitter: 'Resize grid and timeline',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}, ${b.kind === 'milestone' ? 'milestone, ' : ''}${datesText(b)}, no ${lacks(b)}${actualText(b, write)}${baselineText(b)}${deadlineText(b)}${constraintText(b)}${stateText(b)}`
      : b.kind === 'milestone'
      ? `${b.name}, milestone, ${startText(b)}${actualText(b, write)}${baselineText(b)}${deadlineText(b)}${constraintText(b)}${stateText(b)}`
      : `${b.name}, ${b.kind === 'summary' ? 'summary, ' : ''}start ${startText(b)}, end ${endText(b)}, duration ${lengthText(b, write)}${hiddenText(b, write)}${b.segments ? `, ${b.segments} segments` : ''}${actualText(b, write)}${baselineText(b)}${deadlineText(b)}${constraintText(b)}${stateText(b)}${rollupText(b)}`,
  segment: (s, write = LENGTHS) => `Segment ${s.index} of ${s.count}, start ${formatMinute(s.start)}, end ${formatMinute(s.end)}, duration ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `Depends on ${p.map((l) => linkText(l, write)).join(', ')}.` : '', s.length ? `Followed by ${s.map((l) => linkText(l, write)).join(', ')}.` : ''].filter(Boolean).join(' '),
  affected: (n) => `${n} ${n === 1 ? 'task moves' : 'tasks move'}`,
  moveMode: (b) =>
    b.single
      ? `Moving ${b.name}, which has no ${lacks(b)}. Arrow keys move its ${b.single} by one step, Enter saves, Escape cancels.`
      : `Moving ${b.name}. Arrow keys move by one step, Shift with arrow keys changes the end, Alt with arrow keys changes the start, Enter saves, Escape cancels.`,
  editAt: (b, n, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `end ${endText(b)}, duration ${lengthText(b, write)}` : mode === 'resize-start' ? `start ${startText(b)}, duration ${lengthText(b, write)}` : datesText(b)}${n ? `, ${n} other ${n === 1 ? 'task moves' : 'tasks move'}` : ''}`,
  saved: (b, n) => `Saved ${b.name}, ${datesText(b)}${n ? `, ${n} other ${n === 1 ? 'task moved' : 'tasks moved'}` : ''}`,
  finishMoved: (before, after) => `project finish from ${before} to ${after}`,
  linked: (a, b, t) => `Linked ${a} to ${b}, ${LINK_WORDS[t]}`,
  linkSelected: (a, b, t) => `Link ${a} to ${b}, ${LINK_WORDS[t]}. Delete removes it, Escape lets it go.`,
  unlinked: (n, a, b, t) => (n > 1 ? `Deleted ${n} links` : `Deleted link ${a} to ${b}, ${LINK_WORDS[t]}`),
  unlink: 'Delete link',
  legend: (part) => LEGEND[part],
  cancelled: (name) => `Cancelled, ${name} unchanged`,
  readOnly: (name) => `${name} is read only`,
  cannotDrop: (name) => `${name} cannot go here`,
  linkMode: (source) => `Linking from ${source}. ArrowUp and ArrowDown choose the task it leads to, ArrowLeft and ArrowRight change the type, Enter saves, Escape cancels.`,
  linkAt: (a, b, t) => `${a} to ${b}, ${LINK_WORDS[t]}`,
  progressMode: (b, p) => `Changing progress of ${b.name}, ${percent(p)}. Arrow keys change it by 10%, Shift with arrow keys by 1%, Enter saves, Escape cancels.`,
  progressAt: percent,
  progressSaved: (name, p) => `Saved ${name}, progress ${percent(p)}`,
  moved: (name, place, target) => `Moved ${name} ${place} ${target}`,
  copied: (n) => `Copied ${n} ${n === 1 ? 'task' : 'tasks'}`,
  cut: (n) => `Cut ${n} ${n === 1 ? 'task' : 'tasks'}. Paste moves ${n === 1 ? 'it' : 'them'}`,
  pasted: (n, links) => `Pasted ${n} ${n === 1 ? 'task' : 'tasks'}${links ? `, ${links} ${links === 1 ? 'link' : 'links'}` : ''}`,
  pasteNothing: 'Nothing to paste',
  history: (kind) => (kind === 'undo' ? 'Undone' : 'Redone'),
  zoom: (level) => `Zoom level ${level}`,
  cannotSplit: (name) => `Not split: ${name} has no work on one side of that time`,
  alternativeShown: (n) => `Alternative schedule shown, ${n} ${n === 1 ? 'task' : 'tasks'}`,
  alternativeCleared: 'Alternative schedule cleared',
  recalculated: (n) => `Recalculated, ${n ? `${n} ${n === 1 ? 'task' : 'tasks'} changed` : 'no task changed'}`,
  loadPanel: 'Resource load',
  resourceColumn: 'Resource',
  wbsColumn: 'WBS',
  predecessorColumn: 'Predecessors',
  durationColumn: 'Duration',
  notDuration: (text) => `${text} is not a length such as 1d 4h`,
  notElapsed: (text) => `${text} is elapsed time, which this task cannot hold`,
  baselineColumn: (side, name) => (name === undefined ? `${side[0]!.toUpperCase()}${side.slice(1)} variance` : `${name} ${side} variance`),
  newTask: 'New task',
  branchLoading: 'Loading subtasks',
  branchFailed: 'Subtasks did not load',
  notPredecessor: (item, text, problem) =>
    `Item ${item}, ${text}: ${problem === 'task' ? 'no task has that name' : problem === 'type' ? 'the type is not FS, SS, FF or SF' : 'the lag is not a length such as +1d or -4h'}`,
  unknownResource: (name) => `No resource is called ${name}`,
  notUnits: (text) => `${text} is not units such as 50%`,
  quarter: (quarter, year) => `${year} Q${quarter}`,
  groupDates: (start, end, dateOnly) => (dateOnly ? `${dayOf(start)} to ${dayOf((end - 1) as Minute)}` : `${formatMinute(start)} to ${formatMinute(end)}`),
  load: (l, write = LENGTHS) => `${l.resource}, ${formatMinute(l.start)}, ${write.work(l.load)} of ${write.work(l.available)}${l.over ? ', over-allocated' : ''}`,
  loadSelected: (tasks) => `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}${tasks.length ? ': ' : ''}${tasks.slice(0, 5).join(', ')}${tasks.length > 5 ? `, and ${tasks.length - 5} more` : ''}`,
  units: TIME_MESSAGES.units,
  elapsed: 'e',
  conflictTitle: 'Schedule conflict',
  conflictText: (task, c, to) => `The drop moves ${task} past its constraint, ${CONSTRAINT_WORDS[c.type]} ${formatMinute(c.date)}, to ${formatMinute(to)}.`,
  conflictCancel: 'Cancel',
  conflictRemove: (n) => (n === 1 ? 'Remove the constraint' : `Remove ${n} constraints`),
  conflictMove: (n) => (n === 1 ? 'Move the constraint to the new date' : `Move ${n} constraints to the new dates`),
  editTask: (name) => `Edit ${name}`,
  save: 'Save',
  nameField: 'Name',
  datesField: 'Dates',
  progressField: 'Progress (%)',
  constraintField: 'Constraint',
  noConstraint: 'None',
  constraintDate: 'Constraint date',
  secondConstraintField: 'Second constraint',
  secondConstraintDate: 'Second constraint date',
  constraintName: (type) => CONSTRAINT_WORDS[type],
  editSaved: (name, n) => `Saved ${name}${n ? `, ${n} other ${n === 1 ? 'task moved' : 'tasks moved'}` : ''}`,
  generalSection: 'General',
  assignmentSection: 'Assignments',
  linkSection: 'Dependencies',
  calendarSection: 'Calendar and constraints',
  unitsField: 'Units (%)',
  workField: 'Work',
  totalWork: 'Total work',
  taskField: 'Task',
  linkTypeField: 'Type',
  lagField: 'Lag',
  linkTypeName: (type) => LINK_WORDS[type],
  successorField: 'Successors',
  addAssignment: 'Add resource',
  addPredecessor: 'Add predecessor',
  addSuccessor: 'Add successor',
  removeRow: (name) => `Remove ${name}`,
  calendarField: 'Calendar',
  ownCalendarNone: 'Default calendar',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `Saving gives start ${dates.start}, end ${dates.end}.`, moves.length > 0 && `Moves ${someOf(moves)}.`, finish && `Moves the project finish from ${finish.before} to ${finish.after}.`, writes.length > 0 && `Changes the links of ${someOf(writes)}.`].filter(Boolean).join(' '),
  notHours: (text) => `${text} is not hours such as 4 or 4h 30m`,
  statusDate: (at, project) => `Status date${project === undefined ? '' : ` of ${project}`} ${formatMinute(at)}`,
  overlap: (task, resource, start, end) => `Not saved: ${task} would overlap on ${resource}, ${formatMinute(start)} to ${formatMinute(end)}`,
  refused(r, name) {
    switch (r.kind) {
      case 'duplicate':
        return 'Not saved: the link exists';
      case 'self':
        return 'Not saved: a task cannot link to itself';
      case 'subtree':
        return 'Not saved: a task cannot move into its own subtree';
      case 'cycle':
        return `Not saved: dependency cycle ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
      case 'conflict':
        return `Not saved: conflicts with ${r.conflicts.map((c) => name(c.task)).join(', ')}`;
      case 'end-before-start':
        return `Not saved: ${r.tasks.map(name).join(', ')} would end before ${r.tasks.length === 1 ? 'it starts' : 'they start'}`;
      case 'no-working-time':
        return `Not saved: ${r.tasks.map(name).join(', ')} would have no working time`;
      case 'actual':
        return `Not saved: ${r.tasks.map(name).join(', ')} ${r.tasks.length === 1 ? 'has' : 'have'} already started or finished`;
    }
  },
};
