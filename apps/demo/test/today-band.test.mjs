// The two today tokens of a theme, `--fs-time-today-band` (a preset's `time.today: 'band'`) and
// `--fs-time-today-width` ('none' sets 0), on the Gantt and the Scheduler: the band covers today's whole day on screen
// and in the scene, over the shades and under the bars and events; with no band the scene holds nothing for it; at
// width 0 the scene has no today line. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { PROJECT_START } from '../src/gantt-scenario.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/▲▼▾▸◂…–';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c) => [c, 500])), name: 'TodayBandTest' })];
const BAND = '#c0ffee';
const LINE = '#445566';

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

async function open(page, ready) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector(ready);
  tab.errors = errors;
  return tab;
}

/** Every rect of the page's scene filled with `fill`, with `vars` set on the page. */
const rects = (tab, vars, fill) =>
  tab.evaluate(
    ({ bytes, vars, fill }) => {
      for (const [k, v] of Object.entries(vars)) document.body.style.setProperty(k, v);
      const font = new Uint8Array(bytes);
      const scene = window.gantt ? window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(font)] }) : window.schedulerScene(window.scheduler, { fonts: [window.readFont(font)] });
      const out = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'rect' && i.fill === fill) out.push({ x: i.x, y: i.y, width: i.width, height: i.height });
          if (i.items) walk(i.items);
        }
      };
      walk(scene.items);
      return out;
    },
    { bytes: FONT, vars, fill },
  );
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1, `${what}: ${a}, not ${b}`);

for (const page of ['gantt-output.html?tasks=200', 'scheduler-output.html?view=week', 'scheduler-output.html?view=month']) {
  test(`${page}: a theme's today band covers today's day`, { skip }, async () => {
    const gantt = page.startsWith('gantt');
    const sel = gantt ? '.fs-gantt-today-band' : '.fs-sched-today-band';
    const tab = await open(page, gantt ? '.fs-gantt-bar' : '.fs-sched-ev');
    assert.equal(await tab.$eval(sel, (e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'clear without the token');
    assert.deepEqual(await rects(tab, {}, BAND), []);

    const drawn = await rects(tab, { '--fs-time-today-band': BAND }, BAND);
    assert.equal(drawn.length, 1, 'one band in the scene');
    const box = await tab.$$eval(sel, (els) => els.map((e) => ({ color: getComputedStyle(e).backgroundColor, width: e.getBoundingClientRect().width, x: e.getBoundingClientRect().x })));
    assert.equal(box.length, 1, 'one band on screen');
    assert.equal(box[0].color, 'rgb(192, 255, 238)');
    near(drawn[0].width, box[0].width, 'the scene band is as wide as the one on screen');
    if (gantt) {
      const at = await tab.evaluate((from) => {
        const px = (cls, k) => parseFloat(document.querySelector(cls).style[k]);
        return { from: window.gantt.xOf(from), to: window.gantt.xOf(from + 1440), left: px('.fs-gantt-today-band', 'left'), width: px('.fs-gantt-today-band', 'width'), line: px('.fs-gantt-today', 'left') };
      }, Math.floor((PROJECT_START + 4 * 1440) / 1440) * 1440);
      near(at.left, at.from, 'the band starts at midnight');
      near(at.left + at.width, at.to, 'and ends at the next one');
      assert.ok(at.line > at.left && at.line < at.left + at.width, 'the today line is in it');
    } else {
      const cell = await tab.$eval(sel, (e) => {
        const c = e.parentElement.getBoundingClientRect();
        const b = e.getBoundingClientRect();
        return { left: b.left - c.left, height: b.height / c.height, below: getComputedStyle(e).pointerEvents };
      });
      assert.ok(Math.abs(cell.left) <= 1 && cell.height > 0.95, `the band fills its day cell: ${JSON.stringify(cell)}`);
      assert.equal(cell.below, 'none');
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('ganttScene draws the today line as wide as the token, and none at 0', { skip }, async () => {
  const tab = await open('gantt-output.html?tasks=200', '.fs-gantt-bar');
  const widths = async (vars) => (await rects(tab, { '--fs-time-today': LINE, ...vars }, LINE)).map((r) => r.width);
  assert.deepEqual(await widths({}), [2]);
  assert.deepEqual(await widths({ '--fs-time-today-width': '4px' }), [4]);
  assert.deepEqual(await widths({ '--fs-time-today-width': '0px' }), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
