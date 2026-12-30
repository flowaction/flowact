/**
 * Lays out one scene text: picks a font per character from a font list, measures with `hmtx` advances (no kerning or
 * GPOS; letters of a cursively joining script with the glyphs of their joining forms and ligatures from `GSUB`), wraps
 * at UAX #14 line break opportunities and, inside a part wider than the line, at `Intl.Segmenter` grapheme
 * boundaries, and cuts past the last allowed line with an ellipsis. Line breaking follows UAX #14 revision 57
 * (https://www.unicode.org/reports/tr14/tr14-57.html) with the UCD 18.0.0 tables only; no line break library code
 * was read.
 */
import type { Font } from './font.ts';
import { joiningForms, scriptTags, shapeRun } from './gsub.ts';
import { RTL_RANGES } from './scene.ts';
import { eastAsian } from './unicode/east-asian.ts';
import { lineBreak } from './unicode/line-break.ts';

export interface TextOptions {
  /** Font size in px. */
  readonly size: number;
  /** Line width in px. Without it the text is one line, unmeasured against any width. */
  readonly maxWidth?: number;
  /** Lines kept when wrapping. Text past the last one is cut at a grapheme and ends in an ellipsis. Default no limit. */
  readonly maxLines?: number;
  /** Locale for grapheme segmentation. Default the runtime's. */
  readonly locale?: string;
}

/** Characters drawn with one font. `font` is the index into the font list, `null` for a blank of missing glyphs. */
export interface TextRun {
  readonly font: number | null;
  readonly text: string;
  readonly width: number;
}

export interface TextLine {
  readonly text: string;
  /**
   * Sum of the run widths, in px. Above `maxWidth` only when the line is one grapheme wider than `maxWidth`, or only
   * the ellipsis and the ellipsis is wider: the renderer clips it, as CSS `text-overflow` does.
   */
  readonly width: number;
  readonly runs: readonly TextRun[];
}

/** A character no font in the list has, once per line it appears on. */
export interface MissingGlyph {
  readonly char: string;
  readonly codePoint: number;
  readonly line: number;
}

export interface TextLayout {
  readonly lines: readonly TextLine[];
  readonly missing: readonly MissingGlyph[];
  /** The text did not fit in `maxLines` and the last line ends in an ellipsis. */
  readonly ellipsis: boolean;
}

/**
 * Runs of U+0020 and of white space that is a control or a line or paragraph separator (tab, LF, CR, U+2028, ...).
 * Each run becomes one U+0020, as CSS `white-space: normal` collapses them. Spaces with their own width (U+3000,
 * U+2002, ...) and the no-break spaces are kept.
 */
const COLLAPSE = /(?:(?!\p{Zs})\p{White_Space}| )+/gu;
/** `\p{White_Space}` minus the no-break spaces U+00A0, U+2007 and U+202F. */
const TRAILING_SPACE = /(?:(?![\u00a0\u2007\u202f])\p{White_Space})+$/u;

interface Span {
  start: number;
  end: number;
  width: number;
}

