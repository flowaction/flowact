/** The timeline view's lanes as a table for the page a server sends. Reads the same options as `createTimelineView` and needs no DOM. */
import type { Id } from '@flowact/data';
import type { FirstViewOptions, FirstViewRow } from '@flowact/dom';
import { firstViewHtml, firstViewRows } from '@flowact/dom/internal';
import { inRange, itemTimes, laneItems } from './layout.ts';
import { DEFAULT_MESSAGES } from './messages.ts';
import { presetCalendar, presetRange } from './range.ts';
import { formats, wallNow, type TimelineViewOptions } from './view.ts';

const MINUTE = 60_000;

/**
 * The lanes `createTimelineView` shows first with these options, as HTML: a row per lane with its name, its columns,
 * and the items of the shown range with their dates by start, then the records with no dates. Up to `first.rows` lanes,
 * and as many items in each. Write it into the element that `createTimelineView` is called with, which takes it out.
 * `connection` is not called.
 */
export function timelineViewFirstView<R, L = unknown, P = unknown>(options: TimelineViewOptions<R, L, P>, first?: boolean | FirstViewOptions): string {
  const { store, lanes, filter } = options;
  const msgs = { ...DEFAULT_MESSAGES, ...options.messages };
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const fmt = formats(options);
  const times = itemTimes(options.fields, zone);
  const preset = options.preset ?? 'month';
  const range = presetRange(preset, options.date ?? options.now?.() ?? wallNow(zone), options.weekStart ?? 1, presetCalendar(options), options.fiscalYearStart);
  const columns = lanes.columns ?? [];
  const limit = firstViewRows(first);
  const some = (texts: readonly string[]): readonly string[] => (texts.length > limit ? [...texts.slice(0, limit), `+${texts.length - limit}`] : texts);
  const title = (r: R): string => options.title(r) || msgs.untitled;
  const passes = (r: R | undefined): r is R => r !== undefined && (!filter || filter(r));

  const heads: { name: string; cols: readonly string[] }[] = [{ name: msgs.none, cols: columns.map(() => '') }];
  const laneIndex = new Map<Id, number>();
  for (const key of lanes.records.ids()) {
    const lane = lanes.records.get(key);
    if (lane !== undefined) laneIndex.set(key, heads.push({ name: lanes.name(lane), cols: columns.map((c) => c.text(lane)) }) - 1);
  }
  const items = laneItems(store, lanes.field, laneIndex, times);
  const texts: string[][] = heads.map(() => []);
  for (const it of items.filter((i) => passes(i.record) && inRange(i.times, range.from / MINUTE, range.to / MINUTE)).sort((a, b) => a.times.start - b.times.start)) {
    texts[it.lane]!.push(`${title(it.record)}\n${fmt.when(it.times)}`);
  }
  const rows: FirstViewRow[] = heads.slice(0, limit).map((h, i) => ({ cells: [h.name, ...h.cols, some(texts[i]!)] }));
  if (options.undated !== false) {
    const dated = new Set(items.map((i) => i.id));
    const undated = store.ids().flatMap((id) => {
      const r = dated.has(id) ? undefined : store.get(id);
      return passes(r) ? [title(r)] : [];
    });
    if (undated.length) rows.push({ cells: [msgs.undated, ...columns.map(() => ''), some(undated)] });
  }
  return firstViewHtml(
    {
      label: options.label ?? msgs.timeline,
      columns: [{ header: msgs.lane, width: 160 }, ...columns.map((c) => ({ header: c.header, width: c.width !== undefined && c.width > 0 ? c.width : 80 })), { header: fmt.title(preset, range) }],
      rows,
      more: Math.max(0, heads.length - limit),
    },
    first,
  );
}
