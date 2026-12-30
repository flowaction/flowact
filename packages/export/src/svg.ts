/**
 * SVG writer: a scene, or one page of it, as an SVG document string built without a DOM, so Node and browsers give
 * the same string. Each text line is one `<text>`. A line of one font, or an RTL or bidi line, is stretched to the
 * scene-measured width (`textLength` with `lengthAdjust="spacingAndGlyphs"`, https://www.w3.org/TR/SVG2/text.html);
 * an LTR line of several fonts gives every character cluster the `x` the PDF writer draws it at. Either way browser
 * shaping cannot move line ends away from where the scene and the PDF put them.
 */
import { hasStrong } from './bidi.ts';
import { OutputError, tableDirectory, type Font } from './font.ts';
import { num } from './pdf.ts';
import { arrowHead, pathCommands, RTL_RANGES, type Scene, type SceneItem, type SceneRole, type SceneText, strokeStyle } from './scene.ts';
import { sfnt } from './subset-glyf.ts';

export interface SvgOptions {
  /**
   * `'name'` (default) names each font through `@font-face` `local()` with its PostScript name, so the reader's
   * installed copy draws. `'embed'` puts the font bytes (one face, for a collection) in a `@font-face` data URL, for
   * readers that see no installed fonts (a canvas drawing the SVG).
   */
  readonly fonts?: 'embed' | 'name';
}

/** ARIA role per scene role. Artifacts are hidden instead. */
const ARIA: Record<Exclude<SceneRole, 'artifact'>, string> = {
  table: 'table',
  row: 'row',
  cell: 'cell',
  header: 'columnheader',
  figure: 'img',
  paragraph: 'paragraph',
};

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;' };

/**
 * Text and attribute values both. Characters XML 1.0 cannot carry at all (most C0 controls, U+FFFE, U+FFFF, lone
 * surrogates) become U+FFFD; tab, LF and CR are references so attribute normalization keeps them.
 */
