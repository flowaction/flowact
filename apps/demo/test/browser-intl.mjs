// Date and time text as the browser under test writes it. Engines differ: WebKit writes "Mar 8, 2026 at 6:00 AM" where
// Chrome and Firefox write "Mar 8, 2026, 6:00 AM", WebKit and Firefox name Persian months that Chrome numbers, and
// WebKit writes "Mon 9" where Chrome writes "9 Mon". Expected text comes from the same browser, not from Node.

/** `fn(arg)` run in a blank page of `browser`, for its Intl. */
export async function inBrowser(browser, fn, arg) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(fn, arg);
  } finally {
    await page.close();
  }
}

/**
 * A function that turns Chrome-written text with a date and its time, from `format` or a range across days, a string or
 * a RegExp written against it, into the text the Intl of `browser` writes. Not for a range within one day, which writes
 * the date once and joins it to the times as `formatRange` does.
 */
export async function intlText(browser) {
  const join = await inBrowser(browser, () => {
    const parts = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).formatToParts(0);
    return parts[parts.findIndex((p) => p.type === 'year') + 1].value;
  });
  const local = (s) => s.replace(/(\d{4}), (?=\d{1,2}:\d\d)/g, `$1${join}`);
  return (text) => (text instanceof RegExp ? new RegExp(local(text.source), text.flags) : local(text));
}