export function layoutText(text: string, fonts: readonly Font[], options: TextOptions): TextLayout {
  const first = fonts[0];
  if (!first) throw new RangeError('layoutText needs at least one font');
  const { size, maxWidth, maxLines = Infinity } = options;
  if (!(maxLines === Infinity || (Number.isInteger(maxLines) && maxLines >= 1))) {
    throw new RangeError(`maxLines must be a positive integer, got ${maxLines}`);
  }
  const flat = text.replace(COLLAPSE, ' ').replace(/^ | $/g, '');
  const picks = new Map<number, { font: number | null; width: number }>();
  const pick = (cp: number): { font: number | null; width: number } => {
    let p = picks.get(cp);
    if (!p) {
      const i = fonts.findIndex((f) => f.glyph(cp) !== 0);
      const font = fonts[i] ?? first;
      p = { font: i < 0 ? null : i, width: (font.advance(i < 0 ? 0 : font.glyph(cp)) * size) / font.unitsPerEm };
      picks.set(cp, p);
    }
    return p;
  };
  /** Width of each code point; a joining script's letters take the advances of the glyphs `GSUB` gives them. */
  const widths = (s: string): number[] => {
    const cps: number[] = [], out: number[] = [];
    for (const ch of s) {
      const cp = ch.codePointAt(0)!;
      cps.push(cp);
      out.push(pick(cp).width);
    }
    if (!RTL.test(s)) return out;
    const forms = joiningForms(cps), tags = scriptTags(cps);
    for (let i = 0; i < cps.length; ) {
      const font = pick(cps[i]!).font, tag = tags[i];
      let j = i + 1;
      if (font !== null && tag) {
        while (j < cps.length && pick(cps[j]!).font === font && tags[j] === tag) j++;
        const f = fonts[font]!;
        shapeRun(f, tag, cps.slice(i, j), forms.slice(i, j)).forEach((g, n) => (out[i + n] = g ? (f.advance(g.id) * size) / f.unitsPerEm : 0));
      }
      i = j;
    }
    return out;
  };
  const widthOf = (s: string): number => {
    let w = 0, high = false;
    for (const ch of s) {
      const cp = ch.codePointAt(0)!;
      w += pick(cp).width;
      high ||= cp >= 0x590;
    }
    return high && RTL.test(s) ? widths(s).reduce((a, b) => a + b, 0) : w;
  };
  let segmenter: Intl.Segmenter | undefined;
  const graphemes = (s: string): Intl.Segments => (segmenter ??= new Intl.Segmenter(options.locale, { granularity: 'grapheme' })).segment(s);

  const spans = maxWidth === undefined ? [{ start: 0, end: flat.length, width: 0 }] : wrap(flat, maxWidth, maxLines, widths, widthOf, graphemes);
  const out: string[] = spans.slice(0, maxLines).map((s) => flat.slice(s.start, s.end));
  const ellipsis = spans.length > maxLines;
  if (ellipsis && maxWidth !== undefined) {
    const mark = first.glyph(0x2026) ? '\u2026' : '...';
    const room = maxWidth - widthOf(mark);
    let kept = '', width = 0;
    for (const { segment } of graphemes(flat.slice(spans[maxLines - 1]!.start))) {
      width += widthOf(segment);
      if (width > room) break;
      kept += segment;
    }
    out[maxLines - 1] = kept.replace(TRAILING_SPACE, '') + mark;
  }

  const missing: MissingGlyph[] = [];
  const lines = out.map((line, index): TextLine => {
    const runs: { font: number | null; text: string; width: number }[] = [];
    const seen = new Set<number>();
    const shaped = RTL.test(line) ? widths(line) : undefined;
    let width = 0, i = 0;
    for (const ch of line) {
      const cp = ch.codePointAt(0)!, p = pick(cp), w = shaped ? shaped[i++]! : p.width;
      width += w;
      const last = runs.at(-1);
      if (last && last.font === p.font) {
        last.text += ch;
        last.width += w;
      } else {
        runs.push({ font: p.font, text: ch, width: w });
      }
      if (p.font === null && !seen.has(cp)) {
        seen.add(cp);
        missing.push({ char: ch, codePoint: cp, line: index });
      }
    }
    return { text: line, width, runs };
  });
  return { lines, missing, ellipsis };
}

/**
 * Greedy line spans over UAX #14 break opportunities. White space at the end of a part (up to the next opportunity)
 * hangs: it is dropped where the line breaks and not counted against `maxWidth`. A part wider than the line breaks
 * between graphemes. Stops once a line past `limit` has begun.
 */
