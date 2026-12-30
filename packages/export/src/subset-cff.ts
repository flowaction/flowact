/**
 * Subset of a font's `CFF ` table for a PDF `FontFile3` with `/Subtype /CIDFontType0C` (ISO 32000-1 9.9, 9.7.4.2).
 * See Adobe Technical Note 5176 (CFF) and 5177 (Type 2 charstrings).
 */

import { OutputError, tableDirectory, type Font, type FontSubset } from './font.ts';

// DICT operators. Two-byte operators `12 x` are stored as 1200 + x.
const CHARSET = 15, ENCODING = 16, CHAR_STRINGS = 17, PRIVATE = 18, SUBRS = 19, CHARSTRING_TYPE = 1206, ROS = 1230,
  CID_COUNT = 1234, FD_ARRAY = 1236, FD_SELECT = 1237;
// UniqueID, XUID, SyntheticBase and UIDBase name the whole font; Encoding is not used by a CIDFont (9.7.4.2).
const TOP_DROP = new Set([13, 14, ENCODING, 1220, 1235]);
// Operators whose operand is a string id: version, Notice, FullName, FamilyName, Weight, Copyright, PostScript,
// BaseFontName and the Font DICT FontName.
const SID_OPS = new Set([0, 1, 2, 3, 4, 1200, 1221, 1222, 1238]);

interface DictEntry {
  readonly op: number;
  /** Operand bytes as read, written back unchanged unless the operator is rewritten. */
  readonly operands: Uint8Array;
  /** Integer operands; reals are NaN. */
  readonly args: readonly number[];
}

/** An operator and the integer operands `writeDict` writes for it. */
type Operands = [op: number, args: readonly number[]];

interface Index {
  readonly items: readonly Uint8Array[];
  readonly end: number;
}

/** A Font DICT of the FDArray (CID-keyed) or the Top DICT (name-keyed), with its Private DICT and local Subrs. */
interface FontDict {
  readonly dict: readonly DictEntry[];
  readonly priv: readonly DictEntry[];
  readonly subrs: readonly Uint8Array[];
}

const formatError = (message: string): OutputError => new OutputError('font-format', message);
const latin1 = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u16 = (x: number): number[] => [(x >> 8) & 0xff, x & 0xff];

/**
 * `CFF ` table that draws `glyphs` (glyph ids of `font`) as CIDs 1, 2, ... and `.notdef` as CID 0, so the result's
 * `glyphs` is `[0, ...glyphs]`. A glyph id may repeat, so two characters that share one glyph get a CID each; a
 * name-keyed subset then names that glyph twice, which a PDF does not read. CID-keyed fonts get an identity charset and
 * ROS Adobe-Identity-0; name-keyed fonts stay name-keyed and a PDF uses CID = glyph index (ISO 32000-1 9.7.4.2). Global
 * and local subroutines no kept glyph calls become empty, so subroutine numbers and charstrings stay byte for byte.
 */
