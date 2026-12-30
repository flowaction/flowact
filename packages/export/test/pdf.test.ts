import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { crc32, OutputError, paginate, toPdf, toSvg, type Scene, type SceneItem } from '@flowact/export';
import { content, dict, pages, readPdf, streamData, textString, type PdfDict, type PdfFile, type PdfName, type PdfRef } from './pdf-read.ts';

const scene = (items: SceneItem[], over: Partial<Scene> = {}): Scene => ({
  width: 400, height: 300, direction: 'ltr', lang: 'ko-KR', title: '\uC77C\uC815 \uBCF4\uACE0\uC11C', items,
  bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, fonts: [], missing: [], ...over,
});

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** PNG bytes from scanlines; row y is written with filter type y % 5 so decoding meets every filter. */
function png(width: number, height: number, color: number, depth: number, rows: Uint8Array, chunks: [string, Uint8Array][] = [], interlace = 0): Uint8Array {
  const rowBytes = rows.length / height;
  const bpp = Math.max(1, (({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 })[color]! * depth) >> 3);
  const raw = new Uint8Array(height * (rowBytes + 1));
  for (let y = 0; y < height; y++) {
    const f = y % 5;
    raw[y * (rowBytes + 1)] = f;
    for (let i = 0; i < rowBytes; i++) {
      const at = (yy: number, ii: number) => (yy < 0 || ii < 0 ? 0 : rows[yy * rowBytes + ii]!);
      const [a, b, c] = [at(y, i - bpp), at(y - 1, i), at(y - 1, i - bpp)];
      const predicted = [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]!;
      raw[y * (rowBytes + 1) + 1 + i] = (at(y, i) - predicted) & 255;
    }
  }
  const chunk = (type: string, data: Uint8Array) => {
    const body = new Uint8Array([...Buffer.from(type, 'latin1'), ...data]);
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.set(body, 4);
    out.writeUInt32BE(crc32(body), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([depth, color, 0, 0, interlace], 8);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      ...chunks.map(([t, d]) => chunk(t, d)),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', new Uint8Array()),
    ]),
  );
}

const name = (v: unknown) => (v as PdfName).name;
function xobjects(pdf: PdfFile, page: PdfDict): PdfDict[] {
  return [...dict(pdf, dict(pdf, page.get('Resources')).get('XObject')).values()].map((ref) => dict(pdf, ref));
}

test('xref offsets point at every object', async () => {
  const red = png(1, 1, 2, 8, new Uint8Array([255, 0, 0]));
  const bytes = await toPdf([
    scene([{ kind: 'rect', x: 10, y: 10, width: 50, height: 20, fill: '#3366cc' }, { kind: 'image', x: 0, y: 0, width: 10, height: 10, png: red }]),
    scene([{ kind: 'line', x1: 0, y1: 0, x2: 100, y2: 100, stroke: 'rgb(0, 0, 0)', strokeWidth: 1 }]),
  ]);
  const pdf = readPdf(bytes);
  assert.equal(pdf.version, '1.7');
  const size = pdf.trailer.get('Size') as number;
  assert.equal(pdf.offsets.size + pdf.compressed.size, size - 1, 'every object 1..Size-1 has an in-use xref entry');
  for (const [n, at] of pdf.offsets) assert.equal(Buffer.from(bytes.subarray(at, at + `${n} 0 obj`.length)).toString('latin1'), `${n} 0 obj`);
  assert.ok(bytes[10]! >= 128 && bytes[11]! >= 128, 'binary comment line follows the header');
});