function wrap(text: string, maxWidth: number, limit: number, widths: (s: string) => number[], widthOf: (s: string) => number, graphemes: (s: string) => Intl.Segments): Span[] {
  const whole = widthOf(text);
  if (whole <= maxWidth) return [{ start: 0, end: text.length, width: whole }];
  // A wider text needs a second line unless it is one grapheme; with one line allowed, the first is then cut anyway.
  if (limit === 1) {
    const one = graphemes(text).containing(0)!.segment.length === text.length;
    return one ? [{ start: 0, end: text.length, width: whole }] : [{ start: 0, end: 0, width: 0 }, { start: 0, end: 0, width: 0 }];
  }
  const cps: number[] = [];
  for (const ch of text) cps.push(ch.codePointAt(0)!);
  const cw = widths(text), breakAt = breaker(cps);
  const lines: Span[] = [];
  let line: Span | undefined, gap = 0, at = 0, start = 0, end = 0, w = 0, space = 0;
  for (let i = 0; i < cps.length && lines.length < limit; i++) {
    const cp = cps[i]!;
    at += cp > 0xffff ? 2 : 1;
    if (hangs(cp)) space += cw[i]!;
    else {
      w += space + cw[i]!;
      space = 0;
      end = at;
    }
    if (!breakAt(i + 1)) continue;
    if (line && line.width + gap + w <= maxWidth) {
      line.end = end;
      line.width += gap + w;
    } else {
      if (line) lines.push(line);
      line = undefined;
      if (w <= maxWidth) line = { start, end, width: w };
      else {
        for (const { segment, index } of graphemes(text.slice(start, end))) {
          const gw = widthOf(segment), s = start + index, e = s + segment.length;
          if (line && line.width + gw <= maxWidth) {
            line.end = e;
            line.width += gw;
          } else {
            if (line) lines.push(line);
            line = { start: s, end: e, width: gw };
          }
        }
      }
    }
    gap = space;
    start = end = at;
    w = space = 0;
  }
  if (line) lines.push(line);
  if (lines.length === 0) lines.push({ start: 0, end: 0, width: 0 });
  return lines;
}

/** White space that hangs at a line end, after collapsing: U+0020 and the other space separators but the no-break ones. */
const hangs = (cp: number): boolean => cp === 0x20 || (cp > 0xff && cp !== 0x2007 && cp !== 0x202f && /\p{Zs}/u.test(String.fromCodePoint(cp)));

const RTL = new RegExp(`[${RTL_RANGES}]`, 'u');
const MARK = /[\p{Mn}\p{Mc}]/u, INITIAL = /\p{Pi}/u, FINAL = /\p{Pf}/u, PICTOGRAPHIC_UNASSIGNED = /(?=\p{Extended_Pictographic})\p{Cn}/u;
const HARD = new Set(['BK', 'CR', 'LF', 'NL']);
const AFTER_INITIAL = new Set(['sot', 'BK', 'CR', 'LF', 'NL', 'OP', 'QU', 'GL', 'SP', 'ZW']);
const BEFORE_FINAL = new Set(['SP', 'GL', 'WJ', 'CL', 'QU', 'CP', 'EX', 'IS', 'SY', 'BK', 'CR', 'LF', 'NL', 'ZW', 'eot']);
const BEFORE_HYPHEN = new Set(['sot', 'BK', 'CR', 'LF', 'NL', 'SP', 'ZW', 'CB', 'GL']);
const CLOSING = new Set(['CL', 'CP', 'EX', 'SY']);
const NO_BREAK_BEFORE = new Set(['BA', 'HH', 'HY', 'NS']);
const IDEOGRAPHIC = new Set(['ID', 'EB', 'EM']);
const AFTER_JL = new Set(['JL', 'JV', 'H2', 'H3']);
const KOREAN = new Set(['JL', 'JV', 'JT', 'H2', 'H3']);
const LETTER_OR_DIGIT = new Set(['AL', 'HL', 'NU']);

