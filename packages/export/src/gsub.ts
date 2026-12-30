/**
 * Cursive joining for the PDF writer: the joining form of each character from Joining_Type (Unicode core
 * specification 18.0 section 9.2, rules R1 to R7 restated in logical order), and the glyphs the font's `GSUB` table
 * gives for those forms and for required and standard ligatures (lookup types 1, 4 and 7, with `GDEF` glyph classes
 * for the lookup flags). See https://www.unicode.org/versions/Unicode18.0.0/core-spec/chapter-9/,
 * https://learn.microsoft.com/en-us/typography/opentype/spec/gsub, .../chapter2 and .../gdef.
 */
import { type Font, tableDirectory } from './font.ts';
import { joiningType } from './unicode/joining-type.ts';

/** Joining form, named by the OpenType feature that selects its glyph. */
export type Form = 'isol' | 'init' | 'medi' | 'fina';

/** A glyph and the text it stands for; a ligature stands for the text of all its components. */
export interface Shaped {
  id: number;
  text: string;
}

const TRANSPARENT = /[\p{Mn}\p{Me}\p{Cf}]/u;

/** Joining_Type, with the characters ArabicShaping.txt leaves out resolved as its header says. */
function joining(cp: number): string {
  const t = joiningType(cp);
  return t !== 'X' ? t : TRANSPARENT.test(String.fromCodePoint(cp)) ? 'T' : 'U';
}

/**
 * The form of each code point of a line in logical order, null where Joining_Type is not R, L or D. Transparent
 * characters are skipped when looking for neighbours (R1); the preceding character stands on the right and the
 * following on the left, as the specification allows for logical order.
 */
export function joiningForms(cps: readonly number[]): (Form | null)[] {
  const types = cps.map(joining);
  const next = (i: number, step: number): string => {
    for (let j = i + step; j >= 0 && j < types.length; j += step) if (types[j] !== 'T') return types[j]!;
    return 'U';
  };
  return types.map((t, i) => {
    if (t !== 'R' && t !== 'L' && t !== 'D') return null;
    // Right join-causing is D, L or C; left join-causing is D, R or C (Table 9-4).
    const right = t !== 'L' && 'DLC'.includes(next(i, -1));
    const left = t !== 'R' && 'DRC'.includes(next(i, 1));
    return right && left ? 'medi' : right ? 'fina' : left ? 'init' : 'isol';
  });
}

// Unicode scripts that join cursively right to left, with their OpenType script tags.
const SCRIPTS: Record<string, string> = {
  Adlam: 'adlm', Arabic: 'arab', Chorasmian: 'chrs', Hanifi_Rohingya: 'rohg', Mandaic: 'mand', Manichaean: 'mani',
  Nko: 'nko ', Old_Uyghur: 'ougr', Psalter_Pahlavi: 'phlp', Sogdian: 'sogd', Syriac: 'syrc',
};
let scriptPatterns: [string, RegExp][] | undefined;

/** The OpenType script tag of a letter of a joining script, else null. Script names the engine lacks drop out. */
function scriptTag(cp: number): string | null {
  scriptPatterns ??= Object.entries(SCRIPTS).flatMap(([name, tag]): [string, RegExp][] => {
    try {
      return [[tag, new RegExp(`\\p{Script=${name}}`, 'u')]];
    } catch {
      return [];
    }
  });
  const ch = String.fromCodePoint(cp);
  return /\p{L}/u.test(ch) ? (scriptPatterns.find(([, re]) => re.test(ch))?.[0] ?? null) : null;
}

/**
 * Script tag per code point of a line: letters of a joining script carry their own, and transparent and join-causing
 * characters (marks, format controls, tatweel) take the tag before them. Null elsewhere.
 */
export function scriptTags(cps: readonly number[]): (string | null)[] {
  const out: (string | null)[] = [];
  for (const cp of cps) {
    const j = joining(cp);
    out.push(scriptTag(cp) ?? (j === 'T' || j === 'C' ? (out.at(-1) ?? null) : null));
  }
  return out;
}

