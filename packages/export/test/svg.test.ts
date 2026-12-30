import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutText, OutputError, paginate, readFont, toSvg, type Scene, type SceneItem, type SceneText } from '@flowact/export';
import { XmlScanner } from '../src/xml.ts';
import { testCollection, testFont } from './test-font.ts';

const latinBytes = testFont({ widths: { ' ': 250, a: 500, b: 520, '<': 400, '&': 600 }, name: 'TestLatin' });
const hangulBytes = testFont({ widths: { '\uD55C': 1000, '\uAE00': 980 }, outline: 'cff', name: 'TestHangul' });
const fonts = [readFont(latinBytes), readFont(hangulBytes)];

const line = (x: number, y: number, s: string, extra: Partial<SceneText> = {}): SceneText => {
  const [l] = layoutText(s, fonts, { size: 12 }).lines;
  return { kind: 'text', x, y, text: s, size: 12, weight: 400, fill: '#222222', anchor: 'start', width: l!.width, runs: l!.runs as SceneText['runs'], ...extra };
};

const items: SceneItem[] = [
  { kind: 'group', role: 'paragraph', items: [line(10, 20, 'ab <&ba', { weight: 700 })] },
  { kind: 'group', role: 'table', name: 'Tasks', items: [
    { kind: 'group', role: 'row', items: [
      { kind: 'group', role: 'header', items: [line(10, 50, 'ab')] },
      { kind: 'group', role: 'cell', items: [{ kind: 'clip', x: 100, y: 35, width: 60, height: 20, items: [line(100, 50, 'a \uD55C\uAE00 b')] }] },
    ] },
  ] },
  { kind: 'group', role: 'figure', name: 'Schedule bars', items: [
    { kind: 'rect', x: 200, y: 40, width: 80, height: 12, fill: '#3366cc', radius: 2 },
    { kind: 'path', d: 'M 280 46 L 320 46 L 320 80', stroke: '#555555', strokeWidth: 1.5, arrow: true, opacity: 0.5 },
    line(240, 70, 'b', { anchor: 'middle' }),
  ] },
  { kind: 'group', role: 'artifact', items: [{ kind: 'line', x1: 0, y1: 100, x2: 400, y2: 100, stroke: '#dddddd', strokeWidth: 1, dash: [4, 2] }] },
  { kind: 'image', x: 0, y: 110, width: 16, height: 16, png: Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1, 2, 3), alt: 'logo' },
];

const scene: Scene = {
  width: 400, height: 130, direction: 'ltr', lang: 'ko', title: 'Report <1> & "2"', items, bands: { rows: [60], columns: [200] }, repeat: { top: 0, start: 0 }, fonts, missing: [],
};

interface Element {
  readonly name: string;
  readonly attrs: Record<string, string>;
  text: string;
}

/** Every element in document order, through the package's own nesting-checking XML tokenizer. */
function parse(svg: string): Element[] {
  const s = new XmlScanner(svg);
  const all: Element[] = [];
  const open: Element[] = [];
  const NAMES = ['x', 'y', 'width', 'height', 'role', 'aria-label', 'aria-hidden', 'textLength', 'lengthAdjust', 'font-family', 'visibility', 'fill-opacity', 'stroke-opacity', 'href', 'd', 'fill', 'opacity', 'lang', 'direction', 'text-anchor', 'unicode-bidi', 'font-weight', 'stroke-dasharray', 'viewBox'];
  for (let t = s.next(); t !== 'end'; t = s.next()) {
    if (t === 'open') {
      const attrs: Record<string, string> = {};
      for (const n of NAMES) {
        const v = s.attr(n);
        if (v !== undefined) attrs[n] = v;
      }
      const el = { name: s.name, attrs, text: '' };
      all.push(el);
      open.push(el);
    } else if (t === 'close') open.pop();
    else for (const el of open) el.text += s.text;
  }
  return all;
}

const style = (svg: string): string | undefined => parse(svg).find((e) => e.name === 'style')?.text;

/** The `<tspan>` children that follow `el` in document order. */
const tspans = (all: readonly Element[], el: Element): Element[] => {
  const out: Element[] = [];
  for (let i = all.indexOf(el) + 1; all[i]?.name === 'tspan'; i++) out.push(all[i]!);
  return out;
};

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

const sceneTexts = (list: readonly SceneItem[]): SceneText[] =>
  list.flatMap((i) => (i.kind === 'text' ? [i] : i.kind === 'group' || i.kind === 'clip' ? sceneTexts(i.items) : []));

