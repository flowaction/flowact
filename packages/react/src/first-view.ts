/** The host element of a view: on a server with `firstView` it holds the rows as a table, in a browser the view alone. */
import type { HTMLAttributes } from 'react';

/**
 * In a browser React is told the host has no text, so it leaves what is in there to the view, and that it may differ
 * from the server's. No HTML string is set there, which a page with Trusted Types would block.
 */
export function hostContent(first: unknown, html: () => string): HTMLAttributes<HTMLDivElement> {
  if (first && typeof document === 'undefined') return { dangerouslySetInnerHTML: { __html: html() } };
  return { children: '', ...(first ? { suppressHydrationWarning: true } : {}) };
}
