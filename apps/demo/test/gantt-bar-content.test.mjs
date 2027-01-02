// `barColor` and `barContent` on gantt.html and gantt-output.html: an app's color reaches a bar, its line, its
// progress, a split task's segments, a milestone, a summary's bracket and the export scene; an app's content fills
// every drawn bar without taking its accessible name or its drags, and a recycled bar tears the old content down.
// Also the color defects these share code with: `time.critical: 'outline'`, a critical bar's progress on a dark page,
// the gray stroke on an arrowhead, and a plain link drawn over a critical one.
// Builds the demo first. Runs in Chrome, Firefox and WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 500])), name: 'GanttBarTest' })];

/** Focuses bars from the last task back until the critical path puts one in view; it arrives after the first paint. */
async function showCritical(tab) {
  await tab.evaluate(async () => {
    for (const id of [...window.store.ids()].reverse()) {
      if (document.querySelector('.fs-gantt-bar[data-critical]:not([data-kind=summary]):not([data-kind=milestone])')) return;
      window.gantt.focusBar(id);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  });
}

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  tab.errors = errors;
  return tab;
}

/** The computed colors of the first drawn bar of each kind, and of the first split task's first segment. */
const look = (tab) =>
  tab.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      return el && getComputedStyle(el);
    };
    const bar = cs('.fs-gantt-bar[data-kind=task]:not([data-critical]):not([data-split]):not([data-single])');
    const seg = cs('.fs-gantt-segment');
    return {
      bar: bar?.backgroundColor,
      line: bar?.borderTopColor,
      progress: cs('.fs-gantt-bar[data-kind=task]:not([data-critical]) > .fs-gantt-progress')?.backgroundColor,
      progressOpacity: cs('.fs-gantt-bar[data-kind=task]:not([data-critical]) > .fs-gantt-progress')?.opacity,
      milestone: cs('.fs-gantt-bar[data-kind=milestone]')?.backgroundColor,
      summary: cs('.fs-gantt-bar[data-kind=summary]')?.backgroundImage,
      segment: seg?.backgroundColor,
      segmentLine: seg?.borderTopColor,
      item: getComputedStyle(document.documentElement).getPropertyValue('--fs-item-violet').trim(),
    };
  });

test('barColor paints a bar, its line, its progress, a segment, a milestone and a summary', { skip }, async () => {
  const plain = await open('gantt.html?tasks=300&split');
  const before = await look(plain);
  const tab = await open('gantt.html?tasks=300&split&barColor');
  const after = await look(tab);

  // Every colored part moved off the theme's color.
  for (const part of ['bar', 'line', 'progress', 'milestone', 'summary', 'segment', 'segmentLine']) {
    assert.ok(before[part], `the plain page draws ${part}`);
    assert.notEqual(after[part], before[part], `barColor changed ${part}`);
  }
  // The color is the bar's line, and the body a tint of it over the page, as a scheduler event's is.
  assert.notEqual(after.bar, after.line, 'the body is a tint, not the line color');
  assert.equal(after.progressOpacity, '1', 'a colored bar shows its progress whole');
  // Two records of different colors draw differently, so the option is read per record and not once.
  const lines = await tab.evaluate(() =>
    [...new Set([...document.querySelectorAll('.fs-gantt-bar[data-kind=task][data-color]')].map((b) => getComputedStyle(b).borderTopColor))].length,
  );
  assert.ok(lines >= 3, `three colors in view, saw ${lines}`);
  // An item color name reads the theme's item color; a hex and an rgb() are used as written.
  const ours = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-color]')].map((b) => getComputedStyle(b).borderTopColor));
  assert.ok(ours.includes(after.item) || after.item === '', `an item color name reads --fs-item-violet (${after.item})`);
  assert.ok(ours.includes('rgb(180, 83, 9)'), 'a hex is used as written');
  assert.ok(ours.includes('rgb(13, 148, 136)'), 'an rgb() is used as written');
  assert.deepEqual(tab.errors, []);
  assert.deepEqual(plain.errors, []);
});

