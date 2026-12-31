// Pages for drawings: large sheets, a scale that fits a number of pages, and the frame under each page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageFrame, paginate, readFont, toPdf, toSvg, type PageOptions, type Scene, type SceneItem } from '@flowact/export';
import { testFont } from './test-font.ts';

const font = readFont(testFont({ widths: Object.fromEntries([...' /0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => [c, 500])) }));
/** 100 rows of 30 px and 50 columns of 100 px, with a 40 px header and a 200 px start column. */
const scene = (direction: 'ltr' | 'rtl' = 'ltr'): Scene => ({
  width: 5200,
  height: 3040,
  direction,
  lang: 'en',
  title: 'Plan',
  fonts: [font],
  items: [{ kind: 'rect', x: 0, y: 0, width: 5200, height: 3040, fill: '#eeeeee' }],
  bands: { rows: Array.from({ length: 101 }, (_, i) => 40 + 30 * i), columns: Array.from({ length: 51 }, (_, i) => 200 + 100 * i) },
  repeat: { top: 40, start: 200 },
  legend: [{ label: 'Task', mark: 'bar', color: '#60a5fa' }, { label: 'Milestone', mark: 'diamond', color: '#7c3aed' }, { label: 'Today', mark: 'line', color: '#ea580c' }],
  missing: [],
});
const flat = (items: readonly SceneItem[]): SceneItem[] => items.flatMap((i) => ('items' in i ? flat(i.items) : [i]));
const texts = (page: Scene) => flat(page.items).flatMap((i) => (i.kind === 'text' ? [i.text] : []));

test('large sheets have the size of the paper', () => {
  const mm = (size: PageOptions['size']) => paginate(scene(), { size: size! }).map((p) => [p.width, p.height].map((v) => Math.round((v * 25.4) / 96)))[0];
  assert.deepEqual((['A3', 'A2', 'A1', 'A0'] as const).map(mm), [[297, 420], [420, 594], [594, 841], [841, 1189]]);
  const inch = (size: PageOptions['size']) => paginate(scene(), { size: size! }).map((p) => [p.width / 96, p.height / 96])[0];
  assert.deepEqual((['Tabloid', 'ANSI C', 'ANSI D', 'ANSI E'] as const).map(inch), [[11, 17], [17, 22], [22, 34], [34, 44]]);
});

test('a scale by page count takes no more pages, and a little more scale takes too many', () => {
  for (const pages of [1, 2, 5, 12]) {
    const options = { size: 'A3', orientation: 'landscape', scale: { pages } } as const;
    const out = paginate(scene(), options);
    assert.ok(out.length <= pages, `${out.length} of ${pages}`);
    const first = out[0]!.items[0]!;
    const k = first.kind === 'clip' ? first.width / 200 : 0;
    assert.ok(paginate(scene(), { ...options, scale: k * 1.001 }).length > pages, `at ${k}`);
  }
  assert.throws(() => paginate(scene(), { scale: { pages: 0 } }), RangeError);
});

test('every page has the title block, its number, and the legend, clear of the drawing', async () => {
  const frame = pageFrame({ title: [{ label: 'Project', value: 'North bridge' }, { label: 'Drawn by', value: 'Ann' }], legend: true });
  for (const direction of ['ltr', 'rtl'] as const) {
    const pages = paginate(scene(direction), { size: 'A3', orientation: 'landscape', scale: { pages: 4 }, frame });
    pages.forEach((p, i) => {
      assert.deepEqual(texts(p), ['Task', 'Milestone', 'Today', 'Project', 'North bridge', 'Drawn by', 'Ann', `${i + 1} / ${pages.length}`]);
      const drawing = Math.max(...p.items.flatMap((c) => (c.kind === 'clip' ? [c.y + c.height] : [])));
      const frameItems = flat(p.items.filter((c) => c.kind === 'group'));
      const tops = frameItems.flatMap((c) => ('y' in c ? [c.kind === 'text' ? c.y - c.size : c.y] : []));
      assert.ok(Math.min(...tops) > drawing, 'under the drawing');
      for (const t of frameItems) {
        if (t.kind !== 'text') continue;
        const [x0, x1] = direction === 'rtl' ? [t.x - t.width, t.x] : [t.x, t.x + t.width];
        assert.ok(x0 >= 48 && x1 <= p.width - 48, `${t.text} inside the margins`);
      }
      assert.match(toSvg(p), /North bridge/);
    });
    assert.ok((await toPdf(pages)).length > 0);
  }
});

test('a frame without a title still numbers pages, and one higher than the page is refused', () => {
  const [page] = paginate(scene(), { scale: { pages: 1 }, frame: pageFrame({ pageNumber: (n, of) => `Page ${n} of ${of}` }) });
  assert.deepEqual(texts(page!), ['Page 1 of 1']);
  assert.throws(() => paginate(scene(), { size: { width: 300, height: 120 }, margin: 40, frame: pageFrame({}) }), RangeError);
});
