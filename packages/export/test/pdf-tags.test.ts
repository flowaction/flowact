import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Font, layoutText, paginate, readFont, type Scene, type SceneGroup, type SceneItem, type SceneRole, type SceneText, toPdf } from '@flowact/export';
import { content, dict, pages, readPdf, resolve, streamData, textString, toUnicode, type PdfDict, type PdfFile, type PdfName, type PdfRef, type PdfValue } from './pdf-read.ts';
import { glyfTestFont } from './test-glyf.ts';

const font = readFont(glyfTestFont([{ advance: 500 }, ...[...' ABCDEFNameDysPlnot0123456789'].map((char) => ({ char, advance: 500, contours: [[[0, 0], [400, 0], [400, 700]] as [number, number][]] }))]));

const scene = (items: SceneItem[], over: Partial<Scene> = {}): Scene => ({
  width: 200, height: 140, direction: 'ltr', lang: 'en', title: 'tags', items, fonts: [font],
  bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, missing: [], ...over,
});
const line = (text: string, x: number, y: number): SceneText => {
  const { width, runs } = layoutText(text, [font], { size: 10 }).lines[0]!;
  return { kind: 'text', x, y, text, size: 10, weight: 400, fill: '#000000', anchor: 'start', width, runs };
};
const group = (role: SceneRole, items: SceneItem[], name?: string): SceneGroup => ({ kind: 'group', role, items, ...(name === undefined ? {} : { name }) });
const rule = (y: number): SceneItem => group('artifact', [{ kind: 'line', x1: 0, y1: y, x2: 200, y2: y, stroke: '#cccccc', strokeWidth: 1 }]);

/** Name and days columns, a header row 20 px high and one 20 px row per task. */
function table(tasks: readonly [string, string][]): SceneGroup {
  const row = (role: 'header' | 'cell', cells: readonly string[], y: number) =>
    group('row', [rule(y + 20), ...cells.map((c, i) => group(role, [line(c, 100 * i + 4, y + 14)]))]);
  return group('table', [row('header', ['Name', 'Days'], 0), ...tasks.map((t, i) => row('cell', t, 20 + 20 * i))]);
}
const tasks: [string, string][] = [['A', '3'], ['B', '5'], ['C', '2'], ['D', '1'], ['E', '4'], ['F', '6']];

interface Node {
  readonly type: string;
  readonly alt?: string;
  readonly text: string;
  readonly kids: readonly Node[];
}

const name = (v: PdfValue | undefined) => (v as PdfName).name;

/** Each page's marked-content sequences by MCID: tag and the text its runs show, read back through `ToUnicode`. */
function marked(pdf: PdfFile, page: PdfDict): Map<number, { tag: string; text: string }> {
  const fonts = dict(pdf, dict(pdf, page.get('Resources')).get('Font') ?? new Map());
  const cmaps = new Map([...fonts].map(([key, ref]) => [key, toUnicode(Buffer.from(streamData(pdf, dict(pdf, ref).get('ToUnicode'))).toString('latin1'))]));
  const out = new Map<number, { tag: string; text: string }>();
  for (const [, tag, mcid, body] of content(pdf, page).matchAll(/\/(\w+) << \/MCID (\d+) >> BDC\n([^]*?)\nEMC/g)) {
    const runs = [...body!.matchAll(/\/(F\d+) [\d.]+ Tf .*? <([0-9A-F]*)> Tj/g)];
    const text = runs.map(([, f, hex]) => (hex!.match(/..../g) ?? []).map((h) => cmaps.get(f!)!.get(parseInt(h, 16))).join('')).join('');
    assert.ok(!out.has(+mcid!), `MCID ${mcid} is used once`);
    out.set(+mcid!, { tag: tag!, text });
  }
  return out;
}

/**
 * The structure tree from `/StructTreeRoot` `/K` down, checking on the way that each MCID's marked content carries its
 * element's type, the parent tree maps every MCID back to its element, and every MCID of every page is in the tree once.
 */
function structure(pdf: PdfFile): Node[] {
  const catalog = dict(pdf, pdf.trailer.get('Root'));
  const root = dict(pdf, catalog.get('StructTreeRoot'));
  const pageList = pages(pdf);
  const pageRefs = (dict(pdf, catalog.get('Pages')).get('Kids') as PdfRef[]).map((r) => r.ref);
  const content = pageList.map((p) => marked(pdf, p));
  const nums = dict(pdf, root.get('ParentTree')).get('Nums') as PdfValue[];
  const parents = new Map<number, PdfRef[]>();
  for (let i = 0; i < nums.length; i += 2) parents.set(nums[i] as number, resolve(pdf, nums[i + 1]) as PdfRef[]);
  const seen = new Set<string>();
  const walk = (ref: PdfRef): Node => {
    const elem = dict(pdf, ref);
    assert.ok(!elem.has('Type') || name(elem.get('Type')) === 'StructElem');
    const type = name(elem.get('S'));
    const kids: Node[] = [];
    let text = '';
    const list = elem.get('K') ?? [];
    for (const k of (Array.isArray(list) ? list : [list]) as PdfValue[]) {
      if (typeof k !== 'number') {
        assert.equal((dict(pdf, k).get('P') as PdfRef).ref, ref.ref, 'a kid names its parent');
        kids.push(walk(k as PdfRef));
        continue;
      }
      const page = pageRefs.indexOf((elem.get('Pg') as PdfRef).ref);
      const index = pageList[page]!.get('StructParents') as number;
      assert.equal(parents.get(index)![k]!.ref, ref.ref, `parent tree maps page ${page} MCID ${k} to its element`);
      assert.equal(content[page]!.get(k)!.tag, type, `page ${page} MCID ${k} is marked /${type}`);
      seen.add(`${page}:${k}`);
      text += content[page]!.get(k)!.text;
    }
    const alt = elem.get('Alt');
    return { type, ...(alt === undefined ? {} : { alt: textString(alt) }), text, kids };
  };
  const document = dict(pdf, root.get('K'));
  assert.equal(name(document.get('S')), 'Document');
  const tree = ((document.get('K') ?? []) as PdfRef[]).map(walk);
  assert.equal(seen.size, content.reduce((n, c) => n + c.size, 0), 'every marked-content sequence is in the tree');
  return tree;
}

