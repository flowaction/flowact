/**
 * PDF writer for paged scenes: file structure (ISO 32000-1:2008 7.5), paths and clipping (8.5), graphics state (8.4),
 * image XObjects with soft masks (8.9.5, 11.6.5.3), document `/Title` (14.3.3), `/Lang` (14.9.2) and tagged structure
 * (14.8, `pdf-tags.ts`). PNG decoding follows the PNG spec (https://www.w3.org/TR/png-3/).
 */
import { type Font, OutputError } from './font.ts';
import { PageTags, type Target, text, writeTags } from './pdf-tags.ts';
import { embedFonts, type PdfFont, refuseJoining, segments, showRun } from './pdf-text.ts';
import { arrowHead, pathCommands, type Scene, type SceneItem, type SceneRect, type SceneText, strokeStyle } from './scene.ts';
import { CompressionStreamCtor, concat, crc32, DecompressionStreamCtor, type Stream, utf8 } from './zip.ts';

export interface PdfOptions {
  /** Document title. Default the first page's `title`. */
  readonly title?: string;
  /** BCP 47 tag. Default the first page's `lang`. */
  readonly lang?: string;
}

/** Reads `stream`'s output for `data`, refusing more than `limit` bytes. */
async function pipe(stream: Stream, data: Uint8Array, limit = Infinity): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  writer
    .write(data)
    .then(() => writer.close())
    .catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    total += r.value!.length;
    if (total > limit) {
      await reader.cancel();
      throw new RangeError('inflated data is longer than expected');
    }
    chunks.push(r.value!);
  }
  return concat(chunks);
}

interface Png {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly color: number;
  readonly palette: Uint8Array | undefined;
  readonly trns: Uint8Array | undefined;
  /** Unfiltered scanlines, `rowBytes` each, no filter bytes. */
  readonly rows: Uint8Array;
  readonly rowBytes: number;
}

/** Samples per pixel and allowed bit depths by PNG colour type. */
const PNG_COLOR: Readonly<Record<number, readonly [number, readonly number[]]>> = {
  0: [1, [1, 2, 4, 8, 16]],
  2: [3, [8, 16]],
  3: [1, [1, 2, 4, 8]],
  4: [2, [8, 16]],
  6: [4, [8, 16]],
};
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const badImage = (why: string) => new OutputError('image', `toPdf: ${why}`);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

async function readPng(bytes: Uint8Array): Promise<Png> {
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) throw badImage('image is not PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const idat: Uint8Array[] = [];
  let header: DataView | undefined;
  let palette: Uint8Array | undefined;
  let trns: Uint8Array | undefined;
  for (let at = 8; ; ) {
    if (at + 12 > bytes.length) throw badImage('PNG ends before IEND');
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (at + 12 + length > bytes.length) throw badImage(`PNG ${type} chunk runs past the end`);
    if (crc32(bytes.subarray(at + 4, at + 8 + length)) !== view.getUint32(at + 8 + length)) throw badImage(`PNG ${type} chunk fails its CRC check`);
    at += 12 + length;
    if (type === 'IHDR') header = new DataView(data.buffer, data.byteOffset, data.byteLength);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!header || header.byteLength < 13) throw badImage('PNG has no IHDR');
  const width = header.getUint32(0);
  const height = header.getUint32(4);
  const depth = header.getUint8(8);
  const color = header.getUint8(9);
  const [channels, depths] = PNG_COLOR[color] ?? [0, []];
  if (!depths.includes(depth)) throw badImage(`PNG colour type ${color} with bit depth ${depth} is not a PNG format`);
  if (header.getUint8(12) !== 0) throw badImage('interlaced PNG is not supported');
  if (header.getUint8(10) !== 0 || header.getUint8(11) !== 0) throw badImage('PNG compression or filter method is unknown');
  if (!(width > 0 && height > 0)) throw badImage('PNG has no pixels');
  if (color === 3 && !palette) throw badImage('palette PNG has no PLTE');
  if (palette && (palette.length === 0 || palette.length % 3 || palette.length / 3 > Math.min(256, 2 ** depth))) {
    throw badImage(`PNG PLTE of ${palette.length} bytes is not 1 to ${Math.min(256, 2 ** depth)} RGB entries`);
  }
  if (trns && (color === 0 ? trns.length !== 2 : color === 2 ? trns.length !== 6 : color === 3 ? trns.length > palette!.length / 3 : true)) {
    throw badImage(`PNG tRNS of ${trns.length} bytes does not fit colour type ${color}`);
  }

  const rowBytes = Math.ceil((width * channels * depth) / 8);
  const bpp = Math.max(1, (channels * depth) >> 3);
  let data: Uint8Array;
  try {
    data = await pipe(new DecompressionStreamCtor!('deflate'), concat(idat), height * (rowBytes + 1));
  } catch {
    throw badImage('PNG image data is corrupt');
  }
  if (data.length !== height * (rowBytes + 1)) throw badImage('PNG image data is shorter than its size');
  const rows = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (rowBytes + 1)]!;
    const s = y * (rowBytes + 1) + 1;
    const o = y * rowBytes;
    if (filter > 4) throw badImage(`PNG row ${y} has unknown filter ${filter}`);
    for (let i = 0; i < rowBytes; i++) {
      const a = i >= bpp ? rows[o + i - bpp]! : 0;
      const b = y ? rows[o - rowBytes + i]! : 0;
      const c = y && i >= bpp ? rows[o - rowBytes + i - bpp]! : 0;
      rows[o + i] = data[s + i]! + (filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : 0);
    }
  }
  return { width, height, depth, color, palette, trns, rows, rowBytes };
}

