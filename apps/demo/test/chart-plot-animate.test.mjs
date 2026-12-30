// Plot animation on chart-plot-animate.html: a bar and line plot and a donut. The svg must hold the unanimated draw list
// at every moment, the same as `?animation=off`, while a change plays on its elements: a moved shape starts where it was
// drawn and a new one fades in, and once played no animation or svg `animate` element is left. Reduced motion and
// a plot without `animation` must start no animation; a resize must not animate; the plot box must not move while one plays;
// a strict Content-Security-Policy header must report no violation; axe must find no serious or critical violation.
// Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CSP = "default-src 'self'; style-src 'self'; script-src 'self'";

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '', { reducedMotion = 'no-preference', csp = false, init } = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion });
  await tab.route('**/*', async (r) => {
    if (new URL(r.request().url()).hostname !== '127.0.0.1') return r.abort();
    if (!csp || r.request().resourceType() !== 'document') return r.continue();
    const response = await r.fetch();
    return r.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  if (init) await tab.addInitScript(init);
  await tab.goto(`${base}/chart-plot-animate.html${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** Each plot's svg markup without the svg `animate` elements that morph a path in WebKit, which has no CSS `d` animation. */
const svgs = (tab) => tab.$$eval('.fs-plot svg', (els) => els.map((e) => e.innerHTML.replace(/<animate [^>]*><\/animate>/g, '')));
const running = (tab) => tab.evaluate(() => document.getAnimations().length + document.querySelectorAll('.fs-plot animate').length);
/** Waits until every animation and svg `animate` element is done. */
const played = (tab) =>
  tab.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished));
    while (document.querySelector('.fs-plot animate')) await new Promise((r) => setTimeout(r, 20));
  });

/** Counts the animations started. The first fade lasts 300 ms, and can be over before a slow page load returns. */
const countAnimations = () => {
  window.animated = 0;
  const { animate } = Element.prototype;
  Element.prototype.animate = function (...args) {
    window.animated++;
    return animate.apply(this, args);
  };
};

test('the last frame equals the unanimated draw list, ltr and rtl', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const [tab, still] = await Promise.all([open(`?x${dir}`, { init: countAnimations }), open(`?animation=off${dir}`, { init: countAnimations })]);
    try {
      assert.ok((await tab.evaluate(() => window.animated)) > 0, `${dir} the first draw fades in`);
      assert.equal(await still.evaluate(() => window.animated), 0, `${dir} nothing fades with the animation off`);
      assert.deepEqual(await svgs(tab), await svgs(still), `${dir} the first draw's svg is the unanimated one at once`);
      await played(tab);
      for (const action of ['next', 'add', 'next']) {
        await Promise.all([tab, still].map((t) => t.evaluate((a) => window[a](), action)));
        assert.ok((await running(tab)) > 0, `${dir} ${action} plays`);
        assert.deepEqual(await svgs(tab), await svgs(still), `${dir} while ${action} plays, the svg holds the unanimated list`);
        await played(tab);
        assert.equal(await running(tab), 0, `${dir} ${action} leaves no animation`);
        assert.deepEqual(await svgs(tab), await svgs(still), `${dir} after ${action}, the svg is the unanimated list`);
      }
      assert.deepEqual([...tab.errors, ...still.errors], []);
    } finally {
      await Promise.all([tab.close(), still.close()]);
    }
  }
});

test('a moved bar starts where it was drawn and a new bar fades in', { skip }, async () => {
  const tab = await open();
  try {
    await played(tab);
    const bars = () => tab.$$eval('.fs-plot svg rect[fill]:not(.fs-chart-cursor)', (els) => els.map((e) => e.getBBox().height));
    const before = await bars();
    await tab.evaluate(() => window.next());
    const after = await tab.$$eval('.fs-plot svg rect[fill]:not(.fs-chart-cursor)', (els) => els.map((e) => Number(e.getAttribute('height'))));
    const start = await tab.evaluate(() => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0;
      }
      return [...document.querySelectorAll('.fs-plot svg rect[fill]:not(.fs-chart-cursor)')].map((e) => e.getBBox().height);
    });
    assert.notDeepEqual(after.map(Math.round), before.map(Math.round), 'the next data draws other heights');
    assert.deepEqual(start.map(Math.round), before.map(Math.round), 'at time 0 each bar has its old height');
    await tab.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
    await played(tab);
    await tab.evaluate(() => window.add());
    const fade = await tab.evaluate(() => {
      const rects = [...document.querySelectorAll('.fs-plot svg rect[fill]:not(.fs-chart-cursor)')];
      return rects.map((r) => r.getAnimations().map((a) => a.effect.getKeyframes()[0].opacity ?? null).filter((o) => o !== null).map(Number));
    });
    assert.deepEqual(fade.at(-1), [0], 'the new week fades in from 0');
    assert.ok(fade.slice(0, -1).every((o) => o.length === 0), 'the bars that stay do not fade');
  } finally {
    await tab.close();
  }
});

