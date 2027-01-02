import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cssStripes, paginate, type PageOptions, type Scene, type SceneItem } from '@flowact/export';
import { pageLayout, type Region } from '../src/page.ts';

const TOP = 40;
const START = 200;
const ROW = 30;
const TICK = 120;

const cell = (name: string, item: SceneItem): SceneItem => ({ kind: 'group', role: 'cell', name, items: [item] });
const text = (x: number, y: number, s: string, width: number): SceneItem => ({
  kind: 'text', x, y, text: s, size: 12, weight: 400, fill: '#222222', anchor: 'start', width, runs: [{ font: 0, text: s, width }],
});

/** Mirrors an LTR item across the scene width, the way an RTL scene lays out. */
function mirror(item: SceneItem, W: number): SceneItem {
  switch (item.kind) {
    case 'rect':
    case 'image':
      return { ...item, x: W - item.x - item.width };
    case 'clip':
      return { ...item, x: W - item.x - item.width, items: item.items.map((i) => mirror(i, W)) };
    case 'line':
      return { ...item, x1: W - item.x1, x2: W - item.x2 };
    case 'path': {
      let i = 0;
      return { ...item, d: item.d.replace(/-?[\d.]+/g, (n) => String(i++ % 2 ? +n : W - +n)) };
    }
    case 'text':
      return { ...item, x: W - item.x };
    case 'group':
      return { ...item, items: item.items.map((i) => mirror(i, W)) };
  }
}

/** A Gantt-like scene: header row, start column of labels, row bars crossing time ticks, a dependency path, an image and a clip. `tall` adds one row taller than any page. */
function sample(direction: 'ltr' | 'rtl', rows = 60, tall = 0): Scene {
  const W = 1800;
  const heights = Array.from({ length: rows }, (_, r) => (tall && r === rows >> 1 ? tall : ROW));
  const tops = heights.map((_, r) => TOP + heights.slice(0, r).reduce((a, b) => a + b, 0));
  const H = TOP + heights.reduce((a, b) => a + b, 0);
  const ticks = Array.from({ length: (W - START) / TICK }, (_, i) => START + i * TICK);
  const items: SceneItem[] = [
    cell('header-bg', { kind: 'rect', x: 0, y: 0, width: W, height: TOP, fill: '#eeeeee' }),
    { kind: 'group', role: 'header', name: 'corner', items: [cell('corner-text', text(8, 26, 'Task', 40))] },
    { kind: 'group', role: 'header', name: 'axis', items: ticks.map((x) => cell(`tick-${x}`, text(x + 4, 26, `W${x}`, 30))) },
    ...tops.map((y, r): SceneItem => ({
      kind: 'group',
      role: 'row',
      name: `row-${r}`,
      items: [
        cell(`label-${r}`, text(8, y + 20, `Task ${r}`, 60)),
        cell(`bar-${r}`, { kind: 'rect', x: START + ((r * 97) % 1200), y: y + 6, width: 340, height: heights[r]! - 12, fill: '#3366ccaa', stroke: '#224488', strokeWidth: 1, radius: 3 }),
        cell(`sep-${r}`, { kind: 'line', x1: 0, y1: y + heights[r]!, x2: W, y2: y + heights[r]!, stroke: '#dddddd', strokeWidth: 1, dash: [2, 2] }),
      ],
    })),
    cell('dep', { kind: 'path', d: `M ${START + 340} 55 L 1500 55 C 1600 55 1600 ${H - 100} 1700 ${H - 100}`, stroke: '#555555', strokeWidth: 1.5, arrow: true }),
    cell('logo', { kind: 'image', x: 900, y: 300, width: 120, height: 400, png: new Uint8Array([137, 80, 78, 71]), alt: 'logo' }),
    cell('clipped', { kind: 'clip', x: 1000, y: 988, width: 500, height: 18, items: [text(1000, 1000, 'a long note cut by its box', 900)] }),
  ];
  const scene: Scene = {
    width: W, height: H, direction, lang: 'en', title: 'Plan', items, bands: { rows: [...tops, H], columns: ticks }, repeat: { top: TOP, start: START }, fonts: [], missing: [],
  };
  return direction === 'rtl' ? { ...scene, items: items.map((i) => mirror(i, W)), bands: { rows: scene.bands.rows, columns: ticks.map((x) => W - x) } } : scene;
}

