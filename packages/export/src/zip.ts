/** Minimal ZIP writer and reader (PKWARE APPNOTE 6.3): local headers, central directory, no ZIP64. */
import { ImportError } from './sheet.ts';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 (IEEE 802.3, reflected polynomial 0xEDB88320), as zip and zlib compute it. */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  /** Path inside the archive, `/`-separated. Stored as UTF-8. */
  readonly name: string;
  readonly data: Uint8Array;
}

export type Compression = 'deflate' | 'store';

export interface Stream {
  readonly writable: { getWriter(): { write(chunk: Uint8Array): Promise<void>; close(): Promise<void> } };
  readonly readable: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }>; cancel(): Promise<void> } };
}

export const CompressionStreamCtor = (globalThis as { CompressionStream?: new (format: string) => Stream }).CompressionStream;
export const DecompressionStreamCtor = (globalThis as { DecompressionStream?: new (format: string) => Stream }).DecompressionStream;

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStreamCtor!('deflate-raw');
  const writer = stream.writable.getWriter();
  const written = writer.write(data).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(r.value!);
  await written;
  return concat(chunks);
}

export function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

declare const TextEncoder: new () => { encode(s: string): Uint8Array };
declare const TextDecoder: new (label?: string, options?: { fatal?: boolean }) => { decode(bytes: Uint8Array): string };
const encoder = new TextEncoder();
export const utf8 = (s: string): Uint8Array => encoder.encode(s);
const lenientDecoder = new TextDecoder();
const strictDecoder = new TextDecoder('utf-8', { fatal: true });
/** UTF-8 text with a leading BOM dropped; null when the bytes are not valid UTF-8. */
export function utf8Text(bytes: Uint8Array): string | null {
  try {
    return strictDecoder.decode(bytes);
  } catch {
    return null;
  }
}

const UTF8_FLAG = 0x0800;
const VERSION = 20;
// 1980-01-01 00:00, the DOS epoch: a fixed timestamp keeps output byte-identical across runs.
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
const LIMIT = 0xffffffff;

/**
 * Zip archive bytes. `deflate` uses the platform `CompressionStream('deflate-raw')` and falls back
 * to `store` when the platform has none or when deflate would not shrink an entry.
 */
export async function zip(entries: readonly ZipEntry[], options: { compression?: Compression } = {}): Promise<Uint8Array> {
  if (entries.length > 0xffff) throw new RangeError('zip: more than 65535 entries needs ZIP64');
  const deflate = (options.compression ?? 'deflate') === 'deflate' && CompressionStreamCtor !== undefined;
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = utf8(entry.name);
    const crc = crc32(entry.data);
    let body = entry.data;
    let method = 0;
    if (entry.data.length > LIMIT || offset > LIMIT) throw new RangeError('zip: entry past 4 GiB needs ZIP64');
    if (deflate) {
      const packed = await deflateRaw(entry.data);
      if (packed.length < body.length) {
        body = packed;
        method = 8;
      }
    }
    const local = header(30, name, (v) => {
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, VERSION, true);
      v.setUint16(6, UTF8_FLAG, true);
      v.setUint16(8, method, true);
      v.setUint16(10, 0, true);
      v.setUint16(12, DOS_DATE, true);
      v.setUint32(14, crc, true);
      v.setUint32(18, body.length, true);
      v.setUint32(22, entry.data.length, true);
      v.setUint16(26, name.length, true);
      v.setUint16(28, 0, true);
    });
    central.push(
      header(46, name, (v) => {
        v.setUint32(0, 0x02014b50, true);
        v.setUint16(4, VERSION, true);
        v.setUint16(6, VERSION, true);
        v.setUint16(8, UTF8_FLAG, true);
        v.setUint16(10, method, true);
        v.setUint16(12, 0, true);
        v.setUint16(14, DOS_DATE, true);
        v.setUint32(16, crc, true);
        v.setUint32(20, body.length, true);
        v.setUint32(24, entry.data.length, true);
        v.setUint16(28, name.length, true);
        v.setUint32(42, offset, true);
      }),
    );
    parts.push(local, body);
    offset += local.length + body.length;
  }
  const directorySize = central.reduce((n, c) => n + c.length, 0);
  if (offset > LIMIT) throw new RangeError('zip: archive past 4 GiB needs ZIP64');
  const end = header(22, new Uint8Array(0), (v) => {
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, entries.length, true);
    v.setUint16(10, entries.length, true);
    v.setUint32(12, directorySize, true);
    v.setUint32(16, offset, true);
  });
  return concat([...parts, ...central, end]);
}

function header(size: number, name: Uint8Array, fill: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(size + name.length);
  fill(new DataView(bytes.buffer));
  bytes.set(name, size);
  return bytes;
}

export interface UnzipOptions {
  /** Most bytes all reads from one archive may inflate to, together. Default 128 MiB. */
  readonly maxUncompressedBytes?: number;
}

export interface ZipArchive {
  /** File entries in central directory order. Directories and unsafe paths (`..`, absolute, `\`, `:`) are left out. */
  readonly names: readonly string[];
  /** An entry's bytes after the CRC check, or undefined for a name not in `names`. */
  read(name: string): Promise<Uint8Array | undefined>;
}

export interface ZipReader extends ZipArchive {
  /** Up to `length` leading bytes of an entry, inflated without size, budget, or CRC checks; undefined for a name not in `names`. */
  head(name: string, length: number): Promise<Uint8Array | undefined>;
}

interface CentralEntry {
  readonly method: number;
  readonly crc: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly localOffset: number;
}

const corrupt = (why: string) => new ImportError('corrupt-zip', `zip: ${why}`);