export function subsetCff(font: Font, glyphs: readonly number[]): FontSubset {
  const table = tableDirectory(font.bytes, font.face).get('CFF ');
  if (!table) throw formatError("font has no 'CFF ' table");
  const b = font.bytes.subarray(table.offset, table.offset + table.length);
  if (b.length < 4 || b[0] !== 1) throw formatError('CFF table is not CFF version 1');
  const names = readIndex(b, b[2]!), tops = readIndex(b, names.end), strings = readIndex(b, tops.end);
  const gsubrs = readIndex(b, strings.end);
  if (names.items.length === 0 || tops.items.length === 0) throw formatError('CFF table holds no font');
  const top = readDict(tops.items[0]!);
  const arg = (op: number, i = 0): number | undefined => top.find((e) => e.op === op)?.args[i];
  if ((arg(CHARSTRING_TYPE) ?? 2) !== 2) throw formatError('CFF Type 1 charstrings are not read');
  const charStrings = readIndex(b, offsetArg(arg(CHAR_STRINGS), 'CharStrings')).items;
  if (charStrings.length !== font.glyphCount) throw formatError(`CFF has ${charStrings.length} glyphs, maxp ${font.glyphCount}`);
  for (const g of glyphs) {
    if (!Number.isInteger(g) || g < 0 || g >= charStrings.length) throw new RangeError(`glyph ${g} is not in the font`);
  }
  const cid = arg(ROS) !== undefined;
  const fds = cid
    ? readIndex(b, offsetArg(arg(FD_ARRAY), 'FDArray')).items.map((d) => fontDict(b, readDict(d)))
    : [fontDict(b, top)];
  const fdSelect = cid ? readFdSelect(b, offsetArg(arg(FD_SELECT), 'FDSelect'), charStrings.length) : undefined;
  const fdOf = (g: number): number => {
    const fd = fdSelect ? fdSelect[g] : 0;
    if (fd === undefined || fd >= fds.length) throw formatError(`FDSelect gives glyph ${g} no Font DICT`);
    return fd;
  };

  const kept = [0, ...glyphs];
  const usedFds = [...new Set(kept.map(fdOf))].sort((x, y) => x - y);
  const usedLocal = fds.map(() => new Set<number>()), usedGlobal = new Set<number>();
  let readAll = true;
  for (const g of new Set(kept)) {
    readAll &&= walkSubrCalls(charStrings[g]!, fds[fdOf(g)]!.subrs, gsubrs.items, usedLocal[fdOf(g)]!, usedGlobal);
  }
  // An arithmetic operator can compute a subroutine number, so a charstring that uses one keeps every subroutine.
  const prune = (subrs: readonly Uint8Array[], used: Set<number>): Uint8Array[] =>
    subrs.map((s, i) => (readAll && !used.has(i) ? new Uint8Array(0) : s));

  const privates = usedFds.map((fd) => {
    const { dict, priv, subrs } = fds[fd]!;
    const local = prune(subrs, usedLocal[fd]!);
    if (local.every((s) => s.length === 0)) {
      const bytes = writeDict(priv.filter((e) => e.op !== SUBRS));
      return { dict, bytes, dictSize: bytes.length };
    }
    const dictSize = writeDict(priv, new Map([[SUBRS, [0]]])).length;
    return { dict, bytes: concat([writeDict(priv, new Map([[SUBRS, [dictSize]]])), writeIndex(local)]), dictSize };
  });
  // String INDEX of the strings the subset still names: Top and Font DICT names and, name-keyed, the kept glyph names.
  const strs: Uint8Array[] = [];
  const newSid = new Map<number, number>();
  const keepString = (old: number | undefined): number => {
    if (old === undefined || old < 391) return old ?? 0;
    let k = newSid.get(old);
    if (k === undefined) {
      const s = strings.items[old - 391];
      if (!s) throw formatError(`CFF string ${old} is not defined`);
      newSid.set(old, k = 391 + strs.push(s) - 1);
    }
    return k;
  };
  const renameSids = (dict: readonly DictEntry[]): Operands[] =>
    dict.filter((e) => SID_OPS.has(e.op)).map((e) => [e.op, [keepString(e.args[0])]]);
  const n = kept.length;
  const sids = cid ? [] : glyphNames(b, arg(CHARSET) ?? 0, charStrings.length);
  const charset = Uint8Array.from(cid
    ? n > 1 ? [2, ...u16(1), ...u16(n - 2)] : [0]
    : [0, ...kept.slice(1).flatMap((g) => u16(keepString(sids[g])))]);
  const fdSelectOut = cid ? Uint8Array.from([0, ...kept.map((g) => usedFds.indexOf(fdOf(g)))]) : new Uint8Array(0);
  const charStringsOut = writeIndex(kept.map((g) => charStrings[g]!));
  const globalOut = writeIndex(prune(gsubrs.items, usedGlobal));

  const topEntries = top.filter((e) => !TOP_DROP.has(e.op) && !(cid && e.op === PRIVATE));
  const topSids = renameSids(topEntries);
  if (cid) topSids.push([ROS, [391 + strs.push(latin1('Adobe')) - 1, 391 + strs.push(latin1('Identity')) - 1, 0]]);
  const fdSids = privates.map(({ dict }) => renameSids(dict));
  const writeTop = (at: { charset: number; fdSelect: number; charStrings: number; fdArray: number; privates: number }) =>
    writeDict(topEntries, new Map([...topSids, ...(cid
      ? [[CID_COUNT, [n]], [CHARSET, [at.charset]], [CHAR_STRINGS, [at.charStrings]], [FD_ARRAY, [at.fdArray]],
        [FD_SELECT, [at.fdSelect]]] satisfies Operands[]
      : [[CHARSET, [at.charset]], [CHAR_STRINGS, [at.charStrings]], [PRIVATE, [privates[0]!.dictSize, at.privates]]] satisfies Operands[])]));
  const writeFdArray = (at: number): Uint8Array => {
    if (!cid) return new Uint8Array(0);
    return writeIndex(privates.map(({ dict, bytes, dictSize }, i) => {
      const d = writeDict(dict, new Map([...fdSids[i]!, [PRIVATE, [dictSize, at]]]));
      at += bytes.length;
      return d;
    }));
  };
  const head = (topDict: Uint8Array): Uint8Array => concat([Uint8Array.of(1, 0, 4, 4), writeIndex([names.items[0]!]),
    writeIndex([topDict]), writeIndex(strs), globalOut]);
  // Offsets are written as 5-byte integers, so the Top DICT and FDArray sizes do not depend on their values.
  const at = { charset: 0, fdSelect: 0, charStrings: 0, fdArray: 0, privates: 0 };
  at.charset = head(writeTop(at)).length;
  at.fdSelect = at.charset + charset.length;
  at.charStrings = at.fdSelect + fdSelectOut.length;
  at.fdArray = at.charStrings + charStringsOut.length;
  at.privates = at.fdArray + writeFdArray(0).length;
  const bytes = concat([head(writeTop(at)), charset, fdSelectOut, charStringsOut, writeFdArray(at.privates),
    ...privates.map((p) => p.bytes)]);
  return { bytes, glyphs: kept };
}