/**
 * Adds a PNG as an image XObject and returns its object number. Alpha channels become an 8- or 16-bit `/SMask`, and
 * `tRNS` an 8-bit one: palette alpha by index, a grey or RGB key as 0 where every sample equals it. Not a `/Mask` key
 * range, which poppler ignores at 16 bits.
 */
async function addImage(bytes: Uint8Array, add: (body: Uint8Array) => number): Promise<number> {
  const png = await readPng(bytes);
  const { width, height, depth, color, palette, trns, rows } = png;
  const size = `/Type /XObject /Subtype /Image /Width ${width} /Height ${height}`;
  let samples = rows;
  const space = color === 2 || color === 6 ? '/DeviceRGB' : color === 3 ? `[/Indexed /DeviceRGB ${palette!.length / 3 - 1} <${hex(palette!)}>]` : '/DeviceGray';
  let alpha: Uint8Array | null = null;
  let alphaBits = depth;
  if (color === 4 || color === 6) {
    const k = depth >> 3;
    const n = color === 6 ? 3 : 1;
    samples = new Uint8Array(width * height * n * k);
    alpha = new Uint8Array(width * height * k);
    for (let p = 0, s = 0, a = 0; p < rows.length; ) {
      for (let j = 0; j < n * k; j++) samples[s++] = rows[p++]!;
      for (let j = 0; j < k; j++) alpha[a++] = rows[p++]!;
    }
  } else if (trns) {
    alpha = new Uint8Array(width * height);
    alphaBits = 8;
    const n = color === 2 ? 3 : 1;
    const mask = 2 ** depth - 1;
    // PNG 3 11.3.1.1: a key is 2 bytes per sample whatever the depth; decoders mask it to the low `depth` bits.
    const key = Array.from({ length: n }, (_, i) => ((trns[i * 2]! << 8) | trns[i * 2 + 1]!) & mask);
    const sample = (y: number, i: number): number => {
      const bit = i * depth;
      const at = y * png.rowBytes + (bit >> 3);
      return depth === 16 ? (rows[at]! << 8) | rows[at + 1]! : (rows[at]! >> (8 - depth - (bit & 7))) & mask;
    };
    for (let y = 0, p = 0; y < height; y++) {
      for (let x = 0; x < width; x++, p++) {
        let keyed = color !== 3;
        for (let c = 0; c < n && keyed; c++) keyed = sample(y, x * n + c) === key[c];
        alpha[p] = color === 3 ? (trns[sample(y, x)] ?? 255) : keyed ? 0 : 255;
      }
    }
  }
  const smask = alpha && add(await stream(`${size} /ColorSpace /DeviceGray /BitsPerComponent ${alphaBits}`, alpha));
  return add(await stream(`${size} /ColorSpace ${space} /BitsPerComponent ${depth}${smask ? ` /SMask ${smask} 0 R` : ''}`, samples));
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** A PDF real or SVG number: at most three decimals, no exponent. */
export function num(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw new RangeError(`coordinate ${n} is not a finite page value`);
  const s = String(Math.round(n * 1000) / 1000);
  return s === '-0' ? '0' : s;
}

const HEX_COLOR = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i;
const RGB_COLOR = /^rgba?\(\s*(\d+\.?\d*|\.\d+)\s*[,\s]\s*(\d+\.?\d*|\.\d+)\s*[,\s]\s*(\d+\.?\d*|\.\d+)\s*(?:[,/]\s*(\d+\.?\d*|\.\d+)(%?)\s*)?\)$/i;

/** `#rrggbb`, `#rrggbbaa`, `rgb()` or `rgba()` as PDF DeviceRGB operands and an alpha. */
function parseColor(value: string): { readonly rgb: string; readonly alpha: number } {
  const h = HEX_COLOR.exec(value);
  if (h) {
    const n = parseInt(h[1]!, 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255].map((c) => num(c / 255)).join(' '), alpha: h[2] === undefined ? 1 : parseInt(h[2], 16) / 255 };
  }
  const r = RGB_COLOR.exec(value);
  if (r) {
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max) / max;
    const alpha = r[4] === undefined ? 1 : clamp(+r[4], r[5] ? 100 : 1);
    return { rgb: [r[1], r[2], r[3]].map((c) => num(clamp(+c!, 255))).join(' '), alpha };
  }
  throw new OutputError('color', `toPdf: colour ${JSON.stringify(value)} is not #rrggbb, #rrggbbaa, rgb() or rgba()`);
}