const esc = (s: string): string =>
  s.replace(/[&<>"\t\n\r]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, (c) => ESCAPES[c] ?? '\ufffd');

const attr = (name: string, value: string | number | undefined): string => (value === undefined ? '' : ` ${name}="${typeof value === 'number' ? num(value) : esc(value)}"`);

interface Paint {
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly dash?: readonly number[];
  readonly opacity?: number;
}

/** Paint passes through as given, except a value the reader would fetch: `url()`, plain or behind a CSS escape. */
const color = (value: string | undefined): string | undefined => {
  if (value !== undefined && /url\(|\\/i.test(value)) throw new OutputError('color', `toSvg: paint ${JSON.stringify(value)} holds url( or a CSS escape`);
  return value;
};

/**
 * SVG fills by default and the scene does not, so a shape without `fill` gets `fill="none"`. Stroke as `strokeStyle` says.
 * `opacity` goes on each paint, as PDF `/ca` and `/CA` do, so a stroke over its own fill composites the same in both.
 */
const paint = (p: Paint, fill: boolean): string => {
  const { width, dash, opacity } = strokeStyle(p);
  const stroke = color(p.stroke);
  return (
    (fill ? attr('fill', color(p.fill) ?? 'none') + (p.fill === undefined ? '' : attr('fill-opacity', opacity)) : '') +
    (width ? attr('stroke', stroke) + attr('stroke-width', p.strokeWidth) + attr('stroke-dasharray', dash?.map(num).join(' ')) + attr('stroke-opacity', opacity) : '')
  );
};

/** Lines a browser reorders: they keep one `<text>`, since runs placed one by one would lose the bidi order. */
const BIDI = new RegExp(`[\\p{Bidi_Control}${RTL_RANGES}]`, 'u');

const B64 = Uint8Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', (c) => c.charCodeAt(0));
const PAD = 0x3d;

/** Into a byte buffer first: a string grown 4 characters at a time holds a rope node per step, too much for a 50 MB font. */
function base64(b: Uint8Array): string {
  const out = new Uint8Array(Math.ceil(b.length / 3) * 4);
  for (let i = 0, o = 0; i < b.length; i += 3, o += 4) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out[o] = B64[n >> 18]!;
    out[o + 1] = B64[(n >> 12) & 63]!;
    out[o + 2] = i + 1 < b.length ? B64[(n >> 6) & 63]! : PAD;
    out[o + 3] = i + 2 < b.length ? B64[n & 63]! : PAD;
  }
  const parts: string[] = [];
  for (let i = 0; i < out.length; i += 0x8000) parts.push(String.fromCharCode(...out.subarray(i, i + 0x8000)));
  return parts.join('');
}

/** CSS string body: anything but word characters, space and hyphen as a hex escape, so no name ends the string. */
const cssString = (s: string): string => s.replace(/[^\w -]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `);

/** The font's own face as a standalone sfnt: a data URL cannot pick a face of a collection, and Firefox rejects collections. */
function faceBytes(font: Font): Uint8Array {
  if (String.fromCharCode(...font.bytes.subarray(0, 4)) !== 'ttcf') return font.bytes;
  const tables = tableDirectory(font.bytes, font.face);
  return sfnt(new Map([...tables].map(([tag, t]) => [tag, font.bytes.subarray(t.offset, t.offset + t.length)])));
}

function fontFace(font: Font, family: string, embed: boolean): string {
  if (!embed) return font.name ? `@font-face{font-family:${family};src:local("${cssString(font.name)}")}` : '';
  return `@font-face{font-family:${family};src:url(data:font/${font.outline === 'cff' ? 'otf' : 'ttf'};base64,${base64(faceBytes(font))})}`;
}

/**
 * The scene, or one page from `paginate`, as an SVG document: `width` x `height` CSS px, `<title>` from
 * `scene.title`, `lang`, and `direction="rtl"` for an RTL scene so `anchor` `'start'` is the right edge. A clip is a
 * nested `<svg>` viewport, so the output has no `id` and pages can share one HTML document. No external URL:
 * images and embedded fonts are data URLs. `scene.fonts` is the list `SceneTextRun.font` indexes.
 */
export function toSvg(scene: Scene, options: SvgOptions = {}): string {
  const fonts = scene.fonts;
  // Font index in the family name keeps two fonts with one PostScript name apart; the name keeps two scenes apart.
  const families = fonts.map((f, i) => `fs-${i}${f.name ? `-${f.name.replace(/[^\w-]/g, '')}` : ''}`);
  const out: string[] = [];
  const w = scene.width;
  const h = scene.height;
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg"${attr('width', w)}${attr('height', h)} viewBox="0 0 ${num(w)} ${num(h)}"${attr('lang', scene.lang)}${scene.direction === 'rtl' ? ' direction="rtl"' : ''} xml:space="preserve">`,
    `<title>${esc(scene.title)}</title>`,
  );
  const faces = fonts.map((f, i) => fontFace(f, families[i]!, options.fonts === 'embed')).join('');
  // Family names are word characters, base64 needs no escape and `cssString` leaves nothing XML would read.
  if (faces) out.push(`<style>${faces}</style>`);

  let graphemes: Intl.Segmenter | undefined;
  const family = (font: number | null): string => (font === null ? ' fill-opacity="0"' : attr('font-family', families[font]));

  const text = (t: SceneText): string => {
    const style = `${attr('y', t.y)}${attr('font-size', t.size)}${t.weight === 400 ? '' : attr('font-weight', t.weight)}${attr('fill', color(t.fill))}`;
    const stretch = (width: number): string => `${attr('textLength', width)} lengthAdjust="spacingAndGlyphs"`;
    const bidi = scene.direction === 'rtl' || BIDI.test(t.text);
    // `plaintext` gives the line the direction of its first strong letter, as the PDF writer does, and keeps the scene's
    // anchor. Browsers fall back to left to right without one, so a line with no strong letter keeps the scene direction.
    const plain = bidi && hasStrong(Array.from(t.text, (ch) => ch.codePointAt(0)!));
    const whole = `<text${attr('x', t.x)}${style}${t.anchor === 'start' ? '' : attr('text-anchor', t.anchor)}${stretch(t.width)}${plain ? ' unicode-bidi="plaintext"' : ''}`;
    const [first] = t.runs;
    if (t.runs.length <= 1) return `${whole}${first ? family(first.font) : ''}>${esc(t.text)}</text>`;
    if (bidi) return `${whole}>${t.runs.map((r) => `<tspan${family(r.font)}>${esc(r.text)}</tspan>`).join('')}</text>`;
    // Each character gets the `x` the PDF writer draws it at: run start plus `hmtx` advances scaled to the run width.
    // `textLength` cannot hold the line here. WebKit ignores it on a `<text>` with `<tspan>` children and Firefox on a
    // `<tspan>`, and a `<tspan textLength>` drawn as an image (`toPng`) in WebKit lands apart from the same SVG drawn
    // as a document. Explicit positions also leave no room for browser kerning, which the scene does not measure.
    // Runs as separate `<text>` would split the line for selection and find, and Chromium and WebKit would drop the
    // spaces at their ends.
    // An `x` list may only reach a cluster of more than one UTF-16 unit as its last value: Firefox counts list
    // values per UTF-16 unit and Chrome and WebKit per code point, and WebKit draws a combining mark given its own
    // `x` apart from its base. So such a cluster ends its `<tspan>`, and the browser places the rest of it.
    const k = t.width / (t.runs.reduce((sum, r) => sum + r.width, 0) || t.width || 1);
    let x = t.anchor === 'middle' ? t.x - t.width / 2 : t.anchor === 'end' ? t.x - t.width : t.x;
    const spans = t.runs.map((r) => {
      const font = r.font === null ? undefined : fonts[r.font];
      const advances = font ? Array.from(r.text, (ch) => font.advance(font.glyph(ch.codePointAt(0)!))) : [];
      const scale = (r.width * k) / advances.reduce((sum, a) => sum + a, 0);
      const span = (xs: readonly string[], s: string): string => `<tspan x="${xs.join(' ')}"${family(r.font)}>${esc(s)}</tspan>`;
      const start = x;
      x += r.width * k;
      if (!Number.isFinite(scale)) return span([num(start)], r.text);
      const parts: string[] = [];
      let xs: string[] = [];
      let s = '';
      let at = start;
      let i = 0;
      for (const { segment } of (graphemes ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })).segment(r.text)) {
        xs.push(num(at));
        s += segment;
        for (const _ of segment) at += advances[i++]! * scale;
        if (segment.length > 1) {
          parts.push(span(xs, s));
          xs = [];
          s = '';
        }
      }
      if (s) parts.push(span(xs, s));
      return parts.join('');
    });
    return `<text${style}>${spans.join('')}</text>`;
  };

  const write = (item: SceneItem): void => {
    switch (item.kind) {
      case 'rect':
        out.push(`<rect${attr('x', item.x)}${attr('y', item.y)}${attr('width', item.width)}${attr('height', item.height)}${attr('rx', item.radius)}${paint(item, true)}/>`);
        break;
      case 'line':
        out.push(`<line${attr('x1', item.x1)}${attr('y1', item.y1)}${attr('x2', item.x2)}${attr('y2', item.y2)}${paint(item, false)}/>`);
        break;
      case 'path': {
        const { width, opacity } = strokeStyle(item);
        const commands = pathCommands(item.d);
        out.push(`<path${attr('d', item.d)}${paint(item, true)}/>`);
        const head = item.arrow && width ? arrowHead(commands, width) : null;
        if (!head) break;
        const [a, b, c] = head.map(([x, y]) => `${num(x)} ${num(y)}`);
        out.push(`<path d="M ${a} L ${b} L ${c} Z"${attr('fill', color(item.stroke))}${attr('fill-opacity', opacity)}/>`);
        break;
      }
      case 'text':
        out.push(text(item));
        break;
      case 'image':
        out.push(
          `<image${attr('x', item.x)}${attr('y', item.y)}${attr('width', item.width)}${attr('height', item.height)} preserveAspectRatio="none"` +
            `${item.alt === undefined ? '' : ` role="img"${attr('aria-label', item.alt)}`} href="data:image/png;base64,${base64(item.png)}"/>`,
        );
        break;
      case 'clip':
        out.push(`<svg${attr('x', item.x)}${attr('y', item.y)}${attr('width', item.width)}${attr('height', item.height)} viewBox="${num(item.x)} ${num(item.y)} ${num(item.width)} ${num(item.height)}" role="none">`);
        item.items.forEach(write);
        out.push('</svg>');
        break;
      case 'group':
        out.push(item.role === 'artifact' ? '<g aria-hidden="true">' : `<g role="${ARIA[item.role]}"${attr('aria-label', item.name)}>`);
        if (item.role === 'figure' && item.name !== undefined) out.push(`<title>${esc(item.name)}</title>`);
        item.items.forEach(write);
        out.push('</g>');
        break;
    }
  };
  scene.items.forEach(write);
  out.push('</svg>');
  return out.join('');
}
