/** The texts of a `GraphOptions.layout` that answers later, part of `GraphOptions.messages`. */
export interface GraphLayoutMessages {
  /** Shown and read while the graph waits for its layout, when that takes a moment. */
  readonly arranging: string;
  /** Read when the layout came after `arranging` was. */
  readonly arranged: string;
  /** Shown and read when the layout failed, with a `retry` button. */
  arrangeFailed(error: unknown): string;
  readonly retry: string;
}

export const DEFAULT_LAYOUT_MESSAGES: GraphLayoutMessages = {
  arranging: 'Arranging the graph…',
  arranged: 'The graph is arranged',
  arrangeFailed: (error) => `The graph could not be arranged: ${error instanceof Error ? error.message : String(error)}`,
  retry: 'Retry',
};
