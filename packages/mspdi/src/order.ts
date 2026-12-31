// Child element names in schema sequence order, names only, from the Microsoft Project 2007 XML schema pages
// (checked 2026-12-12, the calendars page 2026-12-24):
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-project-element
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-tasks-element
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-calendars-element
// https://learn.microsoft.com/en-us/office-project/xml-data-interchange/xml-schema-for-the-assignments-element
// The assignment local custom fields (f404000..f4040c8) are left out: a name not in a list is skipped when placing.

const PROJECT = `SaveVersion UID Name Title Subject Category Company Manager Author CreationDate Revision LastSaved ScheduleFromStart
StartDate FinishDate FYStartDate CriticalSlackLimit CurrencyDigits CurrencySymbol CurrencyCode CurrencySymbolPosition CalendarUID
DefaultStartTime DefaultFinishTime MinutesPerDay MinutesPerWeek DaysPerMonth DefaultTaskType DefaultFixedCostAccrual
DefaultStandardRate DefaultOvertimeRate DurationFormat WorkFormat EditableActualCosts HonorConstraints EarnedValueMethod
InsertedProjectsLikeSummary MultipleCriticalPaths NewTasksEffortDriven NewTasksEstimated SplitsInProgressTasks SpreadActualCost
SpreadPercentComplete TaskUpdatesResource FiscalYearStart WeekStartDay MoveCompletedEndsBack MoveRemainingStartsBack
MoveRemainingStartsForward MoveCompletedEndsForward BaselineForEarnedValue AutoAddNewResourcesAndTasks StatusDate CurrentDate
MicrosoftProjectServerURL Autolink NewTaskStartDate DefaultTaskEVMethod ProjectExternallyEdited ExtendedCreationDate ActualsInSync
RemoveFileProperties AdminProject OutlineCodes WBSMasks ExtendedAttributes Calendars Tasks Resources Assignments`;

// `Active`, `Manual` and the three `Manual*` dates are Project 2010 elements the 2007 schema page has no place for.
// Their places come from the 1,720 tasks of the public sample files that hold them, which agree: `Active` then
// `Manual` between `Name` and `Type`, and the three dates between `Duration` and `DurationFormat`.
const TASK = `UID ID Name Active Manual Type IsNull CreateDate Contact WBS WBSLevel OutlineNumber OutlineLevel Priority Start Finish Duration
ManualStart ManualFinish ManualDuration DurationFormat Work Stop Resume ResumeValid EffortDriven Recurring OverAllocated Estimated Milestone Summary Critical IsSubproject
IsSubprojectReadOnly SubprojectName ExternalTask ExternalTaskProject EarlyStart EarlyFinish LateStart LateFinish StartVariance
FinishVariance WorkVariance FreeSlack TotalSlack FixedCost FixedCostAccrual PercentComplete PercentWorkComplete Cost OvertimeCost
OvertimeWork ActualStart ActualFinish ActualDuration ActualCost ActualOvertimeCost ActualWork ActualOvertimeWork RegularWork
RemainingDuration RemainingCost RemainingWork RemainingOvertimeCost RemainingOvertimeWork ACWP CV ConstraintType CalendarUID
ConstraintDate Deadline LevelAssignments LevelingCanSplit LevelingDelay LevelingDelayFormat PreLeveledStart PreLeveledFinish
Hyperlink HyperlinkAddress HyperlinkSubAddress IgnoreResourceCalendar Notes HideBar Rollup BCWS BCWP PhysicalPercentComplete
EarnedValueMethod PredecessorLink ActualWorkProtected ActualOvertimeWorkProtected ExtendedAttribute Baseline OutlineCode
IsPublished StatusManager CommitmentStart CommitmentFinish CommitmentType TimephasedData`;

const PREDECESSOR_LINK = 'PredecessorUID Type CrossProject CrossProjectName LinkLag LagFormat';

