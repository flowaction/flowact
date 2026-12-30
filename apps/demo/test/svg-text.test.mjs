// toSvg text lines in the browser, in Chrome, Firefox and WebKit. An LTR line of several fonts is one <text> with a
// <tspan> per font run that gives each character cluster the x the PDF writer draws it at, since WebKit ignores textLength on
// a <text> with <tspan> children and Firefox on a <tspan>. The fonts are the package's outline-less test fonts, which
// Chrome and Firefox refuse to load, so the lines draw in a fallback font there.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { layoutText, readFont, toSvg } from '../../../packages/export/src/index.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const latin = { ' ': 250, a: 500, b: 520, c: 480, f: 300, H: 700, e: 500, l: 250, o: 520, t: 280, w: 700, r: 350, d: 520, x: 500, y: 500, z: 440, '\u0300': 0, '\u0301': 0, '\u{1D400}': 720, '\u{1D401}': 660 };
const fonts = [readFont(testFont({ widths: latin, cmap: 12, name: 'TestLatin' })), readFont(testFont({ widths: { '\uD55C': 1000, '\uAE00': 980, '\uC138': 1000, '\uACC4': 1000 }, outline: 'cff', name: 'TestHangul' }))];
const sceneOf = (items) => ({ width: 300, height: 120, direction: 'ltr', lang: 'en', title: 'lines', fonts, items, bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, missing: [] });
const paragraph = (line) => ({ kind: 'group', role: 'paragraph', items: [line] });
const textLine = (s, y, size, runs) => ({ kind: 'text', x: 10, y, text: s, size, weight: 400, fill: '#000000', anchor: 'start', width: runs.reduce((sum, r) => sum + r.width, 0), runs });

let browser;
before(async () => {
  if (!skip) browser = await launch();
});
after(async () => {
  await browser?.close();
});

async function show(svg) {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
  await page.evaluate(async (svg) => {
    document.body.innerHTML = svg;
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
  }, svg);
  return page;
}

// The first line has one font and is the control. Widths are 1.3 times the font advances, so every line is stretched.
const LINES = ['ab ab', 'a \uD55C\uAE00 b', 'ab\uD55C', 'a☃b', '\uD55Ca\uAE00b'];
const stretched = LINES.map((s, i) => {
  const [l] = layoutText(s, fonts, { size: 12 }).lines;
  return paragraph(textLine(s, 20 + i * 20, 12, l.runs.map((r) => ({ ...r, width: r.width * 1.3 }))));
});

/** Where the PDF writer starts each character: run start plus the font's advances scaled to the run width. A blank run of missing glyphs has one. */
function pdfStarts(line) {
  let x = line.x;
  return line.runs.flatMap((r) => {
    const f = fonts[r.font];
    const advances = f ? [...r.text].map((ch) => f.advance(f.glyph(ch.codePointAt(0)))) : [0];
    const scale = r.width / (advances.reduce((sum, a) => sum + a, 0) || 1);
    let at = x;
    const starts = advances.map((a) => {
      const s = at;
      at += a * scale;
      return s;
    });
    x += r.width;
    return starts;
  });
}

test('each character of a line starts where the PDF writer draws it, and a one-font line is as wide as its scene width', { skip }, async () => {
  const page = await show(toSvg(sceneOf(stretched), { fonts: 'embed' }));
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('g[role=paragraph]')].map((g) => {
      const t = g.querySelector('text');
      // DOM character indexes count UTF-16 units; the lines hold BMP characters only.
      const starts = [...Array(t.getNumberOfChars()).keys()].map((i) => t.getStartPositionOfChar(i).x);
      return { text: g.textContent, texts: g.querySelectorAll('text').length, starts, width: t.getBBox().width };
    }),
  );
  await page.close();
  assert.deepEqual(lines.map((l) => l.text), LINES);
  lines.forEach((line, i) => {
    const want = stretched[i].items[0];
    assert.equal(line.texts, 1, `${JSON.stringify(line.text)} is one <text>`);
    if (want.runs.length > 1) {
      pdfStarts(want).forEach((s, j) => assert.ok(Math.abs(line.starts[j] - s) < 0.05, `${JSON.stringify(line.text)} character ${j} starts at ${line.starts[j]}, the PDF writer draws it at ${s}`));
    } else if (browserName() !== 'firefox') {
      // Firefox's text bounding box takes in glyph overflow.
      assert.ok(Math.abs(line.width - want.width) < 0.05, `${JSON.stringify(line.text)} is ${line.width} wide, the scene says ${want.width}`);
    }
  });
});