test('objects go into object streams behind an xref stream', async () => {
  const cell = (x: number, y: number): SceneItem => ({ kind: 'group', role: 'cell', items: [{ kind: 'rect', x, y, width: 8, height: 8, fill: '#3366cc' }] });
  const rows = Array.from({ length: 30 }, (_, r): SceneItem => ({ kind: 'group', role: 'row', items: Array.from({ length: 10 }, (_, c) => cell(c * 10, r * 10)) }));
  const red = png(1, 1, 2, 8, new Uint8Array([255, 0, 0]));
  const bytes = await toPdf([scene([{ kind: 'group', role: 'table', items: rows }, { kind: 'image', x: 0, y: 0, width: 10, height: 10, png: red }])]);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(!/\bxref\s+0 \d+|\btrailer\b/.test(text), 'no xref table or trailer');
  const pdf = readPdf(bytes);
  assert.equal(name(pdf.trailer.get('Type')), 'XRef');
  const tree = dict(pdf, dict(pdf, pdf.trailer.get('Root')).get('StructTreeRoot'));
  const top = dict(pdf, tree.get('K')).get('K') as PdfRef[];
  assert.equal(name(dict(pdf, top[0]).get('S')), 'Table', 'structure elements resolve from object streams');
  for (const [n, object] of pdf.objects) {
    const type = (object.value as PdfDict).get('Type');
    if (pdf.offsets.has(n)) assert.ok(object.stream, `object ${n} outside an object stream is a stream`);
    else assert.ok(pdf.compressed.has(n) && !object.stream, `object ${n} is a dictionary in an object stream`);
    if (type && ['ObjStm', 'XRef'].includes(name(type))) assert.ok(pdf.offsets.has(n));
  }
  assert.equal(text.match(/\d+ 0 obj\n/g)!.length, pdf.offsets.size, 'only streams are indirect objects at the top level');
  assert.ok(pdf.compressed.size > 330, 'the 330 structure elements are compressed');
});

test('page count equals the paged scene', async () => {
  const rows = Array.from({ length: 120 }, (_, r): SceneItem => ({ kind: 'rect', x: 0, y: r * 30, width: 700, height: 30, stroke: '#cccccc' }));
  const tall = scene(rows, { width: 700, height: 3600, bands: { rows: rows.map((_, r) => r * 30), columns: [] } });
  const paged = paginate(tall, { size: 'Letter' });
  assert.ok(paged.length > 1);
  const pdf = readPdf(await toPdf(paged));
  const list = pages(pdf);
  assert.equal(list.length, paged.length);
  assert.equal(dict(pdf, dict(pdf, pdf.trailer.get('Root')).get('Pages')).get('Count'), paged.length);
  for (const page of list) assert.deepEqual(page.get('MediaBox'), [0, 0, 612, 792], 'Letter is 612 x 792 pt');
});

test('a PNG image keeps its pixel size', async () => {
  const rgba = Uint8Array.from({ length: 3 * 6 * 4 }, (_, i) => (i * 37 + (i >> 3) * 11) & 255);
  const image = png(3, 6, 6, 8, rgba);
  const pdf = readPdf(await toPdf([scene([{ kind: 'image', x: 20, y: 30, width: 60, height: 40, png: image, alt: 'logo' }])]));
  const [page] = pages(pdf);
  const [xobject] = xobjects(pdf, page!);
  assert.equal(xobject!.get('Width'), 3);
  assert.equal(xobject!.get('Height'), 6);
  assert.equal(name(xobject!.get('ColorSpace')), 'DeviceRGB');
  const ref = [...dict(pdf, dict(pdf, page!.get('Resources')).get('XObject')).values()][0];
  const rgb = rgba.filter((_, i) => i % 4 !== 3);
  const alpha = rgba.filter((_, i) => i % 4 === 3);
  assert.deepEqual(streamData(pdf, ref), rgb, 'colour samples are the PNG pixels without alpha');
  assert.deepEqual(streamData(pdf, xobject!.get('SMask')), alpha, 'soft mask holds the alpha channel');
  assert.match(content(pdf, page!), /q 60 0 0 -40 20 70 cm \/I\d+ Do Q/, 'drawn over the scene box');
});

