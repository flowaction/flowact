/**
 * output.html draws one schedule scene as PNG (`toPng`) and prints its A4 pages (`printPages`). Chrome, Firefox
 * and WebKit (FLOWACT_BROWSER). The PNG is compared with a capture of the same scene SVG opened as its own
 * document. Text uses Arial and Apple SD Gothic Neo read from the system at run time (no font file in the repo);
 * without them the text draws in the default font in both.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const ARIAL = '/System/Library/Fonts/Supplemental/Arial.ttf';
const GOTHIC = '/System/Library/Fonts/AppleSDGothicNeo.ttc';
const FONTS = { '/fonts/arial.ttf': ARIAL, '/fonts/gothic.ttc': GOTHIC };
const query = existsSync(ARIAL) && existsSync(GOTHIC) ? `?${Object.keys(FONTS).map((f) => `font=${f}`).join('&')}` : '';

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

/** Every request off this origin is aborted and recorded. */
async function open(context) {
  const tab = await context.newPage();
  tab.external = [];
  tab.errors = [];
  await tab.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (FONTS[url.pathname]) return r.fulfill({ path: FONTS[url.pathname] });
    // WebKit routes the blob: URL `toPng` draws from.
    if (url.hostname === '127.0.0.1' || url.protocol === 'blob:') return r.continue();
    tab.external.push(url.href);
    return r.abort();
  });
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/output.html${query}`);
  await tab.waitForSelector('body[data-ready]');
  return tab;
}

/**
 * Each browser snaps a fractional SVG document root its own way (an A4 page is 793.70 x 1122.52 px; Chrome stretches
 * it to 794 x 1123, WebKit to 793 x 1122, Firefox does not), so the reference document holds the scene SVG in a root
 * of whole px, as `toPng` does. For the integer scene the outer root changes nothing.
 */
for (const target of ['scene', 'A4 page']) for (const scale of [1, 2]) {
  test(`PNG of the ${target} matches a capture of its SVG at scale ${scale}`, { skip }, async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tab = await open(context);
    const { png, svg, width, height, view: [vw, vh] } = await tab.evaluate(async ([target, scale]) => {
      const scene = target === 'scene' ? window.scene : window.pages()[1];
      const blob = await window.toPng(scene, { scale });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const [width, height] = [Math.ceil(scene.width * scale), Math.ceil(scene.height * scale)];
      const [w, h] = [Math.ceil(scene.width), Math.ceil(scene.height)];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${window.toSvg(scene, { fonts: 'embed' })}</svg>`;
      return { png: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')), svg, width, height, view: [w, h] };
    }, [target, scale]);

    const direct = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: scale });
    const view = await direct.newPage();
    await view.route('**/scene.svg', (r) => r.fulfill({ body: svg, contentType: 'image/svg+xml' }));
    await view.goto(`${base}/scene.svg`);
    await view.evaluate(() => document.fonts.ready);
    const capture = (await view.screenshot()).toString('base64');
    await direct.close();

    const diff = await tab.evaluate(async ([a, b, scale]) => {
      const pixels = async (b64) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        // The capture has the document's white background; the PNG is transparent where the scene draws nothing.
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, bitmap.width, bitmap.height);
        ctx.drawImage(bitmap, 0, 0);
        return { width: bitmap.width, height: bitmap.height, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data };
      };
      const [p, c] = await Promise.all([pixels(a), pixels(b)]);
      let off = 0;
      let far = 0;
      let max = 0;
      let inked = 0;
      const tiles = new Map();
      const side = 32 * scale;
      for (let i = 0; i < p.data.length; i += 4) {
        let d = 0;
        for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(p.data[i + k] - c.data[i + k]));
        if (d > 0) off++;
        if (d > 32) {
          far++;
          const at = i / 4;
          const tile = `${Math.floor(Math.floor(at / p.width) / side)},${Math.floor((at % p.width) / side)}`;
          tiles.set(tile, (tiles.get(tile) ?? 0) + 1);
        }
        max = Math.max(max, d);
        if (p.data[i] < 255 || p.data[i + 1] < 255 || p.data[i + 2] < 255) inked++;
      }
      return { png: [p.width, p.height], capture: [c.width, c.height], off, far, max, inked, tile: Math.max(0, ...tiles.values()), total: p.data.length / 4 };
    }, [png, capture, scale]);
    console.log(`${browserName()} ${target} scale ${scale}: ${JSON.stringify(diff)}`);
    assert.deepEqual(diff.png, [width, height], 'PNG size is the scene size times the scale, rounded up');
    assert.deepEqual(diff.capture, diff.png, 'PNG size equals the capture size');
    assert.ok(diff.inked > 0, 'the PNG is not blank');
    // Canvas and page rasterize edges and glyphs with different antialiasing (rounded corners in WebKit, glyph
    // edges in Firefox at scale 2), so some edge pixels differ by more than a few levels. A missing font, a wrong
    // scale or a 1 px shift changes far more than 1% of the drawn pixels; one missing text line or one bar in the
    // wrong colour changes over 150 pixels in one 32 x 32 scene px tile at scale 1, where antialiasing changes at most
    // 62. A tile is 32 scene px at every scale and its limit grows with its pixel count: at scale 2 antialiasing
    // changes at most 145 of a 64 px tile against 516 for one missing text line, at scale 3 at most 511 of a 96 px tile
    // against 1,115 (Chrome, Firefox and WebKit on the scene SVG, measured before the text output changed).
    assert.ok(diff.far <= diff.inked / 100, `PNG pixels equal the capture pixels but antialiased edges: ${diff.far} of ${diff.inked} drawn pixels off by more than 32`);
    assert.ok(diff.tile <= 100 * scale ** 2, `no local difference: ${diff.tile} pixels off by more than 32 in one 32 x 32 scene px tile`);
    assert.deepEqual(tab.external, [], 'no request leaves the origin');
    assert.deepEqual(tab.errors, []);
    await context.close();
  });
}