test('the spaces at the ends of font runs keep their place, and selection and find read the line as one string', { skip }, async () => {
  const s = 'Hello \uC138\uACC4 world';
  const size = 16;
  const runs = layoutText(s, fonts, { size }).lines[0].runs;
  assert.deepEqual(runs.map((r) => r.text), ['Hello ', '\uC138\uACC4', ' world'], 'the word spaces sit at run ends');
  // Scene run widths are the browser's own advances for the fallback font, as a loaded font would give: no run needs
  // stretching, so every character has to start where the browser puts it in a plain <text> of the run alone, drawn
  // in the same <svg> with the run's font family.
  const probe = await show(toSvg(sceneOf([paragraph(textLine(s, 30, size, runs))]), { fonts: 'embed' }));
  const natural = await probe.evaluate(() =>
    [...document.querySelectorAll('text, tspan')].filter((e) => !e.querySelector('tspan')).map((span) => {
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      for (const name of ['font-family', 'fill-opacity']) if (span.hasAttribute(name)) t.setAttribute(name, span.getAttribute(name));
      t.setAttribute('font-size', span.closest('text').getAttribute('font-size'));
      t.setAttribute('style', 'white-space:pre');
      t.textContent = span.textContent;
      span.closest('svg').append(t);
      const n = t.getNumberOfChars();
      const x0 = t.getStartPositionOfChar(0).x;
      const out = { starts: [...Array(n).keys()].map((i) => t.getStartPositionOfChar(i).x - x0), width: t.getEndPositionOfChar(n - 1).x - x0 };
      t.remove();
      return out;
    }),
  );
  await probe.close();
  natural.forEach((n, i) => assert.equal(n.starts.length, [...runs[i].text].length, `the plain <text> keeps every character of ${JSON.stringify(runs[i].text)}`));
  const line = textLine(s, 30, size, runs.map((r, i) => ({ ...r, width: natural[i].width })));
  let x = line.x;
  const want = natural.flatMap((n) => {
    const at = x;
    x += n.width;
    return n.starts.map((d) => at + d);
  });

  const page = await show(toSvg(sceneOf([paragraph(line)]), { fonts: 'embed' }));
  const got = await page.evaluate(() => {
    const g = document.querySelector('g[role=paragraph]');
    const starts = [...g.querySelectorAll('text')].flatMap((t) => [...Array(t.getNumberOfChars()).keys()].map((i) => t.getStartPositionOfChar(i).x));
    const selection = getSelection();
    selection.selectAllChildren(g);
    const selected = selection.toString();
    selection.removeAllRanges();
    return { starts, selected, found: window.find('Hello \uC138\uACC4 world') };
  });
  await page.close();
  assert.equal(got.starts.length, want.length, `the line draws all ${want.length} characters, spaces included`);
  got.starts.forEach((g, i) => assert.ok(Math.abs(g - want[i]) < 1, `character ${i} (${JSON.stringify([...s][i])}) starts at ${g}, the reference is ${want[i]}`));
  assert.equal(got.selected.trimEnd(), s, 'selection reads one line');
  assert.equal(got.found, true, 'find in page matches across the font runs');
});

// Non-BMP characters inside a font run, and decomposed accents (NFD). Firefox counts `x` list values per UTF-16 unit
// and Chrome and WebKit per code point, and WebKit draws a mark given its own `x` apart from its base.
const CLUSTER_LINES = ['x\u{1D400}y\u{1D401}z \uD55C w', 'e\u0301te\u0301 \uD55C cafe\u0300'];
const clusterLines = CLUSTER_LINES.map((s, i) => {
  const [l] = layoutText(s, fonts, { size: 12 }).lines;
  return paragraph(textLine(s, 20 + i * 20, 12, l.runs.map((r) => ({ ...r, width: r.width * 1.3 }))));
});