/** Content stream lines for scene items in CSS px, and the ExtGState alpha pairs they use. */
class Page {
  readonly out: string[] = [];
  readonly alphas = new Map<string, string>();
  readonly fonts = new Set<number>();
  readonly tags = new PageTags();
  readonly images: ReadonlyMap<Uint8Array, number>;
  readonly scene: Scene;
  readonly embedded: ReadonlyMap<Font, PdfFont>;
  constructor(scene: Scene, images: ReadonlyMap<Uint8Array, number>, embedded: ReadonlyMap<Font, PdfFont>) {
    this.scene = scene;
    this.images = images;
    this.embedded = embedded;
  }

  /** One text object; a run of missing glyphs (`font` null) keeps its advance blank. */
  private text(t: SceneText): void {
    const fill = parseColor(t.fill);
    // On a right-to-left page `start` is the right end, as in the SVG writer's `direction="rtl"`.
    let x = t.anchor === 'middle' ? t.x - t.width / 2 : (t.anchor === 'end') !== (this.scene.direction === 'rtl') ? t.x - t.width : t.x;
    const runs: string[] = [];
    for (const { font, glyphs, width } of segments(this.scene, t)) {
      if (font) {
        const embedded = this.embedded.get(font)!;
        this.fonts.add(embedded.ref);
        runs.push(showRun(font, embedded, glyphs, t.size, x, t.y, width));
      }
      x += width;
    }
    if (runs.length) this.out.push(...['q', this.alpha(fill.alpha, 1), `${fill.rgb} rg BT`].filter(Boolean), ...runs, 'ET Q');
  }

  private paint(item: { fill?: string; stroke?: string; strokeWidth?: number; dash?: readonly number[]; opacity?: number }, path: string[]): void {
    const fill = item.fill === undefined ? null : parseColor(item.fill);
    const color = item.stroke === undefined ? null : parseColor(item.stroke);
    const { width, dash, opacity = 1 } = strokeStyle(item);
    const stroke = width ? color : null;
    if ((!fill && !stroke) || !path.length) return;
    const ops = ['q', this.alpha((fill?.alpha ?? 1) * opacity, (stroke?.alpha ?? 1) * opacity)];
    if (fill) ops.push(`${fill.rgb} rg`);
    if (stroke) ops.push(`${stroke.rgb} RG`, `${num(width)} w`, dash ? `[${dash.map(num).join(' ')}] 0 d` : '');
    this.out.push(...ops.filter(Boolean), ...path, `${fill && stroke ? 'B' : fill ? 'f' : 'S'} Q`);
  }

  private alpha(fill: number, stroke: number): string {
    if (fill === 1 && stroke === 1) return '';
    const key = `/ca ${num(fill)} /CA ${num(stroke)}`;
    let name = this.alphas.get(key);
    if (name === undefined) this.alphas.set(key, (name = `/A${this.alphas.size}`));
    return `${name} gs`;
  }

  private rect(item: SceneRect): string[] {
    const { x, y, width: w, height: h } = item;
    const r = Math.min(item.radius ?? 0, w / 2, h / 2);
    if (!(r > 0)) return [`${num(x)} ${num(y)} ${num(w)} ${num(h)} re`];
    // Quarter circle as one cubic Bezier: control points at 0.5523 of the radius (4/3 * tan(pi/8)).
    const k = r * (1 - 0.5523);
    const p = (...xy: number[]) => xy.map(num).join(' ');
    return [
      `${p(x + r, y)} m`,
      `${p(x + w - r, y)} l`,
      `${p(x + w - k, y, x + w, y + k, x + w, y + r)} c`,
      `${p(x + w, y + h - r)} l`,
      `${p(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h)} c`,
      `${p(x + r, y + h)} l`,
      `${p(x + k, y + h, x, y + h - k, x, y + h - r)} c`,
      `${p(x, y + r)} l`,
      `${p(x, y + k, x + k, y, x + r, y)} c`,
      'h',
    ];
  }

