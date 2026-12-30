/**
 * Rows and budgets of the plot performance page (`chart-plot-perf.html`). Each kind's rows come from a fixed
 * pseudo-random sequence, so every load draws the same marks, and `variant` 1 gives rows of the same size with other
 * values, for the update measurement. Budgets are ms in Chrome at 1x and 4x CPU; `apps/demo/test/chart-plot-perf.test.mjs`
 * reads them from here.
 */

export type PerfKind = 'scatter' | 'line' | 'bar' | 'heatmap' | 'treemap' | 'sankey';
export const PERF_KINDS: readonly PerfKind[] = ['scatter', 'line', 'bar', 'heatmap', 'treemap', 'sankey'];
/** The kind the page draws without `?kind=`, whose first render budget is the page's `fs-budget-ms`. */
export const DEFAULT_KIND: PerfKind = 'bar';

export interface PerfBudget {
  /** First render, median of 3. */
  readonly first: number;
  readonly first4x: number;
  /** A `setDataset` of rows the same size, to the next frame. */
  readonly update: number;
  readonly update4x: number;
  /** The first pointer move after a draw, which builds the hit index. */
  readonly hoverFirst: number;
  readonly hoverFirst4x: number;
  /** The slowest of the next pointer moves over a 40 x 20 grid. */
  readonly hoverMove: number;
  readonly hoverMove4x: number;
}

/**
 * Twice the first measurement, rounded up to 10 ms (Chrome on 14 cores at load 22 to 32), and at 1x no more than the
 * starting first render value. A pointer move after the first
 * measured 0.1 to 1.8 ms; its budget is 4 ms at 1x and 16 ms at 4x, so it leaves most of a 16.7 ms frame.
 */
const budget = (first: number, first4x: number, update: number, update4x: number, hoverFirst: number, hoverFirst4x: number): PerfBudget => ({
  first,
  first4x,
  update,
  update4x,
  hoverFirst,
  hoverFirst4x,
  hoverMove: 4,
  hoverMove4x: 16,
});
export const PERF_BUDGETS: Readonly<Record<PerfKind, PerfBudget>> = {
  scatter: budget(170, 510, 90, 460, 50, 120),
  line: budget(50, 210, 30, 90, 40, 160),
  bar: budget(90, 370, 60, 200, 30, 80),
  heatmap: budget(100, 580, 120, 340, 20, 50),
  treemap: budget(150, 580, 120, 500, 20, 40),
  sankey: budget(150, 520, 120, 380, 20, 50),
};

/** Marks of each kind. */
export const SIZES = { scatter: 100_000, line: 100_000, bar: 10_000, heatmap: 100 * 100, treemap: 100 * 100, sankeyNodes: 1000, sankeyLinks: 5000 } as const;

export type PerfRow = Record<string, string | number | null>;

const sequence = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Two teams' points, half each: hours by progress, in a band around a curve. */
function scatterRows(random: () => number): PerfRow[] {
  return Array.from({ length: SIZES.scatter }, (_, i) => {
    const t = random() * 100;
    const team = i % 2;
    return { team, t, hours: Math.round(((team ? 50 : 15) + 0.5 * t + 20 * Math.sin((t + team * 30) / 9) + (random() - 0.5) * 24) * 10) / 10 };
  });
}

/** One random walk over evenly spaced x. */
function lineRows(random: () => number): PerfRow[] {
  let v = 50;
  return Array.from({ length: SIZES.line }, (_, i) => ({ t: i, open: (v = Math.max(0, v + (random() - 0.5) * 4)) }));
}

/** 10,000 days of two stacked series. */
function barRows(random: () => number): PerfRow[] {
  return Array.from({ length: SIZES.bar }, (_, i) => ({ day: `D${i + 1}`, done: 20 + Math.round(15 * Math.sin(i / 40) + random() * 6), open: 10 + Math.round(random() * 9) }));
}

/** 100 teams by 100 days. */
function heatmapRows(random: () => number): PerfRow[] {
  return Array.from({ length: SIZES.heatmap }, (_, i) => ({ team: `T${Math.floor(i / 100) + 1}`, day: `D${(i % 100) + 1}`, hours: Math.round(random() * 400) / 10 }));
}

/** 100 groups of 100 leaves. */
function treemapRows(random: () => number): PerfRow[] {
  return Array.from({ length: 100 }, (_, g) => [
    { id: `g${g}`, parent: null, name: `Group ${g + 1}`, hours: null },
    ...Array.from({ length: SIZES.treemap / 100 }, (_, k) => ({ id: `g${g}-${k}`, parent: `g${g}`, name: `Leaf ${k + 1}`, hours: Math.floor(random() * 100) + 1 })),
  ]).flat();
}

/** 10 columns of 100 nodes; 5,000 distinct links, each from a node to one in the next column. */
function sankeyRows(random: () => number): PerfRow[] {
  const columns = 10;
  const per = SIZES.sankeyNodes / columns;
  const rows: PerfRow[] = [];
  const seen = new Set<string>();
  // Every node gets a link in and out, so all 1,000 are drawn.
  for (let c = 0; c < columns - 1; c++)
    for (let k = 0; k < per; k++) {
      const key = `${c}-${k}>${c + 1}-${k}`;
      seen.add(key);
      rows.push({ from: `N${c}-${k}`, to: `N${c + 1}-${k}`, hours: 1 + Math.floor(random() * 20) });
    }
  while (rows.length < SIZES.sankeyLinks) {
    const c = Math.floor(random() * (columns - 1));
    const a = Math.floor(random() * per);
    const b = Math.floor(random() * per);
    const key = `${c}-${a}>${c + 1}-${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ from: `N${c}-${a}`, to: `N${c + 1}-${b}`, hours: 1 + Math.floor(random() * 20) });
  }
  return rows;
}

const MAKERS: Readonly<Record<PerfKind, (random: () => number) => PerfRow[]>> = {
  scatter: scatterRows,
  line: lineRows,
  bar: barRows,
  heatmap: heatmapRows,
  treemap: treemapRows,
  sankey: sankeyRows,
};

/** `kind`'s rows; `variant` 1 has the same size and other values. */
export const perfRows = (kind: PerfKind, variant: 0 | 1 = 0): PerfRow[] => MAKERS[kind](sequence(variant ? 4242 : 7));
