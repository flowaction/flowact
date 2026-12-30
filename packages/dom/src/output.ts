/**
 * PNG and print helpers over the SVG writer of `@flowact/export`. Both draw the scene SVG, so a PNG or a printed
 * page shows what the SVG shows.
 */
import { toSvg, type Scene, type SvgOptions } from '@flowact/export';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';
/** A start tag with its attributes, an end tag, or a run of text. */
const PART = /<(\/?)([\w-]+)((?:\s[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([\w:-]+)="([^"]*)"/g;
/** The character references `toSvg` writes (`ESCAPES` in packages/export/src/svg.ts), and nothing else. */
const REFERENCE = /&(amp|lt|gt|quot|#9|#10|#13);/g;
const CHARACTER: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#9': '\t', '#10': '\n', '#13': '\r' };
const read = (text: string): string => (text.includes('&') ? text.replace(REFERENCE, (_, name: string) => CHARACTER[name]!) : text);

/**
 * The scene as an `<svg>` element: what `toSvg` writes, read back with `createElementNS` and `setAttribute` alone. A
 * page that enforces Trusted Types (`require-trusted-types-for 'script'`) blocks every markup sink, `innerHTML`,
 * `DOMParser` and `Range.createContextualFragment` included, so this is the way to put a scene on screen there, and
 * it needs no policy. It reads that writer's output and nothing else: no comment, no CDATA, no entity of its own.
 */
export function toSvgElement(scene: Scene, options: SvgOptions = {}): SVGSVGElement {
  const out = document.createDocumentFragment();
  let at: Node = out;
  for (const part of toSvg(scene, options).matchAll(PART)) {
    if (part[5] !== undefined) at.appendChild(document.createTextNode(read(part[5])));
    else if (part[1]) at = at.parentNode!;
    else {
      const el = document.createElementNS(SVG_NS, part[2]!);
      // The HTML parser puts `xmlns` and an `xml:` prefixed name in their own namespace, so this builds the same tree.
      for (const a of part[3]!.matchAll(ATTR)) {
        const name = a[1]!;
        const ns = name === 'xmlns' ? XMLNS_NS : name.startsWith('xml:') ? XML_NS : null;
        if (ns) el.setAttributeNS(ns, name, read(a[2]!));
        else el.setAttribute(name, read(a[2]!));
      }
      at.appendChild(el);
      if (!part[4]) at = el;
    }
  }
  return out.firstElementChild as SVGSVGElement;
}

export interface PngOptions {
  /** Device px per scene px. Default 1. */
  readonly scale?: number;
}

/**
 * The scene as a PNG `Blob` of `ceil(width * scale)` x `ceil(height * scale)` px: its SVG with embedded fonts (an
 * SVG image may not reach installed fonts) drawn on a canvas. Rejects with a RangeError when the browser cannot make a canvas
 * that large.
 */
export async function toPng(scene: Scene, options: PngOptions = {}): Promise<Blob> {
  const { scale = 1 } = options;
  if (!(scale > 0 && Number.isFinite(scale))) throw new RangeError(`scale must be positive and finite: ${scale}`);
  const width = Math.ceil(scene.width * scale);
  const height = Math.ceil(scene.height * scale);
  // Browsers round a fractional SVG size (an A4 page is 793.70 px wide) to the image's natural size, each its own
  // way, and stretch the drawing to it. An outer SVG of whole px keeps the scene at exactly `scale`; the canvas cuts
  // the blank fraction of a px it adds.
  const [w, h] = [Math.ceil(scene.width), Math.ceil(scene.height)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${toSvg(scene, { fonts: 'embed' })}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new RangeError(`no 2d canvas of ${width} x ${height} px`);
    ctx.drawImage(img, 0, 0, w * scale, h * scale);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new RangeError(`the browser made no PNG of ${width} x ${height} px`);
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Widths of one line of text as the screen draws it in `el`: in its font family and letter spacing, at a size and
 * weight, by canvas. A scene measures with its own font, which can be wider or narrower than the screen's; it asks this
 * whether the screen cuts a line, as a `dir="auto"` box starts a cut line at the start of the text's own direction and
 * a whole one at its `text-align` side. Null without a window or a 2D canvas.
 */
export function screenTextWidth(el: Element): ((s: string, size: number, weight: number) => number) | null {
  const cs = el.ownerDocument.defaultView?.getComputedStyle(el);
  const ctx = el.ownerDocument.createElement('canvas').getContext('2d');
  if (!cs || !ctx) return null;
  if (cs.letterSpacing !== 'normal') ctx.letterSpacing = cs.letterSpacing;
  return (s, size, weight) => {
    ctx.font = `${weight} ${size}px ${cs.fontFamily}`;
    return ctx.measureText(s).width;
  };
}

/**
 * Prints pages from `paginate`: one SVG per page in a print-only element, the `@page` size of the pages, margin 0.
 * The rest of the body is hidden in print. Fonts are named (`local()`), so installed fonts draw. The element and its
 * style are removed on `afterprint`, when the promise resolves, or on a later `beforeprint` if that `afterprint` never
 * came. Rejects with a `NotAllowedError` DOMException when `print()` returns without `beforeprint` (a sandbox without
 * `allow-modals`, a browser that ignores the call), with what `print()` throws, and with an `InvalidStateError`
 * DOMException while an earlier call still waits for `afterprint`.
 */
export function printPages(pages: readonly Scene[]): Promise<void> {
  const [first] = pages;
  if (!first) return Promise.reject(new RangeError('no pages to print'));
  const { width, height } = first;
  if (pages.some((p) => p.width !== width || p.height !== height)) return Promise.reject(new RangeError('pages to print must share one size'));
  // One afterprint ends every waiting call, so a second call would lose its pages with the first one's.
  if (document.querySelector('body > .fs-print')) return Promise.reject(new DOMException('an earlier printPages call is still printing', 'InvalidStateError'));
  const root = document.createElement('div');
  root.className = 'fs-print';
  const faces = new Set<string>();
  for (const page of pages) {
    const sheet = document.createElement('div');
    sheet.style.cssText = `width:${width}px;height:${height}px;overflow:hidden`;
    // A strict CSP (`style-src 'self'`) blocks the SVG's `@font-face` `<style>`, so its rules move to the adopted
    // sheet. The element is built away from the page, so that `<style>` is gone before anything could be blocked.
    const svg = toSvgElement(page);
    const css = svg.querySelector('style');
    if (css) {
      faces.add(css.textContent!);
      css.remove();
    }
    sheet.append(svg);
    root.append(sheet);
  }
  const style = new CSSStyleSheet();
  style.replaceSync(
    [...faces].join('') +
    `@page{size:${width}px ${height}px;margin:0}` +
    '@media screen{.fs-print{display:none}}' +
    '@media print{html,body{margin:0!important;padding:0!important}body>:not(.fs-print){display:none!important}.fs-print>div{break-after:page}.fs-print>div:last-child{break-after:auto}}',
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
  document.body.append(root);
  return new Promise((resolve, reject) => {
    let started = false;
    const start = () => (started = true);
    const clear = () => {
      removeEventListener('beforeprint', start);
      removeEventListener('beforeprint', end);
      removeEventListener('afterprint', end);
      root.remove();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== style);
    };
    const end = () => {
      clear();
      resolve();
    };
    addEventListener('beforeprint', start);
    addEventListener('afterprint', end);
    try {
      print();
    } catch (error) {
      clear();
      return reject(error);
    }
    removeEventListener('beforeprint', start);
    // HTML printing steps fire beforeprint before print() returns unless the call is ignored.
    if (!started) {
      clear();
      return reject(new DOMException('print() did not start printing', 'NotAllowedError'));
    }
    // A later print starting while this one waits means its afterprint was lost: clear before that print lays out.
    if (root.isConnected) addEventListener('beforeprint', end);
  });
}

/** A canvas knows neither a custom property nor the page's scheme or text color, so the page resolves those. */
const BY_PAGE = /var\(|light-dark\(|currentcolor/i;

/** One pixel of `el`'s page after `colors` are painted on it in turn: `[r, g, b, a]`. Null without a window or a canvas. */
function pixel(el: Element): ((...colors: string[]) => number[]) | null {
  const doc = el.ownerDocument;
  const view = doc.defaultView;
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = 1;
  const pen = view && canvas.getContext('2d', { willReadFrequently: true });
  if (!view || !pen) return null;
  const resolved = (color: string): string => {
    if (!BY_PAGE.test(color)) return color;
    const probe = doc.createElement('span');
    probe.style.color = color;
    el.append(probe);
    const value = view.getComputedStyle(probe).color;
    probe.remove();
    return value;
  };
  return (...colors) => {
    pen.clearRect(0, 0, 1, 1);
    for (const c of colors) {
      pen.fillStyle = resolved(c);
      pen.fillRect(0, 0, 1, 1);
    }
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
}
const hex = (bytes: readonly number[]): string => `#${bytes.map((n) => n.toString(16).padStart(2, '0')).join('')}`;

/**
 * How `el`'s page paints a CSS color over an opaque one, as `#rrggbb`: `(color, over) => hex`. One canvas pixel is
 * painted and read back, so every syntax the browser knows (`oklch()`, `color-mix()`, `var()`) and an alpha come out as
 * the scene writers take them. Null without a window or a 2D canvas.
 */
export function paintedColor(el: Element): ((color: string, over: string) => string) | null {
  const read = pixel(el);
  // White first: an `over` with an alpha, or one the browser refuses, must not mix with the call before.
  return read && ((color, over) => hex(read('#ffffff', over, color).slice(0, 3)));
}

/** What `toPdf` and the scenes' own mixes take as written, and what is no color: a length, a number, nothing. */
const AS_WRITTEN = /^($|#|rgba?\(\s*[\d.]|[-+]?[\d.]|none$|transparent$)/i;

/**
 * A theme value of `el`'s page as a scene writes it: `(value) => value`. A color in a syntax the scene writers do not
 * take (`oklch()`, `hsl()`, a name) becomes `#rrggbb`, or `#rrggbbaa` with an alpha. A hex or `rgb()` color, a length and
 * anything else that is no color stay as they are. One canvas is made at the first such color, and each is read once.
 */
export function sceneColor(el: Element): (value: string) => string {
  const made = new Map<string, string>();
  let read: ReturnType<typeof pixel> | undefined;
  return (value) => {
    if (AS_WRITTEN.test(value)) return value;
    let out = made.get(value);
    if (out === undefined) {
      out = value;
      if (CSS.supports('color', value) && (read ??= pixel(el))) {
        const bytes = read(value);
        out = hex(bytes[3] === 255 ? bytes.slice(0, 3) : bytes);
      }
      made.set(value, out);
    }
    return out;
  };
}