  /** Draws `items` in order, each drawn item in its own marked-content sequence for `target`. */
  draw(items: readonly SceneItem[], target: Target = null): void {
    for (const item of items) {
      if (item.kind === 'clip') {
        this.out.push(`q ${num(item.x)} ${num(item.y)} ${num(item.width)} ${num(item.height)} re W n`);
        this.draw(item.items, target);
        this.out.push('Q');
        continue;
      }
      if (item.kind === 'group') {
        this.draw(item.items, this.tags.group(item, target));
        continue;
      }
      const at = this.out.length;
      switch (item.kind) {
        case 'rect':
          this.paint(item, this.rect(item));
          break;
        case 'line':
          this.paint(item, [`${num(item.x1)} ${num(item.y1)} m ${num(item.x2)} ${num(item.y2)} l`]);
          break;
        case 'path': {
          const commands = pathCommands(item.d);
          const ops: string[] = [];
          for (const [c, args] of commands) {
            if (c === 'Z') ops.push('h');
            const n = c === 'C' ? 6 : 2;
            for (let i = 0; i < args.length; i += n) ops.push(`${args.slice(i, i + n).map(num).join(' ')} ${c === 'C' ? 'c' : c === 'M' && !i ? 'm' : 'l'}`);
          }
          this.paint(item, ops);
          const { width } = strokeStyle(item);
          const head = item.arrow && width ? arrowHead(commands, width) : null;
          if (head) {
            const [a, b, c] = head.map(([x, y]) => `${num(x)} ${num(y)}`);
            this.paint({ fill: item.stroke!, ...(item.opacity === undefined ? {} : { opacity: item.opacity }) }, [`${a} m ${b} l ${c} l h`]);
          }
          break;
        }
        case 'image':
          this.out.push(`q ${num(item.width)} 0 0 ${num(-item.height)} ${num(item.x)} ${num(item.y + item.height)} cm /I${this.images.get(item.png)} Do Q`);
          break;
        case 'text':
          this.text(item);
          break;
      }
      if (this.out.length === at) continue;
      const [open, close] = this.tags.mark(item, target);
      this.out.splice(at, 0, open);
      this.out.push(close);
    }
  }
}

function* images(items: readonly SceneItem[]): Generator<Uint8Array> {
  for (const item of items) {
    if (item.kind === 'image') yield item.png;
    else if (item.kind === 'clip' || item.kind === 'group') yield* images(item.items);
  }
}

export async function stream(dict: string, data: Uint8Array): Promise<Uint8Array> {
  const z = await pipe(new CompressionStreamCtor!('deflate'), data);
  return concat([utf8(`<< ${dict} /Length ${z.length} /Filter /FlateDecode >>\nstream\n`), z, utf8('\nendstream')]);
}

/**
 * PDF 1.7 bytes with one page per scene, in order. Page size is the scene size at 96 px per inch. Draws rects, lines,
 * paths, clips, PNG images and text lines in the page's `fonts`, embedded as subsets with `ToUnicode`. Lines are laid
 * out in bidi order, each in the direction of its first strong letter (the page direction without one); lines holding letters of a cursively joining right-to-left script are
 * refused with `OutputError` `'rtl-text'` and the lines, before any byte is written. Colours must be `#rrggbb`,
 * `#rrggbbaa`, `rgb()` or `rgba()`, else `OutputError` `'color'`; images must be non-interlaced PNG, else `OutputError` `'image'`. The same
 * input gives the same bytes. The file is tagged: group roles become `Table`, `TR`, `TH`, `TD`, `Figure` (`/Alt` the group
 * name) and `P` in drawing order, `artifact` groups artifacts. Row and table fragments `paginate` cut from one group join
 * into one element per page.
 */
