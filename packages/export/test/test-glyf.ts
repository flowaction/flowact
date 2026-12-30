/**
 * TrueType test font with outlines and composite glyphs, built in code so no font file is committed, and a reader of
 * single glyphs for comparing outlines. Written from the OpenType spec (https://learn.microsoft.com/en-us/typography/
 * opentype/spec/glyf, .../loca and the otff, cmap, head, hhea, hmtx, maxp pages).
 */
import { tableDirectory } from '../src/font.ts';

export interface TestComponent {
  readonly glyph: number;
  /** 16-bit offsets instead of 8-bit. */
  readonly words?: boolean;
  /** Number of F2Dot14 transform values: none, one scale, x and y scale, or a 2 by 2 matrix. */
  readonly transform?: 0 | 1 | 2 | 4;
}

export interface TestGlyph {
  /** Character `cmap` maps to this glyph; unmapped when absent. */
  readonly char?: string;
  readonly advance: number;
  readonly lsb?: number;
  /** Simple glyph: contours of on-curve points. */
  readonly contours?: readonly (readonly (readonly [number, number])[])[];
  /** Composite glyph: components, the last one followed by `instructions` when given. */
  readonly components?: readonly TestComponent[];
  readonly instructions?: readonly number[];
}

/** Hinting tables every glyf test font carries, so a subset can be checked to keep them. */
export const HINTING = { 'cvt ': [0, 40, 0, 80], fpgm: [0xb0, 1, 0x2c], prep: [0xb0, 0] } as const;

const u16 = (...xs: number[]): number[] => xs.flatMap((x) => [(x >> 8) & 0xff, x & 0xff]);
const u32 = (...xs: number[]): number[] => xs.flatMap((x) => [...u16(x >>> 16), ...u16(x & 0xffff)]);

function glyphData(g: TestGlyph): number[] {
  if (g.components) {
    const out = u16(0xffff, 0, 0, 0, 0);
    for (const [i, c] of g.components.entries()) {
      const last = i === g.components.length - 1;
      const t = c.transform ?? 0;
      const flags = (c.words ? 0x1 : 0) | 0x2 | (t === 1 ? 0x8 : t === 2 ? 0x40 : t === 4 ? 0x80 : 0) |
        (last ? (g.instructions ? 0x100 : 0) : 0x20);
      out.push(...u16(flags, c.glyph), ...(c.words ? u16(300, -20 & 0xffff) : [30, 0xec]), ...u16(...new Array(t).fill(0x4000)));
    }
    if (g.instructions) out.push(...u16(g.instructions.length), ...g.instructions);
    return out;
  }
  const contours = g.contours ?? [];
  if (contours.length === 0) return [];
  const points = contours.flat(), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const ends: number[] = [];
  for (const c of contours) ends.push((ends.at(-1) ?? -1) + c.length);
  const deltas = (vs: number[]): number[] => u16(...vs.map((x, i) => (x - (vs[i - 1] ?? 0)) & 0xffff));
  return [
    ...u16(contours.length, Math.min(...xs) & 0xffff, Math.min(...ys) & 0xffff, Math.max(...xs), Math.max(...ys)),
    ...u16(...ends, 0), ...new Array(points.length).fill(1), ...deltas(xs), ...deltas(ys),
  ];
}