test('palette, grey key and 16-bit PNGs decode; interlaced and non-PNG bytes are refused', async () => {
  // 2-bit palette, 5 x 1, indices 0 1 2 3 0 with index 1 half transparent.
  const palette = png(5, 1, 3, 2, new Uint8Array([0b00011011, 0b00000000]), [
    ['PLTE', new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255])],
    ['tRNS', new Uint8Array([255, 128])],
  ]);
  const grey = png(2, 1, 0, 16, new Uint8Array([0x12, 0x34, 0xff, 0xff]), [['tRNS', new Uint8Array([0xff, 0xff])]]);
  const pdf = readPdf(await toPdf([scene([0, 1].map((i): SceneItem => ({ kind: 'image', x: 0, y: i * 10, width: 10, height: 10, png: [palette, grey][i]! })))]));
  const [p, g] = xobjects(pdf, pages(pdf)[0]!);
  assert.deepEqual((p!.get('ColorSpace') as unknown[]).slice(0, 3), [{ name: 'Indexed' }, { name: 'DeviceRGB' }, 3]);
  assert.deepEqual(streamData(pdf, p!.get('SMask')), new Uint8Array([255, 128, 255, 255, 255]));
  assert.equal(g!.get('BitsPerComponent'), 16);
  assert.deepEqual(streamData(pdf, g!.get('SMask')), new Uint8Array([255, 0]));

  const index = new Uint8Array([0]);
  const broken = [
    png(1, 1, 2, 8, new Uint8Array(3), [], 1),
    new Uint8Array([1, 2, 3]),
    png(1, 1, 3, 8, index, [['PLTE', new Uint8Array(0)]]),
    png(1, 1, 3, 8, index, [['PLTE', new Uint8Array(4)]]),
    png(1, 1, 3, 1, index, [['PLTE', new Uint8Array(9)]]),
    png(1, 1, 3, 8, index, [['PLTE', new Uint8Array(3)], ['tRNS', new Uint8Array(2)]]),
    png(1, 1, 0, 8, index, [['tRNS', new Uint8Array(1)]]),
  ];
  for (const bytes of broken) {
    await assert.rejects(toPdf([scene([{ kind: 'image', x: 0, y: 0, width: 1, height: 1, png: bytes }])]), (e) => e instanceof OutputError && e.code === 'image');
  }
});

test('document info carries /Title and the catalog /Lang', async () => {
  const pdf = readPdf(await toPdf([scene([])]));
  assert.equal(textString(dict(pdf, pdf.trailer.get('Info')).get('Title')), '\uC77C\uC815 \uBCF4\uACE0\uC11C');
  assert.equal(textString(dict(pdf, pdf.trailer.get('Root')).get('Lang')), 'ko-KR');
  const named = readPdf(await toPdf([scene([])], { title: 'Plan (draft)', lang: 'en' }));
  assert.equal(textString(dict(named, named.trailer.get('Info')).get('Title')), 'Plan (draft)');
  assert.equal(textString(dict(named, named.trailer.get('Root')).get('Lang')), 'en');
});