function offsetArg(offset: number | undefined, what: string): number {
  if (offset === undefined || !Number.isInteger(offset)) throw formatError(`CFF Top DICT has no ${what} offset`);
  return offset;
}

function fontDict(b: Uint8Array, dict: readonly DictEntry[]): FontDict {
  const [size, offset] = dict.find((e) => e.op === PRIVATE)?.args ?? [];
  if (size === undefined || offset === undefined || offset + size > b.length) throw formatError('CFF Font DICT has no Private DICT');
  const priv = readDict(b.subarray(offset, offset + size));
  const subrs = priv.find((e) => e.op === SUBRS)?.args[0];
  return { dict, priv, subrs: subrs === undefined ? [] : readIndex(b, offset + subrs).items };
}

function readIndex(b: Uint8Array, o: number): Index {
  if (o + 2 > b.length) throw formatError('CFF INDEX lies outside the table');
  const count = (b[o]! << 8) | b[o + 1]!;
  if (count === 0) return { items: [], end: o + 2 };
  const size = b[o + 2]!, base = o + 2 + (count + 1) * size;
  if (size < 1 || size > 4 || base > b.length) throw formatError('CFF INDEX is truncated');
  const off = (i: number): number => {
    let x = 0;
    for (let k = 0; k < size; k++) x = x * 256 + b[o + 3 + i * size + k]!;
    return base + x;
  };
  const end = off(count);
  if (end > b.length) throw formatError('CFF INDEX lies outside the table');
  return { items: Array.from({ length: count }, (_, i) => b.subarray(off(i), off(i + 1))), end };
}

function writeIndex(items: readonly Uint8Array[]): Uint8Array {
  if (items.length === 0) return new Uint8Array(2);
  const last = items.reduce((sum, it) => sum + it.length, 1);
  const size = last < 0x100 ? 1 : last < 0x10000 ? 2 : last < 0x1000000 ? 3 : 4;
  const head = new Uint8Array(3 + (items.length + 1) * size);
  head.set([...u16(items.length), size]);
  let off = 1;
  for (let i = 0; i <= items.length; i++) {
    for (let k = 0; k < size; k++) head[3 + i * size + k] = (off >>> (8 * (size - 1 - k))) & 0xff;
    off += items[i]?.length ?? 0;
  }
  return concat([head, ...items]);
}

