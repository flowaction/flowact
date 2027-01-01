/** What the parts that take a `label` instead of `messages` say without one. */
export interface LabelMessages {
  /** Spinner. */
  loading: string;
  /** Breadcrumb. */
  breadcrumb: string;
  /** TypingIndicator. */
  typing: string;
  /** TableOfContents. */
  contents: string;
}
export const LABEL_MESSAGES: LabelMessages = { loading: 'Loading', breadcrumb: 'Breadcrumb', typing: 'Typing', contents: 'On this page' };