/** Joining forms first, then the ligatures. Lookups run in `LookupList` order, each on the glyphs its feature covers. */
const FEATURES = ['isol', 'fina', 'medi', 'init', 'rlig', 'liga'];

interface Lookup {
  readonly flag: number;
  readonly single: Map<number, number>;
  /** By first component: the ligature glyph and the components after the first. */
  readonly ligatures: Map<number, { glyph: number; rest: number[] }[]>;
}

interface Gsub {
  /** Lookup indices by script tag, then feature tag, from each script's default language system. */
  readonly scripts: Map<string, Map<string, number[]>>;
  readonly lookups: Map<number, Lookup>;
  /** `GDEF` glyph class: 1 base, 2 ligature, 3 mark, 0 none. */
  readonly glyphClass: (glyph: number) => number;
}

const parsed = new WeakMap<Font, Gsub | null>();

/** The font's `GSUB` lookups for joining forms and ligatures, null when it has none or they do not parse. */
function gsub(font: Font): Gsub | null {
  if (!parsed.has(font)) {
    let out: Gsub | null = null;
    try {
      out = readGsub(font);
    } catch {}
    parsed.set(font, out);
  }
  return parsed.get(font)!;
}

function readGsub(font: Font): Gsub | null {
  const dir = tableDirectory(font.bytes, font.face);
  const t = dir.get('GSUB');
  if (!t) return null;
  const v = new DataView(font.bytes.buffer, font.bytes.byteOffset + t.offset, t.length);
  const u16 = (o: number): number => v.getUint16(o);
  const tag = (o: number): string => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  const list = (o: number, step: number): number[] => Array.from({ length: u16(o) }, (_, i) => o + 2 + step * i);

  const coverage = (o: number): number[] => {
    // Glyphs in coverage index order.
    if (u16(o) === 1) return list(o + 2, 2).map(u16);
    return list(o + 2, 6).flatMap((r) => Array.from({ length: u16(r + 2) - u16(r) + 1 }, (_, i) => u16(r) + i));
  };
  const featureList = u16(6), lookupList = u16(8);
  const features = list(featureList, 6).map((r) => ({ tag: tag(r), lookups: list(featureList + u16(r + 4) + 2, 2).map(u16) }));
  const scripts = new Map<string, Map<string, number[]>>();
  for (const r of list(u16(4), 6)) {
    const script = u16(4) + u16(r + 4), langSys = u16(script);
    if (!langSys) continue;
    const byFeature = new Map<string, number[]>();
    for (const f of list(script + langSys + 4, 2)) {
      const feature = features[u16(f)];
      if (feature && FEATURES.includes(feature.tag)) byFeature.set(feature.tag, [...(byFeature.get(feature.tag) ?? []), ...feature.lookups]);
    }
    scripts.set(tag(r), byFeature);
  }

  const lookups = new Map<number, Lookup>();
  for (const index of new Set([...scripts.values()].flatMap((m) => [...m.values()].flat()))) {
    const at = lookupList + u16(lookupList + 2 + 2 * index);
    const lookup: Lookup = { flag: u16(at + 2), single: new Map(), ligatures: new Map() };
    for (const s of list(at + 4, 2)) {
      let sub = at + u16(s), type = u16(at);
      if (type === 7) {
        type = u16(sub + 2);
        sub += v.getUint32(sub + 4);
      }
      const covered = coverage(sub + u16(sub + 2));
      if (type === 1) {
        covered.forEach((g, i) => {
          if (!lookup.single.has(g)) lookup.single.set(g, u16(sub) === 1 ? (g + v.getInt16(sub + 4)) & 0xffff : u16(sub + 6 + 2 * i));
        });
      } else if (type === 4) {
        covered.forEach((g, i) => {
          const set = sub + u16(sub + 6 + 2 * i);
          const ligs = lookup.ligatures.get(g) ?? [];
          for (const l of list(set, 2)) {
            const lig = set + u16(l);
            ligs.push({ glyph: u16(lig), rest: Array.from({ length: u16(lig + 2) - 1 }, (_, k) => u16(lig + 4 + 2 * k)) });
          }
          lookup.ligatures.set(g, ligs);
        });
      }
    }
    lookups.set(index, lookup);
  }

  let glyphClass = (_: number): number => 0;
  const gdef = dir.get('GDEF');
  if (gdef) {
    const d = new DataView(font.bytes.buffer, font.bytes.byteOffset + gdef.offset, gdef.length);
    const o = d.getUint16(4);
    if (o) {
      const classes = new Map<number, number>();
      if (d.getUint16(o) === 1) {
        const start = d.getUint16(o + 2);
        for (let i = 0; i < d.getUint16(o + 4); i++) classes.set(start + i, d.getUint16(o + 6 + 2 * i));
      } else {
        for (let i = 0; i < d.getUint16(o + 2); i++) {
          const r = o + 4 + 6 * i;
          for (let g = d.getUint16(r); g <= d.getUint16(r + 2); g++) classes.set(g, d.getUint16(r + 4));
        }
      }
      glyphClass = (g) => classes.get(g) ?? 0;
    }
  }
  return { scripts, lookups, glyphClass };
}