function readDict(d: Uint8Array): DictEntry[] {
  const out: DictEntry[] = [];
  let start = 0, args: number[] = [];
  for (let i = 0; i < d.length;) {
    const b0 = d[i]!;
    if (b0 <= 21) {
      out.push({ op: b0 === 12 ? 1200 + (d[i + 1] ?? 0) : b0, operands: d.subarray(start, i), args });
      i += b0 === 12 ? 2 : 1;
      start = i;
      args = [];
    } else if (b0 === 28) {
      args.push(((d[i + 1]! << 24) | (d[i + 2]! << 16)) >> 16);
      i += 3;
    } else if (b0 === 29) {
      args.push((d[i + 1]! << 24) | (d[i + 2]! << 16) | (d[i + 3]! << 8) | d[i + 4]!);
      i += 5;
    } else if (b0 === 30) {
      do i++; while (i < d.length && (d[i]! & 0x0f) !== 0x0f && d[i]! >> 4 !== 0x0f);
      i++;
      args.push(NaN);
    } else if (b0 <= 246) {
      args.push(b0 - 139);
      i++;
    } else if (b0 <= 254) {
      args.push(b0 <= 250 ? (b0 - 247) * 256 + d[i + 1]! + 108 : -(b0 - 251) * 256 - d[i + 1]! - 108);
      i += 2;
    } else {
      throw formatError(`CFF DICT byte ${b0} is reserved`);
    }
  }
  return out;
}

/** DICT bytes. `set` gives new integer operands, each written as a 5-byte integer; operators not in the DICT are added. */
function writeDict(entries: readonly DictEntry[], set = new Map<number, readonly number[]>()): Uint8Array {
  const parts: Uint8Array[] = [];
  const write = (op: number, args: readonly number[] | undefined, operands: Uint8Array): void => {
    if (args) for (const a of args) parts.push(Uint8Array.of(29, (a >>> 24) & 0xff, (a >>> 16) & 0xff, (a >>> 8) & 0xff, a & 0xff));
    else parts.push(operands);
    parts.push(op >= 1200 ? Uint8Array.of(12, op - 1200) : Uint8Array.of(op));
  };
  for (const { op, operands } of entries) write(op, set.get(op), operands);
  for (const [op, args] of set) if (!entries.some((e) => e.op === op)) write(op, args, new Uint8Array(0));
  return concat(parts);
}

/** Font DICT index per glyph id, from FDSelect format 0 or 3. */
function readFdSelect(b: Uint8Array, o: number, n: number): Uint8Array {
  if (b[o] === 0) {
    if (o + 1 + n > b.length) throw formatError('CFF FDSelect is truncated');
    return b.subarray(o + 1, o + 1 + n);
  }
  if (b[o] !== 3) throw formatError(`CFF FDSelect format ${b[o]} is not defined`);
  const fds = new Uint8Array(n), ranges = (b[o + 1]! << 8) | b[o + 2]!;
  if (o + 5 + 3 * ranges > b.length) throw formatError('CFF FDSelect is truncated');
  for (let r = 0; r < ranges; r++) {
    const p = o + 3 + 3 * r;
    fds.fill(b[p + 2]!, (b[p]! << 8) | b[p + 1]!, (b[p + 3]! << 8) | b[p + 4]!);
  }
  return fds;
}

/** String id of every glyph's name, from charset format 0, 1 or 2 or the predefined ISOAdobe charset (offset 0). */
function glyphNames(b: Uint8Array, o: number, n: number): number[] {
  const sids = [0];
  if (o === 0) {
    for (let g = 1; g < n; g++) sids.push(g);
    return sids;
  }
  if (o < 3) throw formatError('CFF Expert charsets are not read');
  const format = b[o];
  if (format !== 0 && format !== 1 && format !== 2) throw formatError(`CFF charset format ${format} is not defined`);
  let p = o + 1;
  while (sids.length < n) {
    if (p + 2 > b.length) throw formatError('CFF charset is truncated');
    const first = (b[p]! << 8) | b[p + 1]!;
    if (format === 0) {
      sids.push(first);
      p += 2;
      continue;
    }
    const left = format === 1 ? b[p + 2]! : (b[p + 2]! << 8) | b[p + 3]!;
    for (let k = 0; k <= left; k++) sids.push(first + k);
    p += format === 1 ? 3 : 4;
  }
  return sids;
}