/**
 * Headless browsers never finish `print()`: Chrome fires `beforeprint` only, Firefox blocks, WebKit fires neither. So
 * `print` is stubbed to fire `beforeprint` and return, the test looks at the print DOM in print media, then fires
 * `afterprint` as a browser does when its print dialog closes. With `pdf`, `page.pdf` stands in for that dialog; it fires
 * a `beforeprint` of its own, which printPages would take for a later print, so the stub stops that one event.
 */
async function startPrint(tab, pdf = false) {
  const pages = await tab.evaluate((pdf) => {
    window.styles = document.styleSheets.length;
    window.print = () => {
      dispatchEvent(new Event('beforeprint'));
      if (pdf) addEventListener('beforeprint', (e) => e.stopImmediatePropagation(), { once: true });
    };
    window.printed = window.printPages(window.pages());
    return window.pages().length;
  }, pdf);
  await tab.emulateMedia({ media: 'print' });
  return pages;
}

test('the print DOM is removed after printing', { skip }, async () => {
  const context = await browser.newContext();
  const tab = await open(context);
  await tab.evaluate(() => (document.body.style.cssText = 'margin:8px;padding:20px'));
  const pages = await startPrint(tab);
  const during = await tab.evaluate(async () => ({
    sheets: [...document.querySelectorAll('.fs-print > div')].map((d) => [d.getBoundingClientRect().width, d.getBoundingClientRect().height, d.querySelectorAll('svg > title').length]),
    first: [document.querySelector('.fs-print > div').getBoundingClientRect().left, document.querySelector('.fs-print > div').getBoundingClientRect().top],
    hidden: [...document.body.children].filter((e) => !e.classList.contains('fs-print')).every((e) => getComputedStyle(e).display === 'none'),
    second: await window.printPages(window.pages()).then(() => 'resolved', (e) => e.name),
    roots: document.querySelectorAll('.fs-print').length,
  }));
  assert.ok(pages > 1, 'the scene spans several A4 pages');
  assert.equal(during.sheets.length, pages, 'one sheet per page while printing');
  for (const [w, h, svgs] of during.sheets) assert.deepEqual([Math.round(w), Math.round(h), svgs], [794, 1123, 1], 'an A4 sheet holding one page SVG');
  assert.deepEqual(during.first, [0, 0], 'page 1 starts at the sheet corner whatever the body margin and padding');
  assert.ok(during.hidden, 'the rest of the page is hidden in print');
  assert.deepEqual([during.second, during.roots], ['InvalidStateError', 1], 'a second call while printing is refused and adds nothing');
  await tab.evaluate(() => dispatchEvent(new Event('afterprint')));
  await tab.evaluate(() => window.printed);
  await tab.emulateMedia({ media: 'screen' });
  assert.deepEqual(await tab.evaluate(() => [document.querySelectorAll('.fs-print').length, document.styleSheets.length - window.styles]), [0, 0], 'no print element or style is left');
  assert.deepEqual(tab.external, []);
  assert.deepEqual(tab.errors, []);
  await context.close();
});

