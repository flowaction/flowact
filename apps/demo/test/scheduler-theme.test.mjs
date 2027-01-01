// The scheduler reads the shared theme tokens. With no token set it draws its old
// literals; tokens set on an ancestor and a `fs-themechange` from it re-colour and re-shape it, set its hour height by
// `--fs-density` when `hourHeight` is not given, resolve an item colour name, and carry into `schedulerScene`.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const FONT = Array.from(testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 500])), name: 'TestSans' }));

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = [
    "export { createScheduler, schedulerScene } from './packages/scheduler/src/index.ts';",
    "export { createStore } from './packages/data/src/index.ts';",
    "export { isoDateTime, keyField } from './packages/time/src/index.ts';",
    "export { readFont } from './packages/export/src/index.ts';",
  ].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

test('tokens on an ancestor re-theme the scheduler and its scene; density sets the hour height unless given', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  try {
    await page.setContent('<div id="t"><div id="a" style="height:700px"></div><div id="b" style="height:300px"></div></div>');
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate((font) => {
      const { createScheduler, createStore, isoDateTime, keyField, readFont, schedulerScene } = globalThis.FS;
      const at = (h) => new Date(Date.UTC(2026, 2, 4, h)).toISOString();
      const make = (id, extra) =>
        createScheduler(document.getElementById(id), {
          store: createStore({ getId: (r) => r.id, records: [{ id: 'e1', title: 'Plain', start: at(9), end: at(10), group: 'a' }, { id: 'e2', title: 'Blue', start: at(11), end: at(12), group: 'b' }] }),
          fields: { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) },
          writer: { newId: () => 'n', write: (r) => r },
          title: (r) => r.title,
          zone: 'UTC',
          view: 'week',
          date: Date.UTC(2026, 2, 4),
          now: () => Date.UTC(2026, 2, 4, 10, 30),
          locale: 'en-US',
          groups: { field: { read: (r) => [r.group] }, list: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B', color: 'blue' }] },
          ...extra,
        });
      const a = make('a', {});
      const b = make('b', { hourHeight: 30 });
      const fonts = [readFont(Uint8Array.from(font))];
      const read = () => {
        const root = document.querySelector('#a .fs-sched');
        const cs = getComputedStyle(root);
        const ev = (title) => [...root.querySelectorAll('.fs-sched-ev')].find((e) => e.textContent.includes(title));
        const paints = (items) => items.flatMap((i) => [i.fill, i.stroke, ...(i.items ? paints(i.items) : [])].filter(Boolean));
        const scene = paints(schedulerScene(a, { fonts }).items);
        return {
          bg: cs.backgroundColor,
          fg: cs.color,
          font: cs.fontFamily,
          line: cs.getPropertyValue('--fs-sched-ev-line').trim(),
          // The mixed event surface as the pixel it paints (the screen writes it as color(srgb ...)).
          evBg: ((pen) => ((pen.fillStyle = getComputedStyle(ev('Plain')).backgroundColor), pen.fillRect(0, 0, 1, 1), pen.getImageData(0, 0, 1, 1).data.join()))(Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')),
          blue: getComputedStyle(ev('Blue')).getPropertyValue('--fs-sched-ev-line').trim(),
          radius: getComputedStyle(root.querySelector('.fs-sched-bar button')).borderTopLeftRadius,
          now: getComputedStyle(root.querySelector('.fs-sched-now')).borderTopColor,
          hh: root.querySelector('.fs-sched-times > :not(.fs-sched-gutter)').getBoundingClientRect().height / 24,
          fixed: document.querySelector('#b .fs-sched-times > :not(.fs-sched-gutter)').getBoundingClientRect().height / 24,
          scene: { bg: scene.includes('#101010'), now: scene.includes('#00ff00'), blue: scene.includes('#0000aa'), primary: scene.includes('#ff0000') },
        };
      };
      const before = read();
      const t = document.getElementById('t');
      t.style.cssText = '--fs-bg:#101010;--fs-fg:#eeeeee;--fs-primary:#ff0000;--fs-radius:9px;--fs-radius-control:9px;--fs-font:monospace;--fs-density:1.25;--fs-time-today:#00ff00;--fs-item-blue:#0000aa';
      t.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
      return { before, after: read() };
    }, FONT);
    const { before: was, after: now } = out;
    // No page token: the ui-css default token block, the event surface its line mixed 16% into the background.
    assert.equal(was.bg, 'rgb(253, 253, 253)');
    assert.equal(was.fg, 'rgb(38, 38, 38)');
    assert.equal(was.line, '#276ee1');
    assert.equal(was.evBg, '219,230,249,255');
    assert.equal(was.blue, 'blue');
    assert.equal(was.radius, '8px', 'the ui-css --fs-radius-control');
    assert.equal(was.now, 'rgb(209, 36, 47)');
    assert.equal(was.hh, 48);
    assert.equal(was.fixed, 30);
    assert.deepEqual(was.scene, { bg: false, now: false, blue: false, primary: false });
    // Tokens on the ancestor after a theme change.
    assert.equal(now.bg, 'rgb(16, 16, 16)');
    assert.equal(now.fg, 'rgb(238, 238, 238)');
    assert.equal(now.font, 'monospace');
    assert.equal(now.line, '#ff0000');
    assert.equal(now.blue, '#0000aa');
    assert.equal(now.radius, '9px');
    assert.equal(now.now, 'rgb(0, 255, 0)');
    assert.equal(now.hh, 60, 'hour height is 48 x density 1.25');
    assert.equal(now.fixed, 30, 'an explicit hourHeight wins over density');
    assert.deepEqual(now.scene, { bg: true, now: true, blue: true, primary: true });
  } finally {
    await page.close();
  }
});

test('without a preset the line under the chosen view follows --fs-primary, and a selected event keeps a ring of its own color', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  try {
    await page.setContent('<div id="a" style="height:700px"></div>');
    await page.addScriptTag({ content: bundle });
    const out = await page.evaluate(() => {
      const { createScheduler, createStore, isoDateTime, keyField } = globalThis.FS;
      const view = createScheduler(document.getElementById('a'), {
        store: createStore({ getId: (r) => r.id, records: [{ id: 'e1', title: 'One', start: '2026-03-04T09:00:00Z', end: '2026-03-04T10:00:00Z', group: 'b' }] }),
        fields: { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) },
        writer: { newId: () => 'n', write: (r) => r },
        title: (r) => r.title,
        zone: 'UTC',
        view: 'week',
        date: Date.UTC(2026, 2, 4),
        locale: 'en-US',
        groups: { field: { read: (r) => [r.group] }, list: [{ key: 'b', name: 'B', color: '#00695c' }] },
      });
      view.setSelection(['e1']);
      const read = () => ({
        line: getComputedStyle(document.querySelector('.fs-seg-item[aria-pressed=true]'), '::after').backgroundColor,
        ring: getComputedStyle(document.querySelector('.fs-sched-ev[data-selected]')).boxShadow.split(' 0px 0px 0px 2px')[0],
      });
      const first = read();
      document.documentElement.style.setProperty('--fs-primary', '#7a1fa2');
      return [first, read()];
    });
    assert.deepEqual(out, [{ line: 'rgb(39, 110, 225)', ring: 'rgb(0, 105, 92)' }, { line: 'rgb(122, 31, 162)', ring: 'rgb(0, 105, 92)' }]);
  } finally {
    await page.close();
  }
});
