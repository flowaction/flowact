/**
 * The Unicode Bidirectional Algorithm (UAX #9 revision 52, Unicode 18.0.0) for one line of text: paragraph level
 * (P2, P3), explicit levels (X1 to X10), weak, neutral and implicit types (W1 to I2), line levels (L1), reordering (L2)
 * and mirroring (L4). Each call treats its text as a paragraph laid out on one line, as one scene text line is. Written
 * from https://www.unicode.org/reports/tr9/tr9-52.html and the UCD tables in `./unicode/` only. No bidi library code
 * was read.
 */
import { bidiBrackets } from './unicode/bidi-brackets.ts';
import { type BidiClass, bidiClass } from './unicode/bidi-class.ts';
import { bidiMirroring } from './unicode/bidi-mirroring.ts';

const MAX_DEPTH = 125;

const isIsolate = (t: BidiClass): boolean => t === 'LRI' || t === 'RLI' || t === 'FSI';
/** X9: removed from the paragraph after explicit levels; their level is the previous character's. */
const isRemoved = (t: BidiClass): boolean => t === 'BN' || t === 'LRE' || t === 'RLE' || t === 'LRO' || t === 'RLO' || t === 'PDF';
const isNeutral = (t: BidiClass): boolean => t === 'B' || t === 'S' || t === 'WS' || t === 'ON' || t === 'PDI' || isIsolate(t);
/** N0 and N1 read numbers as R. */
const strong = (t: BidiClass): BidiClass => (t === 'EN' || t === 'AN' ? 'R' : t);

/** The two bracket pairs that are canonical equivalents (BD16). */
const canonical = (cp: number): number => (cp === 0x2329 ? 0x3008 : cp === 0x232a ? 0x3009 : cp);

let closers: Map<number, number> | undefined;
/** Bidi_Paired_Bracket_Type Close: closing bracket to its opening bracket. */
function closing(cp: number): number | undefined {
  closers ??= new Map([...bidiBrackets()].map(([open, close]) => [close, open]));
  return closers.get(cp);
}

export interface BidiLine {
  /** Paragraph embedding level: 0 left to right, 1 right to left. */
  readonly level: 0 | 1;
  /** Resolved level of each code point after L1. A character X9 removes takes the level of the one before it. */
  readonly levels: Uint8Array;
}

/**
 * Resolved levels of `codePoints` laid out as one line. `direction` sets the paragraph level, `'auto'` takes it from
 * the first strong character (P2, P3), or from `fallback` when there is none (HL1). A paragraph separator ends a
 * paragraph (P1); each paragraph after it resolves on its own, with `'auto'` deciding again.
 */
export function bidiLevels(codePoints: readonly number[], direction: 'ltr' | 'rtl' | 'auto', fallback: 'ltr' | 'rtl' = 'ltr'): BidiLine {
  const n = codePoints.length;
  const original = codePoints.map(bidiClass);
  const levels = new Uint8Array(n);
  let first: 0 | 1 | undefined, start = 0;
  do {
    const end = original.indexOf('B', start) + 1 || n;
    const level = paragraph(codePoints, original, levels, start, end, direction, fallback);
    first ??= level;
    start = end;
  } while (start < n);
  return { level: first!, levels };
}

/** Isolate initiator to its matching PDI and back (BD9), within one paragraph. */
function matchIsolates(types: readonly BidiClass[], start: number, end: number): Map<number, number> {
  const match = new Map<number, number>();
  const open: number[] = [];
  for (let i = start; i < end; i++) {
    if (isIsolate(types[i]!)) open.push(i);
    else if (types[i] === 'PDI' && open.length) {
      const at = open.pop()!;
      match.set(at, i).set(i, at);
    }
  }
  return match;
}

/** P2 and P3 over [start, end), skipping isolates: 1 for a first strong R or AL, 0 for L, `undefined` for none. */
function firstStrong(types: readonly BidiClass[], match: ReadonlyMap<number, number>, start: number, end: number): 0 | 1 | undefined {
  for (let i = start; i < end; i++) {
    const t = types[i]!;
    if (t === 'L') return 0;
    if (t === 'R' || t === 'AL') return 1;
    if (isIsolate(t)) {
      const pdi = match.get(i);
      if (pdi === undefined) return undefined;
      i = pdi;
    }
  }
  return undefined;
}