/** `Type(alt)"text"[kids]`, for comparing trees at a glance. */
const show = (n: Node): string => `${n.type}${n.alt === undefined ? '' : `(${n.alt})`}${n.text ? JSON.stringify(n.text) : ''}${n.kids.length ? `[${n.kids.map(show).join(' ')}]` : ''}`;

/** A 1 x 1 grey PNG. */
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64'));

const rows = (list: readonly [string, string][]) => `Table[TR[TH"Name" TH"Days"] ${list.map(([a, b]) => `TR[TD"${a}" TD"${b}"]`).join(' ')}]`;

test('a table scene becomes Table, TR and TD structure', async () => {
  const pdf = readPdf(await toPdf([scene([table(tasks)])]));
  assert.deepEqual(structure(pdf).map(show), [rows(tasks)]);

  const catalog = dict(pdf, pdf.trailer.get('Root'));
  assert.equal(dict(pdf, catalog.get('MarkInfo')).get('Marked'), true);
  assert.equal(dict(pdf, catalog.get('ViewerPreferences')).get('DisplayDocTitle'), true);
  assert.equal(textString(catalog.get('Lang')), 'en');
  const text = content(pdf, pages(pdf)[0]!);
  const artifacts = [...text.matchAll(/\/Artifact BMC\n([^]*?)\nEMC/g)].map(([, body]) => body!);
  assert.equal(artifacts.length, 7);
  assert.ok(artifacts.every((body) => / m [\d.]+ [\d.]+ l\nS Q$/.test(body)), 'row rules are artifacts');
  assert.doesNotMatch(text.replace(/\/\w+ (<< \/MCID \d+ >> BDC|BMC)\n[^]*?\nEMC/g, ''), /\b(Tj|Do|[fSB] Q)\b/, 'nothing painted outside marked content');
});

test('row fragments in the start header and body join into one TR per page', async () => {
  // Name column repeats at the start, header row at the top: each page cuts every row into a start and a body fragment.
  const tall = scene([table(tasks)], { bands: { rows: [20, 40, 60, 80, 100, 120, 140], columns: [100, 200] }, repeat: { top: 20, start: 100 } });
  const paged = paginate(tall, { size: { width: 200, height: 80 }, margin: 0 });
  assert.equal(paged.length, 2);
  assert.equal(paged[0]!.items.length, 4, 'corner, top header, start header and body regions');
  const pdf = readPdf(await toPdf(paged));
  assert.deepEqual(structure(pdf).map(show), [rows(tasks.slice(0, 3)), rows(tasks.slice(3))]);
});

test('figure Alt equals the group accessible name', async () => {
  const figure = group('figure', [
    { kind: 'rect', x: 10, y: 10, width: 80, height: 12, fill: '#3366cc' },
    line('A', 12, 20),
    rule(30),
    group('row', [line('B', 12, 40)]),
  ], '\uAC04\uD2B8 timeline, 2 tasks');
  const image = { kind: 'image' as const, x: 0, y: 100, width: 10, height: 10, png, alt: 'logo' };
  const { alt: _, ...bare } = image;
  const pdf = readPdf(await toPdf([scene([figure, image, bare])]));
  assert.deepEqual(structure(pdf).map(show), ['Figure(\uAC04\uD2B8 timeline, 2 tasks)"AB"', 'Figure(logo)'], 'groups inside a figure belong to it, an artifact stays out');
});

test('reading order follows scene order', async () => {
  // A chart scene: title, figure, then its table alternative, then a note outside every group.
  const items = [
    group('paragraph', [line('Plan', 0, 10)]),
    group('figure', [line('Days', 100, 30)], 'chart'),
    table(tasks.slice(0, 2)),
    line('Notes', 0, 130),
  ];
  const tree = structure(readPdf(await toPdf([scene(items)])));
  assert.deepEqual(tree.map(show), ['P"Plan"', 'Figure(chart)"Days"', rows(tasks.slice(0, 2)), 'P"Notes"']);

  const reversed = structure(readPdf(await toPdf([scene([...items].reverse())])));
  assert.deepEqual(reversed.map(show), [...tree.map(show)].reverse(), 'order comes from the scene, not from position on the page');
});

test('an image inside a table cell keeps its Alt', async () => {
  const image = (alt?: string): SceneItem => ({ kind: 'image', x: 0, y: 20, width: 10, height: 10, png, ...(alt === undefined ? {} : { alt }) });
  const cells = group('table', [group('row', [group('cell', [line('A', 0, 10), image('in cell')]), group('cell', [{ kind: 'clip', x: 20, y: 0, width: 20, height: 40, items: [image('clipped')] }]), group('cell', [image()])])]);
  const pdf = readPdf(await toPdf([scene([cells, group('paragraph', [line('B', 0, 60), image('inline')])])]));
  assert.deepEqual(structure(pdf).map(show), ['Table[TR[TD"A"[Figure(in cell)] TD[Figure(clipped)] TD]]', 'P"B"[Figure(inline)]']);
});