test('shapes become path operators in scene px under one flip transform', async () => {
  const pdf = readPdf(
    await toPdf([
      scene([
        { kind: 'clip', x: 5, y: 5, width: 390, height: 290, items: [
          { kind: 'rect', x: 10, y: 20, width: 30, height: 40, fill: '#ff0000', stroke: '#00000080', strokeWidth: 2, dash: [4, 2] },
          { kind: 'rect', x: 50, y: 20, width: 30, height: 40, radius: 4, fill: 'rgba(0, 0, 255, 0.5)', opacity: 0.5 },
          { kind: 'group', role: 'figure', name: 'links', items: [
            { kind: 'path', d: 'M 100 100 C 120,100 140,120 140,140 L 200 140', stroke: '#333333', strokeWidth: 1.5, arrow: true },
            { kind: 'path', d: 'M 10 200 L 30 180 L 50 200 Z', fill: '#00ff00' },
          ] },
          { kind: 'line', x1: 0, y1: 250, x2: 400, y2: 250, stroke: '#cccccc', strokeWidth: 1 },
        ] },
      ]),
    ]),
  );
  const [page] = pages(pdf);
  const ops = content(pdf, page!);
  assert.equal(ops.split('\n')[0], '0.75 0 0 -0.75 0 225 cm 4 M');
  assert.match(ops, /q 5 5 390 290 re W n\n/);
  assert.match(ops, /1 0 0 rg\n0 0 0 RG\n2 w\n\[4 2\] 0 d\n10 20 30 40 re\nB Q/);
  assert.match(ops, /54 20 m\n76 20 l\n78.209 20 80 21.791 80 24 c\n/, 'rounded corner is one Bezier quarter of radius 4');
  assert.match(ops, /100 100 m\n120 100 140 120 140 140 c\n200 140 l\nS Q/);
  assert.match(ops, /200 140 m 194.75 143 l 194.75 137 l h\nf Q/, 'arrow head 3.5 stroke widths long with its tip on the last point');
  assert.match(ops, /10 200 m\n30 180 l\n50 200 l\nh\nf Q/);
  assert.match(ops, /0 250 m 400 250 l\nS Q/);
  const gs = dict(pdf, dict(pdf, page!.get('Resources')).get('ExtGState'));
  assert.deepEqual(
    [...gs.values()].map((v) => [(v as PdfDict).get('ca'), (v as PdfDict).get('CA')]),
    [[1, 0.502], [0.25, 0.5]],
    'colour alpha times opacity per fill and stroke',
  );
});

test('colours outside the four CSS forms are refused with the value', async () => {
  for (const fill of ['oklch(70% 0.1 200)', 'red', '#fff', 'color-mix(in srgb, red, blue)', 'rgb(1.2.3,0,0)', 'rgba(0,0,0,.)']) {
    await assert.rejects(
      toPdf([scene([{ kind: 'rect', x: 0, y: 0, width: 1, height: 1, fill }])]),
      (e) => e instanceof OutputError && e.code === 'color' && e.message.includes(fill),
    );
  }
});

test('the same pages give the same bytes', async () => {
  const items: SceneItem[] = [{ kind: 'image', x: 0, y: 0, width: 4, height: 4, png: png(2, 2, 0, 8, new Uint8Array([0, 64, 128, 255])) }];
  assert.deepEqual(await toPdf([scene(items), scene(items)]), await toPdf([scene(items), scene(items)]));
  const pdf = readPdf(await toPdf([scene(items), scene(items)]));
  assert.equal(xobjects(pdf, pages(pdf)[0]!).length, 1);
  assert.equal((pages(pdf)[0]!.get('Resources') as PdfDict).get('XObject') instanceof Map, true);
  const refs = pages(pdf).map((p) => [...dict(pdf, (p.get('Resources') as PdfDict).get('XObject')).values()][0] as PdfRef);
  assert.equal(refs[0]!.ref, refs[1]!.ref, 'one image object shared by both pages');
  await assert.rejects(toPdf([]), RangeError);
});

test('a PNG with a bad chunk CRC is refused with code image', async () => {
  const good = png(1, 1, 0, 8, new Uint8Array([7]));
  const chunks = (bytes: Uint8Array) => {
    const out: string[] = [];
    for (let at = 8; at < bytes.length; at += 12 + Buffer.from(bytes).readUInt32BE(at)) out.push(Buffer.from(bytes.subarray(at + 4, at + 8)).toString('latin1'));
    return out;
  };
  assert.deepEqual(chunks(good), ['IHDR', 'IDAT', 'IEND']);
  for (const type of ['IHDR', 'IDAT', 'IEND']) {
    const bad = good.slice();
    const at = Buffer.from(bad).indexOf(type) - 4;
    bad[at + 8 + Buffer.from(bad).readUInt32BE(at) + 3]! ^= 1;
    await assert.rejects(toPdf([scene([{ kind: 'image', x: 0, y: 0, width: 1, height: 1, png: bad }])]), (e) => e instanceof OutputError && e.code === 'image' && e.message.includes(type), type);
  }
  await toPdf([scene([{ kind: 'image', x: 0, y: 0, width: 1, height: 1, png: good }])]);
});