test('barContent fills every drawn bar, keeps its name, and lets a drag through', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300&barContent');
  const drawn = await tab.evaluate(() => {
    const bars = [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')];
    return {
      count: bars.length,
      filled: bars.filter((b) => b.querySelector('.fs-gantt-content')?.textContent).length,
      hidden: bars.every((b) => b.querySelector('.fs-gantt-content')?.getAttribute('aria-hidden') === 'true'),
      // The accessible name is the Gantt's description of the bar, not the app's text.
      names: bars.every((b) => b.getAttribute('aria-label') && !b.getAttribute('aria-label').includes('%')),
      log: { ...window.barContentLog },
    };
  });
  assert.ok(drawn.count > 5, `bars in view: ${drawn.count}`);
  assert.equal(drawn.filled, drawn.count, 'every drawn bar holds the app content');
  assert.ok(drawn.hidden, 'the content is out of the accessibility tree');
  assert.ok(drawn.names, 'a bar keeps the Gantt name');
  assert.ok(drawn.log.made > 0 && drawn.log.updates >= drawn.log.made, 'a view per bar, updated at least once');

  // A press on the content still moves the task: the content takes no pointer events.
  const box = await tab.evaluate(() => {
    const b = document.querySelector('.fs-gantt-bar[data-kind=task]');
    const r = b.getBoundingClientRect();
    return { id: b.dataset.id, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
  });
  const start = await tab.evaluate((id) => window.store.get(id).start, box.id);
  await tab.mouse.move(box.x, box.y);
  await tab.mouse.down();
  for (let i = 1; i <= 8; i++) await tab.mouse.move(box.x + i * 10, box.y);
  await tab.mouse.up();
  await tab.waitForFunction(([id, was]) => window.store.get(id).start !== was, [box.id, start], { timeout: 10_000 });
  assert.deepEqual(tab.errors, []);
});

test('a bar the pool takes back destroys its content, and the next task gets a new view', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300&barContent');
  const first = await tab.evaluate(() => ({ ...window.barContentLog }));
  await tab.evaluate(() => void (document.querySelector('.fs-gantt-right').scrollTop = 4000));
  await tab.waitForFunction((was) => window.barContentLog.destroyed > was, first.destroyed, { timeout: 10_000 });
  const scrolled = await tab.evaluate(() => ({
    log: { ...window.barContentLog },
    // No bar shows a task it is not drawn for: every content text starts with the row's own name.
    stale: [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')].filter((b) => {
      const text = b.querySelector('.fs-gantt-content')?.textContent ?? '';
      return !b.getAttribute('aria-label').startsWith(text.replace(/ \d+%$/, ''));
    }).length,
  }));
  assert.ok(scrolled.log.destroyed > 0, 'a bar scrolled away tore its content down');
  assert.ok(scrolled.log.made > first.made, 'a bar scrolled into view made a view');
  assert.equal(scrolled.stale, 0, 'no bar shows another task content');
  // Destroying the Gantt tears down what is left, so a wrapper unmounts everything it drew.
  const left = await tab.evaluate(() => {
    const open = window.barContentLog.made - window.barContentLog.destroyed;
    window.demo.unmount();
    return { open, after: window.barContentLog.made - window.barContentLog.destroyed };
  });
  assert.ok(left.open > 0, 'views were open before destroy');
  assert.equal(left.after, 0, 'destroy tore every content view down');
  assert.deepEqual(tab.errors, []);
});

test('the export scene takes the bar colors', { skip }, async () => {
  const tab = await open('gantt-output.html?tasks=200&barColor');
  await tab.waitForFunction(() => window.output);
  const fills = await tab.evaluate((bytes) => {
    const seen = [];
    const walk = (items) => {
      for (const i of items ?? []) {
        if (i.fill) seen.push(i.fill);
        if (i.stroke) seen.push(i.stroke);
        walk(i.items);
      }
    };
    walk(window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] }).items);
    return seen;
  }, FONT);
  const seen = [...new Set(fills)];
  // Every color the demo gives a record, whatever it was written as: the scene holds #rrggbb, which the PDF writer reads.
  assert.ok(seen.includes('#b45309'), `a record's hex reaches the scene: ${seen.slice(0, 10).join(' ')}`);
  assert.ok(seen.includes('#0d9488'), `a record's rgb() reaches the scene: ${seen.slice(0, 10).join(' ')}`);
  // The page sets no theme, so an item color name falls back to the CSS color of that name.
  assert.ok(seen.includes('#ee82ee'), `a record's item color name reaches the scene: ${seen.slice(0, 10).join(' ')}`);
  // The body is a tint of the line, so the scene holds a color that is neither the record's nor the theme's bar.
  const tint = seen.filter((c) => /^#[\da-f]{6}$/i.test(c) && !['#b45309', '#0d9488', '#ee82ee'].includes(c));
  assert.ok(tint.length > 0, 'the scene holds the tinted bodies');
  assert.deepEqual(tab.errors, []);
});

