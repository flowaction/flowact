// The rest of the basic UI kit on React, Vue, Svelte and Angular. Every file of test/ui-kit/ holds the scenarios of one
// demo page (ui-<page>-<framework>.html), written once for the four frameworks, and ui-kit-<page>.test.mjs runs them, so
// the pages run side by side in browsers of their own. Each scenario gets a page of its own. EVERYWHERE runs on every
// page. FLOWACT_UI_KIT=<page>[:<framework>] runs a part of it while you work.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserName, browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe, drawn, settle, withNonce } from './ui-basics-page.mjs';

const skip = browserSkip();
const [onlyPage, onlyFramework] = (process.env.FLOWACT_UI_KIT ?? '').split(':');
const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'].filter((fw) => !onlyFramework || fw === onlyFramework);

const NONCE = 'fs-kit';
const POLICY = `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'nonce-${NONCE}'; script-src 'self' 'nonce-${NONCE}'; require-trusted-types-for 'script'`;
const EVERYWHERE = {
  async 'has no accessibility violation'(page, { name }) {
    await axe(page, name);
  },
  async 'every control has a name'(page) {
    const silent = await page.evaluate(() =>
      [...document.querySelectorAll('button,input:not([type=hidden]),select,textarea,[role=button],[role=slider],[role=combobox]')]
        .filter((el) => el.checkVisibility() && !el.closest('[aria-hidden=true]'))
        .filter((el) => !(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.labels?.length || el.textContent.trim() || el.title || el.closest('[aria-label],[aria-labelledby]')))
        .map((el) => el.outerHTML.slice(0, 160)),
    );
    assert.deepEqual(silent, []);
  },
  async 'right to left does not make the page wider'(page) {
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const before = await wide();
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await settle(page);
    assert.ok((await wide()) <= Math.max(before, 0) + 1, `${await wide()} px wider`);
  },
  async 'forced colors have no accessibility violation'(page, { name }) {
    if (browserName() !== 'chromium') return 'forced colors are emulated in Chrome only';
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page);
    await axe(page, `${name} in forced colors`);
  },
};

let server, browser, base, dist;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await relaunching(launch);
});
after(async () => {
  // Chrome's updater can hold the pipes of a closed browser for minutes. Run with --test-force-exit to end there.
  await Promise.race([browser?.close(), new Promise((done) => setTimeout(done, 5000))]);
  server?.close();
});

async function open(name, fw) {
  const url = `${base}/ui-${name}-${fw}.html`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'UTC' });
  // Playwright's WebKit stamps its mouse events with a clock years ahead of the page's, which holds an animation timed from one at its start.
  if (browserName() === 'webkit') await page.addInitScript(() => {
    const { get } = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
    Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { return Math.min(get.call(this), get.call(new Event('now'))); } });
  });
  await page.route('**/*', (r) => (/^(blob:|data:|http:\/\/127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  const errors = [];
  // WebKit reports this when a size changes twice in one frame. The next frame delivers the rest, so nothing is lost.
  page.on('pageerror', (error) => /^ResizeObserver loop/.test(error.message) || errors.push(error.message));
  // Every scenario runs under a strict policy. The message differs per browser and Chrome says it all, so only there.
  if (browserName() === 'chromium') {
    page.on('console', (m) => /Content Security Policy|requires 'Trusted/.test(m.text()) && errors.push(m.text().slice(0, 300)));
    await page.route(url, (r) => r.fulfill({ body: withNonce(`${dist}/${new URL(url).pathname}`, NONCE), contentType: 'text/html', headers: { 'content-security-policy': POLICY } }));
    // The `html` of a code block is markup the app vouches for, with a policy of its own.
    if (name === 'chat') await page.addInitScript(() => trustedTypes.createPolicy('default', { createHTML: (html) => html }));
  }
  // A press by hand lasts several frames, and a menu that opens as it starts has the focus before it ends.
  const locator = Object.getPrototypeOf(page.locator('body'));
  if (!locator.quickClick) {
    locator.quickClick = locator.click;
    locator.click = function (options) {
      return this.quickClick({ delay: 80, ...options });
    };
  }
  await page.goto(url);
  await page.waitForFunction(drawn, null, { timeout: 8000 });
  await settle(page);
  // pdf.js names its pages a moment after it draws them.
  if (name === 'pdf') await page.waitForFunction(() => document.querySelector('.pdfViewer .page') && !document.querySelector('.pdfViewer .page:not([aria-label])'));
  return { page, errors };
}

/** Runs the scenarios of one page in every framework. */
export function suite(name, { SCENARIOS, SKIP = {} }) {
  if (onlyPage && onlyPage !== name) return;
  for (const fw of FRAMEWORKS)
    describe(`${name} ${fw}`, () => {
      for (const [what, run] of Object.entries({ ...EVERYWHERE, ...SCENARIOS }))
        test(what, { skip: skip || SKIP[what] }, async (t) => {
          const { page, errors } = await open(name, fw);
          try {
            const why = await run(page, { name, fw, base, browser, browserName: browserName(), errors });
            assert.deepEqual(errors, [], 'the page threw');
            if (why) t.skip(why);
          } finally {
            await page.close();
          }
        });
    });
}
