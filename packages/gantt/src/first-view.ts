/** The Gantt's rows as a table for the page a server sends. Reads the same options as `createGantt` and needs no DOM. */
import type { Id } from '@flowact/data';
import type { FirstViewOptions } from '@flowact/dom';
import { DEFAULT_MESSAGES as GRID_MESSAGES, gridFirstView, type ColumnDef } from '@flowact/grid';
import type { Minute } from '@flowact/scheduling';
import { dateText } from '@flowact/time';
import type { GanttOptions } from './gantt.ts';
import { DEFAULT_MESSAGES } from './messages.ts';
import { dateOnlyOf, formatDecimalDuration, formatMinute, groupText, readGroupSpans, readSpans, taskChildren, taskReader } from './tasks.ts';

/**
 * The task table `createGantt` shows first with these options, as HTML, with one column more for what the timeline
 * draws: each task's start and end. Up to `first.rows` rows. Write it into the element that `createGantt` is called
 * with, which takes it out. `connection` is not called: the table holds the tasks `store` has.
 */
export function ganttFirstView<R, U = unknown>(options: GanttOptions<R, U>, first?: boolean | FirstViewOptions): string {
  const { store, fields, calendar, groupBy, decimalDuration: decimal } = options;
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localized = options.locale !== undefined || options.hourCycle !== undefined || options.calendarSystem !== undefined;
  const locale = options.locale !== undefined ? { locale: options.locale } : {};
  const units = options.messages?.units ?? options.timeEditorMessages?.units;
  const msg = { ...DEFAULT_MESSAGES, ...options.messages };
  const reader = taskReader(fields, calendar, options.calendars, zone, options.resources, options.inheritCalendar ? store.get : undefined);
  const spans = readSpans(store, reader, options.summaryDates ?? (options.scheduler ? 'stored' : 'rollup'));
  const groups = groupBy?.length ? readGroupSpans(store, reader, spans, groupBy) : undefined;
  const parent = fields.parent;
  const unloaded = fields.hasUnloadedChildren;
  const flagged = (id: Id): boolean => {
    const r = store.get(id);
    return r !== undefined && (typeof unloaded === 'function' ? unloaded(r) : reader.read<boolean>(r, unloaded)) === true;
  };
  const branching = unloaded !== undefined && options.connection?.rows !== undefined && parent !== undefined;
  const collapsed = options.collapsed?.ids ?? (branching ? store.ids().filter(flagged) : []);
  // Without `colSpan`, which the task list draws no cell by.
  const column = ({ colSpan: _c, ...c }: ColumnDef<R>): ColumnDef<R> => {
    const day = decimal && c.duration?.basis === 'work' && !c.format ? c.workDay : undefined;
    return { ...c, groupable: false, ...(day && { format: (v) => (typeof v === 'number' ? formatDecimalDuration(v, decimal!, day.hoursPerDay * 60, units) : '') }) };
  };
  const idOf = new Map(store.ids().map((id) => [store.get(id), id]));
  let kids: ReturnType<typeof taskChildren> | undefined;
  const dates: ColumnDef<R> = {
    id: 'fs-dates',
    header: msg.timeline,
    width: 260,
    sortable: false,
    filterable: false,
    groupable: false,
    value: (r) => {
      const id = idOf.get(r)!;
      const s = spans.get(id);
      if (!s) return null;
      const days = dateOnlyOf(id, r, store, reader, spans, () => (kids ??= taskChildren(store, reader)));
      if (s.end !== s.start) return msg.groupDates(s.start, s.end, days);
      // A lone end is the minute after its day, as in `BarInfo`.
      return days ? formatMinute((s.single === 'end' ? s.end - 1 : s.start) as Minute).slice(0, 10) : formatMinute(s.start);
    },
  };
  return gridFirstView<R>(
    {
      source: store,
      columns: [...options.columns.map(column), dates],
      query: { ...(parent !== undefined && { parent: (r: R) => reader.read<Id>(r, parent) }), collapsed: new Set(collapsed), ...(groupBy?.length && { groupBy, collapsedGroups: new Set(options.collapsed?.groups) }) },
      zone,
      ...(options.weekStart !== undefined && { weekStart: options.weekStart }),
      ...(localized && { ...locale, ...(options.hourCycle !== undefined && { hourCycle: options.hourCycle }), calendarSystem: options.calendarSystem ?? dateText(locale, { year: 'numeric' }).resolvedOptions().calendar }),
      ...((units || options.timeEditorMessages) && { timeEditorMessages: { ...(units && { units }), ...options.timeEditorMessages } }),
      ...(options.label !== undefined && { label: options.label }),
      ...(options.rowHeight !== undefined && { rowHeight: options.rowHeight }),
      ...(options.treeColumn !== undefined && { treeColumn: options.treeColumn }),
      ...(options.headerFilters !== undefined && { headerFilters: options.headerFilters }),
      ...(options.columnState !== undefined && { columnState: options.columnState }),
      ...(options.calculatedColumns && { calculatedColumns: options.calculatedColumns }),
      ...(options.bands && { bands: options.bands }),
      messages: {
        ...options.gridMessages,
        groupRow(label, row) {
          const text = (options.gridMessages?.groupRow ?? GRID_MESSAGES.groupRow)(label, row);
          const g = groups?.get(row.key);
          return g ? `${text} · ${msg.groupDates(...groupText(g))}` : text;
        },
      },
    },
    first,
  );
}