/** Leaves (non-group items) keyed by their ancestor group names. */
function leaves(items: readonly SceneItem[], path = '', out = new Map<string, SceneItem>()): Map<string, SceneItem> {
  for (const item of items) {
    if (item.kind === 'group') leaves(item.items, `${path}/${item.name}`, out);
    else out.set(path, item);
  }
  return out;
}

/** Page item back into scene px, written field by field apart from the code under test. */
function unplace(value: unknown, r: Region, k: number, key = ''): unknown {
  const X = (x: number) => r.from.x0 + (x - r.x) / k;
  const Y = (y: number) => r.from.y0 + (y - r.y) / k;
  if (typeof value === 'number') {
    if (['x', 'x1', 'x2'].includes(key)) return X(value);
    if (['y', 'y1', 'y2'].includes(key)) return Y(value);
    if (['width', 'height', 'size', 'strokeWidth', 'radius', 'dash'].includes(key)) return value / k;
    return value;
  }
  if (key === 'd' && typeof value === 'string') {
    let i = 0;
    return value.replace(/-?[\d.]+(?:e-?\d+)?/g, (n) => String(i++ % 2 ? Y(+n) : X(+n)));
  }
  if (Array.isArray(value)) return value.map((v) => unplace(v, r, k, key));
  if (value instanceof Uint8Array || value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key2, v]) => [key2, unplace(v, r, k, key2)]));
}

/** Rounds numbers so float noise from scaling does not count as a difference. Path numbers are written to 0.001 page px, so they compare to 0.01 scene px. */
function norm(value: unknown, key = ''): unknown {
  const round = (n: number, step = 1e-6) => Math.round(n / step) * step + 0;
  if (typeof value === 'number') return round(value);
  if (key === 'd' && typeof value === 'string') return (value.match(/[MLCZ]|-?[\d.]+(?:e-?\d+)?/g) ?? []).map((t) => (/[MLCZ]/.test(t) ? t : round(+t, 1e-2).toFixed(2))).join(' ');
  if (Array.isArray(value)) return value.map((v) => norm(v, key));
  if (value instanceof Uint8Array || value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key2, v]) => [key2, norm(v, key2)]));
}

const cases: [string, 'ltr' | 'rtl', PageOptions][] = [
  ['ltr A4 scale 1', 'ltr', {}],
  ['rtl A4 scale 1', 'rtl', {}],
  ['ltr Letter landscape scale 0.75', 'ltr', { size: 'Letter', orientation: 'landscape', scale: 0.75 }],
  ['rtl custom fit-width', 'rtl', { size: { width: 600, height: 500 }, margin: 20, scale: 'fit-width' }],
];