const unsafeName = (name: string) => name === '' || name.endsWith('/') || /[\\:\u0000]|^\/|(^|\/)\.\.?(\/|$)/.test(name);

/**
 * Reads the central directory now and inflates entries on demand. Each read is charged its
 * declared size against `maxUncompressedBytes` before inflating, and inflating stops as soon as an
 * entry outgrows its declared size, so a zip bomb is refused without being expanded.
 */
export function unzip(bytes: Uint8Array, options: UnzipOptions = {}): ZipArchive {
  return openZip(bytes, options);
}

export function openZip(bytes: Uint8Array, options: UnzipOptions = {}): ZipReader {
  const max = options.maxUncompressedBytes ?? 128 * 2 ** 20;
  let budget = max;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);

  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 0xffff; i--) {
    if (u32(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw corrupt('no end of central directory record');
  const count = u16(eocd + 10);
  const directorySize = u32(eocd + 12);
  const directoryOffset = u32(eocd + 16);
  if ((eocd >= 20 && u32(eocd - 20) === 0x07064b50) || count === 0xffff || directorySize === LIMIT || directoryOffset === LIMIT) {
    throw new ImportError('zip64', 'zip: ZIP64 archives are not supported');
  }
  if (u16(eocd + 4) !== 0 || u16(eocd + 6) !== 0 || u16(eocd + 8) !== count) throw corrupt('multi-disk archive');
  const directoryEnd = directoryOffset + directorySize;
  if (directoryEnd > eocd) throw corrupt('central directory out of bounds');

  const entries = new Map<string, CentralEntry>();
  for (let p = directoryOffset, k = 0; k < count; k++) {
    if (p + 46 > directoryEnd || u32(p) !== 0x02014b50) throw corrupt(`bad central directory header ${k}`);
    const flags = u16(p + 8);
    const method = u16(p + 10);
    const crc = u32(p + 16);
    const compressedSize = u32(p + 20);
    const size = u32(p + 24);
    const localOffset = u32(p + 42);
    const nameEnd = p + 46 + u16(p + 28);
    const next = nameEnd + u16(p + 30) + u16(p + 32);
    if (next > directoryEnd) throw corrupt(`central directory header ${k} out of bounds`);
    const name = lenientDecoder.decode(bytes.subarray(p + 46, nameEnd));
    p = next;
    if (flags & 0x41 || method === 99) throw new ImportError('encrypted', `zip: entry ${name} is encrypted`);
    if (compressedSize === LIMIT || size === LIMIT || localOffset === LIMIT) throw new ImportError('zip64', `zip: entry ${name} needs ZIP64`);
    if (unsafeName(name)) continue;
    if (entries.has(name)) throw corrupt(`duplicate entry ${name}`);
    entries.set(name, { method, crc, compressedSize, size, localOffset });
  }

  const body = (name: string, entry: CentralEntry): Uint8Array => {
    const at = entry.localOffset;
    if (at + 30 > directoryOffset || u32(at) !== 0x04034b50) throw corrupt(`bad local header for ${name}`);
    const start = at + 30 + u16(at + 26) + u16(at + 28);
    const end = start + entry.compressedSize;
    if (end > directoryOffset) throw corrupt(`${name} data out of bounds`);
    if (entry.method !== 0 && entry.method !== 8) throw new ImportError('unsupported-compression', `zip: ${name} uses compression method ${entry.method}`);
    return bytes.subarray(start, end);
  };

  return {
    names: [...entries.keys()],
    async head(name, length) {
      const entry = entries.get(name);
      if (entry === undefined) return undefined;
      const data = body(name, entry);
      return entry.method === 0 ? data.slice(0, length) : (await inflateRaw(data, length, name, true)).subarray(0, length);
    },
    async read(name) {
      const entry = entries.get(name);
      if (entry === undefined) return undefined;
      if (entry.size > budget) {
        throw new ImportError(
          'max-uncompressed',
          `zip: ${name} declares ${entry.size} bytes inflated, more than the ${budget} left of maxUncompressedBytes (${max} bytes); pass a larger maxUncompressedBytes to read it`,
        );
      }
      budget -= entry.size;
      const raw = body(name, entry);
      const data = entry.method === 0 ? raw.slice() : await inflateRaw(raw, entry.size, name);
      if (data.length !== entry.size) throw corrupt(`${name} is ${data.length} bytes, its header says ${entry.size}`);
      if (crc32(data) !== entry.crc) throw corrupt(`${name} fails its CRC check`);
      return data;
    },
  };
}

/** Inflates `data`, refusing output past `limit`; with `head`, stops once `limit` bytes are out instead. */
async function inflateRaw(data: Uint8Array, limit: number, name: string, head = false): Promise<Uint8Array> {
  if (DecompressionStreamCtor === undefined) throw new ImportError('unsupported-compression', 'zip: this platform has no DecompressionStream');
  const stream = new DecompressionStreamCtor('deflate-raw');
  const writer = stream.writable.getWriter();
  // A cancelled or failed read rejects the pending write too; the reader already reports that error.
  writer
    .write(data)
    .then(() => writer.close())
    .catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      total += r.value!.length;
      if (head && total >= limit) {
        chunks.push(r.value!);
        await reader.cancel();
        break;
      }
      if (total > limit) {
        await reader.cancel();
        throw corrupt(`${name} inflates past its declared ${limit} bytes`);
      }
      chunks.push(r.value!);
    }
  } catch (error) {
    throw error instanceof ImportError ? error : corrupt(`${name} has bad deflate data`);
  }
  return concat(chunks);
}
