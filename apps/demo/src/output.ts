/**
 * Output page: one hand-built schedule scene drawn as SVG, PNG (`toPng`) and print (`printPages` over
 * `paginate` A4 pages). `?font=<path>` (repeatable) fetches font bytes from this origin for the scene's font list;
 * without it the text has no font list and draws in the default font at an estimated width.
 */
import { printPages, toPng } from '@flowact/dom';
import { paintedColor } from '@flowact/dom/internal';
import { layoutText, paginate, readFont, toSvg, type Font, type MissingGlyph, type Scene, type SceneItem, type SceneText } from '@flowact/export';

const ROWS = 60;
const ROW = 24;
const HEAD = 32;
const NAME = 220;
const DAY = 24;
const DAYS = 21;

const fonts: Font[] = await Promise.all(
  new URLSearchParams(location.search).getAll('font').map(async (path) => readFont(new Uint8Array(await (await fetch(path)).arrayBuffer()))),
);

const missing: MissingGlyph[] = [];

function text(s: string, x: number, y: number, size: number, weight: SceneText['weight'] = 400): SceneText {
  if (!fonts.length) {
    const width = s.length * size * 0.6;
    return { kind: 'text', x, y, text: s, size, weight, fill: '#172b4d', anchor: 'start', width, runs: [{ font: 0, text: s, width }] };
  }
  const { lines, missing: lost } = layoutText(s, fonts, { size });
  missing.push(...lost);
  const [line] = lines;
  return { kind: 'text', x, y, text: line!.text, size, weight, fill: '#172b4d', anchor: 'start', width: line!.width, runs: line!.runs };
}

const width = NAME + DAYS * DAY;
const height = HEAD + ROWS * ROW;
const header: SceneItem[] = [
  { kind: 'rect', x: 0, y: 0, width, height: HEAD, fill: '#f4f5f7' },
  { kind: 'group', role: 'header', items: [text('Task ★', 8, 21, 13, 600)] },
  ...Array.from({ length: DAYS }, (_, d): SceneItem => text(String(d + 1), NAME + d * DAY + 6, 21, 11)),
  { kind: 'line', x1: 0, y1: HEAD, x2: width, y2: HEAD, stroke: '#c1c7d0', strokeWidth: 1 },
];
const rows: SceneItem[] = Array.from({ length: ROWS }, (_, i): SceneItem => {
  const y = HEAD + i * ROW;
  const start = (i * 5) % (DAYS - 4);
  const bar: SceneItem = { kind: 'rect', x: NAME + start * DAY + 2, y: y + 5, width: (3 + (i % 3)) * DAY - 4, height: ROW - 10, fill: i % 7 === 0 ? '#de350b' : '#0c66e4', radius: 3 };
  return {
    kind: 'group',
    role: 'row',
    items: [
      { kind: 'group', role: 'cell', items: [text(`${i + 1}. ★ Design review ${2026 + (i % 3)}`, 8, y + 17, 12)] },
      { kind: 'group', role: 'figure', name: `Bar ${i + 1}`, items: [bar] },
      { kind: 'line', x1: 0, y1: y + ROW, x2: width, y2: y + ROW, stroke: '#ebecf0', strokeWidth: 1, ...(i % 5 === 4 ? { dash: [4, 2] } : {}) },
    ],
  };
});
const link: SceneItem = { kind: 'path', d: `M ${NAME + 4 * DAY} ${HEAD + 12} L ${NAME + 5 * DAY} ${HEAD + 12} L ${NAME + 5 * DAY} ${HEAD + ROW + 12} L ${NAME + 5 * DAY + 8} ${HEAD + ROW + 12}`, stroke: '#44546f', strokeWidth: 1, arrow: true };

export const scene: Scene = {
  width,
  height,
  direction: 'ltr',
  lang: 'en',
  title: 'Output demo schedule',
  items: [{ kind: 'group', role: 'table', name: 'Schedule', items: [...header, ...rows, link] }],
  bands: { rows: Array.from({ length: ROWS + 1 }, (_, i) => HEAD + i * ROW), columns: Array.from({ length: DAYS + 1 }, (_, d) => NAME + d * DAY) },
  repeat: { top: HEAD, start: NAME },
  fonts,
  missing,
};
export const pages = (): Scene[] => paginate(scene, { size: 'A4' });

const preview = document.getElementById('preview') as HTMLImageElement;
document.getElementById('png')!.addEventListener('click', async () => {
  URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(await toPng(scene, { scale: devicePixelRatio }));
  preview.width = scene.width;
});
document.getElementById('print')!.addEventListener('click', () => printPages(pages()));

Object.assign(window, { scene, pages, paintedColor, toPng, toSvg, printPages });
document.body.dataset.ready = '';