for (const [label, direction, options] of cases) {
  test(`paged scene reassembles into the original items (${label})`, () => {
    const scene = sample(direction);
    const layout = pageLayout(scene, options);
    const pages = paginate(scene, options);
    assert.ok(pages.length > 1, 'sample spans several pages');
    assert.equal(pages.length, layout.pages.length);
    const original = leaves(scene.items);
    const seen = new Set<string>();
    pages.forEach((page, p) => {
      assert.equal(page.width, layout.width);
      assert.equal(page.height, layout.height);
      assert.deepEqual([page.direction, page.lang, page.title], [scene.direction, scene.lang, scene.title]);
      assert.equal(page.items.length, layout.pages[p]!.length, 'one clip per region');
      const clips = page.items.filter((c) => c.kind === 'clip');
      for (const [i, a] of clips.entries()) {
        for (const b of clips.slice(i + 1)) {
          assert.ok(a.x + a.width <= b.x + 1e-9 || b.x + b.width <= a.x + 1e-9 || a.y + a.height <= b.y + 1e-9 || b.y + b.height <= a.y + 1e-9, `regions on page ${p} do not overlap`);
        }
      }
      const margin = options.margin ?? 48;
      const k = options.scale === 'fit-width' ? (page.width - 2 * margin) / scene.width : ((options.scale as number | undefined) ?? 1);
      const body = clips.at(-1)!;
      assert.ok(Math.abs(body.y - (margin + k * TOP)) < 1e-9, `body on page ${p} starts below the top header`);
      const bodyStart = direction === 'ltr' ? body.x : page.width - body.x - body.width;
      assert.ok(Math.abs(bodyStart - (margin + k * START)) < 1e-9, `body on page ${p} starts past the start header`);
      page.items.forEach((clip, i) => {
        assert.equal(clip.kind, 'clip');
        if (clip.kind !== 'clip') return;
        for (const [key, leaf] of leaves(clip.items)) {
          assert.deepEqual(norm(unplace(leaf, layout.pages[p]![i]!, layout.scale)), norm(original.get(key)), `${key} on page ${p} region ${i}`);
          seen.add(key);
        }
      });
    });
    assert.deepEqual([...seen].sort(), [...original.keys()].sort(), 'every item lands on some page and nothing else does');
  });
}

test('header rows repeat on every page', () => {
  for (const direction of ['ltr', 'rtl'] as const) {
    const scene = sample(direction);
    const layout = pageLayout(scene);
    const pages = paginate(scene);
    pages.forEach((page, p) => {
      const [corner, axis, labels, body] = page.items.map((clip) => (clip.kind === 'clip' ? [...leaves(clip.items).keys()] : []));
      assert.ok(corner!.includes('/corner/corner-text') && corner!.includes('/header-bg'), `corner on page ${p}`);
      assert.ok(axis!.includes('/header-bg'), `axis background on page ${p}`);
      const strip = layout.pages[p]![3]!.from;
      const ticks = axis!.filter((k) => k.startsWith('/axis/'));
      assert.ok(ticks.length > 0, `time axis ticks on page ${p}`);
      const firstRow = scene.bands.rows.indexOf(strip.y0);
      assert.ok(labels!.includes(`/row-${firstRow}/label-${firstRow}`), `start column labels the first row on page ${p}`);
      assert.ok(!body!.some((k) => k.startsWith('/axis/') || k === '/corner/corner-text'), `header items stay out of the body on page ${p}`);
    });
  }
});

test('row and time bands cover the scene exactly once', () => {
  const tall = 4000;
  for (const direction of ['ltr', 'rtl'] as const) {
    for (const options of [{}, { size: 'Letter', orientation: 'landscape', scale: 0.5 }, { scale: 'fit-width' }] satisfies PageOptions[]) {
      const scene = sample(direction, 80, tall);
      const layout = pageLayout(scene, options);
      const bodies = layout.pages.map((p) => p.at(-1)!.from);
      const x0 = direction === 'ltr' ? START : 0;
      const x1 = direction === 'ltr' ? scene.width : scene.width - START;
      const area = bodies.reduce((a, b) => a + (b.x1 - b.x0) * (b.y1 - b.y0), 0);
      assert.ok(Math.abs(area - (x1 - x0) * (scene.height - TOP)) < 1e-6, 'body strips add up to the body area');
      for (const [i, a] of bodies.entries()) {
        assert.ok(a.x0 >= x0 && a.x1 <= x1 && a.y0 >= TOP && a.y1 <= scene.height, `strip ${i} inside the body`);
        for (const b of bodies.slice(i + 1)) {
          assert.ok(Math.min(a.x1, b.x1) <= Math.max(a.x0, b.x0) || Math.min(a.y1, b.y1) <= Math.max(a.y0, b.y0), 'strips do not overlap');
        }
      }
      const roomY = (layout.height - 96) / layout.scale - TOP;
      const tallTop = scene.bands.rows[40]!;
      for (const b of bodies) {
        const onBand = scene.bands.rows.includes(b.y1);
        const forced = b.y1 > tallTop && b.y1 < tallTop + tall && Math.abs(b.y1 - b.y0 - roomY) < 1e-6;
        assert.ok(onBand || forced, `row cut ${b.y1} is a row band or a full-page cut inside the tall row`);
        for (const x of [b.x0, b.x1]) assert.ok(x === x0 || x === x1 || scene.bands.columns.includes(x), `column cut ${x} is a time band`);
      }
      assert.ok(bodies.some((b) => b.y1 > tallTop && b.y1 < tallTop + tall), 'the tall row is cut inside');
      for (const [p, regions] of layout.pages.entries()) {
        const axis = regions[1]!.from;
        assert.deepEqual([axis.x0, axis.x1, axis.y0, axis.y1], [bodies[p]!.x0, bodies[p]!.x1, 0, TOP], 'time axis header spans the page strip');
      }
    }
  }
});