test('a print() that returns without beforeprint rejects and leaves nothing', { skip }, async () => {
  const context = await browser.newContext();
  const tab = await open(context);
  const ignored = await tab.evaluate(async () => {
    const styles = document.styleSheets.length;
    window.print = () => {};
    const result = await window.printPages(window.pages()).then(() => 'resolved', (e) => e.name);
    return [result, document.querySelectorAll('.fs-print').length, document.styleSheets.length - styles];
  });
  assert.deepEqual(ignored, ['NotAllowedError', 0, 0]);
  // The real print() in an iframe sandboxed without allow-modals returns at once and fires no print event (HTML
  // printing steps). Headless Chrome and WebKit return from an unsandboxed print() too; Firefox blocks there.
  await tab.evaluate(() => new Promise((loaded) => {
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts allow-same-origin';
    frame.src = '/output.html';
    frame.onload = loaded;
    document.body.append(frame);
  }));
  const frame = tab.frames().find((f) => f.url().endsWith('/output.html'));
  await frame.waitForSelector('body[data-ready]');
  const sandboxed = await frame.evaluate(async () => {
    const events = [];
    for (const type of ['beforeprint', 'afterprint']) addEventListener(type, () => events.push(type));
    const result = await window.printPages(window.pages()).then(() => 'resolved', (e) => e.name);
    return [result, events, document.querySelectorAll('.fs-print').length];
  });
  assert.deepEqual(sandboxed, ['NotAllowedError', [], 0], 'sandboxed print rejects, no print event, no print element left');
  assert.deepEqual(tab.external, []);
  assert.deepEqual(tab.errors, []);
  await context.close();
});

test('printPages clears the pages on a later beforeprint after a lost afterprint', { skip }, async () => {
  const context = await browser.newContext();
  const tab = await open(context);
  const result = await tab.evaluate(async () => {
    const styles = document.styleSheets.length;
    const left = () => [document.querySelectorAll('.fs-print').length, document.styleSheets.length - styles];
    // Headless Chrome's print(): beforeprint, then no afterprint.
    window.print = () => dispatchEvent(new Event('beforeprint'));
    let settled = 'pending';
    const first = window.printPages(window.pages()).then(() => (settled = 'resolved'), (e) => (settled = e.name));
    const waiting = [settled, left()[0]];
    // A print the user starts later (Ctrl+P) fires beforeprint without a print() call.
    let seen;
    addEventListener('beforeprint', () => (seen = left()), { once: true });
    dispatchEvent(new Event('beforeprint'));
    await Promise.race([first, new Promise((r) => setTimeout(r, 500))]);
    window.print = () => ['beforeprint', 'afterprint'].forEach((type) => dispatchEvent(new Event(type)));
    const next = await window.printPages(window.pages()).then(() => 'resolved', (e) => e.name);
    return { waiting, seen, settled, next, after: left() };
  });
  assert.deepEqual(result.waiting, ['pending', 1],'the call waits with its pages while afterprint is missing');
  assert.deepEqual(result.seen, [0, 0], 'the pages are gone before the later print lays out');
  assert.equal(result.settled, 'resolved');
  assert.deepEqual([result.next, ...result.after], ['resolved', 0, 0], 'the next call prints and leaves nothing');
  assert.deepEqual(tab.errors, []);
  await context.close();
});

test('printPages cleans up when print throws', { skip }, async () => {
  const context = await browser.newContext();
  const tab = await open(context);
  const result = await tab.evaluate(async () => {
    const styles = document.styleSheets.length;
    const left = () => [document.querySelectorAll('.fs-print').length, document.styleSheets.length - styles];
    window.print = () => {
      throw new Error('boom');
    };
    const thrown = await window.printPages(window.pages()).then(() => 'resolved', (e) => e.message);
    const afterThrow = left();
    window.print = () => ['beforeprint', 'afterprint'].forEach((type) => dispatchEvent(new Event(type)));
    const next = await window.printPages(window.pages()).then(() => 'resolved', (e) => e.name);
    return [thrown, ...afterThrow, next, ...left()];
  });
  assert.deepEqual(result, ['boom', 0, 0, 'resolved', 0, 0], 'the error passes through, nothing is left and the next call prints');
  assert.deepEqual(tab.errors, []);
  await context.close();
});

test('print DOM pages equal the paged scene', { skip: skip || (browserName() !== 'chromium' && 'page.pdf is Chrome only') }, async () => {
  const context = await browser.newContext();
  const tab = await open(context);
  const pages = await startPrint(tab, true);
  const pdf = (await tab.pdf({ preferCSSPageSize: true })).toString('latin1');
  const count = pdf.match(/\/Type\s*\/Page\b(?!s)/g)?.length;
  const [w, h] = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/).slice(1).map(Number);
  await tab.evaluate(() => dispatchEvent(new Event('afterprint')));
  await tab.evaluate(() => window.printed);
  assert.ok(pages > 1);
  assert.equal(count, pages, 'PDF page count equals the paginate page count');
  assert.deepEqual([Math.round(w), Math.round(h)], [595, 842], 'A4 media box from @page');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-print').length), 0);
  await context.close();
});