test('each character cluster starts where the PDF writer draws it, and the browser places the rest of a cluster as in the cluster alone', { skip }, async () => {
  const page = await show(toSvg(sceneOf(clusterLines), { fonts: 'embed' }));
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('g[role=paragraph]')].map((g) => {
      const t = g.querySelector('text');
      const starts = [...Array(t.getNumberOfChars()).keys()].map((i) => t.getStartPositionOfChar(i).x);
      // Each cluster of more than one UTF-16 unit, drawn alone in a plain <text> in its run's font: unit starts from the first.
      const alone = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(g.textContent)]
        .filter(({ segment }) => segment.length > 1)
        .map(({ segment, index }) => {
          const span = [...t.querySelectorAll('tspan')].find((s) => (index -= s.textContent.length) < 0);
          const p = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          p.setAttribute('font-family', span.getAttribute('font-family'));
          p.setAttribute('font-size', t.getAttribute('font-size'));
          p.textContent = segment;
          t.closest('svg').append(p);
          const offsets = Array.from({ length: segment.length }, (_, u) => p.getStartPositionOfChar(u).x - p.getStartPositionOfChar(0).x);
          p.remove();
          return offsets;
        });
      return { text: g.textContent, starts, alone };
    }),
  );
  await page.close();
  assert.deepEqual(lines.map((l) => l.text), CLUSTER_LINES);
  lines.forEach((line, i) => {
    const want = pdfStarts(clusterLines[i].items[0]);
    const clusters = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(line.text)];
    let cp = 0;
    for (const { segment, index } of clusters) {
      const got = line.starts[index];
      assert.ok(Math.abs(got - want[cp]) < 0.05, `${JSON.stringify(line.text)} cluster ${JSON.stringify(segment)} at unit ${index} starts at ${got}, the PDF writer draws it at ${want[cp]}`);
      cp += [...segment].length;
    }
    clusters.filter(({ segment }) => segment.length > 1).forEach(({ segment, index }, j) =>
      line.alone[j].forEach((d, u) => {
        const got = line.starts[index + u] - line.starts[index];
        assert.ok(Math.abs(got - d) < 0.05, `${JSON.stringify(line.text)} unit ${u} of ${JSON.stringify(segment)} sits ${got} from the cluster start, ${d} in the cluster alone`);
      }),
    );
  });
});

// Each line takes its paragraph direction from its first strong letter, as the components' `dir=auto` and
// `unicode-bidi: plaintext` text does: a digit-led Latin line in a right-to-left scene must draw as the same line placed
// at the same box in a left-to-right scene, and a digit-led Hebrew line in a left-to-right scene as in a right-to-left one.
// A line without a strong letter, such as the Scheduler's "+3", keeps the scene direction, as the screen's does.
test('a line draws in the direction of its first strong letter, whatever the scene direction', { skip }, async () => {
  const both = [readFont(testFont({ widths: { ' ': 250, '+': 560, 3: 500, r: 350, e: 500, v: 500, i: 250, w: 700, s: 400, 'ס': 520, 'ק': 480, 'י': 250, 'ר': 500, 'ו': 260, 'ת': 540 }, name: 'TestBidi' }))];
  const shot = async (direction, s, x) => {
    const [l] = layoutText(s, both, { size: 16 }).lines;
    const line = { ...textLine(s, 40, 16, l.runs.map((r) => ({ ...r, width: (80 * r.width) / l.width }))), x };
    const page = await show(toSvg({ ...sceneOf([paragraph(line)]), width: 200, height: 60, direction, fonts: both }));
    const png = await page.locator('svg').screenshot();
    await page.close();
    return png;
  };
  // A right-to-left scene's start anchor is the right edge, so the box is 100 to 180 either way.
  assert.ok((await shot('rtl', '3 reviews', 180)).equals(await shot('ltr', '3 reviews', 100)), '"3 reviews" in a right-to-left scene draws left to right');
  assert.ok((await shot('ltr', '3 סקירות', 100)).equals(await shot('rtl', '3 סקירות', 180)), '"3 סקירות" in a left-to-right scene draws right to left');
  assert.ok((await shot('rtl', '+3', 180)).equals(await shot('ltr', '3+', 100)), '"+3" in a right-to-left scene draws right to left');
});