for (const color of ['oklch(0.6 0.2 30)', 'rgb(180 83 9 / .5)'])
  test(`the export scene writes barColor ${color} as the screen paints it, and a PDF`, { skip }, async () => {
    const tab = await open(`gantt-output.html?tasks=40&barColor=${encodeURIComponent(color)}`);
    await tab.waitForFunction(() => window.output);
    const got = await tab.evaluate(async (bytes) => {
      const pen = document.createElement('canvas').getContext('2d');
      const rgb = (c) => {
        for (const fill of ['#fff', c]) {
          pen.fillStyle = fill;
          pen.fillRect(0, 0, 1, 1);
        }
        return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const bar = getComputedStyle(document.querySelector('.fs-gantt-bar[data-kind=task]:not([data-critical]):not([data-split])'));
      const colors = [];
      const walk = (items) => {
        for (const i of items ?? []) {
          colors.push(...[i.fill, i.stroke].filter(Boolean));
          walk(i.items);
        }
      };
      const scene = window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] });
      walk(scene.items);
      return { screen: [rgb(bar.borderTopColor), rgb(bar.backgroundColor)], colors: [...new Set(colors)], pdf: (await window.output.toPdf(window.output.paginate(scene))).length };
    }, FONT);
    const hexes = got.colors.filter((c) => /^#[\da-f]{6}$/i.test(c)).map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    for (const want of got.screen) assert.ok(hexes.some((c) => c.every((v, i) => Math.abs(v - want[i]) <= 2)), `${want} is in ${got.colors}`);
    assert.ok(got.pdf > 0);
    assert.deepEqual(tab.errors, []);
  });

test('time.critical outline keeps a bar its own color', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300&barColor');
  await showCritical(tab);
  const fill = (tab) =>
    tab.evaluate(() => {
      const b = document.querySelector('.fs-gantt-bar[data-critical]:not([data-kind=summary]):not([data-kind=milestone])');
      if (!b) return null;
      const p = b.querySelector('.fs-gantt-progress');
      return { bg: getComputedStyle(b).backgroundImage, line: getComputedStyle(b).borderTopColor, width: getComputedStyle(b).borderTopWidth, progress: p && getComputedStyle(p).backgroundColor };
    });
  const colored = await fill(tab);
  assert.ok(colored, 'a critical bar is in view');
  // 'color', the default, lays the critical fill over the bar; 'outline' makes it transparent and thickens the border.
  await tab.evaluate(() => {
    document.body.style.setProperty('--fs-time-critical-fill', 'transparent');
    document.body.style.setProperty('--fs-time-critical-width', '2px');
    document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  });
  const outlined = await fill(tab);
  assert.notEqual(outlined.bg, colored.bg, 'outline drops the critical fill');
  assert.equal(outlined.width, '2px', 'outline thickens the border');
  // Chrome writes a transparent color as rgba(0, 0, 0, 0).
  assert.ok(/transparent|rgba\(0, 0, 0, 0\)/.test(outlined.bg) || outlined.bg === 'none', `the fill layer is transparent: ${outlined.bg}`);

});

test('under the default theme every kind of critical bar is drawn thicker, not only in another color', { skip }, async () => {
  const tab = await open('gantt.html?theme=default&tasks=300&split');
  // One drawn bar carries each kind in turn, with `data-critical` off and on, so the same cascade draws both.
  const got = await tab.evaluate(() => {
    const bar = document.querySelector('.fs-gantt-bar[data-kind=task]:not([data-split]):not([data-single]):not([data-critical])');
    const split = document.querySelector('.fs-gantt-bar[data-split]');
    const seg = split?.parentElement?.querySelector('.fs-gantt-bar[data-split] ~ .fs-gantt-segment');
    if (!bar || !split || !seg) return null;
    const kinds = {
      task: {},
      milestone: { 'data-kind': 'milestone' },
      summary: { 'data-kind': 'summary' },
      split: { 'data-split': '' },
      single: { 'data-single': 'end' },
    };
    const thickness = (el) => {
      const style = getComputedStyle(el);
      const size = style.backgroundSize.split(',')[0].trim();
      return /\dpx/.test(size) ? size : style.borderTopWidth;
    };
    const out = {};
    for (const [name, extra] of Object.entries(kinds)) {
      for (const [key, value] of Object.entries(extra)) bar.setAttribute(key, value);
      const plain = thickness(bar);
      bar.setAttribute('data-critical', '');
      const critical = thickness(bar);
      bar.removeAttribute('data-critical');
      for (const key of Object.keys(extra)) bar.removeAttribute(key);
      out[name] = { plain, critical };
    }
    // A segment takes the width from the split bar before it, so that bar carries the attribute.
    const was = split.hasAttribute('data-critical');
    split.removeAttribute('data-critical');
    const plain = thickness(seg);
    split.setAttribute('data-critical', '');
    out.segment = { plain, critical: thickness(seg) };
    if (!was) split.removeAttribute('data-critical');
    return out;
  });
  assert.ok(got, 'a plain bar and a segment are drawn');
  for (const [kind, pair] of Object.entries(got)) {
    const [plain, critical] = [pair.plain, pair.critical].map((v) => Number.parseFloat(v.split(' ').at(-1)));
    assert.ok(critical > plain, `a critical ${kind} is thicker than a plain one: ${pair.plain} then ${pair.critical}`);
  }
  assert.deepEqual(tab.errors, []);
});

