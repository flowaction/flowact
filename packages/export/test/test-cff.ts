/**
 * Test CFF fonts built in code from Adobe Technical Note 5176 (CFF) and 5177 (Type 2 charstrings) and read back by
 * the small reader below, so no font file is committed.
 */

const OPS: Record<string, number | readonly number[]> = {
  hstem: 1, vstem: 3, rlineto: 5, callsubr: 10, return: 11, endchar: 14, hintmask: 19, rmoveto: 21, callgsubr: 29,
  add: [12, 10], drop: [12, 18],
};

/** Type 2 charstring: numbers are operands, strings are operators, arrays are raw bytes such as hintmask masks. */
export function cs(...parts: readonly (number | string | readonly number[])[]): Uint8Array {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === 'string') out.push(...[OPS[p]!].flat());
    else if (typeof p !== 'number') out.push(...p);
    else if (p >= -107 && p <= 107) out.push(p + 139);
    else if (p >= 108 && p <= 1131) out.push(((p - 108) >> 8) + 247, (p - 108) & 0xff);
    else if (p <= -108 && p >= -1131) out.push(((-p - 108) >> 8) + 251, (-p - 108) & 0xff);
    else out.push(28, (p >> 8) & 0xff, p & 0xff);
  }
  return Uint8Array.from(out);
}

