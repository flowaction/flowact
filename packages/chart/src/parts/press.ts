/**
 * What a press on a mark tells the app, the same shape for `createChart` and `createPlot`, so an app opens its own
 * screen from either. `R` is the row type the chart or the plot reads.
 */
export interface PressInfo<R> {
  /**
   * The series the mark belongs to: a plot series' id. Left out where one mark stands for every series at that
   * point, as a Chart `values` or `change` column does.
   */
  readonly series?: string;
  /** The mark's place among its series' points, as the data table lists them and `PlotItem.index` names it. */
  readonly index: number;
  /**
   * The row the mark was read from. Left out where the kind draws one mark from several rows or from none: a Chart
   * calendar day, histogram bin, change bucket or value bucket, a plot's sankey node, a heatmap cell no row names,
   * and a gauge.
   */
  readonly row?: R;
  /** The gesture: a `click` or a `keydown`. */
  readonly event: Event;
}

/**
 * What a menu asked for on a mark tells the app: what `onPress` tells about the mark, and where to draw the menu. The
 * same shape for `createChart` and `createPlot`. `event` is a `contextmenu` for a right click, a `touchend` for a long
 * press, or a `keydown` for Shift+F10; `preventDefault()` on it keeps the browser's menu from opening.
 */
export interface MarkMenuInfo<R> extends PressInfo<R> {
  /** The place in client pixels: under the pointer, or at the lower inline start corner of the keyboard cursor for a key. */
  readonly x: number;
  readonly y: number;
}
