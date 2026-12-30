/**
 * Self-read check for PDFs `toPdf` writes: one cross-reference stream, objects in object streams, direct stream
 * `/Length`, `/FlateDecode` only. Not a general PDF reader. Written from ISO 32000-1:2008 7.3 (objects) and 7.5 (file structure).
 */
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';

export type PdfValue = number | boolean | null | PdfName | PdfRef | PdfString | PdfValue[] | PdfDict;
export interface PdfName {
  readonly name: string;
}
export interface PdfRef {
  readonly ref: number;
}
export interface PdfString {
  readonly bytes: Uint8Array;
}
export type PdfDict = Map<string, PdfValue>;
export interface PdfObject {
  readonly value: PdfValue;
  /** Raw stream bytes, still filtered. */
  readonly stream?: Uint8Array;
}

export interface PdfFile {
  readonly version: string;
  /** Object number to the byte offset the xref stream gives, for objects outside object streams. */
  readonly offsets: ReadonlyMap<number, number>;
  /** Object number to the object stream that holds it and its index there. */
  readonly compressed: ReadonlyMap<number, readonly [number, number]>;
  readonly objects: ReadonlyMap<number, PdfObject>;
  /** The xref stream dictionary, which carries the trailer entries. */
  readonly trailer: PdfDict;
}

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');
const WS = /[\0\t\n\f\r ]/;
const DELIM = /[\0\t\n\f\r ()<>[\]{}/%]/;

