import type { BarMessages } from '../kinds/bar-messages.ts';
import type { BoxPlotMessages } from '../kinds/box-plot-messages.ts';
import type { BulletMessages } from '../kinds/bullet-messages.ts';
import type { CandlestickMessages } from '../kinds/candlestick-messages.ts';
import type { ErrorBarMessages } from '../kinds/error-bars-messages.ts';
import type { FunnelMessages } from '../kinds/funnel-messages.ts';
import type { GaugeMessages } from '../kinds/gauge-messages.ts';
import type { HeatmapMessages } from '../kinds/heatmap-messages.ts';
import type { HistogramMessages } from '../kinds/histogram-messages.ts';
import type { LineMessages } from '../kinds/line-messages.ts';
import type { PieMessages } from '../kinds/pie-messages.ts';
import type { RadarMessages } from '../kinds/radar-messages.ts';
import type { RadialMessages } from '../kinds/radial-messages.ts';
import type { RangeAreaMessages } from '../kinds/range-area-messages.ts';
import type { SankeyMessages } from '../kinds/sankey-messages.ts';
import type { ScatterMessages } from '../kinds/scatter-messages.ts';
import type { TreemapMessages } from '../kinds/treemap-messages.ts';
import type { WaterfallMessages } from '../kinds/waterfall-messages.ts';
import type { DrillMessages } from './drill-messages.ts';
import type { OverviewMessages } from './overview-messages.ts';
import type { ToolbarMessages } from './toolbar-messages.ts';

/**
 * The texts of the series kinds and of the toolbar, by kind, for a whole plot: what each of them has without `messages`
 * of its own, over its defaults. `treemap` is also for `sunburst`, and `radial` for every radial kind.
 */
export interface PlotPartMessages {
  readonly bar?: Partial<BarMessages> | undefined;
  readonly boxPlot?: Partial<BoxPlotMessages> | undefined;
  readonly bullet?: Partial<BulletMessages> | undefined;
  readonly candlestick?: Partial<CandlestickMessages> | undefined;
  readonly drill?: Partial<DrillMessages> | undefined;
  readonly errorBars?: Partial<ErrorBarMessages> | undefined;
  readonly funnel?: Partial<FunnelMessages> | undefined;
  readonly gauge?: Partial<GaugeMessages> | undefined;
  readonly heatmap?: Partial<HeatmapMessages> | undefined;
  readonly histogram?: Partial<HistogramMessages> | undefined;
  readonly line?: Partial<LineMessages> | undefined;
  readonly pie?: Partial<PieMessages> | undefined;
  readonly radar?: Partial<RadarMessages> | undefined;
  readonly radial?: Partial<RadialMessages> | undefined;
  readonly rangeArea?: Partial<RangeAreaMessages> | undefined;
  readonly sankey?: Partial<SankeyMessages> | undefined;
  readonly scatter?: Partial<ScatterMessages> | undefined;
  readonly overview?: Partial<OverviewMessages> | undefined;
  readonly toolbar?: Partial<ToolbarMessages> | undefined;
  readonly treemap?: Partial<TreemapMessages> | undefined;
  readonly waterfall?: Partial<WaterfallMessages> | undefined;
}
