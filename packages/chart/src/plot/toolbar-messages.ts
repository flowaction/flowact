/** Replaceable texts of a plot toolbar. */
export interface ToolbarMessages {
  /** The toolbar's name, from the plot's name. */
  toolbar(plot: string): string;
}

export const DEFAULT_TOOLBAR_MESSAGES: ToolbarMessages = {
  toolbar: (plot) => `${plot} tools`,
};