const ascii: string[] = [];
/** LB1: AI, SG and XX resolve to AL, SA to CM when Mn or Mc and AL otherwise, CJ to NS. */
function resolved(cp: number): string {
  if (cp < 0x80) return (ascii[cp] ??= resolve(cp));
  return resolve(cp);
}
function resolve(cp: number): string {
  const c = lineBreak(cp);
  if (c === 'AI' || c === 'SG' || c === 'XX') return 'AL';
  if (c === 'SA') return MARK.test(String.fromCodePoint(cp)) ? 'CM' : 'AL';
  return c === 'CJ' ? 'NS' : c;
}

/** {@link breaker} for every position of a text. */
export function lineBreaks(cps: readonly number[]): Uint8Array {
  const at = breaker(cps);
  return Uint8Array.from({ length: cps.length + 1 }, (_, i) => at(i));
}

/**
 * UAX #14 break opportunity at a position of a text, worked out when asked: position i is before code point i, the
 * result 0 for no break, 1 for a break opportunity, 2 for a mandatory break. Position 0 is the start of text (never a
 * break) and the last position the end of text (always a break). Default rules LB1 to LB31, no tailoring.
 */
function breaker(cps: readonly number[]): (i: number) => number {
  // LB9, LB10: a base takes the combining marks and ZWJs after it; a remaining one is AL with the properties of A.
  const units: { cls: string; cp: number; at: number; last: number }[] = [];
  cps.forEach((cp, i) => {
    const c = resolved(cp), base = units.at(-1);
    const mark = c === 'CM' || c === 'ZWJ';
    if (mark && base && !HARD.has(base.cls) && base.cls !== 'SP' && base.cls !== 'ZW') base.last = cp;
    else units.push({ cls: mark ? 'AL' : c, cp: mark ? 0x41 : cp, at: i, last: cp });
  });
  const cls = (k: number): string => (k < 0 ? 'sot' : k >= units.length ? 'eot' : units[k]!.cls);
  const ch = (k: number): string => String.fromCodePoint(units[k]!.cp);
  const wide = (k: number): boolean => k >= 0 && k < units.length && eastAsian(units[k]!.cp) === 'E';
  /** The last unit at or before k that is not SP. */
  const unspaced = (k: number): number => {
    while (k >= 0 && units[k]!.cls === 'SP') k--;
    return k;
  };
  /** Whether units up to k read NU (SY | IS)*. */
  const number = (k: number): boolean => {
    while (k >= 0 && (units[k]!.cls === 'SY' || units[k]!.cls === 'IS')) k--;
    return cls(k) === 'NU';
  };
  const alpha = (c: string): boolean => c === 'AL' || c === 'HL';
  const aksara = (k: number, as = true): boolean => k >= 0 && k < units.length && (units[k]!.cls === 'AK' || units[k]!.cp === 0x25cc || (as && units[k]!.cls === 'AS'));
  const rule = (j: number): number => {
    const a = cls(j - 1), b = cls(j);
    if (LETTER_OR_DIGIT.has(a) && LETTER_OR_DIGIT.has(b)) return 0; // LB23, LB25, LB28, no earlier rule applies to them
    if (a === 'BK') return 2; // LB4
    if (a === 'CR' && b === 'LF') return 0; // LB5
    if (a === 'CR' || a === 'LF' || a === 'NL') return 2;
    if (HARD.has(b) || b === 'SP' || b === 'ZW') return 0; // LB6, LB7
    const s = unspaced(j - 1), x = cls(s);
    if (x === 'ZW') return 1; // LB8
    if (units[j - 1]!.last === 0x200d) return 0; // LB8a
    if (a === 'WJ' || b === 'WJ' || a === 'GL') return 0; // LB11, LB12
    if (b === 'GL' && a !== 'SP' && a !== 'HY' && a !== 'HH') return 0; // LB12a
    if (CLOSING.has(b) || x === 'OP') return 0; // LB13, LB14
    if (x === 'QU' && INITIAL.test(ch(s)) && AFTER_INITIAL.has(cls(s - 1))) return 0; // LB15a
    if (b === 'QU' && FINAL.test(ch(j)) && BEFORE_FINAL.has(cls(j + 1))) return 0; // LB15b
    if (a === 'SP' && b === 'IS' && cls(j + 1) === 'NU') return 1; // LB15c
    if (b === 'IS') return 0; // LB15d
    if ((b === 'NS' && (x === 'CL' || x === 'CP')) || (b === 'B2' && x === 'B2')) return 0; // LB16, LB17
    if (a === 'SP') return 1; // LB18
    if ((b === 'QU' && !INITIAL.test(ch(j))) || (a === 'QU' && !FINAL.test(ch(j - 1)))) return 0; // LB19
    if (b === 'QU' && (!wide(j - 1) || !wide(j + 1))) return 0; // LB19a
    if (a === 'QU' && (!wide(j) || !wide(j - 2))) return 0;
    if (a === 'CB' || b === 'CB') return 1; // LB20
    if ((a === 'HY' || a === 'HH') && alpha(b) && BEFORE_HYPHEN.has(cls(j - 2))) return 0; // LB20a
    if (NO_BREAK_BEFORE.has(b) || a === 'BB') return 0; // LB21
    if ((a === 'HY' || a === 'HH') && cls(j - 2) === 'HL' && b !== 'HL') return 0; // LB21a
    if ((a === 'SY' && b === 'HL') || b === 'IN') return 0; // LB21b, LB22
    if ((alpha(a) && b === 'NU') || (a === 'NU' && alpha(b))) return 0; // LB23
    if ((a === 'PR' && IDEOGRAPHIC.has(b)) || (IDEOGRAPHIC.has(a) && b === 'PO')) return 0; // LB23a
    if (((a === 'PR' || a === 'PO') && alpha(b)) || (alpha(a) && (b === 'PR' || b === 'PO'))) return 0; // LB24
    if ((b === 'PO' || b === 'PR') && (((a === 'CL' || a === 'CP') && number(j - 2)) || number(j - 1))) return 0; // LB25
    if ((a === 'PO' || a === 'PR') && (b === 'NU' || (b === 'OP' && (cls(j + 1) === 'NU' || (cls(j + 1) === 'IS' && cls(j + 2) === 'NU'))))) return 0;
    if (b === 'NU' && (a === 'HY' || a === 'IS' || number(j - 1))) return 0;
    if (a === 'JL' && AFTER_JL.has(b)) return 0; // LB26
    if (((a === 'JV' || a === 'H2') && (b === 'JV' || b === 'JT')) || ((a === 'JT' || a === 'H3') && b === 'JT')) return 0;
    if ((KOREAN.has(a) && b === 'PO') || (a === 'PR' && KOREAN.has(b))) return 0; // LB27
    if (alpha(a) && alpha(b)) return 0; // LB28
    if ((a === 'AP' && aksara(j)) || (aksara(j - 1) && (b === 'VF' || b === 'VI'))) return 0; // LB28a
    if ((a === 'VI' && aksara(j - 2) && aksara(j, false)) || (aksara(j - 1) && aksara(j) && cls(j + 1) === 'VF')) return 0;
    if (a === 'IS' && alpha(b)) return 0; // LB29
    if (((alpha(a) || a === 'NU') && b === 'OP' && !wide(j)) || (a === 'CP' && !wide(j - 1) && (alpha(b) || b === 'NU'))) return 0; // LB30
    if (a === 'RI' && b === 'RI') {
      let k = j - 1;
      while (k >= 0 && units[k]!.cls === 'RI') k--;
      if ((j - 1 - k) % 2) return 0; // LB30a
    }
    if (b === 'EM' && (a === 'EB' || PICTOGRAPHIC_UNASSIGNED.test(ch(j - 1)))) return 0; // LB30b
    return 1; // LB31
  };
  const unitAt = new Int32Array(cps.length + 1).fill(-1);
  units.forEach((u, k) => (unitAt[u.at] = k));
  return (i) => (i >= cps.length ? 2 : i > 0 && unitAt[i]! > 0 ? rule(unitAt[i]!) : 0);
}
