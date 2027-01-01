import type { ComponentType } from 'react';
import Bars, { rows as bars } from './charts/bars.tsx';
import BoxPlot, { rows as boxPlot } from './charts/box-plot.tsx';
import Bubbles, { rows as bubbles } from './charts/bubbles.tsx';
import Bullet, { rows as bullet } from './charts/bullet.tsx';
import Burndown from './charts/burndown.tsx';
import BusyHours, { rows as busyHours } from './charts/busy-hours.tsx';
import Candles, { rows as candles } from './charts/candles.tsx';
import Donut, { rows as donut } from './charts/donut.tsx';
import Funnel, { rows as funnel } from './charts/funnel.tsx';
import Gauge, { rows as gauge } from './charts/gauge.tsx';
import Goal, { rows as goal } from './charts/goal.tsx';
import HowLong from './charts/how-long.tsx';
import Lines, { rows as lines } from './charts/lines.tsx';
import ManyPoints from './charts/many-points.tsx';
import NestedDonut, { rows as nestedDonut } from './charts/nested-donut.tsx';
import OverUnder, { rows as overUnder } from './charts/over-under.tsx';
import Radar, { rows as radar } from './charts/radar.tsx';
import Ranges, { rows as ranges } from './charts/ranges.tsx';
import Ranked, { rows as ranked } from './charts/ranked.tsx';
import Rings, { rows as rings } from './charts/rings.tsx';
import Sankey, { rows as sankey } from './charts/sankey.tsx';
import Scatter, { rows as scatter } from './charts/scatter.tsx';
import Shares, { rows as shares } from './charts/shares.tsx';
import Sparklines from './charts/sparklines.tsx';
import StackedArea, { rows as stackedArea } from './charts/stacked-area.tsx';
import Stages from './charts/stages.tsx';
import Sunburst, { rows as sunburst } from './charts/sunburst.tsx';
import Treemap, { rows as treemap } from './charts/treemap.tsx';
import TwoAxes, { rows as twoAxes } from './charts/two-axes.tsx';
import Waterfall, { rows as waterfall } from './charts/waterfall.tsx';
import Year from './charts/year.tsx';
import Zoom, { rows as zoom } from './charts/zoom.tsx';
import type { ChartName } from './chart-names.ts';

interface Shown {
  readonly Draw: ComponentType<{ data?: never }>;
  /** Rows the chart takes others in place of. A chart without them reads a history that is not made up again. */
  readonly rows?: readonly object[];
}
const shown = (Draw: unknown, rows?: readonly object[]): Shown => ({ Draw: Draw as Shown['Draw'], ...(rows && { rows }) });

export const CHARTS: Readonly<Record<ChartName, Shown>> = {
  bars: shown(Bars, bars), 'box-plot': shown(BoxPlot, boxPlot), bubbles: shown(Bubbles, bubbles), bullet: shown(Bullet, bullet), burndown: shown(Burndown), 'busy-hours': shown(BusyHours, busyHours), candles: shown(Candles, candles),
  donut: shown(Donut, donut), funnel: shown(Funnel, funnel), gauge: shown(Gauge, gauge), goal: shown(Goal, goal), 'how-long': shown(HowLong), lines: shown(Lines, lines),
  'many-points': shown(ManyPoints), 'nested-donut': shown(NestedDonut, nestedDonut), 'over-under': shown(OverUnder, overUnder), radar: shown(Radar, radar),
  ranges: shown(Ranges, ranges), ranked: shown(Ranked, ranked), rings: shown(Rings, rings), sankey: shown(Sankey, sankey), scatter: shown(Scatter, scatter),
  shares: shown(Shares, shares), sparklines: shown(Sparklines), 'stacked-area': shown(StackedArea, stackedArea), stages: shown(Stages), sunburst: shown(Sunburst, sunburst), treemap: shown(Treemap, treemap),
  'two-axes': shown(TwoAxes, twoAxes), waterfall: shown(Waterfall, waterfall), year: shown(Year), zoom: shown(Zoom, zoom),
};