test('pages run down first, then across from the start edge', () => {
  const ltr = pageLayout(sample('ltr'));
  const rtl = pageLayout(sample('rtl'));
  const firstStripPages = ltr.pages.filter((p) => p[3]!.from.x0 === START).length;
  assert.ok(firstStripPages > 1 && firstStripPages < ltr.pages.length);
  assert.ok(ltr.pages.slice(0, firstStripPages).every((p, i, all) => i === 0 || p[3]!.from.y0 === all[i - 1]![3]!.from.y1), 'down the first strip');
  assert.equal(ltr.pages[firstStripPages]![3]!.from.x0, ltr.pages[0]![3]!.from.x1, 'next strip to the right');
  assert.equal(rtl.pages[0]![3]!.from.x1, 1800 - START, 'RTL starts at the right edge');
  assert.equal(rtl.pages[firstStripPages]![3]!.from.x1, rtl.pages[0]![3]!.from.x0, 'next RTL strip to the left');
  const start = rtl.pages[0]![2]!;
  assert.ok(Math.abs(start.x + START - (rtl.width - 48)) < 1e-9, 'RTL start header sits at the right margin');
  assert.ok(Math.abs(rtl.pages[0]![3]!.x + (rtl.pages[0]![3]!.from.x1 - rtl.pages[0]![3]!.from.x0) - start.x) < 1e-9, 'RTL body ends where the start header begins');
});

test('A4, Letter and custom sizes in both orientations', () => {
  const scene = sample('ltr');
  const expected: [PageOptions['size'], number, number][] = [
    ['A4', 793.7, 1122.5],
    ['Letter', 816, 1056],
    [{ width: 640, height: 480 }, 640, 480],
    [undefined, 793.7, 1122.5],
  ];
  for (const [size, w, h] of expected) {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const pages = paginate(scene, { ...(size && { size }), orientation, margin: 30 });
      const [pw, ph] = orientation === 'portrait' ? [w, h] : [h, w];
      for (const page of pages) {
        assert.deepEqual([Math.round(page.width * 10) / 10, Math.round(page.height * 10) / 10], [pw, ph], `${JSON.stringify(size)} ${orientation}`);
        for (const clip of page.items) {
          if (clip.kind !== 'clip') continue;
          assert.ok(clip.x >= 30 - 1e-9 && clip.y >= 30 - 1e-9 && clip.x + clip.width <= page.width - 30 + 1e-9 && clip.y + clip.height <= page.height - 30 + 1e-9, 'regions stay inside the margins');
        }
      }
      assert.ok(pages.length > 1);
    }
  }
  assert.equal(paginate(scene, { size: 'A4' }).length > paginate(scene, { size: 'A4', orientation: 'landscape', scale: 'fit-width' }).length, true, 'fit-width uses fewer pages');
});