test('svg output needs no XMLSerializer and is the same string each run', () => {
  assert.equal('XMLSerializer' in globalThis, false);
  assert.equal('document' in globalThis, false);
  const a = toSvg(scene);
  assert.equal(toSvg(scene), a);
  assert.equal(toSvg({ ...scene, items: structuredClone(items) }, {}), a, 'equal input, equal string');
  assert.equal(toSvg(scene, { fonts: 'embed' }), toSvg(scene, { fonts: 'embed' }));
  const els = parse(a);
  assert.equal(els[0]!.name, 'svg');
  assert.deepEqual([els[0]!.attrs.width, els[0]!.attrs.height, els[0]!.attrs.viewBox, els[0]!.attrs.lang], ['400', '130', '0 0 400 130', 'ko']);
  assert.equal(els[1]!.name, 'title');
  assert.equal(els[1]!.text, scene.title, 'title escaped and read back');
  assert.doesNotMatch(a, /\sid="/, 'no ids, so pages can share one HTML document');
});

/** Where the PDF writer starts each character of a start-anchored line: the run's font `hmtx` advances at the line's size. */
const charStarts = (t: SceneText): number[] => {
  let x = t.x;
  return t.runs.flatMap((r) => Array.from(r.text, (ch) => {
    const f = fonts[r.font!]!;
    const at = x;
    x += (f.advance(f.glyph(ch.codePointAt(0)!)) * t.size) / f.unitsPerEm;
    return at;
  }));
};

test('every text line keeps the scene width, as textLength or as a position per character', () => {
  const pages = paginate(scene, { size: { width: 300, height: 200 }, margin: 10 });
  assert.ok(pages.length > 1);
  for (const s of [scene, { ...scene, direction: 'rtl' as const }, ...pages.map((p) => ({ ...p, fonts }))]) {
    const svg = toSvg(s);
    const all = parse(svg);
    const texts = all.filter((e) => e.name === 'text');
    const want = sceneTexts(s.items);
    assert.equal(texts.length, want.length, 'one <text> per scene line');
    texts.forEach((el, i) => {
      assert.equal(el.text, want[i]!.text);
      if (s.direction === 'ltr' && want[i]!.runs.length > 1) {
        // An LTR line of several fonts places every character where the PDF writer draws it.
        const spans = tspans(all, el);
        const xs = spans.flatMap((r) => r.attrs.x!.split(' ').map(Number));
        const ref = charStarts(want[i]!);
        assert.equal(xs.length, ref.length, 'one x per code point');
        xs.forEach((x, j) => assert.ok(Math.abs(x - ref[j]!) < 0.002, `character ${j} at ${x}, the PDF writer draws it at ${ref[j]}`));
        for (const r of spans) assert.deepEqual([r.attrs.textLength, r.attrs.lengthAdjust], [undefined, undefined]);
        return;
      }
      assert.ok(Math.abs(Number(el.attrs.textLength) - want[i]!.width) < 0.002, 'scene width to 3 decimals');
      assert.equal(el.attrs.lengthAdjust, 'spacingAndGlyphs');
    });
    assert.equal(parse(svg)[0]!.attrs.direction, s.direction === 'rtl' ? 'rtl' : undefined);
  }
  const els = parse(toSvg(scene));
  const mixed = els.find((e) => e.name === 'text' && e.text === 'a \uD55C\uAE00 b')!;
  assert.deepEqual([mixed.attrs.x, mixed.attrs.textLength, mixed.attrs['font-family']], [undefined, undefined, undefined]);
  // Latin advances a 500, space 250, b 520 and Hangul 1000, 980 per 1000 em at 12 px, from x 100.
  assert.deepEqual(tspans(els, mixed).map((e) => [e.text, e.attrs['font-family'], e.attrs.x]), [
    ['a ', 'fs-0-TestLatin', '100 106'],
    ['\uD55C\uAE00', 'fs-1-TestHangul', '109 121'],
    [' b', 'fs-0-TestLatin', '132.76 135.76'],
  ], 'a <tspan> per font run with an x per character, since WebKit and Firefox each ignore textLength on one of <text> and <tspan>');
  const rtl = parse(toSvg({ ...scene, direction: 'rtl' }));
  const rtlLine = rtl.find((e) => e.name === 'text' && e.text === 'a \uD55C\uAE00 b')!;
  assert.deepEqual(tspans(rtl, rtlLine).map((e) => [e.name, e.text]), [['tspan', 'a '], ['tspan', '\uD55C\uAE00'], ['tspan', ' b']], 'an RTL scene keeps one <text> for the browser bidi order');
  const bold = els.find((e) => e.name === 'text' && e.text.startsWith('ab <'))!;
  assert.deepEqual([bold.attrs['font-family'], bold.attrs['font-weight']], ['fs-0-TestLatin', '700']);
});

test('a missing glyph run is drawn transparent and keeps its place and its text', () => {
  const [l] = layoutText('a☃b', fonts, { size: 12 }).lines;
  assert.equal(l!.runs[1]!.font, null);
  const t: SceneItem = { ...line(0, 20, 'a☃b'), runs: l!.runs as SceneText['runs'] };
  const els = parse(toSvg({ ...scene, items: [t] })).filter((e) => e.name === 'tspan');
  assert.deepEqual(els.map((e) => [e.text, e.attrs['fill-opacity'], e.attrs.visibility]), [['a', undefined, undefined], ['☃', '0', undefined], ['b', undefined, undefined]]);
  assert.deepEqual(els.map((e) => e.attrs.x), ['0', '6', String(round3(6 + l!.runs[1]!.width))], 'the blank run starts where the PDF writer leaves it blank');
});

test('an embedded font is a data URL and no external URL appears', () => {
  const named = toSvg(scene);
  assert.equal(style(named), '@font-face{font-family:fs-0-TestLatin;src:local("TestLatin")}@font-face{font-family:fs-1-TestHangul;src:local("TestHangul")}');
  const embedded = toSvg(scene, { fonts: 'embed' });
  assert.equal(style(embedded), [
    `@font-face{font-family:fs-0-TestLatin;src:url(data:font/ttf;base64,${Buffer.from(latinBytes).toString('base64')})}`,
    `@font-face{font-family:fs-1-TestHangul;src:url(data:font/otf;base64,${Buffer.from(hangulBytes).toString('base64')})}`,
  ].join(''));
  for (const svg of [named, embedded]) {
    const urls = [...svg.matchAll(/url\(([^)]*)\)|href="([^"]*)"/g)].map((m) => m[1] ?? m[2]!);
    assert.ok(urls.length > 0);
    for (const u of urls) assert.match(u, /^data:/);
    assert.deepEqual(svg.match(/[a-z]+:\/\/[^"\s)]*/g), ['http://www.w3.org/2000/svg'], 'the namespace is the only URI');
  }
  const png = parse(embedded).find((e) => e.name === 'image')!;
  assert.equal(png.attrs.href, `data:image/png;base64,${Buffer.from(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1, 2, 3)).toString('base64')}`);
});

test('a collection embeds the chosen face cut out as a standalone font', () => {
  const ttc = testCollection([{ widths: { a: 500 }, name: 'First' }, { widths: { a: 600 }, name: 'Second' }]);
  const one = (face: number) => ({ ...scene, fonts: [readFont(ttc, { face })] });
  assert.equal(style(toSvg(one(1))), '@font-face{font-family:fs-0-Second;src:local("Second")}');
  for (const [face, name, width] of [[0, 'First', 500], [1, 'Second', 600]] as const) {
    const m = /^@font-face\{font-family:fs-0-(\w+);src:url\(data:font\/ttf;base64,([^)]*)\)\}$/.exec(style(toSvg(one(face), { fonts: 'embed' }))!);
    assert.ok(m, `face ${face} is one font/ttf data URL`);
    const bytes = new Uint8Array(Buffer.from(m[2]!, 'base64'));
    assert.notEqual(String.fromCharCode(...bytes.subarray(0, 4)), 'ttcf', 'not the collection');
    const read = readFont(bytes);
    assert.deepEqual([m[1], read.name, read.advance(read.glyph(0x61))], [name, name, width]);
  }
});

const cssUnescape = (s: string): string => s.replace(/\\([0-9a-f]{1,6}) ?/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)));

