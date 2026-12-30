/**
 * Timeline view output page: the Timeline view pages' view (timeline-view-setup.ts, which lists the query
 * parameters, `?load=1` and `?dir=rtl` among them) in a root tall enough to draw every lane, and its scene
 * (`timelineViewScene`) written as SVG by `toSvg` under it. The suite carries no font, so the scene waits
 * for one: a font file the reader picks, or the bytes a test passes to `window.output.draw`, which returns the scene,
 * its A4 page count and its PDF size, or the `OutputError` code `toPdf` refuses it with. With `?itemContent` the
 * scene draws the same line the screen's `itemContent` writes, through `TimelineViewSceneOptions.item`.
 */
import { toSvgElement } from '@flowact/dom';
import { layoutText, OutputError, paginate, readFont, toPdf, type Font, type SceneItem } from '@flowact/export';
import { WorkCalendar } from '@flowact/scheduling';
import { createTimelineView, timelineViewScene, type TimelineViewSceneItemContext } from '@flowact/timeline-view';
import type { Task } from './timeline-view-scenario.ts';
import { itemText, options, store } from './timeline-view-setup.ts';

const root = document.getElementById('root') as HTMLElement;
performance.mark('fs:render-start');
const timeline = createTimelineView(root, options);
void root.offsetHeight;
performance.mark('fs:first-render');

const label = document.createElement('label');
label.textContent = 'Font file for the scene ';
label.className = 'demo-field';
const file = document.createElement('input');
file.type = 'file';
file.className = 'demo-input';
label.append(file);
const out = document.createElement('div');
(document.getElementById('output') as HTMLElement).append(label, out);

/** Builds the scene in the font `bytes` and writes it as SVG under the view; also its A4 page count and PDF size. */
async function draw(bytes: Uint8Array) {
  const fonts = [readFont(bytes)];
  const scene = timelineViewScene<Task>(timeline, { fonts, ...(options.itemContent && { item: (ctx) => sceneItem(ctx, fonts) }) });
  out.replaceChildren(toSvgElement(scene, { fonts: 'embed' }));
  const pages = paginate(scene);
  const pdf = await toPdf(pages).then(
    (b) => b.length,
    (e: unknown) => (e instanceof OutputError ? e.code : Promise.reject(e)),
  );
  return { scene, pages: pages.length, pdf };
}
/** The screen's `itemContent` line as one scene text, laid out in the scene's font and cut to the box. */
function sceneItem(ctx: TimelineViewSceneItemContext<Task>, fonts: readonly Font[]): SceneItem[] {
  const [line] = layoutText(itemText(ctx), fonts, { size: 12, maxLines: 1, maxWidth: ctx.box.width - 10 }).lines;
  if (!line?.text) return [];
  const font = fonts[0]!;
  const y = ctx.box.y + (ctx.box.height - ((font.ascent - font.descent) / font.unitsPerEm) * 12) / 2 + (font.ascent / font.unitsPerEm) * 12;
  return [{ kind: 'text', x: ctx.box.x + 8, y, text: line.text, size: 12, weight: 600, fill: '#1f2328', anchor: 'start', width: line.width, runs: line.runs }];
}

file.addEventListener('change', async () => {
  const f = file.files?.[0];
  if (f) await draw(new Uint8Array(await f.arrayBuffer()));
});

Object.assign(window, { store, timeline, output: { draw }, WorkCalendar });