test('a 16-bit tRNS key becomes an 8-bit SMask', async () => {
  const be = (...v: number[]) => new Uint8Array(v.flatMap((n) => [n >> 8, n & 255]));
  const images = [
    png(2, 1, 0, 16, be(0x1234, 0xffff), [['tRNS', be(0x1234)]]),
    png(2, 1, 2, 16, be(1, 2, 3, 1, 2, 4), [['tRNS', be(1, 2, 4)]]),
    // At 2 bits only the low 2 bits of the key count (PNG 3 11.3.1.1), so 0x0102 is the value 2.
    png(4, 1, 0, 2, new Uint8Array([0b00011011]), [['tRNS', be(0x0102)]]),
  ];
  const pdf = readPdf(await toPdf([scene(images.map((bytes, i): SceneItem => ({ kind: 'image', x: 0, y: i * 10, width: 10, height: 10, png: bytes })))]));
  const masks = xobjects(pdf, pages(pdf)[0]!).map((x) => [x.get('Mask'), dict(pdf, x.get('SMask')).get('BitsPerComponent'), [...streamData(pdf, x.get('SMask'))]]);
  assert.deepEqual(masks, [
    [undefined, 8, [0, 255]],
    [undefined, 8, [255, 0]],
    [undefined, 8, [255, 255, 0, 255]],
  ]);
});

test('toPdf refuses the path data paginate refuses', async () => {
  for (const d of ['M 0 0 l 5 5', 'M 0 0 H 5', 'L 5 5', 'M 0 0 L 5', 'M 0 0 C 1 1 2 2', 'M 0 0 Z 3', '5 5 M 0 0', 'M 0 0 L 1e 2']) {
    const s = scene([{ kind: 'path', d, stroke: '#000000' }]);
    assert.throws(() => paginate(s), RangeError, `paginate ${d}`);
    await assert.rejects(toPdf([s]), RangeError, `toPdf ${d}`);
    assert.throws(() => toSvg(s), RangeError, `toSvg ${d}`);
  }
  const ok = scene([{ kind: 'path', d: 'M 0,0 1 1 L 2 2 3 3 C 4 4 5 5 6 6 Z', stroke: '#000000' }]);
  assert.match(content(readPdf(await toPdf([ok])), pages(readPdf(await toPdf([ok])))[0]!), /0 0 m\n1 1 l\n2 2 l\n3 3 l\n4 4 5 5 6 6 c\nh\nS Q/, 'pairs after M are lines');
  assert.equal(paginate(ok, { margin: 0 }).length, 1);
});

/** What each writer draws for one shape: stroke width (0 for none), dash and opacity. */
async function drawn(item: SceneItem): Promise<{ pdf: [number, string, number]; svg: [number, string, number] }> {
  const pdf = readPdf(await toPdf([scene([item])]));
  const [page] = pages(pdf);
  const ops = content(pdf, page!);
  const gs = dict(pdf, page!.get('Resources')).get('ExtGState');
  const alpha = gs === undefined ? 1 : ((dict(pdf, gs).values().next().value as PdfDict).get('ca') as number);
  const el = /<(?:rect|line|path)\b[^>]*>/.exec(toSvg(scene([item])))![0];
  const svgAttr = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(el)?.[1];
  return {
    pdf: [/ RG\n/.test(ops) ? Number(/([\d.]+) w\n/.exec(ops)![1]) : 0, /\[([\d. ]+)\] 0 d/.exec(ops)?.[1] ?? '', alpha],
    svg: [svgAttr('stroke') === undefined ? 0 : Number(svgAttr('stroke-width') ?? 1), svgAttr('stroke-dasharray') ?? '', Number(svgAttr('fill-opacity') ?? 1)],
  };
}