test('reduced motion draws the final frame at once', { skip }, async () => {
  const [tab, still] = await Promise.all([open('', { reducedMotion: 'reduce' }), open('?animation=off')]);
  try {
    assert.equal(await running(tab), 0, 'the first draw starts no animation');
    for (const action of ['next', 'add']) {
      await Promise.all([tab, still].map((t) => t.evaluate((a) => window[a](), action)));
      assert.equal(await running(tab), 0, `${action} starts no animation`);
      assert.deepEqual(await svgs(tab), await svgs(still), `${action} draws the final frame`);
    }
  } finally {
    await Promise.all([tab.close(), still.close()]);
  }
});

test('animation false never schedules a frame', { skip }, async () => {
  // Counts every animation the page starts: Web Animations, svg `animate` elements, and animation frames.
  const init = () => {
    window.started = { animate: 0, smil: 0, frames: 0 };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      window.started.animate++;
      return animate.apply(this, a);
    };
    const make = Document.prototype.createElementNS;
    Document.prototype.createElementNS = function (ns, name, ...a) {
      if (name === 'animate') window.started.smil++;
      return make.call(this, ns, name, ...a);
    };
    const frame = window.requestAnimationFrame;
    window.requestAnimationFrame = (f) => (window.started.frames++, frame(f));
  };
  const tab = await open('?animation=off', { init });
  try {
    await tab.evaluate(() => (window.next(), window.add(), window.next()));
    await tab.setViewportSize({ width: 900, height: 900 });
    await tab.evaluate(() => new Promise((r) => setTimeout(r, 100)));
    assert.deepEqual(await tab.evaluate(() => window.started), { animate: 0, smil: 0, frames: 0 });
    assert.equal(await running(tab), 0);
  } finally {
    await tab.close();
  }
});

test('update turns the animation off and on', { skip }, async () => {
  const tab = await open();
  try {
    await played(tab);
    await tab.evaluate(() => Object.values(window.plots).forEach((p) => p.update({ animation: undefined })));
    await tab.evaluate(() => window.next());
    assert.equal(await running(tab), 0, 'off: the change starts no animation');
    await tab.evaluate(() => Object.values(window.plots).forEach((p) => p.update({ animation: window.motion })));
    assert.equal(await running(tab), 0, 'turning it on draws the same marks, so nothing moves');
    await tab.evaluate(() => window.next());
    assert.ok((await running(tab)) > 0, 'on: the change plays');
  } finally {
    await tab.close();
  }
});

test('a resize does not animate and the plot box does not move while a change plays', { skip }, async () => {
  const tab = await open();
  try {
    await played(tab);
    const boxes = () => tab.$$eval('.fs-plot, .fs-plot svg', (els) => els.map((e) => JSON.stringify(e.getBoundingClientRect())));
    const still = await boxes();
    await tab.evaluate(() => window.next());
    assert.ok((await running(tab)) > 0);
    await tab.evaluate(() => new Promise((r) => setTimeout(r, 100)));
    assert.deepEqual(await boxes(), still, 'mid-change, the boxes are where they were');
    await played(tab);
    await tab.setViewportSize({ width: 700, height: 900 });
    await tab.waitForFunction(() => document.querySelector('.fs-plot svg').getAttribute('width') !== null && document.querySelector('.fs-plot').clientWidth < 700);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await running(tab), 0, 'the resize draws without animation');
  } finally {
    await tab.close();
  }
});

test('a strict Content-Security-Policy reports no violation while a change plays', { skip }, async () => {
  const tab = await open('', { csp: true, init: () => document.addEventListener('securitypolicyviolation', (e) => (window.violations ??= []).push(e.violatedDirective)) });
  try {
    await tab.evaluate(() => (window.next(), window.add()));
    assert.ok((await running(tab)) > 0, 'the change plays');
    await played(tab);
    assert.deepEqual(await tab.evaluate(() => window.violations ?? []), []);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    try {
      // Mid-fade, as check:demo runs axe right after the first draw.
      await tab.evaluate(() => window.next());
      for (const s of await tab.$$('.fs-chart-table summary')) await s.click();
      await tab.waitForFunction(() => document.querySelectorAll('.fs-chart-table table').length >= 2);
      await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
      const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
      assert.deepEqual(v, [], `${query || 'ltr'}`);
    } finally {
      await tab.close();
    }
  }
});