test("a critical bar's progress is the ordinary progress color", { skip }, async () => {
  const tab = await open('gantt.html?tasks=300');
  await showCritical(tab);
  const got = await tab.evaluate(() => {
    const at = (sel) => {
      const b = document.querySelector(sel);
      return b && getComputedStyle(b.querySelector('.fs-gantt-progress')).backgroundColor;
    };
    return {
      crit: at('.fs-gantt-bar[data-critical]:not([data-kind=summary]):not([data-kind=milestone])'),
      plain: at('.fs-gantt-bar[data-kind=task]:not([data-critical])'),
    };
  });
  assert.ok(got.crit && got.plain, `a critical and a plain bar are in view: ${JSON.stringify(got)}`);
  // It was black at 30%, which no variable reached and which vanishes on a dark page.
  assert.ok(!/^rgba?\(0, 0, 0/.test(got.crit), `not black: ${got.crit}`);
  assert.equal(got.crit, got.plain, 'a critical bar takes the same progress color as a plain one');
});

test('an arrowhead carries no link stroke', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300');
  const marker = await tab.evaluate(() => {
    const p = document.querySelector('.fs-gantt-links svg defs marker path');
    return p && getComputedStyle(p).stroke;
  });
  // The rule for the links matched the arrowhead's own path, so a critical arrow wore a plain link's gray outline.
  assert.equal(marker, 'none', `an arrowhead takes no link stroke: ${marker}`);
  assert.deepEqual(tab.errors, []);
});

test('a critical link draws over a plain one', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300');
  await showCritical(tab);
  await tab.waitForFunction(() => document.querySelector('.fs-gantt-links [data-critical]'), null, { timeout: 15_000 });
  const links = await tab.evaluate(() => {
    const svg = document.querySelector('.fs-gantt-links svg');
    const groups = [...svg.querySelectorAll(':scope > g')];
    return {
      groups: groups.length,
      // Every critical path is in the last group, so SVG paints it over every plain one.
      criticalLast: [...svg.querySelectorAll('path[data-critical]')].every((p) => p.parentElement === groups.at(-1)),
      plainFirst: [...svg.querySelectorAll('path[data-id]:not([data-critical])')].every((p) => p.parentElement === groups[0]),
      stroke: getComputedStyle(svg.querySelector('path[data-critical]')).stroke,
    };
  });
  assert.equal(links.groups, 2, 'plain links and critical links in two groups');
  assert.ok(links.criticalLast, 'critical links paint last');
  assert.ok(links.plainFirst, 'plain links paint first');
  assert.notEqual(links.stroke, 'none', 'a critical link is still stroked');
  assert.deepEqual(tab.errors, []);
});