test('fit-width scales the whole scene width onto one strip', () => {
  const scene = sample('ltr');
  const { scale, pages } = pageLayout(scene, { scale: 'fit-width' });
  assert.ok(Math.abs(scale - (210 * 96 / 25.4 - 96) / scene.width) < 1e-12);
  assert.ok(pages.every((p) => p[3]!.from.x0 === START && p[3]!.from.x1 === scene.width));
  const fixed = pageLayout(scene, { scale: 2 });
  assert.equal(fixed.scale, 2);
});

test('fit-width never cuts a second column strip, whatever the scene width', () => {
  const bad: string[] = [];
  for (let W = 101; W <= 4000; W++) {
    const columns = Array.from({ length: Math.ceil((W - 100) / TICK) }, (_, i) => 100 + i * TICK);
    for (const direction of ['ltr', 'rtl'] as const) {
      const scene: Scene = {
        width: W, height: 50, direction, lang: 'en', title: 'W', items: [],
        bands: { rows: [], columns: direction === 'ltr' ? columns : columns.map((x) => W - x) }, repeat: { top: 40, start: 100 }, fonts: [], missing: [],
      };
      for (const size of ['A4', 'Letter'] as const) {
        for (const orientation of ['portrait', 'landscape'] as const) {
          const n = pageLayout(scene, { size, orientation, scale: 'fit-width' }).pages.length;
          if (n !== 1) bad.push(`W=${W} ${direction} ${size} ${orientation}: ${n} pages`);
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
});

test('a scene exactly n pages tall gives n pages when every cut is forced', () => {
  for (const k of [0.3, 0.7, 1.1, 0.123, 1 / 3]) {
    const roomY = (pageLayout(sample('ltr', 3), { scale: k }).height - 96) / k - 13.7;
    for (const n of [2, 3, 5, 7, 10]) {
      const scene: Scene = { ...sample('ltr', 3), width: 10, height: 13.7 + roomY * n, items: [], bands: { rows: [], columns: [] }, repeat: { top: 13.7, start: 0 } };
      assert.equal(pageLayout(scene, { scale: k }).pages.length, n, `scale ${k}, ${n} pages`);
    }
  }
});

test('path numbers come out in fixed decimals, and commands outside M, L, C, Z are rejected', () => {
  const path = (d: string): Scene => ({ ...sample('ltr', 3), items: [{ kind: 'path', d, stroke: '#000000', strokeWidth: 1 }] });
  const [page] = paginate(path('M 200.0000001 41 L 1e-7,45 C 300 50 3e2 60 400.123456 70 Z'), { margin: 0 });
  const body = page!.items.at(-1)!;
  assert.ok(body.kind === 'clip');
  const out = body.items[0]!;
  assert.ok(out.kind === 'path');
  assert.equal(out.d, 'M 200 41 L 0 45 C 300 50 300 60 400.123 70 Z');
  for (const d of ['M 0 0 H 10', 'm 0 0 l 10 10', 'M 0 0 A 5 5 0 0 1 10 10', 'M 0 0 L 1e 2']) {
    assert.throws(() => paginate(path(d)), RangeError, d);
  }
});

test('a scene smaller than a page is one page, and bad options are RangeErrors', () => {
  const small: Scene = { ...sample('ltr', 3), width: 500 };
  assert.equal(paginate({ ...small, bands: { rows: [], columns: [] } }).length, 1);
  assert.throws(() => paginate(small, { scale: 0 }), RangeError);
  assert.throws(() => paginate(small, { scale: 'fit-width', margin: 400 }), RangeError);
  assert.throws(() => paginate(small, { size: { width: -1, height: 100 } }), RangeError);
  assert.throws(() => paginate({ ...small, repeat: { top: 2000, start: 0 } }), RangeError);
  assert.throws(() => paginate(small, { size: 'A9' as 'A4' }), RangeError);
  assert.throws(() => paginate(small, { size: 'toString' as 'A4' }), RangeError);
  assert.throws(() => paginate(small, { orientation: 'sideways' as 'portrait' }), RangeError);
});

test('stripes read an opaque or a translucent stripe color, and nothing else', () => {
  const box = { x: 0, y: 0, width: 20, height: 10 };
  const stroke = (css: string) => {
    const clip = cssStripes(css)?.(box);
    const path = clip?.items[0];
    return path?.kind === 'path' ? { stroke: path.stroke, opacity: path.opacity, width: path.strokeWidth } : undefined;
  };
  assert.deepEqual(stroke('repeating-linear-gradient(135deg, #57606a 0 2px, transparent 2px 7px)'), { stroke: '#57606a', opacity: undefined, width: 2 });
  // `--fs-status-pattern` writes its stripes over a fill, so its color carries an alpha, which becomes the opacity.
  assert.deepEqual(stroke('repeating-linear-gradient(135deg, #00000033 0 2px, transparent 2px 7px)'), { stroke: '#000000', opacity: 0x33 / 255, width: 2 });
  assert.equal(cssStripes('linear-gradient(90deg, #000000 0 2px, transparent 2px 7px)'), undefined);
  assert.equal(cssStripes('repeating-linear-gradient(135deg, #0003 0 2px, transparent 2px 7px)'), undefined);
});

test('a band at the scene end is under the rows of every page, the short last one too', () => {
  const rows = [40, 140, 240, 340];
  const scene: Scene = { ...sample('ltr', 3), width: 300, height: 360, bands: { rows, columns: [] }, repeat: { top: 40, start: 50, bottom: 20 },
    items: [{ kind: 'rect', x: 0, y: 340, width: 300, height: 20, fill: '#000000' }, ...rows.slice(0, 3).map((y): SceneItem => ({ kind: 'rect', x: 0, y, width: 300, height: 100, fill: '#ffffff' }))] };
  const pages = paginate(scene, { size: { width: 300, height: 270 }, margin: 0 });
  const boxes = (i: number) => pages[i]!.items.map((c) => (c.kind === 'clip' ? [c.x, c.y, c.width, c.height] : []));
  assert.equal(pages.length, 2);
  assert.deepEqual(boxes(0).slice(-2), [[0, 240, 50, 20], [50, 240, 250, 20]]);
  assert.deepEqual(boxes(1).slice(-2), [[0, 140, 50, 20], [50, 140, 250, 20]]);
  assert.equal(paginate(scene, { size: { width: 300, height: 360 }, margin: 0 }).length, 1);
  assert.throws(() => paginate(scene, { size: { width: 300, height: 60 }, margin: 0 }), RangeError);
});

test('a held label moves to the start of its box on every page that has room for it', () => {
  // 1000 px of axis after a 100 px start header, pages of 400 px: a month of 850 px, then one of 150 px.
  for (const direction of ['ltr', 'rtl'] as const) {
    const label = (x: number, width: number, name: string): SceneItem => ({ kind: 'clip', held: true, x, y: 0, width, height: 20, items: [{ kind: 'text', x: x + 5, y: 14, text: name, size: 10, weight: 400, fill: '#000000', anchor: 'start', width: 60, runs: [] }] });
    const items = [label(100, 850, 'January'), label(950, 150, 'February')];
    const scene: Scene = {
      width: 1100, height: 100, direction, lang: 'en', title: 'Plan', fonts: [], missing: [], repeat: { top: 20, start: 100 },
      items: direction === 'rtl' ? items.map((i) => mirror(i, 1100)) : items,
      bands: { rows: [100], columns: [] },
    };
    const pages = paginate(scene, { size: { width: 500, height: 200 }, margin: 0 });
    const seen = pages.map((page) =>
      page.items.flatMap((region) => (region.kind === 'clip' ? region.items : [])).flatMap((c) => (c.kind === 'clip' ? c.items : [])).map((t) => (t.kind === 'text' ? [t.text, direction === 'rtl' ? 500 - t.x : t.x] : [])),
    );
    // The third page starts at 900: 50 px of January are left there, too little for its name.
    assert.deepEqual(seen, [[['January', 105]], [['January', 105]], [['February', 155]]], direction);
  }
});