/** P2 and P3 over the first paragraph of `codePoints`. */
function paragraphLevel(codePoints: readonly number[]): 0 | 1 | undefined {
  const types = codePoints.map(bidiClass);
  const end = types.indexOf('B') + 1 || types.length;
  return firstStrong(types, matchIsolates(types, 0, end), 0, end);
}

/** Whether the first paragraph of `codePoints` has a strong character outside isolates, which sets its direction (P2). */
export function hasStrong(codePoints: readonly number[]): boolean {
  return paragraphLevel(codePoints) !== undefined;
}

/**
 * The direction an element with `dir="auto"` shows `text` in: that of its first strong letter outside isolates (P2,
 * P3), `'ltr'` when it has none, as Chrome, Firefox and WebKit resolve it.
 */
export function textDirection(text: string): 'ltr' | 'rtl' {
  return paragraphLevel(Array.from(text, (ch) => ch.codePointAt(0)!)) === 1 ? 'rtl' : 'ltr';
}

interface Entry {
  readonly level: number;
  readonly override: 'L' | 'R' | null;
  readonly isolate: boolean;
}

function paragraph(codePoints: readonly number[], original: readonly BidiClass[], levels: Uint8Array, start: number, end: number, direction: 'ltr' | 'rtl' | 'auto', fallback: 'ltr' | 'rtl'): 0 | 1 {
  const match = matchIsolates(original, start, end);
  const level: 0 | 1 = direction === 'rtl' ? 1 : direction === 'ltr' ? 0 : (firstStrong(original, match, start, end) ?? (fallback === 'rtl' ? 1 : 0));
  const types = original.slice();

  // X1 to X8: explicit levels.
  const stack: Entry[] = [{ level, override: null, isolate: false }];
  let overflowIsolates = 0, overflowEmbeddings = 0, validIsolates = 0;
  for (let i = start; i < end; i++) {
    const t = original[i]!, top = stack.at(-1)!;
    const next = (rtl: boolean): number => (rtl ? (top.level + 1) | 1 : (top.level + 2) & ~1);
    levels[i] = top.level;
    if (t === 'RLE' || t === 'LRE' || t === 'RLO' || t === 'LRO') {
      const to = next(t === 'RLE' || t === 'RLO');
      if (to <= MAX_DEPTH && overflowIsolates === 0 && overflowEmbeddings === 0) {
        stack.push({ level: to, override: t === 'RLO' ? 'R' : t === 'LRO' ? 'L' : null, isolate: false });
      } else if (overflowIsolates === 0) overflowEmbeddings++;
    } else if (isIsolate(t)) {
      if (top.override) types[i] = top.override;
      const pdi = match.get(i) ?? end;
      const to = next(t === 'RLI' || (t === 'FSI' && firstStrong(original, match, i + 1, pdi) === 1));
      if (to <= MAX_DEPTH && overflowIsolates === 0 && overflowEmbeddings === 0) {
        validIsolates++;
        stack.push({ level: to, override: null, isolate: true });
      } else overflowIsolates++;
    } else if (t === 'PDI') {
      if (overflowIsolates > 0) overflowIsolates--;
      else if (validIsolates > 0) {
        overflowEmbeddings = 0;
        while (!stack.at(-1)!.isolate) stack.pop();
        stack.pop();
        validIsolates--;
      }
      const e = stack.at(-1)!;
      levels[i] = e.level;
      if (e.override) types[i] = e.override;
    } else if (t === 'PDF') {
      if (overflowIsolates > 0) {
        // Inside an overflow isolate: ignored.
      } else if (overflowEmbeddings > 0) overflowEmbeddings--;
      else if (!top.isolate && stack.length >= 2) stack.pop();
    } else if (t === 'B') {
      levels[i] = level;
    } else if (t !== 'BN' && top.override) {
      types[i] = top.override;
    }
  }

  // X9 and X10: level runs of the characters left, joined into isolating run sequences. sos and eos read the
  // explicit levels, before any sequence resolves.
  const explicit = levels.slice();
  const kept: number[] = [];
  for (let i = start; i < end; i++) if (!isRemoved(original[i]!)) kept.push(i);
  const runs: number[][] = [];
  const runOf = new Map<number, number>();
  kept.forEach((i, k) => {
    if (k === 0 || levels[i] !== levels[kept[k - 1]!]) runs.push([]);
    runs.at(-1)!.push(i);
    runOf.set(i, runs.length - 1);
  });
  const position = new Map(kept.map((i, k) => [i, k]));
  for (const run of runs) {
    if (original[run[0]!] === 'PDI' && match.has(run[0]!)) continue;
    const seq = [...run];
    for (let last = seq.at(-1)!; isIsolate(original[last]!) && match.has(last); last = seq.at(-1)!) seq.push(...runs[runOf.get(match.get(last)!)!]!);
    const firstAt = position.get(seq[0]!)!, lastAt = position.get(seq.at(-1)!)!;
    const before = firstAt > 0 ? explicit[kept[firstAt - 1]!]! : level;
    const after = lastAt < kept.length - 1 && !isIsolate(original[seq.at(-1)!]!) ? explicit[kept[lastAt + 1]!]! : level;
    const own = explicit[seq[0]!]!;
    resolve(codePoints, types, levels, seq, own, Math.max(before, own) % 2 ? 'R' : 'L', Math.max(after, own) % 2 ? 'R' : 'L');
  }

  // Removed characters take the level of the character before them.
  for (let i = start; i < end; i++) if (isRemoved(original[i]!)) levels[i] = i > start ? levels[i - 1]! : level;

  // L1: separators, and white space and isolate controls before them or at the line end, go to the paragraph level.
  for (let i = end - 1, trailing = true; i >= start; i--) {
    const t = original[i]!;
    if (t === 'S' || t === 'B') {
      levels[i] = level;
      trailing = true;
    } else if (trailing && (t === 'WS' || isIsolate(t) || t === 'PDI' || isRemoved(t))) levels[i] = level;
    else trailing = false;
  }
  return level;
}

