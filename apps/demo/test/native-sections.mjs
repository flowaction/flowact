// Typing into the sections of a native date, time or date-and-time input (month, day, year, hour, minute, second and,
// on a 12-hour clock, AM/PM in en-US) in each test browser, and the other places where those inputs differ between the
// browsers (measured on Playwright's Firefox and WebKit builds and the installed Chrome on the test machine).
// Chrome and Firefox move to the next section once a two-digit section is full, Chrome keeps the year open for a fifth
// and sixth digit while Firefox moves on after four, and WebKit never moves on by itself (the user presses Tab, an arrow
// key or a separator). Chrome shows a 24-hour clock there; Firefox and WebKit show AM/PM.
import { browserName } from '../../../tools/browser-gate.mjs';

export const BROWSER = browserName();
const MOVES_ON = { chromium: { 2: true, 4: false }, firefox: { 2: true, 4: true }, webkit: { 2: false, 4: false } }[BROWSER];
const TWELVE_HOUR = BROWSER !== 'chromium';

/**
 * Shift+Tab stops from the next control back to the first section of a native date input: its three sections, the
 * group's toggle of the browser picker, which hides Chrome's picker button, and Firefox's own picker button,
 * which no CSS hides. WebKit's Shift+Tab out of a date input passes over the buttons before it.
 */
export const DATE_STOPS = { chromium: 4, firefox: 5, webkit: 3 }[BROWSER];
/** Tab stops of a native date input with the editor's date grid button, which hides Chrome's picker button. */
export const PICKED_DATE_STOPS = BROWSER === 'firefox' ? 4 : 3;
/** Arrow keys step a native time section by the input's `step` in Chrome; Firefox and WebKit step it by one. */
export const ARROWS_TAKE_STEP = BROWSER === 'chromium';
/** An hour typed into the 12-hour section of Firefox and WebKit keeps its AM or PM. */
export const TYPED_HOUR_KEEPS_HALF = TWELVE_HOUR;
/**
 * `focus()` on a native date input that had focus gives it back to the section it left in Chrome; Firefox and WebKit
 * focus its first section.
 */
export const FOCUS_KEEPS_SECTION = BROWSER === 'chromium';
/** Playwright's WebKit goes back in history on Backspace outside an editable field, a read-only input included. */
export const BACKSPACE_GOES_BACK = BROWSER === 'webkit';
/**
 * Enter in the AM/PM section of a native time input submits the form in Chrome and Firefox; WebKit submits from the
 * other sections only, so a WebKit user steps back a section first.
 */
export const ENTER_IN_HALF_SUBMITS = BROWSER !== 'webkit';
/** Firefox leaves a read-only native date or time input out of the Tab order, even with a tabindex. */
export const READ_ONLY_DATE_IN_TAB_ORDER = BROWSER !== 'firefox';

/** The sections of a time `HHMM` or `HHMMSS`, a 24-hour clock unless an `A` or `P` follows, as this browser shows them. */
function timeSections(text) {
  const [, hh, mm, ss, half] = text.match(/^(\d\d)(\d\d)(\d\d)?([AP]?)$/i);
  if (!TWELVE_HOUR) return [hh, mm, ss, half].filter(Boolean);
  const h = (Number(hh) % 12) + (/p/i.test(half) || (!half && Number(hh) >= 12) ? 12 : 0);
  return [String(h % 12 || 12).padStart(2, '0'), mm, ss, h >= 12 ? 'P' : 'A'].filter(Boolean);
}

/** The sections of en-US dates `MMDDYYYY` and of times (see `timeSections`), in order: `sections('07152026', '1030A')`. */
export const sections = (...texts) => texts.flatMap((t) => (/^\d{8}$/.test(t) ? [t.slice(0, 2), t.slice(2, 4), t.slice(4)] : timeSections(t)));

/**
 * The keys that type `sections` in order, each a full section (`'07'`, `'2026'`, `'A'`), with `move` pressed after a
 * section wherever the browser does not move on by itself: strings to type, arrays of keys to press. An empty last
 * section only moves past the one before it.
 */
export function sectionKeys(sections, move = 'Tab') {
  return sections.flatMap((s, i) => (i === sections.length - 1 || MOVES_ON[s.length] ? [s] : [s, [move]]));
}

/** Types `sections` into the focused native input, as `sectionKeys` gives them. */
export async function typeSections(tab, sections, move) {
  for (const k of sectionKeys(sections, move)) {
    if (Array.isArray(k)) for (const key of k) await tab.keyboard.press(key);
    else await tab.keyboard.type(k);
  }
}

/**
 * Presses Tab or Shift+Tab `key`. Chrome and WebKit go round through the document from the last or first control of
 * the page; Playwright's Firefox has no browser toolbar to pass through and keeps focus there, so a test tabbing round
 * the page stops. Where focus stays on the same control, the next `key` starts from the page's other end, except in a
 * native date or time input, where Firefox stops up to seven times (measured on a date-and-time input).
 */
export async function pressTab(tab, key = 'Tab') {
  if (BROWSER !== 'firefox') return tab.keyboard.press(key);
  // Counted from the control focused before the key, so a move by another key or a click starts a new count.
  await tab.evaluate(() => document.activeElement !== window.fsTabbedFrom && Object.assign(window, { fsTabbedFrom: document.activeElement, fsTabStay: 0 }));
  await tab.keyboard.press(key);
  await tab.evaluate((back) => {
    const el = document.activeElement;
    window.fsTabStay = el === window.fsTabbedFrom ? window.fsTabStay + 1 : 0;
    window.fsTabbedFrom = el;
    if (window.fsTabStay < (/^(date|time|datetime-local)$/.test(el.type) ? 7 : 1)) return;
    el.blur();
    getSelection().collapse(document.body, back ? document.body.childNodes.length : 0);
  }, key.startsWith('Shift'));
}
