/**
 * The time axis: a factory value, so the time modules (`src/axis.ts`, `@flowact/time`, `timeline`, `scheduling`,
 * `recurrence`, `data`) enter only a bundle that imports `timeAxis`. The container reads it through `AxisPlug` and
 * never imports this file.
 */
import { dateText, type TimeField, type TimeValue, type WallTime } from '@flowact/time';
import { chartCalendar } from '../axis.ts';
import type { AxisPlug, Plugged } from './axes.ts';
import type { PlotAxisZoom } from './zoom.ts';
import type { Box, Mark } from './draw.ts';
import { timeScale, type TimeScale } from './scale.ts';

/** A time x axis: wall-clock times of a field on the chart time axis, two rows of ticks. */
export interface TimeAxisOptions<R> {
  /** Default `x` as the first axis of the list; required for the others. */
  readonly id?: string;
  /** Each row's time, read in `zone`. Rows without one are not on the axis. */
  readonly time: Pick<TimeField<R>, 'read'>;
  /** IANA zone the values are read and drawn in. Default the runtime's. */
  readonly zone?: string;
  /** Calendar of tick text and of month and year cells. Default the `locale`'s. */
  readonly calendarSystem?: string;
  readonly hourCycle?: 'h11' | 'h12' | 'h23' | 'h24';
  /** 0 is Sunday. Week ticks start on this day. Default 1. */
  readonly weekStart?: number;
  /** Default `bottom`. */
  readonly position?: 'bottom' | 'top' | 'none';
  /** The axis title. */
  readonly label?: string;
  /** Ends of the axis, replacing the whole days the values cover. */
  readonly min?: WallTime;
  readonly max?: WallTime;
  /** px for the ticks, the two label rows, and the title. Default 42 (58 with a title). */
  readonly size?: number;
  /** As a `PlotAxis`'s `zoom`. `min` is in ms, default an hour. */
  readonly zoom?: boolean | PlotAxisZoom;
  /** As a `PlotAxis`'s `brush`: a selection snaps to whole tick cells. */
  readonly brush?: boolean;
}

declare const TIME: unique symbol;
/** A time axis `timeAxis` makes. Pass it in `x`; it has no members to read. */
export interface TimeAxis<R> {
  readonly [TIME]: (row: R) => void;
}

const DAY = 86_400_000;
const PAD = 4;
const AXIS = 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))';
const RULE = 'var(--fs-chart-rule,var(--fs-border,#e2e8f0))';
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';

/** A time axis over `options.time`. Throws RangeError, when the plot reads it, for a `weekStart` outside 0..6 or an unknown zone or calendar. */
export function timeAxis<R>(options: TimeAxisOptions<R>): TimeAxis<R> {
  const { weekStart = 1, position = 'bottom', label, min, max } = options;
  const plug: AxisPlug = {
    ...(options.id !== undefined && { id: options.id }),
    position,
    ...(label !== undefined && { label }),
    size: options.size ?? 42 + (label === undefined ? 0 : 16),
    ...(options.zoom !== undefined && { zoom: options.zoom }),
    ...(options.brush !== undefined && { brush: options.brush }),
    read(rows, locale): Plugged {
      if (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
      const zone = new Intl.DateTimeFormat('en-US', options.zone === undefined ? {} : { timeZone: options.zone }).resolvedOptions().timeZone;
      const text = { ...(locale !== undefined && { locale }), ...(options.hourCycle !== undefined && { hourCycle: options.hourCycle }), calendarSystem: chartCalendar(locale, options.calendarSystem) };
      const values = rows.map((row) => options.time.read(row as R, zone) ?? null);
      const known = values.filter((v): v is TimeValue => v !== null);
      let [lo, hi] = [Infinity, -Infinity];
      for (const v of known) [lo, hi] = [Math.min(lo, v.wall), Math.max(hi, v.wall)];
      // Walls have no offsets, so a day starts at a multiple of DAY.
      const domain = min === undefined && max === undefined ? undefined : { from: (min ?? Math.floor(lo / DAY) * DAY) as WallTime, to: (max ?? (Math.floor(hi / DAY) + 1) * DAY) as WallTime };
      if (domain && !(domain.from < domain.to)) throw new RangeError(`time axis min ${domain.from} is not before max ${domain.to}`);
      const timed = known.some((v) => !v.dateOnly);
      const format = dateText(text, timed ? { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { year: 'numeric', month: 'short', day: 'numeric' });
      const empty = known.length === 0 && !domain;
      return {
        empty,
        time: (i) => values[i]?.wall ?? null,
        text: (v) => format.format(Number(v)),
        // An empty axis still gives kinds a scale: a day from 0. A hidden plot has no width, and still gets one of 1px.
        scale: ([a, b], view) => timeScale(known, { ...text, weekStart, range: a === b ? [a, a + 1] : [a, b], ...((view || domain || empty) && { domain: (view as TimeScale['domain'] | undefined) ?? domain ?? { from: 0 as WallTime, to: DAY as WallTime } }) })!,
        grid: (scale, area) => cells(scale as TimeScale, area).map(({ a }) => ({ kind: 'line', x1: a, x2: a, y1: area.y, y2: area.y + area.height, stroke: RULE, strokeWidth: 1 }) satisfies Mark).slice(1),
        marks: (scale, edge, area, _width, measure) => {
          const s = scale as TimeScale;
          const out = position === 'top' ? -1 : 1;
          const row = (n: number): number => edge + out * (n === 0 ? 15 : 29) + (out < 0 ? 11 : 0);
          const marks: Mark[] = [{ kind: 'line', x1: area.x, x2: area.x + area.width, y1: edge, y2: edge, stroke: AXIS, strokeWidth: 1 }];
          for (const { a, b, text: t } of cells(s, area)) {
            marks.push({ kind: 'line', x1: a, x2: a, y1: edge, y2: edge + out * 4, stroke: AXIS, strokeWidth: 1 });
            if (measure(t) <= b - a - 2 * PAD) marks.push({ kind: 'text', x: (a + b) / 2, y: row(0), text: t, anchor: 'middle', fill: TEXT });
          }
          for (const { a, b, text: t } of cells({ ...s, ticks: s.major }, area)) {
            if (measure(t) <= b - a - 2 * PAD) marks.push({ kind: 'text', x: a + PAD, y: row(1), text: t, anchor: 'start', fill: TEXT });
          }
          if (label !== undefined) marks.push({ kind: 'text', x: area.x + area.width / 2, y: edge + out * (plug.size! - 4) + (out < 0 ? 11 : 0), text: label, anchor: 'middle', weight: 600, fill: TEXT });
          return marks;
        },
      };
    },
  };
  return plug as unknown as TimeAxis<R>;
}

/** Each tick cell's part inside `area`, left to right, and its text. */
function cells(scale: Pick<TimeScale, 'ticks'>, area: Box): { a: number; b: number; text: string }[] {
  return scale.ticks.flatMap((t) => {
    const a = Math.max(t.x, area.x);
    const b = Math.min(t.x + t.width, area.x + area.width);
    return b > a ? [{ a, b, text: t.text }] : [];
  });
}
