import type { PageFrame } from './page.ts';
import type { LegendEntry, Scene, SceneItem } from './scene.ts';
import { layoutText, type MissingGlyph } from './text.ts';

export interface PageFrameOptions {
  /** The cells of the title block, one row along the bottom of every page: a small label over its value. */
  readonly title?: readonly { readonly label: string; readonly value: string }[];
  /** A cell at the end of the title block with the page and the page count, `2 / 6`, or the text this gives. Default true. */
  readonly pageNumber?: boolean | ((page: number, pages: number) => string);
  /** What the marks of the drawing mean, over the title block. `true` takes `Scene.legend`. Default none. */
  readonly legend?: boolean | readonly LegendEntry[];
}

const INK = '#1f2328';
const MUTED = '#475569';
const PAD = 8;
const BLOCK = 40;
const NUMBER_W = 96;
const LEGEND_ROW = 20;
const MARK = 24;
const MARK_H = 10;

/** The mark of one legend entry in a box `MARK` wide and `MARK_H` high at (`x`, `y`). */
function mark({ mark, color, border }: LegendEntry, x: number, y: number): SceneItem {
  const middle = y + MARK_H / 2;
  if (mark === 'line') return { kind: 'rect', x, y: middle - 1, width: MARK, height: 2, fill: color };
  if (mark === 'diamond') {
    const [cx, r] = [x + MARK / 2, MARK_H / 2 + 1];
    return { kind: 'path', d: `M ${cx} ${middle - r} L ${cx + r} ${middle} L ${cx} ${middle + r} L ${cx - r} ${middle} Z`, fill: color };
  }
  return { kind: 'rect', x: x + 0.5, y: y + 0.5, width: MARK - 1, height: MARK_H - 1, radius: 2, fill: color, stroke: border ?? color, strokeWidth: 1 };
}

/**
 * A title block, page numbers and a legend for every page, as the `frame` of `paginate`. They sit under the drawing,
 * inside the margins, in the scene's fonts at one size whatever the scale of the drawing.
 */
export function pageFrame({ title = [], pageNumber = true, legend = false }: PageFrameOptions): PageFrame {
  const entries = (scene: Scene): readonly LegendEntry[] => (legend === true ? (scene.legend ?? []) : legend || []);
  const block = title.length > 0 || pageNumber !== false;
  const lay = (scene: Scene, width: number) => {
    const missing: MissingGlyph[] = [];
    const rtl = scene.direction === 'rtl';
    /** One line from `u`, measured from the start edge, with its baseline at `y`. */
    const text = (s: string, u: number, y: number, size: number, maxWidth: number, fill: string, weight: 400 | 600 = 400): SceneItem[] => {
      if (!(maxWidth > 0)) return [];
      const laid = layoutText(s, scene.fonts, { size, maxWidth, maxLines: 1, locale: scene.lang });
      missing.push(...laid.missing);
      const l = laid.lines[0];
      return l?.text ? [{ kind: 'text', x: rtl ? width - u : u, y, text: l.text, size, weight, fill, anchor: 'start', width: l.width, runs: l.runs }] : [];
    };
    // The legend runs along the width and wraps; an entry wider than a row is cut.
    const keys: SceneItem[] = [];
    let [u, rows] = [0, entries(scene).length ? 1 : 0];
    for (const e of entries(scene)) {
      const w = Math.min(MARK + 6 + (layoutText(e.label, scene.fonts, { size: 11 }).lines[0]?.width ?? 0), width);
      if (u > 0 && u + w > width) [u, rows] = [0, rows + 1];
      const y = (rows - 1) * LEGEND_ROW;
      keys.push(mark(e, rtl ? width - u - MARK : u, y + 4), ...text(e.label, u + MARK + 6, y + 13, 11, width - u - MARK - 6, INK));
      u += w + 2 * PAD;
    }
    return { keys, rows, text, missing, rtl };
  };
  return {
    height: (scene, width) => lay(scene, width).rows * LEGEND_ROW + (block ? BLOCK : 0),
    draw(scene, width, page, pages) {
      const { keys, rows, text, missing, rtl } = lay(scene, width);
      const items = [...keys];
      const y = rows * LEGEND_ROW;
      if (block) {
        const end = width - (pageNumber === false ? 0 : NUMBER_W);
        const w = title.length ? end / title.length : end;
        const rule = (u: number): SceneItem => ({ kind: 'line', x1: rtl ? width - u : u, y1: y, x2: rtl ? width - u : u, y2: y + BLOCK, stroke: INK, strokeWidth: 1 });
        items.push({ kind: 'rect', x: 0.5, y: y + 0.5, width: width - 1, height: BLOCK - 1, stroke: INK, strokeWidth: 1 });
        title.forEach((t, i) => {
          if (i) items.push(rule(i * w));
          items.push(...text(t.label, i * w + PAD, y + 14, 9, w - 2 * PAD, MUTED), ...text(t.value, i * w + PAD, y + 30, 13, w - 2 * PAD, INK, 600));
        });
        if (pageNumber !== false) {
          if (title.length) items.push(rule(end));
          items.push(...text(typeof pageNumber === 'function' ? pageNumber(page, pages) : `${page} / ${pages}`, end + PAD, y + 25, 13, NUMBER_W - 2 * PAD, INK, 600));
        }
      }
      // Read once: on the pages after the first it is a repeated header, which a reader of the PDF skips.
      return { items: [{ kind: 'group', role: page === 1 ? 'paragraph' : 'artifact', items }], missing };
    },
  };
}