test('a hostile PostScript name stays inside its local() string', () => {
  for (const name of [
    'X\n)}text{fill:red !important}@font-face{font-family:evil;src:url(https://example.invalid/evil.ttf)}/*',
    'X\r)}svg{background:url(https://example.invalid/bg.png)}/*',
    'A "q" \\ ; } </style><script>',
  ]) {
    const css = style(toSvg({ ...scene, fonts: [readFont(testFont({ widths: { a: 500 }, name }))] }))!;
    assert.equal(css.split('@font-face').length - 1, 1, 'one @font-face rule');
    assert.equal(css.split('{').length - 1, 1, 'one rule block');
    assert.doesNotMatch(css, /url\(/i, 'no url() in name mode');
    const m = /^@font-face\{font-family:fs-0-[\w-]*;src:local\("([^"\n\r]*)"\)\}$/.exec(css);
    assert.ok(m, css);
    assert.equal(cssUnescape(m[1]!), name, 'the name reads back');
  }
});

test('a paint value that is a url() is refused', () => {
  for (const item of [
    { kind: 'rect', x: 0, y: 0, width: 1, height: 1, fill: 'url(https://example.invalid/fill.svg)' },
    { kind: 'line', x1: 0, y1: 0, x2: 1, y2: 1, stroke: 'URL(https://example.invalid/stroke.svg)' },
    { ...line(0, 20, 'a'), fill: 'url(#x) red' },
    { kind: 'path', d: 'M 0 0 L 1 1', stroke: '\\75 rl(https://example.invalid/e.svg)', arrow: true },
  ] as SceneItem[]) {
    assert.throws(() => toSvg({ ...scene, items: [item] }), (e) => e instanceof OutputError && e.code === 'color', JSON.stringify(item));
  }
});

test('numbers are finite and written without exponent form', () => {
  const svg = toSvg({ ...scene, items: [
    { kind: 'rect', x: 1e-7, y: 2.0000004, width: 1 / 3, height: 5, fill: '#000000' },
    { kind: 'path', d: 'M 0 0 L 1 3', stroke: '#000000', arrow: true },
  ] });
  const rect = parse(svg).find((e) => e.name === 'rect')!;
  assert.deepEqual([rect.attrs.x, rect.attrs.y, rect.attrs.width], ['0', '2', '0.333']);
  assert.doesNotMatch(svg.slice(svg.indexOf('<rect')), /\d\.\d{4}|\de[-+]?\d/, 'at most 3 decimals, no exponent');
  for (const bad of [NaN, Infinity, 1e21]) {
    assert.throws(() => toSvg({ ...scene, items: [{ kind: 'rect', x: 0, y: bad, width: 1, height: 1 }] }), RangeError, String(bad));
  }
  assert.throws(() => toSvg({ ...scene, width: NaN }), RangeError);
});

test('groups with a role become g with an ARIA role and name', () => {
  const groups = parse(toSvg(scene)).filter((e) => e.name === 'g');
  assert.deepEqual(groups.map((g) => [g.attrs.role, g.attrs['aria-label'], g.attrs['aria-hidden']]), [
    ['paragraph', undefined, undefined],
    ['table', 'Tasks', undefined],
    ['row', undefined, undefined],
    ['columnheader', undefined, undefined],
    ['cell', undefined, undefined],
    ['img', 'Schedule bars', undefined],
    [undefined, undefined, 'true'],
  ]);
  const els = parse(toSvg(scene));
  const figure = els.findIndex((e) => e.attrs.role === 'img' && e.name === 'g');
  assert.deepEqual([els[figure + 1]!.name, els[figure + 1]!.text], ['title', 'Schedule bars'], 'figure title');
  assert.deepEqual(els.filter((e) => e.name === 'image').map((e) => [e.attrs.role, e.attrs['aria-label']]), [['img', 'logo']]);
});

test('shapes keep their paint and an arrow head ends on the last point', () => {
  const els = parse(toSvg(scene));
  assert.deepEqual(els.find((e) => e.name === 'rect')!.attrs.fill, '#3366cc');
  assert.equal(els.find((e) => e.name === 'line')!.attrs['stroke-dasharray'], '4 2');
  const paths = els.filter((e) => e.name === 'path');
  assert.deepEqual(paths.map((p) => p.attrs.fill), ['none', '#555555'], 'the line is not filled, the head is');
  assert.deepEqual(paths.map((p) => [p.attrs['stroke-opacity'], p.attrs['fill-opacity'], p.attrs.opacity]), [['0.5', undefined, undefined], [undefined, '0.5', undefined]], 'opacity on each paint, as PDF /CA and /ca');
  const head = paths[1]!.attrs.d!.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
  assert.deepEqual(head.slice(0, 2), [320, 80], 'tip on the last point');
  assert.deepEqual(head.slice(2, 4).map((n) => Math.round(n * 1000) / 1000), [320 - 3, 80 - 5.25], 'base 3.5 stroke widths back, 2 to each side');
  const clip = els.find((e) => e.name === 'svg' && e !== els[0])!;
  assert.deepEqual([clip.attrs.x, clip.attrs.width, clip.attrs.viewBox], ['100', '60', '100 35 60 20'], 'a clip is a nested viewport in scene coordinates');
});

test('characters XML cannot carry become U+FFFD and the rest reads back', () => {
  const s = 'a\u0001b\ud800c\u000bd\ttab\nlf "q" <&>';
  const els = parse(toSvg({ ...scene, title: s, items: [{ kind: 'group', role: 'figure', name: s, items: [] }] }));
  assert.equal(els[1]!.text, 'a�b�c�d\ttab\nlf "q" <&>');
  assert.equal(els.find((e) => e.name === 'g')!.attrs['aria-label'], 'a�b�c�d\ttab\nlf "q" <&>');
});