// The 127 CFF faces of a macOS install read at most 392 bytes per glyph.
const MAX_GLYPH_READ = 65_536;

const bias = (count: number): number => (count < 1240 ? 107 : count < 33900 ? 1131 : 32768);

/**
 * Runs a Type 2 charstring far enough to follow `callsubr` and `callgsubr`, adding each called subroutine number to
 * `usedLocal` or `usedGlobal`. Stem hints are counted because `hintmask` and `cntrmask` carry one mask bit per stem.
 * Returns false when it meets an arithmetic or storage operator, whose results it does not compute.
 */
function walkSubrCalls(
  charString: Uint8Array,
  local: readonly Uint8Array[],
  global: readonly Uint8Array[],
  usedLocal: Set<number>,
  usedGlobal: Set<number>,
): boolean {
  const stack: number[] = [];
  let stems = 0, read = 0;
  const run = (s: Uint8Array, depth: number): 'return' | 'endchar' | 'unread' => {
    // Type 2 charstrings nest subroutines at most 10 deep (TN 5177 implementation limits).
    if (depth > 10) throw formatError('CFF subroutines nest deeper than 10');
    // The depth limit does not bound the work: a subroutine that calls the next one K times walks K^10 subroutines.
    if ((read += s.length) > MAX_GLYPH_READ) throw formatError(`CFF glyph reads more than ${MAX_GLYPH_READ} bytes through subroutines`);
    for (let i = 0; i < s.length;) {
      const b0 = s[i]!;
      if (b0 === 28) {
        stack.push(((s[i + 1]! << 24) | (s[i + 2]! << 16)) >> 16);
        i += 3;
        continue;
      }
      if (b0 >= 32) {
        if (b0 <= 246) stack.push(b0 - 139);
        else if (b0 <= 250) stack.push((b0 - 247) * 256 + s[i + 1]! + 108);
        else if (b0 <= 254) stack.push(-(b0 - 251) * 256 - s[i + 1]! - 108);
        else stack.push(((s[i + 1]! << 24) | (s[i + 2]! << 16) | (s[i + 3]! << 8) | s[i + 4]!) / 65536);
        i += b0 <= 246 ? 1 : b0 <= 254 ? 2 : 5;
        continue;
      }
      i++;
      switch (b0) {
        case 1: case 3: case 18: case 23: // hstem, vstem, hstemhm, vstemhm; an odd count carries the width first
          stems += stack.length >> 1;
          stack.length = 0;
          break;
        case 19: case 20: { // hintmask, cntrmask; operands left on the stack are vstem hints
          stems += stack.length >> 1;
          stack.length = 0;
          i += (stems + 7) >> 3;
          break;
        }
        case 10: case 29: { // callsubr, callgsubr
          const subrs = b0 === 10 ? local : global;
          const k = stack.pop()! + bias(subrs.length);
          if (!(Number.isInteger(k) && k >= 0 && k < subrs.length)) throw formatError(`CFF charstring calls ${b0 === 10 ? 'local' : 'global'} subroutine ${k} of ${subrs.length}`);
          (b0 === 10 ? usedLocal : usedGlobal).add(k);
          const end = run(subrs[k]!, depth + 1);
          if (end !== 'return') return end;
          break;
        }
        case 11:
          return 'return';
        case 14:
          // Limit: endchar with accent operands (seac) refers to glyphs by StandardEncoding code; read it when a
          // font that needs it is given.
          if (stack.length >= 4) throw formatError('CFF endchar with accent operands (seac) is not read');
          return 'endchar';
        case 12: {
          const op = s[i++];
          if (op !== 0 && (op === undefined || op < 34 || op > 37)) return 'unread'; // only dotsection and the flex operators
          stack.length = 0;
          break;
        }
        default:
          stack.length = 0;
      }
    }
    return 'return';
  };
  return run(charString, 0) !== 'unread';
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