const u16 = (x: number): number[] => [(x >> 8) & 0xff, x & 0xff];
const int5 = (x: number): number[] => [29, (x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff];
const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const op = (o: number): number[] => (o >= 1200 ? [12, o - 1200] : [o]);

function index(items: readonly (readonly number[] | Uint8Array)[]): number[] {
  if (items.length === 0) return [0, 0];
  const offsets = [1];
  for (const it of items) offsets.push(offsets.at(-1)! + it.length);
  return [...u16(items.length), 4, ...offsets.flatMap((o) => [...int5(o).slice(1)]), ...items.flatMap((it) => [...it])];
}

export interface TestCff {
  readonly cid?: boolean;
  /** Charstring per glyph, `.notdef` first. */
  readonly charStrings: readonly Uint8Array[];
  readonly globalSubrs?: readonly Uint8Array[];
  /** Local Subrs per Font DICT; a name-keyed font has one. */
  readonly localSubrs?: readonly (readonly Uint8Array[])[];
  /** Font DICT per glyph of a CID-keyed font, written as FDSelect format 3. */
  readonly fdSelect?: readonly number[];
}

/**
 * CFF table. Name-keyed: FullName 'Test Font', glyph names g1, g2, ... in a format 0 charset. CID-keyed: ROS Test-Order-0,
 * CIDs 2, 4, 6, ... in a format 0 charset (not identity, so the subset must rewrite it) and Font DICTs named FD0, FD1, ...
 */
export function testCff(o: TestCff): Uint8Array {
  const n = o.charStrings.length, locals = o.localSubrs ?? [[]];
  const strings = o.cid ? ['Test Font', 'Test', 'Order', ...locals.map((_, i) => `FD${i}`)] : ['Test Font', ...o.charStrings.slice(1).map((_, i) => `g${i + 1}`)];
  const privates = locals.map((subrs) => {
    const dict = [139, 20, ...(subrs.length ? [...int5(8), 19] : [])]; // defaultWidthX 0, Subrs right after the DICT
    return { size: dict.length, bytes: [...dict, ...(subrs.length ? index(subrs) : [])] };
  });
  const charset = [0, ...o.charStrings.slice(1).flatMap((_, i) => u16(o.cid ? 2 * (i + 1) : 392 + i))];
  const runs: number[] = [];
  (o.fdSelect ?? []).forEach((fd, g) => { if (g === 0 || fd !== o.fdSelect![g - 1]) runs.push(...u16(g), fd); });
  const fdSelect = o.cid ? [3, ...u16(runs.length / 3), ...runs, ...u16(n)] : [];
  const charStrings = index(o.charStrings);
  const top = (at: Record<string, number>): number[] => o.cid
    ? [...int5(392), ...int5(393), 139, 12, 30, ...int5(391), 2, ...int5(n), ...op(1234), ...int5(at.charset!), 15,
      ...int5(at.charStrings!), 17, ...int5(at.fdArray!), ...op(1236), ...int5(at.fdSelect!), ...op(1237)]
    : [...int5(391), 2, ...int5(at.charset!), 15, ...int5(at.charStrings!), 17, ...int5(privates[0]!.size), ...int5(at.privates!), 18];
  const fdArray = (at: number): number[] => o.cid
    ? index(privates.map((p, i) => { const d = [...int5(394 + i), ...op(1238), ...int5(p.size), ...int5(at), 18]; at += p.bytes.length; return d; }))
    : [];
  const head = (at: Record<string, number>): number[] =>
    [1, 0, 4, 4, ...index([ascii('TestCFF')]), ...index([top(at)]), ...index(strings.map(ascii)), ...index(o.globalSubrs ?? [])];
  const at: Record<string, number> = { charset: 0, fdSelect: 0, charStrings: 0, fdArray: 0, privates: 0 };
  at.charset = head(at).length;
  at.fdSelect = at.charset + charset.length;
  at.charStrings = at.fdSelect + fdSelect.length;
  at.fdArray = at.charStrings + charStrings.length;
  at.privates = at.fdArray + fdArray(0).length;
  return Uint8Array.from([...head(at), ...charset, ...fdSelect, ...charStrings, ...fdArray(at.privates), ...privates.flatMap((p) => p.bytes)]);
}

/** The font with each face's `CFF ` table record pointed at the given CFF bytes, appended at the end. */
export function withCff(font: Uint8Array, cffs: readonly (Uint8Array | undefined)[]): Uint8Array {
  const v = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const faces = v.getUint32(0) === 0x74746366 ? cffs.map((_, i) => v.getUint32(12 + 4 * i)) : [0];
  const out = [...font];
  cffs.forEach((cff, i) => {
    if (!cff) return;
    const dir = faces[i]!;
    for (let r = dir + 12; r < dir + 12 + 16 * v.getUint16(dir + 4); r += 16) {
      if (String.fromCharCode(...font.subarray(r, r + 4)) !== 'CFF ') continue;
      while (out.length % 4) out.push(0);
      out.splice(r + 8, 8, ...int5(out.length).slice(1), ...int5(cff.length).slice(1));
      out.push(...cff);
    }
  });
  return Uint8Array.from(out);
}

/** Reads back what the tests check: strings, charset, subroutines and charstrings of a CFF table. */
export function readCff(b: Uint8Array) {
  const readIndex = (o: number) => {
    const count = (b[o]! << 8) | b[o + 1]!;
    if (count === 0) return { items: [] as Uint8Array[], end: o + 2 };
    const size = b[o + 2]!, base = o + 2 + (count + 1) * size;
    const off = (i: number) => { let x = 0; for (let k = 0; k < size; k++) x = x * 256 + b[o + 3 + i * size + k]!; return base + x; };
    return { items: Array.from({ length: count }, (_, i) => b.slice(off(i), off(i + 1))), end: off(count) };
  };
  const readDict = (d: Uint8Array) => {
    const dict = new Map<number, number[]>();
    let args: number[] = [];
    for (let i = 0; i < d.length;) {
      const x = d[i]!;
      if (x <= 21) { dict.set(x === 12 ? 1200 + d[i + 1]! : x, args); args = []; i += x === 12 ? 2 : 1; }
      else if (x === 29) { args.push((d[i + 1]! << 24) | (d[i + 2]! << 16) | (d[i + 3]! << 8) | d[i + 4]!); i += 5; }
      else if (x === 28) { args.push(((d[i + 1]! << 24) | (d[i + 2]! << 16)) >> 16); i += 3; }
      else if (x >= 32 && x <= 246) { args.push(x - 139); i++; }
      else throw new Error(`test reader does not read DICT byte ${x}`);
    }
    return dict;
  };
  const names = readIndex(b[2]!), tops = readIndex(names.end), strings = readIndex(tops.end), gsubrs = readIndex(strings.end);
  const top = readDict(tops.items[0]!);
  const str = (sid: number): string => (sid < 391 ? `standard ${sid}` : String.fromCharCode(...strings.items[sid - 391]!));
  const charStrings = readIndex(top.get(17)![0]!).items;
  const n = charStrings.length, c = top.get(15)![0]!, charset: number[] = [];
  if (b[c] === 0) for (let g = 1; g < n; g++) charset.push((b[c + 2 * g - 1]! << 8) | b[c + 2 * g]!);
  else for (let k = 0; k <= ((b[c + 3]! << 8) | b[c + 4]!); k++) charset.push(((b[c + 1]! << 8) | b[c + 2]!) + k);
  const fontDict = (dict: Map<number, number[]>) => {
    const [size, offset] = dict.get(18)!;
    const subrs = readDict(b.subarray(offset!, offset! + size!)).get(19);
    return { name: dict.has(1238) ? str(dict.get(1238)![0]!) : undefined, subrs: subrs ? readIndex(offset! + subrs[0]!).items : [] };
  };
  const cid = top.has(1230);
  return {
    top, str, charStrings, charset,
    strings: strings.items.map((s) => String.fromCharCode(...s)),
    globalSubrs: gsubrs.items,
    fds: cid ? readIndex(top.get(1236)![0]!).items.map((d) => fontDict(readDict(d))) : [fontDict(top)],
    fdSelect: cid ? [...b.subarray(top.get(1237)![0]! + 1, top.get(1237)![0]! + 1 + n)] : [],
  };
}