// The wrapper pages pass bar content through the wrapper's own prop, slot, snippet or template, so what runs here
// is each wrapper's portal, not the core option. The content is drawn inside the caller's tree: `data-parent` is
// the value provided above the Gantt, as a grid cell's is.
for (const fw of ['react', 'vue', 'svelte', 'angular']) {
  test(`the ${fw} wrapper draws bar content inside its own tree, and takes barColor`, { skip }, async () => {
    const tab = await open(`gantt-${fw}.html?barColor&barContent&scheduler=0`);
    const got = await tab.evaluate(() => {
      const bars = [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')];
      const drawn = bars.filter((b) => b.querySelector('.fs-gantt-content'));
      const first = drawn[0];
      return {
        bars: bars.length,
        drawn: drawn.length,
        colored: bars.filter((b) => b.hasAttribute('data-color')).length,
        text: first?.querySelector('.fs-gantt-content')?.textContent,
        parent: first?.querySelector('[data-parent]')?.dataset.parent,
        hidden: first?.querySelector('.fs-gantt-content')?.getAttribute('aria-hidden'),
        name: first?.getAttribute('aria-label'),
      };
    });
    assert.ok(got.bars > 0, 'the page drew task bars');
    assert.equal(got.drawn, got.bars, `every drawn bar holds the wrapper's content: ${got.drawn} of ${got.bars}`);
    assert.equal(got.colored, got.bars, `every drawn bar takes barColor: ${got.colored} of ${got.bars}`);
    assert.match(got.text ?? '', /%$/, `the content is the task's name and its progress: ${got.text}`);
    assert.equal(got.parent, 'parent', 'the content rendered inside the caller tree, under its provided value');
    assert.equal(got.hidden, 'true', 'the content is out of the accessibility tree');
    assert.ok(got.name && !got.name.includes('%'), `the bar keeps its own name: ${got.name}`);
    assert.deepEqual(tab.errors, []);
  });
}

// `time.critical: 'outline'` must reach the export too: in a picture the border is the only critical mark, so it
// carries the screen's color and its width, and a critical milestone keeps its own fill behind it.

/** Focuses the bars of `kind` until `selector` is in view; a critical milestone is far from a critical task. */
const showKind = (tab, selector, kind) =>
  tab.evaluate(
    async ([selector, kind]) => {
      for (const id of [...window.store.ids()].reverse()) {
        if (document.querySelector(selector)) return true;
        if (window.store.get(id).kind !== kind) continue;
        window.gantt.focusBar(id);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      return !!document.querySelector(selector);
    },
    [selector, kind],
  );

/** One bar's fill, border color and border width, read on screen and from the same bar's figure in the scene. */
const critical = (tab, selector, shape) =>
  tab.evaluate(
    ([bytes, selector, shape]) => {
      // Both sides as the screen paints them: a 1x1 canvas turns any CSS color, color-mix() included, into bytes.
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = (v) => {
        if (!v) return null;
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = '#000';
        pen.fillStyle = v;
        if (pen.fillStyle === '#000' && !/^(#000000|black|rgb\(0, 0, 0\))$/i.test(v.trim())) return null;
        pen.fillRect(0, 0, 1, 1);
        return [...pen.getImageData(0, 0, 1, 1).data];
      };
      const figures = (items, out = new Map()) => {
        for (const i of items ?? []) {
          if (i.kind === 'group' && i.role === 'figure' && i.name) out.set(i.name, i.items);
          figures(i.items, out);
        }
        return out;
      };
      const el = document.querySelector(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      // The critical fill is a layer over the bar's own background; 'outline' makes that layer transparent.
      const layer = /(?:rgba?|color|oklch|oklab|lab|lch)\([^)]*\)|#[\da-f]{3,8}/i.exec(cs.backgroundImage)?.[0];
      const over = rgb(layer);
      const scene = figures(window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] }).items);
      const item = (scene.get(el.getAttribute('aria-label')) ?? []).find((i) => i.kind === shape);
      return {
        screen: { fill: over && over[3] !== 0 ? over : rgb(cs.backgroundColor), line: rgb(cs.borderTopColor), width: Number.parseFloat(cs.borderTopWidth) },
        scene: item && { fill: rgb(item.fill), line: rgb(item.stroke), width: item.strokeWidth ?? 0 },
      };
    },
    [FONT, selector, shape],
  );

/** The scene mixes its own tint, so a channel may land one off what the browser's color-mix() rounds to. */
const near = (a, b) => a && b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 1);

const TASK = '.fs-gantt-bar[data-critical][data-kind=task]:not([data-split]):not([data-single])';
const MILESTONE = '.fs-gantt-bar[data-critical][data-kind=milestone]';

