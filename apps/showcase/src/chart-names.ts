/** The charts by the question a reader brings, what each one is called, and its width in sixths of a row. The code of each is in src/charts. */
export const QUESTIONS = [
  { ask: 'How did it change?', charts: {
    'stacked-area': ['Where did the power come from today?', 'Stacked areas', 4],
    lines: ['Do more people cycle to work?', 'Lines', 2],
    zoom: ['How many came, and in which week?', 'Area with a zoom slider', 3],
    candles: ['Did the share go up this month?', 'Candlesticks with volume', 3],
    'two-axes': ['Does it rain less when it is warm?', 'Bars and a line on two axes', 3],
    sparklines: ['Is the shop doing well?', 'Sparklines in a table', 3],
  } },
  { ask: 'Which one is bigger?', charts: {
    bars: ['What sells on a Saturday?', 'Grouped bars', 3],
    ranked: ['Which city cycles most?', 'Ranked bars', 3],
    radar: ['Who has the better team?', 'Radar', 2],
    ranges: ['Where is it never cold?', 'Range bars', 2],
    'over-under': ['Is the pot growing?', 'Bars above and below zero', 2],
  } },
  { ask: 'What is it made of?', charts: {
    donut: ['Where does the pay go?', 'Donut', 2],
    treemap: ['What fills the phone?', 'Treemap', 4],
    sunburst: ['What is in the soup?', 'Sunburst', 2],
    shares: ['Who still watches TV?', 'Bars of shares', 2],
    'nested-donut': ['Is the power cleaner now?', 'Two rings', 2],
  } },
  { ask: 'Where does it go?', charts: {
    sankey: ['How does money move through a home?', 'Sankey', 6],
    waterfall: ['Where did the pay of May go?', 'Waterfall', 6],
    funnel: ['Where do buyers drop out?', 'Funnel', 3],
    stages: ['Where do repairs pile up?', 'Cumulative flow', 3],
  } },
  { ask: 'How is it spread?', charts: {
    'many-points': ['Can it draw 100,000 stars?', 'Scatter on a canvas', 3],
    'busy-hours': ['When is the café full?', 'Heatmap', 3],
    scatter: ['Which bird was that?', 'Scatter', 3],
    bubbles: ['Where is rent low and life good?', 'Bubbles', 3],
    year: ['Did I run enough?', 'Calendar heatmap', 4],
    'how-long': ['How long does a parcel take?', 'Histogram', 2],
    'box-plot': ['Which bakery is the quickest?', 'Box plot', 6],
  } },
  { ask: 'Are we there yet?', charts: {
    goal: ['Did we reach the goal?', 'Bars with a goal and a range', 2],
    burndown: ['Will the list be done in time?', 'Burndown', 4],
    bullet: ['Is the shop on plan?', 'Bullets', 2],
    rings: ['How was my day?', 'Radial bars', 2],
    gauge: ['Is the van charged?', 'Gauge', 2],
  } },
] as const satisfies readonly { ask: string; charts: Record<string, readonly [question: string, kind: string, columns: number]> }[];

type KeysOf<T> = T extends unknown ? keyof T : never;
export type ChartName = KeysOf<(typeof QUESTIONS)[number]['charts']>;
export const CHART_NAMES = QUESTIONS.flatMap(({ charts }) => Object.keys(charts)) as ChartName[];
