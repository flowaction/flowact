// Demo page controls: on every page with the shared header, opened with a theme preset, each
// page-level button, input, and select carries a control class (or sits inside a component, whose own style text
// draws it), the controls of one toolbar are one height, and no button label or page title is cut. Builds the demo into
// a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const app = new URL('..', import.meta.url);
/** Every page that uses the shared header: the README pages and the component base pages. */
const PAGES = readdirSync(app).filter((f) => f.endsWith('.html') && readFileSync(new URL(f, app), 'utf8').includes('class="demo-head"'));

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

/** What the test reads off a page: unclassed controls, toolbar heights, and cut labels. */
const audit = (tab) =>
  tab.evaluate(() => {
    const CONTROL = /^demo-(btn|input|select|check)$/;
    const inComponent = (el) => {
      for (let e = el; e; e = e.parentElement) if ([...e.classList].some((c) => c.startsWith('fs-'))) return true;
      return false;
    };
    const name = (el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.id || '').trim().slice(0, 30)}"`;
    const shown = (el) => el.getClientRects().length > 0;
    // A component's own `input` that only carries its value to a form is off the accessibility tree and draws nothing.
    const bare = [...document.querySelectorAll('button, select, input:not([type=hidden], [aria-hidden=true][tabindex="-1"])')]
      .filter((el) => ![...el.classList].some((c) => CONTROL.test(c)) && !inComponent(el))
      .map(name);
    const toolbars = [...document.querySelectorAll('.demo-toolbar')].map((bar) => {
      const parts = [...bar.querySelectorAll('.demo-btn, .demo-select, .demo-input:not([type=file])')].filter(shown);
      return [...new Set(parts.map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10))];
    });
    const cut = [...document.querySelectorAll('.demo-btn, .demo-title h1')].filter((el) => shown(el) && el.scrollWidth > el.clientWidth).map(name);
    return { bare, toolbars, cut, head: document.querySelector('.demo-head').getBoundingClientRect().height };
  });

for (const page of PAGES) {
  test(`${page} with a preset: classed controls, one height per toolbar, no cut label`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}?theme=soft`);
    await tab.waitForFunction(() => document.readyState === 'complete' && getComputedStyle(document.documentElement).getPropertyValue('--fs-primary') !== '');
    await tab.waitForTimeout(300);
    const r = await audit(tab);
    await tab.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(r.bare, [], 'page-level controls without a control class');
    for (const heights of r.toolbars) assert.ok(heights.length <= 1, `toolbar heights differ: ${heights}`);
    assert.deepEqual(r.cut, [], 'labels cut by their box');
    assert.ok(r.head > 0 && r.head <= 64, `header height ${r.head}`);
  });
}
