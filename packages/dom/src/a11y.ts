/**
 * The three things a view owes a screen reader: rows in the page in the order they are on screen (WCAG 1.3.2), a
 * message read again when it is said again (WCAG 4.1.3), and the keys of what has focus (WCAG 2.1.1).
 */
import { activeIn } from './focus.ts';

/**
 * Puts `els` in that order in the page, each one before the next, and leaves the parent's other children where they
 * are. A view that recycles row elements hands them over in screen order, so a reader that walks the page meets the
 * rows the way they are drawn. The parent is the first element's; one somewhere else is left alone.
 *
 * The fewest elements move: the longest run already in rising order stays, so a settled list moves nothing and one
 * scroll step moves the one row it recycled. Moving every row after it instead was a long task on a slow machine
 * (`apps/demo/test/grid.test.mjs` "4x CPU wheel scroll on both axes has no long task, no slow page frame, no blank
 * frame" saw 16). The element holding focus does not move either: moving it blurs it, which would commit an open
 * editor. The others fall in place around it. Nor do those `stays` names, whose content would lose its scroll place:
 * the rest are ordered between them, unless they are out of order themselves.
 */
export function placeInOrder(els: Iterable<Element>, stays: (el: Element) => boolean = () => false): void {
  const want = [...els];
  const parent = want[0]?.parentElement;
  if (!parent) return;
  /** Where the parent holds each element now, read in one pass: the walk below asks the page for nothing. */
  const place = new Map<Element, number>();
  for (let i = 0, kids = parent.children; i < kids.length; i++) place.set(kids[i]!, i);
  const at = want.map((el) => (el.parentElement === parent ? place.get(el)! : -1));
  let fixed = want.flatMap((el, i) => (at[i]! >= 0 && stays(el) ? [i] : []));
  if (fixed.some((i, k) => k > 0 && at[fixed[k - 1]!]! > at[i]!)) fixed = [];
  const keep = new Set(fixed);
  for (let k = 0; k <= fixed.length; k++) {
    const [from, to] = [k ? fixed[k - 1]! : -1, fixed[k] ?? want.length];
    const [lo, hi] = [from < 0 ? -1 : at[from]!, to < want.length ? at[to]! : Infinity];
    for (const i of rising(at.slice(from + 1, to).map((p) => (p > lo && p < hi ? p : -1)))) keep.add(from + 1 + i);
  }
  const active = activeIn(parent);
  /** Walking from the end, the element the one in hand belongs before; null for the end of the parent. */
  let next: Element | null = null;
  for (let i = want.length - 1; i >= 0; i--) {
    const el = want[i]!;
    if (el.parentElement !== parent) continue;
    if (!keep.has(i) && !el.contains(active) && el.nextElementSibling !== next) parent.insertBefore(el, next);
    next = el;
  }
}

/** The places of a longest rising run in `xs`, passing over the -1 of an element this parent does not hold. */
function rising(xs: readonly number[]): readonly number[] {
  /** Per run length, the place in `xs` of the smallest value a run that long ends with. */
  const tail: number[] = [];
  const from = new Array<number>(xs.length).fill(-1);
  for (let i = 0; i < xs.length; i++) {
    if (xs[i]! < 0) continue;
    let lo = 0;
    let hi = tail.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[tail[mid]!]! < xs[i]!) lo = mid + 1;
      else hi = mid;
    }
    from[i] = lo > 0 ? tail[lo - 1]! : -1;
    tail[lo] = i;
  }
  const run: number[] = [];
  for (let i = tail.length ? tail[tail.length - 1]! : -1; i >= 0; i = from[i]!) run.push(i);
  return run;
}

/**
 * Says `text` in a live region. Writing the same text again is a new text node, which every engine makes, but a
 * reader that compares it with what it last read says nothing, so a repeat carries one zero-width space at its
 * end: it is read as nothing and drawn as nothing, and it is the difference the reader looks for. The space goes
 * away on the next repeat, so a message said over and over alternates and every one of them is read.
 *
 * An empty text clears the region without announcing anything.
 */
export function announce(region: Element, text: string): void {
  region.textContent = text && region.textContent === text ? `${text}\u200B` : text;
}

/**
 * Marks `el`, which holds items moved by key, as an area whose items take the keys. NVDA on Windows keeps the arrow
 * keys for itself on a focused button, except inside a toolbar: there it hands them over. So the area is a toolbar,
 * said as `word`. The roles inside are kept and can be read, and a reader's press still clicks. `application` also
 * hands the keys over, but hides what is inside it and turns a press into focus.
 */
export function keyArea(el: Element, word: string): void {
  el.setAttribute('role', 'toolbar');
  el.setAttribute('aria-roledescription', word);
}