/** Lookups of `script`, falling back to `DFLT` when the font does not list the script. */
const forScript = (g: Gsub, script: string): Map<string, number[]> | undefined => g.scripts.get(script) ?? g.scripts.get('DFLT');

/** Whether the font has a `GSUB` feature for `form` in `script`. */
export function hasForm(font: Font, script: string, form: Form): boolean {
  const g = gsub(font);
  return !!g && !!forScript(g, script)?.get(form)?.length;
}

/**
 * Glyphs for one run of a joining script drawn with one font, in logical order: each character's nominal glyph, then
 * the font's lookups for its form and the ligatures. A character a ligature took in is null.
 */
export function shapeRun(font: Font, script: string, cps: readonly number[], forms: readonly (Form | null)[]): (Shaped | null)[] {
  const slots: (Shaped | null)[] = cps.map((cp) => ({ id: font.glyph(cp), text: String.fromCodePoint(cp) }));
  const g = gsub(font);
  const byFeature = g && forScript(g, script);
  if (!byFeature) return slots;
  const steps = [...byFeature].flatMap(([feature, indices]) => indices.map((index): [number, string] => [index, feature])).sort((a, b) => a[0] - b[0]);
  for (const [index, feature] of steps) {
    const lookup = g.lookups.get(index)!;
    const positional = feature !== 'rlig' && feature !== 'liga';
    // Flag bits 1, 2, 3 skip glyphs of GDEF class 1 (base), 2 (ligature), 3 (mark). Limit: mark attachment classes
    // and mark filtering sets (0xFF00, 0x10) are not read, so they skip nothing more; read them if a font needs it.
    const skip = (s: Shaped): boolean => {
      const c = g.glyphClass(s.id);
      return c > 0 && c < 4 && ((lookup.flag >> c) & 1) === 1;
    };
    slots.forEach((s, i) => {
      if (!s || skip(s) || (positional && forms[i] !== feature)) return;
      const single = lookup.single.get(s.id);
      if (single !== undefined) s.id = single;
      for (const lig of lookup.ligatures.get(s.id) ?? []) {
        const taken: number[] = [];
        for (let j = i + 1; j < slots.length && taken.length < lig.rest.length; j++) {
          const t = slots[j];
          if (!t || skip(t)) continue;
          if (t.id !== lig.rest[taken.length]) break;
          taken.push(j);
        }
        if (taken.length < lig.rest.length) continue;
        s.id = lig.glyph;
        for (const j of taken) {
          s.text += slots[j]!.text;
          slots[j] = null;
        }
        break;
      }
    });
  }
  return slots;
}