for (const outline of [false, true]) {
  for (const colored of [false, true]) {
    const what = `${outline ? 'outline' : 'color'}${colored ? ' with barColor' : ''}`;
    test(`the scene marks a critical bar and milestone as the screen does: ${what}`, { skip, timeout: 120_000 }, async () => {
      const tab = await open(`gantt-output.html?tasks=200${colored ? '&barColor' : ''}`);
      await tab.waitForFunction(() => window.output);
      if (outline) {
        await tab.evaluate(() => {
          document.body.style.setProperty('--fs-time-critical-fill', 'transparent');
          document.body.style.setProperty('--fs-time-critical-width', '2px');
          document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
        });
      }
      const got = {};
      for (const [name, selector, shape, kind] of [['task', TASK, 'rect', 'task'], ['milestone', MILESTONE, 'path', 'milestone']]) {
        assert.ok(await showKind(tab, selector, kind), `${what}: a critical ${name} is in view`);
        got[name] = await critical(tab, selector, shape);
      }
      for (const [name, m] of Object.entries(got)) {
        assert.ok(m?.scene, `${what}: the scene holds the critical ${name}`);
        assert.equal(m.scene.width, m.screen.width, `${what}: the ${name} border is the screen's width`);
        assert.ok(near(m.scene.line, m.screen.line), `${what}: the ${name} border is the screen's color: ${m.scene.line} of ${m.screen.line}`);
        assert.ok(near(m.scene.fill, m.screen.fill), `${what}: the ${name} fill is the screen's: ${m.scene.fill} of ${m.screen.fill}`);
      }
      assert.deepEqual(tab.errors, []);
    });
  }
}

test('the scene draws a critical summary band and split line at the screen thickness', { skip, timeout: 120_000 }, async () => {
  const tab = await open('gantt-output.html?theme=default&tasks=200&split');
  await tab.waitForFunction(() => window.output);
  const got = {};
  for (const [name, selector, kind] of [['summary', '.fs-gantt-bar[data-critical][data-kind=summary]', 'summary'], ['split', '.fs-gantt-bar[data-critical][data-split]', 'task']]) {
    assert.ok(await showKind(tab, selector, kind), `a critical ${name} is in view`);
    got[name] = await tab.evaluate(
      ([bytes, selector]) => {
        const figures = (items, out = new Map()) => {
          for (const i of items ?? []) {
            if (i.kind === 'group' && i.role === 'figure' && i.name) out.set(i.name, i.items);
            figures(i.items, out);
          }
          return out;
        };
        const el = document.querySelector(selector);
        // The band of a summary and the line of a split bar are the first background layer; its second value is its height.
        const screen = Number.parseFloat(getComputedStyle(el).backgroundSize.split(',')[0].trim().split(' ')[1]);
        const scene = figures(window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] }).items);
        const rects = (scene.get(el.getAttribute('aria-label')) ?? []).filter((i) => i.kind === 'rect');
        return { screen, scene: Math.min(...rects.map((r) => r.height)) };
      },
      [FONT, selector],
    );
  }
  for (const [name, m] of Object.entries(got)) {
    assert.ok(m.screen > 2, `the critical ${name} is thicker than a plain one on screen: ${m.screen}`);
    assert.equal(m.scene, m.screen, `the ${name} in the picture is the screen's thickness`);
  }
  assert.deepEqual(tab.errors, []);
});

test('a split task draws the app content over its segments, and a drag still reaches them', { skip }, async () => {
  const tab = await open('gantt.html?split&barContent');
  const got = await tab.evaluate(() => {
    const bar = document.querySelector('.fs-gantt-bar[data-split]');
    const content = bar.querySelector('.fs-gantt-content');
    const seg = [...bar.parentElement.children].find((e) => e.classList.contains('fs-gantt-segment'));
    const box = seg.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    // The content takes no pointer events, so a press over a segment reaches the segment.
    const press = document.elementFromPoint(x, y);
    // Hit testing follows the same stacking as painting: with the content taking events, it is the one on top.
    content.style.pointerEvents = 'auto';
    const paint = document.elementFromPoint(x, y);
    content.style.pointerEvents = '';
    return { press: press?.className, paint: paint?.className, text: content.textContent, segments: bar.parentElement.querySelectorAll('.fs-gantt-segment').length };
  });
  assert.ok(got.segments > 1, 'the task is drawn in segments');
  assert.match(got.text, /%$/, `the content is the task's name and its progress: ${got.text}`);
  assert.match(got.paint, /fs-gantt-content/, `the content is drawn over a segment, not behind it: ${got.paint}`);
  assert.match(got.press, /fs-gantt-segment/, `a press over a segment reaches it: ${got.press}`);
  assert.deepEqual(tab.errors, []);
});

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
/** WCAG 2 contrast of two opaque colors. */
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};