/**
 * A record, not a gate: FLOWACT_TEXT_WIDTHS=1 prints, per browser, font, size and line, the
 * scene `hmtx` width and `getComputedTextLength()` of the same line drawn without `textLength`, then the drawn width of
 * mixed-font lines as `toSvg` writes them, an x per character (first character start to last character end). System fonts are named
 * with `local()` as `printPages` draws them; the code-built test font is embedded as `toPng` draws it.
 */
const SYSTEM = [['AppleGothic', '/System/Library/Fonts/Supplemental/AppleGothic.ttf'], ['AppleSDGothicNeo', '/System/Library/Fonts/AppleSDGothicNeo.ttc'], ['Arial', ARIAL]];
const LINES = { Latin: 'Design review meeting', Hangul: '\uC124\uACC4 \uAC80\uD1A0 \uD68C\uC758 \uC77C\uC815', Digits: '2026-12-12 09:30' };
test('text widths without textLength', { skip: skip || (!process.env.FLOWACT_TEXT_WIDTHS && 'FLOWACT_TEXT_WIDTHS=1 records widths') }, async () => {
  const { readFileSync } = await import('node:fs');
  const { layoutText, readFont, toSvg } = await import('@flowact/export');
  const { testFont } = await import('../../../packages/export/test/test-font.ts');
  const chars = [...new Set(Object.values(LINES).join(''))];
  const fonts = [
    ['test font', readFont(testFont({ name: 'FlowactTest', widths: Object.fromEntries(chars.map((c, i) => [c, 400 + ((i * 37) % 500)])) })), 'embed'],
    ...SYSTEM.filter(([, p]) => existsSync(p)).map(([n, p]) => [n, readFont(new Uint8Array(readFileSync(p))), 'name']),
  ];
  const line = (s, size, list) => {
    const { lines, missing } = layoutText(s, list, { size });
    const scene = { width: 400, height: 40, direction: 'ltr', lang: 'ko', title: 't', bands: { rows: [], columns: [] }, repeat: { top: 0, start: 0 }, fonts: list, items: [{ kind: 'text', x: 0, y: 30, text: s, size, weight: 400, fill: '#000', anchor: 'start', width: lines[0].width, runs: lines[0].runs }] };
    return { missing: missing.length, hmtx: lines[0].width, scene };
  };
  const cases = [];
  for (const [fontName, font, mode] of fonts) for (const size of [11, 12, 13]) for (const [kind, s] of Object.entries(LINES)) {
    const { missing, hmtx, scene } = line(s, size, [font]);
    if (!missing) cases.push({ fontName, size, kind, hmtx, svg: toSvg(scene, { fonts: mode }).replace(/ textLength="[^"]*" lengthAdjust="spacingAndGlyphs"/, '') });
  }
  const pair = fonts.filter(([n]) => n === 'Arial' || n === 'AppleSDGothicNeo').map(([, f]) => f);
  if (pair.length === 2) for (const s of ['Review \uC124\uACC4 2026', 'AVA To \uD55C\uAE00 WAVE', 'a\u2603b']) {
    const { hmtx, scene } = line(s, 12, pair);
    cases.push({ fontName: 'AppleSDGothicNeo, Arial list', size: 12, kind: s, hmtx, svg: toSvg(scene), extent: true });
  }
  const context = await browser.newContext();
  const tab = await open(context);
  const rows = await tab.evaluate(async (cases) => {
    const out = [];
    for (const c of cases) {
      const host = document.createElement('div');
      host.innerHTML = c.svg;
      document.body.append(host);
      const t = host.querySelector('text');
      const families = [t, ...t.querySelectorAll('tspan')].map((e) => e.getAttribute('font-family')).filter(Boolean);
      // A font the browser refuses (the sanitizer rejects the outline-free test font in Chrome and Firefox) rejects.
      for (const f of families) await document.fonts.load(`${c.size}px ${f}`, t.textContent).catch(() => {});
      const loaded = families.every((f) => [...document.fonts].some((x) => x.family === f && x.status === 'loaded'));
      out.push({ ...c, svg: '', loaded, drawn: c.extent ? t.getEndPositionOfChar(t.getNumberOfChars() - 1).x - t.getStartPositionOfChar(0).x : t.getComputedTextLength() });
      host.remove();
    }
    return out;
  }, cases);
  for (const r of rows) console.log(`| ${browserName()} | ${r.fontName} | ${r.size} | ${r.kind} | ${r.hmtx.toFixed(2)} | ${r.loaded ? r.drawn.toFixed(2) : 'failed to load'} | ${r.loaded ? `${(((r.drawn - r.hmtx) / r.hmtx) * 100).toFixed(1)}%` : ''} |`);
  await context.close();
});