/** Parses one value at `at` and returns it with the offset after it. */
function parseValue(s: string, at: number): [PdfValue, number] {
  const skip = () => {
    for (;;) {
      while (at < s.length && WS.test(s[at]!)) at++;
      if (s[at] !== '%') return;
      while (at < s.length && s[at] !== '\n' && s[at] !== '\r') at++;
    }
  };
  const value = (): PdfValue => {
    skip();
    const c = s[at]!;
    if (s.startsWith('<<', at)) {
      at += 2;
      const dict: PdfDict = new Map();
      for (skip(); !s.startsWith('>>', at); skip()) {
        const key = value();
        if (!(key && typeof key === 'object' && 'name' in key)) throw new Error(`dict key is not a name at ${at}`);
        dict.set(key.name, value());
      }
      at += 2;
      return dict;
    }
    if (c === '[') {
      at++;
      const list: PdfValue[] = [];
      for (skip(); s[at] !== ']'; skip()) list.push(value());
      at++;
      return list;
    }
    if (c === '/') {
      let end = at + 1;
      while (end < s.length && !DELIM.test(s[end]!)) end++;
      const name = s.slice(at + 1, end).replace(/#([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      at = end;
      return { name };
    }
    if (c === '<') {
      const end = s.indexOf('>', at);
      const hex = s.slice(at + 1, end).replace(/\s/g, '');
      at = end + 1;
      return { bytes: Uint8Array.from(Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex')) };
    }
    if (c === '(') {
      const out: number[] = [];
      let depth = 0;
      for (at++; ; at++) {
        const ch = s[at]!;
        if (ch === '\\') {
          const next = s[++at]!;
          const escape: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };
          if (/[0-7]/.test(next)) {
            const oct = /^[0-7]{1,3}/.exec(s.slice(at))![0];
            out.push(parseInt(oct, 8) & 255);
            at += oct.length - 1;
          } else if (next === '\r' || next === '\n') {
            if (next === '\r' && s[at + 1] === '\n') at++;
          } else out.push(escape[next] ?? next.charCodeAt(0));
          continue;
        }
        if (ch === '(') depth++;
        if (ch === ')' && depth-- === 0) break;
        out.push(ch.charCodeAt(0));
      }
      at++;
      return { bytes: Uint8Array.from(out) };
    }
    const word = /^[^\0\t\n\f\r ()<>[\]{}/%]+/.exec(s.slice(at, at + 64))![0];
    at += word.length;
    if (word === 'true' || word === 'false') return word === 'true';
    if (word === 'null') return null;
    const n = Number(word);
    if (Number.isNaN(n)) throw new Error(`unexpected token ${JSON.stringify(word)}`);
    // `n g R` is a reference.
    const ref = /^\s+(\d+)\s+R(?=[\s/<>[\]()]|$)/.exec(s.slice(at, at + 32));
    if (Number.isInteger(n) && ref) {
      at += ref[0].length;
      return { ref: n };
    }
    return n;
  };
  const v = value();
  return [v, at];
}

/**
 * Parses the file through its cross-reference stream (7.5.8) and object streams (7.5.7). Checks that every offset starts
 * its `n 0 obj` and every compressed object sits at its index in its object stream; throws on the first mismatch.
 */
export function readPdf(bytes: Uint8Array): PdfFile {
  const s = latin1(bytes);
  const version = /^%PDF-(\d\.\d)/.exec(s)?.[1];
  if (!version) throw new Error('no %PDF- header');
  const tail = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s);
  if (!tail) throw new Error('no startxref at the end');
  const indirect = (n: number | null, offset: number): [number, PdfObject] => {
    const head = /^(\d+) 0 obj\s/.exec(s.slice(offset, offset + 32));
    if (!head || (n !== null && Number(head[1]) !== n)) throw new Error(`xref offset ${offset} of object ${n} does not start "${n} 0 obj"`);
    let [value, end] = parseValue(s, offset + head[0].length);
    let stream: Uint8Array | undefined;
    const open = /^\s*stream\r?\n/.exec(s.slice(end, end + 16));
    if (open) {
      const length = (value as PdfDict).get('Length');
      if (typeof length !== 'number') throw new Error(`object ${head[1]} stream /Length is not a direct number`);
      const start = end + open[0].length;
      stream = bytes.subarray(start, start + length);
      end = start + length;
      if (!/^\s*endstream/.test(s.slice(end, end + 16))) throw new Error(`object ${head[1]} stream does not end at its /Length`);
      end = s.indexOf('endstream', end) + 9;
    }
    if (!/^\s*endobj/.test(s.slice(end, end + 16))) throw new Error(`object ${head[1]} has no endobj`);
    return [Number(head[1]), stream ? { value, stream } : { value }];
  };
  const inflate = (object: PdfObject, type: string): string => {
    const d = object.value as PdfDict;
    if ((d.get('Type') as PdfName | undefined)?.name !== type) throw new Error(`object is not /Type /${type}`);
    return latin1(inflateSync(object.stream!));
  };

  const xrefAt = Number(tail[1]);
  const [xrefNumber, xrefObject] = indirect(null, xrefAt);
  const trailer = xrefObject.value as PdfDict;
  const entries = inflate(xrefObject, 'XRef');
  const [w1, w2, w3] = trailer.get('W') as number[];
  const index = (trailer.get('Index') as number[] | undefined) ?? [0, trailer.get('Size') as number];
  const field = (at: number, width: number) => [...entries.slice(at, at + width)].reduce((v, c) => v * 256 + c.charCodeAt(0), 0);
  const offsets = new Map<number, number>();
  const compressed = new Map<number, readonly [number, number]>();
  let at = 0;
  for (let i = 0; i < index.length; i += 2) {
    for (let n = index[i]!; n < index[i]! + index[i + 1]!; n++, at += w1! + w2! + w3!) {
      const type = w1 ? field(at, w1) : 1;
      if (type === 1) offsets.set(n, field(at + w1!, w2!));
      else if (type === 2) compressed.set(n, [field(at + w1!, w2!), field(at + w1! + w2!, w3!)]);
    }
  }
  if (at !== entries.length) throw new Error(`xref stream holds ${entries.length} bytes, its /Index and /W need ${at}`);
  if (offsets.get(xrefNumber) !== xrefAt) throw new Error(`xref stream ${xrefNumber} has no entry for its own offset`);

  const objects = new Map<number, PdfObject>();
  for (const [n, offset] of offsets) objects.set(n, indirect(n, offset)[1]);
  const containers = new Map<number, { text: string; first: number; pairs: number[] }>();
  for (const [n, [container, i]] of compressed) {
    let held = containers.get(container);
    if (!held) {
      const object = objects.get(container);
      if (!object) throw new Error(`object ${n} is in object stream ${container}, which the xref does not place`);
      const text = inflate(object, 'ObjStm');
      const d = object.value as PdfDict;
      const first = d.get('First') as number;
      const pairs = text.slice(0, first).trim().split(/\s+/).map(Number);
      if (pairs.length !== 2 * (d.get('N') as number)) throw new Error(`object stream ${container} header does not list /N objects`);
      containers.set(container, (held = { text, first, pairs }));
    }
    if (held.pairs[2 * i] !== n) throw new Error(`object stream ${container} index ${i} holds object ${held.pairs[2 * i]}, not ${n}`);
    const [value, end] = parseValue(held.text, held.first + held.pairs[2 * i + 1]!);
    if (/^\s*stream/.test(held.text.slice(end, end + 16))) throw new Error(`object ${n} is a stream inside an object stream`);
    objects.set(n, { value });
  }
  return { version, offsets, compressed, objects, trailer };
}

export function resolve(pdf: PdfFile, value: PdfValue | undefined): PdfValue | undefined {
  return value && typeof value === 'object' && 'ref' in value ? pdf.objects.get(value.ref)?.value : value;
}

export function dict(pdf: PdfFile, value: PdfValue | undefined): PdfDict {
  const v = resolve(pdf, value);
  if (!(v instanceof Map)) throw new Error(`not a dictionary: ${JSON.stringify(v)}`);
  return v;
}

/** Page dictionaries in page tree order. */
export function pages(pdf: PdfFile): PdfDict[] {
  const walk = (node: PdfDict): PdfDict[] =>
    (node.get('Type') as PdfName).name === 'Pages' ? (node.get('Kids') as PdfRef[]).flatMap((k) => walk(dict(pdf, k))) : [node];
  return walk(dict(pdf, dict(pdf, pdf.trailer.get('Root')).get('Pages')));
}

/** A text string: UTF-16BE after a byte order mark, else PDFDocEncoding read as Latin-1. */
export function textString(value: PdfValue | undefined): string {
  const { bytes } = value as PdfString;
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes.subarray(2)).swap16().toString('utf16le');
  return latin1(bytes);
}