/** The content text color and what is painted behind it: the bar body and the progress fill, each over the page. */
const surfaces = (tab, pick) =>
  tab.evaluate((sel) => {
    // `color-mix`, which an app color goes through, computes to `color(srgb r g b)` with each channel 0 to 1.
    const rgb = (v) => {
      const srgb = /^color\(srgb ([^)]+)\)/.exec(v);
      const n = (srgb ? srgb[1] : /rgba?\(([^)]+)\)/.exec(v)[1]).split(/[,/ ]+/).filter(Boolean).map(Number);
      return [...n.slice(0, 3).map((c) => (srgb ? c * 255 : c)), n.length > 3 ? n[3] : 1];
    };
    const over = (fg, bg) => [0, 1, 2].map((i) => Math.round(fg[3] * fg[i] + (1 - fg[3]) * bg[i]));
    const style = getComputedStyle(document.querySelector('.fs-gantt'));
    const page = rgb(style.backgroundColor);
    const wide = (el, n) => el && el.getBoundingClientRect().width > n;
    const bar = [...document.querySelectorAll(sel)].find((b) => wide(b, 120) && b.querySelector('.fs-gantt-content') && wide(b.querySelector('.fs-gantt-progress'), 20));
    if (!bar) return null;
    const barBg = over(rgb(getComputedStyle(bar).backgroundColor), page);
    const pcs = getComputedStyle(bar.querySelector('.fs-gantt-progress'));
    const pc = rgb(pcs.backgroundColor);
    return {
      text: rgb(getComputedStyle(bar.querySelector('.fs-gantt-content')).color).slice(0, 3),
      pageText: rgb(style.color).slice(0, 3),
      page: page.slice(0, 3),
      bar: barBg,
      progress: over([pc[0], pc[1], pc[2], Number(pcs.opacity)], barBg),
    };
  }, pick);

const PLAIN = '.fs-gantt-bar[data-kind=task]:not([data-split]):not([data-single]):not([data-critical])';

for (const [mode, query] of [
  ['light', '?tasks=300&barContent&theme=default'],
  ['dark', '?tasks=300&barContent&theme=default&mode=dark'],
])
  test(`${mode}: the default bar content reads on the bar it is drawn on`, { skip }, async () => {
    const tab = await open(`gantt.html${query}`);
    const got = await surfaces(tab, PLAIN);
    assert.ok(got?.progress, 'a bar wide enough for text, with a progress fill, is drawn');
    // The page foreground on the default blue measured 3.17:1 light and 3.20:1 dark, and 2.82:1 and 2.34:1 on the fill.
    assert.ok(contrast(got.text, got.bar) >= 4.5, `on the bar: ${contrast(got.text, got.bar)}:1 of text rgb(${got.text}) on rgb(${got.bar})`);
    assert.ok(contrast(got.text, got.progress) >= 4.5, `on the progress fill: ${contrast(got.text, got.progress)}:1 on rgb(${got.progress})`);
    const crit = await (async () => {
      await showCritical(tab);
      return surfaces(tab, '.fs-gantt-bar[data-kind=task][data-critical]:not([data-split]):not([data-single])');
    })();
    if (crit?.progress) {
      assert.ok(contrast(crit.text, crit.bar) >= 4.5, `on a critical bar: ${contrast(crit.text, crit.bar)}:1 on rgb(${crit.bar})`);
      assert.ok(contrast(crit.text, crit.progress) >= 4.5, `on a critical fill: ${contrast(crit.text, crit.progress)}:1 on rgb(${crit.progress})`);
    }
    assert.deepEqual(tab.errors, []);
  });