test('out-of-range opacity, stroke width and dash follow one rule', async () => {
  const rect = (over: Partial<SceneItem>): SceneItem => ({ kind: 'rect', x: 10, y: 10, width: 50, height: 20, fill: '#336699', stroke: '#000000', strokeWidth: 2, ...over }) as SceneItem;
  const cases: [SceneItem, [number, string, number]][] = [
    [rect({}), [2, '', 1]],
    [rect({ opacity: 2 }), [2, '', 1]],
    [rect({ opacity: -1 }), [2, '', 0]],
    [rect({ opacity: 0.5 }), [2, '', 0.5]],
    [rect({ strokeWidth: -2 }), [0, '', 1]],
    [rect({ strokeWidth: 0 }), [0, '', 1]],
    [rect({ dash: [5, -1] }), [2, '', 1]],
    [rect({ dash: [0, 0] }), [2, '', 1]],
    [rect({ dash: [4, 0] }), [2, '4 0', 1]],
    [{ kind: 'path', d: 'M 0 0 L 9 9', stroke: '#000000', strokeWidth: 0, fill: '#ff0000' }, [0, '', 1]],
  ];
  for (const [item, want] of cases) {
    const { pdf, svg } = await drawn(item);
    assert.deepEqual(pdf, want, `PDF ${JSON.stringify(item)}`);
    assert.deepEqual(svg, want, `SVG ${JSON.stringify(item)}`);
  }
  const line: SceneItem = { kind: 'line', x1: 0, y1: 0, x2: 9, y2: 9, stroke: '#000000', strokeWidth: 0 };
  const pdf = readPdf(await toPdf([scene([line])]));
  assert.doesNotMatch(content(pdf, pages(pdf)[0]!), / l\nS/, 'a 0-wide line draws nothing in PDF');
  assert.doesNotMatch(toSvg(scene([line])), /stroke=/, 'nor in SVG');
});

test('arrow heads have one outline in PDF and SVG', async () => {
  const cases: [string, [number, number], [number, number]][] = [
    ['M 10 10 L 50 10', [50, 10], [10, 10]],
    ['M 10 10 L 50 10 L 50 50 Z', [10, 10], [50, 50]],
    ['M 10 10 C 20 30 50 50 50 50', [50, 50], [20, 30]],
    ['M 10 10 L 40 10 L 40 10', [40, 10], [10, 10]],
  ];
  for (const [d, tip, from] of cases) {
    const item: SceneItem = { kind: 'path', d, stroke: '#333333', strokeWidth: 2, arrow: true };
    const pdf = readPdf(await toPdf([scene([item])]));
    const pdfHead = /^(\S+ \S+) m (\S+ \S+) l (\S+ \S+) l h$/m.exec(content(pdf, pages(pdf)[0]!))!.slice(1);
    const svgHead = /\/><path d="M (\S+ \S+) L (\S+ \S+) L (\S+ \S+) Z"/.exec(toSvg(scene([item])))!.slice(1);
    assert.deepEqual([...svgHead].sort(), [...pdfHead].sort(), `${d}: one triangle`);
    const [t, a, b] = pdfHead.map((p) => p.split(' ').map(Number) as [number, number]);
    assert.deepEqual(t, tip, `tip of ${d}`);
    const base = [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2];
    const len = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
    assert.ok(Math.hypot(base[0]! - (tip[0] - ((tip[0] - from[0]) / len) * 7), base[1]! - (tip[1] - ((tip[1] - from[1]) / len) * 7)) < 0.002, `${d} points from ${from}`);
  }
});

/** Premultiplied 0..255 colour and its 0..1 alpha. */
type Px = [number, number, number, number];
const over = (top: Px, under: Px): Px => top.map((v, i) => v + under[i]! * (1 - top[3])) as Px;
const paintPx = (rgb: number[], alpha: number): Px => [...rgb.map((v) => v * alpha), alpha] as Px;
const hexPx = (hex: string, alpha: number) => paintPx([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), alpha * (hex.length > 7 ? parseInt(hex.slice(7), 16) / 255 : 1));
const WHITE: Px = [255, 255, 255, 1];

