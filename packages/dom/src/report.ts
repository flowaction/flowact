/**
 * Thrown values that can only be a mistake in code: the three the runtime raises for one. Everything else is how an
 * app refuses an edit, a `beforeCommit` hook's own `Error` and the suite's refusal classes included, and the view
 * answers it in the user's words.
 */
const FAULTS = new Set(['ReferenceError', 'SyntaxError', 'TypeError']);

/**
 * What a view does with an error it caught while saving an edit. A refusal stops here: the view says so and the
 * store is unchanged. A fault in code the app wrote, such as a field writer, an accessor, or a `beforeCommit` hook,
 * also goes to the page as an uncaught error, so the app's reporter sees it instead of only the word "refused".
 */
export function reportFault(error: unknown, view: Window | null | undefined): void {
  // Read the name off the value: `instanceof Error` is false for an error thrown in another document, which is
  // exactly the case this has to survive.
  const name = (error as { name?: unknown } | null)?.name;
  if (typeof name === 'string' && FAULTS.has(name)) view?.reportError(error);
}
