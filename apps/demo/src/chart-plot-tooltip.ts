/**
 * Plot tooltip, vanilla. `axis`: hours logged per week by three teams, with the default tooltip, which lists every
 * team at the week under the pointer or the keyboard (Week 3 has no Test hours), and `plotHighlight`. `follow`: the same weeks with a
 * tooltip no pointer opens, which shows the week `axis` reports through `onTooltipItemChange` and `setTooltipItem`,
 * at the top of the plot, sorted by hours and without Test; it starts on Week 1 through `tooltipItem`. `item`: the
 * same bars with the item trigger beside the bar. `template`: two lines whose `tooltipContent` makes its own node.
 * `radar`: two quarters of delivery metrics on a polar plot. `bidi`: English and Hebrew stages and English and Arabic
 * teams, each starting with a digit, for the direction of each tooltip text. `?dir=rtl` mirrors them. `window.plots` holds the plots,
 * `window.changes` each tooltip item `axis` reported, `window.lit` each highlighted item, and `window.weeks` the rows.
 */
import { bar, createPlot, line, plotHighlight, plotTooltip, radar, type PlotItem } from '@flowact/chart';

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
const section = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

interface Week {
  readonly week: string;
  readonly design: number;
  readonly build: number;
  readonly test: number | null;
}

const weeks: Week[] = [
  { week: 'Week 1', design: 12, build: 30, test: 6 },
  { week: 'Week 2', design: 9, build: 34, test: 10 },
  { week: 'Week 3', design: 15, build: 28, test: null },
  { week: 'Week 4', design: 6, build: 38, test: 14 },
  { week: 'Week 5', design: 4, build: 25, test: 20 },
];
const teams = () => [bar<Week>({ id: 'design', value: 'design', label: 'Design' }), bar<Week>({ id: 'build', value: 'build', label: 'Build' }), bar<Week>({ id: 'test', value: 'test', label: 'Test' })];
const axes = { x: [{ field: 'week' as const, label: 'Week' }], y: [{ label: 'Hours' }] };
const metrics = [
  { metric: 'On-time tasks', q1: 82, q2: 91 },
  { metric: 'Throughput', q1: 24, q2: 31 },
  { metric: 'Utilization', q1: 68, q2: 74 },
  { metric: 'Test coverage', q1: 61, q2: 70 },
];

/** The template plot's content: the week and the hours of both lines together. */
function card(label: string, values: readonly (number | null)[]): HTMLElement {
  const el = document.createElement('div');
  el.className = 'tip-card';
  const total = values.reduce<number>((sum, v) => sum + (v ?? 0), 0);
  el.textContent = `${label}: ${total} hours in all`;
  return el;
}

const changes: (PlotItem | null)[] = [];
const lit: (PlotItem | null)[] = [];
performance.mark('fs:render-start');
const follow = createPlot(section('follow'), {
  label: 'Hours logged per week, following the first plot',
  dataset: weeks,
  ...axes,
  series: teams(),
  tooltip: plotTooltip({ trigger: 'none', position: 'plot', sort: 'descending', exclude: ['test'] }),
  tooltipItem: { series: 'design', index: 0 },
});
const plots = {
  axis: createPlot(section('axis'), {
    label: 'Hours logged per week',
    dataset: weeks,
    ...axes,
    series: teams(),
    tooltip: plotTooltip(),
    highlight: plotHighlight(),
    onHighlightChange: (item) => void lit.push(item),
    onTooltipItemChange: (item) => {
      changes.push(item);
      follow.setTooltipItem(item);
    },
  }),
  follow,
  item: createPlot(section('item'), {
    label: 'Hours logged per week, one bar at a time',
    dataset: weeks,
    ...axes,
    series: teams(),
    tooltip: plotTooltip({ trigger: 'item', position: 'item' }),
  }),
  template: createPlot(section('template'), {
    label: 'Build and test hours per week',
    dataset: weeks,
    ...axes,
    series: [line<Week>({ id: 'build', value: 'build', label: 'Build' }), line<Week>({ id: 'test', value: 'test', label: 'Test' })],
    tooltip: plotTooltip(),
    tooltipContent: (ctx) => card(ctx.label, ctx.rows.map((r) => r.values[0] ?? null)),
  }),
  bidi: createPlot(section('bidi'), {
    label: 'Reviews per stage, in two scripts',
    dataset: [
      { stage: '3 reviews', plan: 4, team: 6 },
      { stage: '3 סקירות', plan: 5, team: 3 },
    ],
    x: [{ field: 'stage' }],
    series: [bar({ id: 'plan', value: 'plan', label: '2nd team' }), bar({ id: 'team', value: 'team', label: '2 فريق' })],
    tooltip: plotTooltip(),
  }),
  radar: createPlot(section('radar'), {
    label: 'Delivery metrics by quarter',
    dataset: metrics,
    rotation: [{ field: 'metric', scale: 'point', label: 'Metric' }],
    series: [radar({ id: 'q1', value: 'q1', label: 'Quarter 1' }), radar({ id: 'q2', value: 'q2', label: 'Quarter 2' })],
    tooltip: plotTooltip(),
  }),
};
performance.mark('fs:first-render');
Object.assign(window, { plots, changes, lit, weeks });
