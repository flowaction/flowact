/** The scheduler's events as a table for the page a server sends. Reads the same options as `createScheduler` and needs no DOM. */
import type { Id } from '@flowact/data';
import type { FirstViewOptions, FirstViewRow } from '@flowact/dom';
import { firstViewHtml, firstViewRows } from '@flowact/dom/internal';
import { assignmentField } from '@flowact/scheduling';
import { dateText } from '@flowact/time';
import { eventOccurrences, type Occurrence } from './events.ts';
import { agenda, shownDay } from './layout.ts';
import { DEFAULT_MESSAGES, type SchedulerMessages } from './messages.ts';
import { viewRange, type SchedulerView } from './nav.ts';
import { localZone } from './times.ts';
import { formats, wallNow, type SchedulerOptions } from './view.ts';

const DAY = 86_400_000;
const midnight = (t: number): number => Math.floor(t / DAY) * DAY;
const WEEKDAYS_HIDE: ReadonlySet<SchedulerView> = new Set<SchedulerView>(['week', 'week-agenda', 'day-timeline', 'month', 'month-list', 'year', 'period', 'units-period']);

/**
 * The events of the range `createScheduler` shows first with these options, as HTML: a table by day with the texts of
 * the agenda view, whatever the view is, since a server knows no width to lay a day grid out in. The resource views
 * have a column of resource names. Up to `first.rows` rows, day headers included. Write it into the element that
 * `createScheduler` is called with, which takes it out. `connection` is not called.
 */
export function schedulerFirstView<R, U = unknown>(options: Omit<SchedulerOptions<R, U>, 'editor'>, first?: boolean | FirstViewOptions): string {
  const { store, fields, views, member, filter, groups, resources } = options;
  const msgs: Required<SchedulerMessages> = { ...DEFAULT_MESSAGES, ...options.messages };
  const text = options.calendarSystem ?? dateText(options, {}).resolvedOptions().calendar;
  const calendarSystem = text === 'gregory' || text === 'iso8601' ? undefined : text;
  const zone = options.zone ?? localZone();
  const fmt = formats(options, msgs.repeats, calendarSystem);
  const view = options.view ?? (views?.length && !views.includes('week') ? views[0]! : 'week');
  const range = viewRange(view, options.date ?? options.now?.() ?? wallNow(zone), {
    weekStart: options.weekStart ?? 1,
    agendaDays: options.agendaDays ?? 12,
    ...(options.monthWeeks !== undefined && { monthWeeks: options.monthWeeks }),
    ...(options.period && { period: options.period }),
    ...(options.unitsPeriod && { unitsPeriod: options.unitsPeriod }),
    ...(options.resourcePeriod && { resourcePeriod: options.resourcePeriod }),
    ...(calendarSystem !== undefined && { calendarSystem }),
  });
  const weekday = shownDay(options.hiddenWeekdays);
  const hidden = new Set(groups?.hidden);
  const shows = (o: Occurrence): boolean => {
    const r = store.get(o.id);
    if (r === undefined || (member && !member.field.read(r).includes(member.key)) || (filter && !filter(r))) return false;
    const keys = groups?.field.read(r);
    const group = keys && groups!.list.find((g) => keys.includes(g.key));
    return !group || !hidden.has(group.key);
  };
  const named = resources && (view.startsWith('resource-') || view.startsWith('units')) ? resources : undefined;
  const assigned = named && assignmentField(named.assignments);
  const names = (r: R): string =>
    assigned!
      .read(r)
      .flatMap((a) => {
        const u = named!.records.get(a.resource as Id);
        return u === undefined ? [] : [named!.name(u)];
      })
      .join(', ');
  const when = (o: Occurrence, day: number): string => {
    if (o.allDay) return midnight(o.end - 1) > midnight(o.start) ? msgs.ends(fmt.dayShort(o.end - DAY)) : msgs.allDay;
    return midnight(o.start) < day ? msgs.until(fmt.time(o.end)) : msgs.period(fmt.time(o.start), fmt.time(o.end));
  };
  const all = agenda(eventOccurrences({ records: store, fields, zone }, range).filter(shows), range).filter((d) => (!WEEKDAYS_HIDE.has(view) || weekday(d.day / DAY)) && (view !== 'units-period' || (options.unitsPeriod?.showDay?.(d.day) ?? true)));
  const limit = firstViewRows(first);
  const rows: FirstViewRow[] = [];
  for (const { day, occurrences: list } of all) {
    if (rows.length >= limit) break;
    rows.push({ cells: [fmt.dayFull(day)], group: true });
    for (const o of list.slice(0, limit - rows.length)) {
      const r = store.get(o.id)!;
      rows.push({ cells: [when(o, day), options.title(r), ...(named ? [names(r)] : [])] });
    }
  }
  const total = all.reduce((n, d) => n + 1 + d.occurrences.length, 0);
  return firstViewHtml(
    {
      label: options.label ?? msgs.scheduler,
      title: fmt.title(view, range),
      columns: [{ header: '', width: 160 }, { header: '' }, ...(named ? [{ header: '' }] : [])],
      rows,
      more: total - rows.length,
    },
    first,
  );
}