/** A pixel every paint of the SVG covers, over white: each element and `<g>` with `opacity` composites as one group (SVG 2 13.5). */
function svgPixel(svg: string): number[] {
  const groups: [Px, number][] = [[[0, 0, 0, 0], 1]];
  const end = () => {
    const [px, opacity] = groups.pop()!;
    groups.at(-1)![0] = over(px.map((v) => v * opacity) as Px, groups.at(-1)![0]);
  };
  for (const [, close, tag, attrs] of svg.matchAll(/<(\/?)(g|rect|line|path)\b([^>]*)>/g)) {
    const attr = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(attrs!)?.[1];
    if (close) end();
    else {
      groups.push([[0, 0, 0, 0], Number(attr('opacity') ?? 1)]);
      if (tag === 'g') continue;
      const top = groups.at(-1)!;
      if (attr('fill') && attr('fill') !== 'none') top[0] = over(hexPx(attr('fill')!, Number(attr('fill-opacity') ?? 1)), top[0]);
      if (attr('stroke')) top[0] = over(hexPx(attr('stroke')!, Number(attr('stroke-opacity') ?? 1)), top[0]);
      end();
    }
  }
  return over(groups[0]![0], WHITE).slice(0, 3).map(Math.round);
}

/** The same pixel from the page content: each `f`, `S` or `B` over the last, with the `/ca` or `/CA` in force. */
function pdfPixel(pdf: PdfFile): number[] {
  const page = pages(pdf)[0]!;
  const states = dict(pdf, dict(pdf, page.get('Resources')).get('ExtGState'));
  let px = WHITE;
  let [fill, stroke, ca, CA, args] = [[0, 0, 0], [0, 0, 0], 1, 1, [] as string[]];
  for (const op of content(pdf, page).split(/\s+/)) {
    if (/^[-\d./]/.test(op)) {
      args.push(op);
      continue;
    }
    if (op === 'q') [ca, CA] = [1, 1];
    if (op === 'gs') [ca, CA] = ['ca', 'CA'].map((k) => dict(pdf, states.get(args[0]!.slice(1))).get(k) as number) as [number, number];
    if (op === 'rg') fill = args.map((v) => Number(v) * 255);
    if (op === 'RG') stroke = args.map((v) => Number(v) * 255);
    if (op === 'f' || op === 'B') px = over(paintPx(fill, ca), px);
    if (op === 'S' || op === 'B') px = over(paintPx(stroke, CA), px);
    args = [];
  }
  return px.slice(0, 3).map(Math.round);
}

test('a shape with fill and stroke composites opacity the same in SVG and PDF', async () => {
  const items: SceneItem[] = [
    { kind: 'rect', x: 10, y: 10, width: 50, height: 20, fill: '#3366cc', stroke: '#ffcc00', strokeWidth: 8, opacity: 0.5 },
    { kind: 'rect', x: 10, y: 10, width: 50, height: 20, fill: '#3366cc80', stroke: '#00000080', strokeWidth: 8, opacity: 0.4 },
    { kind: 'path', d: 'M 10 10 L 60 30 Z', fill: '#3366cc', stroke: '#ffcc00', strokeWidth: 4, opacity: 0.5 },
    { kind: 'path', d: 'M 10 10 L 60 10', stroke: '#ffcc00', strokeWidth: 4, arrow: true, opacity: 0.5 },
  ];
  for (const item of items) {
    const s = scene([item]);
    const pdf = pdfPixel(readPdf(await toPdf([s])));
    assert.notDeepEqual(pdf, [255, 255, 255]);
    assert.deepEqual(svgPixel(toSvg(s)), pdf, JSON.stringify(item));
  }
});