/** Glyph 0 is `.notdef`. Short `loca`, `cmap` format 12, every glyph in `hmtx`. */
export function glyfTestFont(glyphs: readonly TestGlyph[]): Uint8Array {
  const data = glyphs.map((g) => {
    const d = glyphData(g);
    return d.length % 2 ? [...d, 0] : d;
  });
  const loca = [0];
  for (const d of data) loca.push(loca.at(-1)! + d.length);
  const mapped = glyphs.flatMap((g, id) => (g.char ? [[g.char.codePointAt(0)!, id] as const] : [])).sort((a, b) => a[0] - b[0]);
  const n = glyphs.length;
  return sfnt([
    ['cmap', [...u16(0, 1, 3, 10), ...u32(12), ...u16(12, 0), ...u32(16 + 12 * mapped.length, 0, mapped.length), ...mapped.flatMap(([cp, id]) => u32(cp, cp, id))]],
    ['head', [...u32(0x10000, 0, 0, 0x5f0f3cf5), ...u16(0, 1000), ...new Array(30).fill(0), ...u16(0, 0)]],
    ['hhea', [...u32(0x10000), ...u16(800, -200 & 0xffff), ...new Array(26).fill(0), ...u16(n)]],
    ['hmtx', glyphs.flatMap((g) => u16(g.advance, (g.lsb ?? 0) & 0xffff))],
    ['maxp', [...u32(0x10000), ...u16(n), ...new Array(26).fill(0)]],
    ['loca', u16(...loca.map((o) => o / 2))],
    ['glyf', data.flat()],
    ...Object.entries(HINTING).map(([tag, bytes]) => [tag, [...bytes]] as [string, number[]]),
  ]);
}

function sfnt(tables: readonly [string, number[]][]): Uint8Array {
  const sorted = [...tables].sort(([a], [b]) => (a < b ? -1 : 1));
  const dir = [...u32(0x10000), ...u16(sorted.length, 0, 0, 0)];
  const body: number[] = [];
  let offset = 12 + 16 * sorted.length;
  for (const [tag, data] of sorted) {
    dir.push(...[...tag].map((c) => c.charCodeAt(0)), ...u32(0, offset, data.length));
    const padded = [...data, ...new Array((4 - (data.length % 4)) % 4).fill(0)];
    body.push(...padded);
    offset += padded.length;
  }
  return Uint8Array.from([...dir, ...body]);
}

/** Bytes of one table of a face. */
export function tableBytes(bytes: Uint8Array, tag: string, face = 0): Uint8Array {
  const t = tableDirectory(bytes, face).get(tag);
  if (!t) throw new Error(`no '${tag}' table`);
  return bytes.subarray(t.offset, t.offset + t.length);
}

/** Outline bytes of glyph `g` through `loca` (either format) and `glyf`. */
export function glyphBytes(bytes: Uint8Array, g: number, face = 0): Uint8Array {
  const head = tableBytes(bytes, 'head', face), loca = tableBytes(bytes, 'loca', face), glyf = tableBytes(bytes, 'glyf', face);
  const lv = new DataView(loca.buffer, loca.byteOffset, loca.byteLength);
  const long = new DataView(head.buffer, head.byteOffset).getInt16(50) === 1;
  const at = (i: number): number => (long ? lv.getUint32(4 * i) : 2 * lv.getUint16(2 * i));
  return glyf.subarray(at(g), at(g + 1));
}

/** Left side bearing of glyph `g` from `hmtx`. */
export function leftSideBearing(bytes: Uint8Array, g: number, face = 0): number {
  const hhea = tableBytes(bytes, 'hhea', face), hmtx = tableBytes(bytes, 'hmtx', face);
  const metrics = new DataView(hhea.buffer, hhea.byteOffset).getUint16(34);
  return new DataView(hmtx.buffer, hmtx.byteOffset).getInt16(g < metrics ? 4 * g + 2 : 4 * metrics + 2 * (g - metrics));
}

/** Component glyph ids of a composite glyph, with their byte offsets in `d`. */
export function components(d: Uint8Array): { glyph: number; at: number }[] {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.length === 0 || v.getInt16(0) >= 0) return [];
  const out: { glyph: number; at: number }[] = [];
  let o = 10, flags: number;
  do {
    flags = v.getUint16(o);
    out.push({ glyph: v.getUint16(o + 2), at: o + 2 });
    const transform = flags & 0x8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0;
    o += 4 + (flags & 0x1 ? 4 : 2) + transform;
  } while (flags & 0x20);
  return out;
}