test("a split task's content and an app-colored bar keep the page text color", { skip }, async () => {
  // A split task is drawn as a line with gaps, so one content element crosses both the segments and the page behind
  // them; the page foreground is the color that reads on both. 14.88:1 over the gap, 3.17:1 over a segment.
  const split = await open('gantt.html?tasks=300&split&barContent&theme=default');
  const s = await split.evaluate(() => {
    const rgb = (v) => /rgba?\(([^)]+)\)/.exec(v)[1].split(/[,/ ]+/).filter(Boolean).map(Number).slice(0, 3);
    const style = getComputedStyle(document.querySelector('.fs-gantt'));
    const bar = document.querySelector('.fs-gantt-bar[data-split] .fs-gantt-content')?.parentElement;
    return bar && { text: rgb(getComputedStyle(bar.querySelector('.fs-gantt-content')).color), pageText: rgb(style.color), page: rgb(style.backgroundColor) };
  });
  assert.ok(s, 'a split bar with content is drawn');
  assert.deepEqual(s.text, s.pageText, 'the content over the gaps keeps the page foreground');
  assert.ok(contrast(s.text, s.page) >= 4.5, `over the gap: ${contrast(s.text, s.page)}:1`);
  const plain = await surfaces(split, PLAIN);
  assert.notDeepEqual(plain.text, plain.pageText, 'on the same page a plain bar does take its own text color');
  assert.deepEqual(split.errors, []);

  // `barColor` tints the bar body with the app's color over the page, so the page foreground reads there too. The
  // progress fill is then the app's color at full strength, whose contrast is the app's to pick, not the default's.
  const tinted = await open('gantt.html?tasks=300&barColor&barContent&theme=default');
  const t = await surfaces(tinted, PLAIN);
  assert.ok(t, 'an app-colored bar wide enough for text is drawn');
  assert.deepEqual(t.text, t.pageText, 'an app color on the bar leaves the text as the page writes it');
  assert.ok(contrast(t.text, t.bar) >= 4.5, `on the tinted bar: ${contrast(t.text, t.bar)}:1 on rgb(${t.bar})`);
  assert.deepEqual(tinted.errors, []);
});

test('the export scene and the PDF draw what `bar` gives, in the box of each bar', { skip }, async () => {
  const tab = await open('gantt-output.html?tasks=40&barContent&split');
  const got = await tab.evaluate(async (bytes) => {
    const fonts = [window.output.readFont(new Uint8Array(bytes))];
    const seen = [];
    const bar = ({ record, info, box }) => {
      seen.push({ id: record.id, kind: info.kind, box });
      return [{ kind: 'text', x: box.x + 4, y: box.y + 11, text: `T${record.id}`, size: 8, weight: 400, fill: '#111111', anchor: 'start', width: 20, runs: [{ font: 0, text: `T${record.id}`, width: 20 }] }];
    };
    const plain = window.output.ganttScene(window.gantt, { fonts });
    const scene = window.output.ganttScene(window.gantt, { fonts, bar });
    const drawn = [];
    const walk = (items, clip, role) => {
      for (const i of items) {
        if (i.kind === 'text' && /^T/.test(i.text) && i.size === 8) drawn.push({ text: i.text, clip, role });
        if (i.items) walk(i.items, i.kind === 'clip' ? { x: i.x, y: i.y, width: i.width, height: i.height } : clip, i.kind === 'group' ? i.role : role);
      }
    };
    walk(scene.items);
    const pdf = await window.output.toPdf(window.output.paginate(scene, { orientation: 'landscape' }));
    const rows = window.gantt.getSchedule ? [...window.store.ids()].filter((id) => window.store.get(id).segments) : [];
    return { seen, drawn, pdf: pdf.length, same: plain.width === scene.width && plain.height === scene.height, split: rows };
  }, FONT);
  assert.ok(got.seen.length > 20 && new Set(got.seen.map((s) => s.kind)).size === 3, 'tasks, summaries and milestones are asked');
  assert.deepEqual(got.drawn.map((d) => d.text), got.seen.map((s) => `T${s.id}`), 'each bar draws its own content once');
  got.drawn.forEach((d, i) => assert.deepEqual(d.clip, got.seen[i].box, `${d.text} is cut to its bar`));
  assert.ok(got.split.length > 0, 'the plan has a split task');
  for (const id of got.split) assert.equal(got.drawn.find((d) => d.text === `T${id}`)?.role, 'artifact', 'a split task draws it over its segments');
  assert.ok(got.same && got.pdf > 0);
  await tab.close();
});

test('dragging a bar selects no text of the content of other bars', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300&barContent');
  const at = await tab.evaluate(() => {
    const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
    const all = [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 40 && r.left > pane.left && r.right < pane.right && r.bottom < pane.bottom - 20);
    const box = all[Math.floor(all.length / 2)];
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await tab.mouse.move(at.x, at.y);
  await tab.mouse.down();
  await tab.mouse.move(at.x + 50, at.y - 60, { steps: 5 });
  assert.equal(await tab.evaluate(() => getSelection().toString()), '', 'during the drag');
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.equal(await tab.evaluate(() => getSelection().toString()), '', 'after it');
  await tab.close();
});
