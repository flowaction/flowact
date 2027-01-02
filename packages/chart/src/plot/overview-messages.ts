/** Replaceable texts of `plotOverview`. The strip's window is named and read by the plot's `messages.zoom` and `messages.shown`. */
export interface OverviewMessages {
  /** The button that halves the part shown. */
  readonly zoomIn: string;
  /** The button that doubles it. */
  readonly zoomOut: string;
}

export const DEFAULT_OVERVIEW_MESSAGES: OverviewMessages = { zoomIn: 'Zoom in', zoomOut: 'Zoom out' };