export async function toPdf(pages: readonly Scene[], options: PdfOptions = {}): Promise<Uint8Array> {
  const first = pages[0];
  if (!first) throw new RangeError('toPdf: no pages');
  refuseJoining(pages);
  const objects: (Uint8Array | string)[] = ['', '', ''];
  const add = (body: Uint8Array | string): number => objects.push(body);

  const ids = new Map<Uint8Array, number>();
  for (const png of new Set(pages.flatMap((p) => [...images(p.items)]))) ids.set(png, await addImage(png, add));

  const fonts = await embedFonts(pages, add);

  const kids: number[] = [];
  const tagged: { tags: PageTags; ref: number }[] = [];
  for (const scene of pages) {
    const page = new Page(scene, ids, fonts);
    // Scene px are 3/4 pt; flip y so scene coordinates draw as they are.
    page.out.push(`0.75 0 0 -0.75 0 ${num(scene.height * 0.75)} cm 4 M`);
    page.draw(scene.items);
    const used = [...new Set(images(scene.items))].map((png) => `/I${ids.get(png)} ${ids.get(png)} 0 R`);
    const resources = [
      used.length ? `/XObject << ${used.join(' ')} >>` : '',
      page.fonts.size ? `/Font << ${[...page.fonts].map((ref) => `/F${ref} ${ref} 0 R`).join(' ')} >>` : '',
      page.alphas.size ? `/ExtGState << ${[...page.alphas].map(([key, name]) => `${name} << ${key} >>`).join(' ')} >>` : '',
    ].filter(Boolean);
    const content = add(await stream('', utf8(page.out.join('\n'))));
    const ref = add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(scene.width * 0.75)} ${num(scene.height * 0.75)}] /Resources << ${resources.join(' ')} >> /Contents ${content} 0 R /StructParents ${kids.length} >>`,
    );
    kids.push(ref);
    tagged.push({ tags: page.tags, ref });
  }
  const tree = writeTags(tagged, () => add(''), (n, body) => (objects[n - 1] = body));
  objects[0] =
    `<< /Type /Catalog /Pages 2 0 R /Lang ${text(options.lang ?? first.lang)} /MarkInfo << /Marked true >> /StructTreeRoot ${tree} 0 R` +
    ' /ViewerPreferences << /DisplayDocTitle true >> >>';
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  objects[2] = `<< /Title ${text(options.title ?? first.title)} >>`;

  return file(objects);
}

/** Dictionaries per object stream. */
const PER_STREAM = 1000;

/**
 * The file around numbered objects: streams as indirect objects, every other object in an object stream (ISO 32000-1
 * 7.5.7), and a cross-reference stream (7.5.8) in place of the xref table and trailer.
 */
async function file(objects: readonly (Uint8Array | string)[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [new Uint8Array([...utf8('%PDF-1.7\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  let at = parts[0]!.length;
  // Cross-reference entries by object number: [type, field 2, field 3] as 7.5.8.3 lists them.
  const xref: [number, number, number][] = [[0, 0, 65535]];
  const write = (n: number, body: Uint8Array) => {
    const part = concat([utf8(`${n} 0 obj\n`), body, utf8('\nendobj\n')]);
    xref[n] = [1, at, 0];
    parts.push(part);
    at += part.length;
  };
  const loose: number[] = [];
  objects.forEach((body, i) => (typeof body === 'string' ? loose.push(i + 1) : write(i + 1, body)));
  let next = objects.length + 1;
  // Up to four object streams compress at once, written in number order so the bytes do not change.
  const pending: [number, Promise<Uint8Array>][] = [];
  for (let i = 0; i < loose.length; i += PER_STREAM) {
    const n = next++;
    const batch = loose.slice(i, i + PER_STREAM);
    const head: number[] = [];
    let offset = 0;
    batch.forEach((m, j) => {
      head.push(m, offset);
      // Bodies are ASCII (names and strings are written escaped), so a string's length is its byte length.
      offset += (objects[m - 1] as string).length + 1;
      xref[m] = [2, n, j];
    });
    const index = `${head.join(' ')}\n`;
    const bodies = batch.map((m) => `${objects[m - 1] as string}\n`).join('');
    pending.push([n, stream(`/Type /ObjStm /N ${batch.length} /First ${index.length}`, utf8(index + bodies))]);
    if (pending.length === 4) {
      const [done, body] = pending.shift()!;
      write(done, await body);
    }
  }
  for (const [done, body] of pending) write(done, await body);
  const self = next;
  xref[self] = [1, at, 0];
  const w = Math.ceil(at.toString(16).length / 2);
  const data = new Uint8Array(xref.length * (w + 3));
  xref.forEach(([type, field, index], n) => {
    let p = n * (w + 3);
    data[p++] = type;
    for (let k = w - 1; k >= 0; k--) data[p++] = Math.floor(field / 256 ** k) % 256;
    data[p++] = index >> 8;
    data[p] = index & 255;
  });
  const start = at;
  write(self, await stream(`/Type /XRef /Size ${xref.length} /W [1 ${w} 2] /Root 1 0 R /Info 3 0 R`, data));
  parts.push(utf8(`startxref\n${start}\n%%EOF\n`));
  return concat(parts);
}