const CALENDAR = 'UID Name IsBaseCalendar BaseCalendarUID WeekDays Exceptions WorkWeeks';
// A WorkWeek's WeekDay holds only DayType and DayWorking in the schema; the WorkWeek page writes WorkingTimes in one,
// which is the only place a work week can keep its hours, so both kinds of WeekDay use this order.
const WEEK_DAY = 'DayType DayWorking TimePeriod WorkingTimes';
const EXCEPTION = `EnteredByOccurrences TimePeriod Occurrences Name Type Period DaysOfWeek MonthItem MonthPosition Month MonthDay
DayWorking WorkingTimes`;
const WORK_WEEK = 'TimePeriod Name WeekDay';
const TIME_PERIOD = 'FromDate ToDate';
const WORKING_TIME = 'FromTime ToTime';

const BASELINE = 'Number Interim Start Finish Duration DurationFormat EstimatedDuration Work Cost BCWS BCWP TimephasedData';

const ASSIGNMENT = `UID TaskUID ResourceUID PercentWorkComplete ActualCost ActualFinish ActualOvertimeCost ActualOvertimeWork ActualStart
ActualWork ACWP Confirmed Cost CostRateTable CostVariance CV Delay Finish FinishVariance Hyperlink HyperlinkAddress
HyperlinkSubAddress WorkVariance HasFixedRateUnits FixedMaterial LevelingDelay LevelingDelayFormat LinkedFields Milestone Notes
Overallocated OvertimeCost OvertimeWork PeakUnits RegularWork RemainingCost RemainingOvertimeCost RemainingOvertimeWork
RemainingWork ResponsePending Start Stop Resume StartVariance Summary SV Units UpdateNeeded VAC Work WorkContour BCWS BCWP
BookingType ActualWorkProtected ActualOvertimeWorkProtected CreationDate AssnOwner AssnOwnerGuid BudgetCost BudgetWork
ExtendedAttribute Baseline TimephasedData`;

const RESOURCE = `UID ID Name Type IsNull Initials Phonetics NTAccount MaterialLabel Code Group WorkGroup EmailAddress Hyperlink
HyperlinkAddress HyperlinkSubAddress MaxUnits PeakUnits OverAllocated AvailableFrom AvailableTo Start Finish CanLevel AccrueAt Work
RegularWork OvertimeWork ActualWork RemainingWork ActualOvertimeWork RemainingOvertimeWork PercentWorkComplete StandardRate
StandardRateFormat Cost OvertimeRate OvertimeRateFormat OvertimeCost CostPerUse ActualCost ActualOvertimeCost RemainingCost
RemainingOvertimeCost WorkVariance CostVariance SV CV ACWP CalendarUID Notes BCWS BCWP IsGeneric IsInactive IsEnterprise BookingType
ActualWorkProtected ActualOvertimeWorkProtected ActiveDirectoryGUID CreationDate ExtendedAttribute Baseline OutlineCode
IsCostResource AssnOwner AssnOwnerGuid IsBudget AvailabilityPeriods Rates TimephasedData`;

const rank = (names: string) => new Map(names.split(/\s+/).map((n, i) => [n, i]));

/** Schema position of each child element name, by parent element name. */
export const ORDER: ReadonlyMap<string, ReadonlyMap<string, number>> = new Map([
  ['Project', rank(PROJECT)],
  ['Task', rank(TASK)],
  ['PredecessorLink', rank(PREDECESSOR_LINK)],
  ['Baseline', rank(BASELINE)],
  ['Assignment', rank(ASSIGNMENT)],
  ['Resource', rank(RESOURCE)],
  ['Calendar', rank(CALENDAR)],
  ['WeekDay', rank(WEEK_DAY)],
  ['Exception', rank(EXCEPTION)],
  ['WorkWeek', rank(WORK_WEEK)],
  ['TimePeriod', rank(TIME_PERIOD)],
  ['WorkingTime', rank(WORKING_TIME)],
]);

/**
 * Where a new child `name` goes among `siblings` of a `parent` element: after the last sibling the schema puts before it
 * or at its place (so after the last of a repeated element), else first. Siblings and names not in the parent's list do
 * not count; a name not in it goes last.
 */
export function slot(parent: string, siblings: readonly { readonly name: string }[], name: string): number {
  const order = ORDER.get(parent);
  const at = order?.get(name);
  if (at === undefined) return siblings.length;
  return siblings.findLastIndex((s) => (order!.get(s.name) ?? Infinity) <= at) + 1;
}
