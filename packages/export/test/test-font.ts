/**
 * Test font generator: sfnt bytes built in code so no font file is committed. Each mapped character gets its own glyph
 * (ids in code point order after `.notdef`) with the given advance and no outline. A `glyf` font has a box `.notdef`
 * and `OS/2`, `post` and `name` tables: browser font sanitizers refuse an empty `glyf` or a font without them. Tables
 * follow the OpenType spec (https://learn.microsoft.com/en-us/typography/opentype/spec/otff and the per-table pages).
 */

export interface TestFontOptions {
  /** Advance width in font units per mapped character. */
  readonly widths: Readonly<Record<string, number>>;
  /** `.notdef` advance. Default 500. */
  readonly notdef?: number;
  /** Default 1000. */
  readonly unitsPerEm?: number;
  /** `glyf` (a `.notdef` box, other glyphs empty) or a `CFF ` table that holds only a CFF header. Default `glyf`. */
  readonly outline?: 'glyf' | 'cff';
  /** `cmap` subtable format. Default 4, which maps only the BMP. */
  readonly cmap?: 4 | 12;
  /** PostScript name (name ID 6). */
  readonly name?: string;
  /** Raw `cmap` table bytes in place of the generated one. */
  readonly cmapTable?: readonly number[];
  /** Advances of glyphs no character maps to, given ids after the mapped ones (for `GSUB` substitutes). */
  readonly unmapped?: readonly number[];
  /** More tables, as raw bytes by tag (`GSUB`, `GDEF`). */
  readonly tables?: Readonly<Record<string, readonly number[]>>;
}

const u16 = (...xs: number[]): number[] => xs.flatMap((x) => [(x >> 8) & 0xff, x & 0xff]);
const u32 = (...xs: number[]): number[] => xs.flatMap((x) => [...u16(x >>> 16), ...u16(x & 0xffff)]);

export function testFont(options: TestFontOptions): Uint8Array {
  const chars = Object.keys(options.widths).sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!);
  const cps = chars.map((c) => c.codePointAt(0)!);
  const advances = [options.notdef ?? 500, ...chars.map((c) => options.widths[c]!), ...(options.unmapped ?? [])];
  const n = advances.length;
  // Glyphs past the last change of advance share it and keep only a left side bearing, as in real monospaced tails.
  let metrics = n;
  while (metrics > 1 && advances[metrics - 1] === advances[metrics - 2]) metrics--;
  const cff = options.outline === 'cff';
  const tables: [string, number[]][] = [
    ['cmap', options.cmapTable ? [...options.cmapTable] : [...u16(0, 1, 3, options.cmap === 12 ? 10 : 1), ...u32(12), ...cmapSubtable(cps, options.cmap ?? 4)]],
    ['head', [...u32(0x10000, 0, 0, 0x5f0f3cf5), ...u16(0, options.unitsPerEm ?? 1000), ...new Array(30).fill(0), ...u16(1, 0)]],
    ['hhea', [...u32(0x10000), ...u16(800, -200 & 0xffff), ...new Array(26).fill(0), ...u16(metrics)]],
    ['hmtx', [...advances.slice(0, metrics).flatMap((a) => u16(a, 0)), ...u16(...new Array(n - metrics).fill(0))]],
    ['maxp', cff ? [...u32(0x5000), ...u16(n)] : [...u32(0x10000), ...u16(n, 4, 1, 0, 0, 1), ...new Array(16).fill(0)]],
  ];
  if (cff) tables.push(['CFF ', [1, 0, 4, 1]]);
  else {
    tables.push(
      ['glyf', [...u16(1, 0, 0, 400, 700, 3, 0), 1, 1, 1, 1, ...u16(0, 0, 400, 0, 0, 700, 0, -700 & 0xffff), 0, 0]],
      ['loca', u32(0, ...new Array(n).fill(36))],
      ['OS/2', [...u16(4, 0, 400, 5), ...new Array(54).fill(0), ...u16(0x40, Math.min(cps[0] ?? 0, 0xffff), Math.min(cps.at(-1) ?? 0, 0xffff), 800, -200 & 0xffff, 0, 800, 200), ...new Array(18).fill(0)]],
      ['post', [...u32(0x30000), ...new Array(28).fill(0)]],
    );
  }
  if (options.name !== undefined) {
    const s = u16(...[...options.name].map((c) => c.charCodeAt(0)));
    tables.push(['name', [...u16(0, 1, 18, 3, 1, 0x409, 6, s.length, 0), ...s]]);
  } else if (!cff) tables.push(['name', u16(0, 0, 6)]);
  for (const [tag, data] of Object.entries(options.tables ?? {})) tables.push([tag, [...data]]);
  return sfnt(cff ? 'OTTO' : '\0\x01\0\0', tables);
}