/** Stream bytes of an indirect object after `/FlateDecode`. */
export function streamData(pdf: PdfFile, ref: PdfValue | undefined): Uint8Array {
  const object = pdf.objects.get((ref as PdfRef).ref)!;
  const filter = (object.value as PdfDict).get('Filter') as PdfName | undefined;
  return filter?.name === 'FlateDecode' ? Uint8Array.from(inflateSync(object.stream!)) : object.stream!;
}

/** A page's content stream as text. */
export function content(pdf: PdfFile, page: PdfDict): string {
  return latin1(streamData(pdf, page.get('Contents')));
}

/**
 * CID to text from a ToUnicode CMap (bfchar and bfrange, UTF-16BE destinations). As ISO 32000-1 9.10.3 reads a bfrange: source
 * codes differ in the last byte only, and only the destination's last byte counts up, without carry.
 */
export function toUnicode(cmap: string): Map<number, string> {
  const out = new Map<number, string>();
  const utf16 = (hex: string) => String.fromCharCode(...(hex.match(/..../g) ?? []).map((h) => parseInt(h, 16)));
  for (const [, body] of cmap.matchAll(/beginbfchar\n([^]*?)\nendbfchar/g)) {
    for (const [, src, dst] of body!.matchAll(/<(\w+)> <(\w+)>/g)) out.set(parseInt(src!, 16), utf16(dst!));
  }
  for (const [, body] of cmap.matchAll(/beginbfrange\n([^]*?)\nendbfrange/g)) {
    for (const [, lo, hi, dst] of body!.matchAll(/<(\w+)> <(\w+)> <(\w+)>/g)) {
      const [from, to, units] = [parseInt(lo!, 16), parseInt(hi!, 16), utf16(dst!)];
      assert.equal(from >> 8, to >> 8, `bfrange <${lo}> <${hi}> crosses a source byte`);
      const last = units.charCodeAt(units.length - 1);
      for (let cid = from; cid <= to; cid++) {
        out.set(cid, units.slice(0, -1) + String.fromCharCode((last & 0xff00) | ((last + cid - from) & 0xff)));
      }
    }
  }
  return out;
}

export interface Shown {
  readonly font: number;
  readonly size: number;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly cids: number[];
}

/** The runs a page shows, in order. */
export function shown(pdf: PdfFile, page: PdfDict): Shown[] {
  const runs = content(pdf, page).matchAll(/\/F(\d+) ([\d.]+) Tf ([\d.]+) Tz 1 0 0 -1 ([-\d.]+) ([-\d.]+) Tm <([0-9A-F]*)> Tj/g);
  return [...runs].map(([, f, size, scale, x, y, hex]) => ({
    font: +f!, size: +size!, scale: +scale!, x: +x!, y: +y!, cids: (hex!.match(/..../g) ?? []).map((h) => parseInt(h, 16)),
  }));
}

export interface Embedded {
  readonly type0: PdfDict;
  readonly cidFont: PdfDict;
  readonly descriptor: PdfDict;
  readonly toUnicode: Map<number, string>;
}

export function embedded(pdf: PdfFile, ref: number): Embedded {
  const type0 = dict(pdf, { ref });
  const cidFont = dict(pdf, (type0.get('DescendantFonts') as PdfRef[])[0]);
  const descriptor = dict(pdf, cidFont.get('FontDescriptor'));
  return { type0, cidFont, descriptor, toUnicode: toUnicode(Buffer.from(streamData(pdf, type0.get('ToUnicode'))).toString('latin1')) };
}