/** W1 to I2 over one isolating run sequence `seq` (indices in logical order) at embedding level `own`. */
function resolve(codePoints: readonly number[], types: BidiClass[], levels: Uint8Array, seq: readonly number[], own: number, sos: BidiClass, eos: BidiClass): void {
  const t = seq.map((i) => types[i]!);
  const before = t.slice();
  const len = t.length;
  const e: BidiClass = own % 2 ? 'R' : 'L';

  // W1: a nonspacing mark takes the type before it, ON after an isolate control.
  for (let k = 0; k < len; k++) if (t[k] === 'NSM') t[k] = k === 0 ? sos : isIsolate(t[k - 1]!) || t[k - 1] === 'PDI' ? 'ON' : t[k - 1]!;
  // W2 and W3: a European number after Arabic letters is an Arabic number; AL becomes R.
  for (let k = 0, last = sos; k < len; k++) {
    if (t[k] === 'L' || t[k] === 'R' || t[k] === 'AL') last = t[k]!;
    else if (t[k] === 'EN' && last === 'AL') t[k] = 'AN';
  }
  for (let k = 0; k < len; k++) if (t[k] === 'AL') t[k] = 'R';
  // W4: one separator between two numbers of a kind joins them.
  for (let k = 1; k < len - 1; k++) {
    if (t[k] === 'ES' && t[k - 1] === 'EN' && t[k + 1] === 'EN') t[k] = 'EN';
    else if (t[k] === 'CS' && (t[k - 1] === 'EN' || t[k - 1] === 'AN') && t[k + 1] === t[k - 1]) t[k] = t[k - 1]!;
  }
  // W5: terminators next to a European number join it.
  for (let k = 0; k < len; k++) {
    if (t[k] !== 'ET') continue;
    let j = k;
    while (j < len && t[j] === 'ET') j++;
    if ((k > 0 && t[k - 1] === 'EN') || (j < len && t[j] === 'EN')) t.fill('EN', k, j);
    k = j - 1;
  }
  // W6: separators and terminators left are neutral. W7: a European number after L is L.
  for (let k = 0; k < len; k++) if (t[k] === 'ES' || t[k] === 'ET' || t[k] === 'CS') t[k] = 'ON';
  for (let k = 0, last = sos; k < len; k++) {
    if (t[k] === 'L' || t[k] === 'R') last = t[k]!;
    else if (t[k] === 'EN' && last === 'L') t[k] = 'L';
  }

  // N0: bracket pairs (BD16) take the embedding direction, or the context direction when only it is inside.
  const pairs: [number, number][] = [];
  const open: [number, number][] = [];
  for (let k = 0; k < len; k++) {
    if (t[k] !== 'ON') continue;
    const cp = codePoints[seq[k]!]!;
    const close = bidiBrackets().get(cp);
    if (close !== undefined) {
      if (open.length === 63) {
        pairs.length = 0;
        break;
      }
      open.push([canonical(close), k]);
      continue;
    }
    const opener = closing(cp);
    if (opener === undefined) continue;
    const at = open.findLastIndex(([c]) => c === canonical(cp));
    if (at >= 0) {
      pairs.push([open[at]![1], k]);
      open.length = at;
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [o, c] of pairs) {
    let inside: BidiClass | undefined;
    for (let k = o + 1; k < c; k++) {
      const s = strong(t[k]!);
      if (s === e) {
        inside = e;
        break;
      }
      if (s === 'L' || s === 'R') inside = s;
    }
    if (!inside) continue;
    if (inside !== e) {
      let context = sos;
      for (let k = o - 1; k >= 0; k--) {
        const s = strong(t[k]!);
        if (s === 'L' || s === 'R') {
          context = s;
          break;
        }
      }
      inside = context === inside ? inside : e;
    }
    for (const k of [o, c]) {
      t[k] = inside;
      for (let m = k + 1; m < len && before[m] === 'NSM'; m++) t[m] = inside;
    }
  }

  // N1 and N2: a run of neutrals between two of one direction takes it, else the embedding direction.
  for (let k = 0; k < len; k++) {
    if (!isNeutral(t[k]!)) continue;
    let j = k;
    while (j < len && isNeutral(t[j]!)) j++;
    const lead = k > 0 ? strong(t[k - 1]!) : sos;
    const trail = j < len ? strong(t[j]!) : eos;
    t.fill(lead === trail ? lead : e, k, j);
    k = j - 1;
  }

  // I1 and I2.
  seq.forEach((i, k) => {
    const type = t[k]!;
    if (own % 2 === 0) levels[i] = own + (type === 'R' ? 1 : type === 'AN' || type === 'EN' ? 2 : 0);
    else levels[i] = own + (type === 'L' || type === 'EN' || type === 'AN' ? 1 : 0);
  });
}

/** L2: logical indices in visual order, left to right. */
export function visualOrder(levels: ArrayLike<number>): number[] {
  const order = Array.from({ length: levels.length }, (_, i) => i);
  let high = 0, lowOdd = Infinity;
  for (let i = 0; i < levels.length; i++) {
    high = Math.max(high, levels[i]!);
    if (levels[i]! % 2) lowOdd = Math.min(lowOdd, levels[i]!);
  }
  for (let level = high; level >= lowOdd; level--) {
    for (let i = 0; i < order.length; i++) {
      if (levels[order[i]!]! < level) continue;
      let j = i;
      while (j < order.length && levels[order[j]!]! >= level) j++;
      order.splice(i, j - i, ...order.slice(i, j).reverse());
      i = j;
    }
  }
  return order;
}

/** L4: the Bidi_Mirroring_Glyph of a character drawn at an odd level, or `undefined` when it has none. */
export const mirror = (codePoint: number): number | undefined => bidiMirroring().get(codePoint);