/** One segment per run of consecutive code points (glyphIdArray) in format 4; one group per character in format 12. */
function cmapSubtable(cps: readonly number[], format: 4 | 12): number[] {
  if (format === 12) {
    return [...u16(12, 0), ...u32(16 + 12 * cps.length, 0, cps.length), ...cps.flatMap((cp, i) => u32(cp, cp, i + 1))];
  }
  const runs: number[][] = [];
  for (const [i, cp] of cps.entries()) {
    if (cp > 0xffff) throw new RangeError('format 4 maps only the BMP');
    const last = runs.at(-1);
    if (last && cps[last.at(-1)!]! + 1 === cp) last.push(i);
    else runs.push([i]);
  }
  const segs = [...runs, []];
  const k = segs.length, ranges = 16 + 8 * k;
  const glyphIds: number[] = [];
  const rows = segs.map((run, s) => {
    if (run.length === 0) return { start: 0xffff, end: 0xffff, delta: 1, range: 0 };
    const start = cps[run[0]!]!, end = cps[run.at(-1)!]!;
    if (run.length === 1) return { start, end, delta: (run[0]! + 1 - start) & 0xffff, range: 0 };
    const range = ranges + 2 * glyphIds.length - (16 + 6 * k + 2 * s);
    glyphIds.push(...run.map((i) => i + 1));
    return { start, end, delta: 0, range };
  });
  const pow = 2 ** Math.floor(Math.log2(k));
  return [
    ...u16(4, ranges + 2 * glyphIds.length, 0, 2 * k, 2 * pow, Math.log2(pow), 2 * k - 2 * pow),
    ...u16(...rows.map((r) => r.end)), ...u16(0),
    ...u16(...rows.map((r) => r.start)),
    ...u16(...rows.map((r) => r.delta)),
    ...u16(...rows.map((r) => r.range)),
    ...u16(...glyphIds),
  ];
}

function sfnt(version: string, tables: readonly [string, number[]][], base = 0): Uint8Array {
  const sorted = [...tables].sort(([a], [b]) => (a < b ? -1 : 1));
  const dir = [...[...version].map((c) => c.charCodeAt(0)), ...u16(sorted.length, 0, 0, 0)];
  let offset = base + 12 + 16 * sorted.length;
  const body: number[] = [];
  for (const [tag, data] of sorted) {
    dir.push(...[...tag].map((c) => c.charCodeAt(0)), ...u32(0, offset, data.length));
    const padded = [...data, ...new Array((4 - (data.length % 4)) % 4).fill(0)];
    body.push(...padded);
    offset += padded.length;
  }
  return Uint8Array.from([...dir, ...body]);
}

/** TrueType Collection of the given faces, each face's tables kept with it. */
export function testCollection(faces: readonly TestFontOptions[]): Uint8Array {
  const header = 12 + 4 * faces.length;
  const parts: Uint8Array[] = [], offsets: number[] = [];
  let at = header;
  for (const face of faces) {
    offsets.push(at);
    const single = testFont(face), v = new DataView(single.buffer);
    const tables: [string, number[]][] = [];
    for (let i = 0; i < v.getUint16(4); i++) {
      const r = 12 + 16 * i, offset = v.getUint32(r + 8);
      tables.push([String.fromCharCode(...single.subarray(r, r + 4)), [...single.subarray(offset, offset + v.getUint32(r + 12))]]);
    }
    const rebased = sfnt(String.fromCharCode(...single.subarray(0, 4)), tables, at);
    parts.push(rebased);
    at += rebased.length;
  }
  return Uint8Array.from([...[...'ttcf'].map((c) => c.charCodeAt(0)), ...u32(0x10000, faces.length, ...offsets), ...parts.flatMap((p) => [...p])]);
}
