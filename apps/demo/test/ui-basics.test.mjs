// The basic UI kit (Button, Select, Dialog) on React, Vue, Svelte and Angular: one set of scenarios
// (ui-basics-scenarios.mjs) against ui-basics-<framework>.html, each on a page of its own. Two scenarios have a page of
// their own and run once, on React: two separately bundled copies of the kit on one page, and a kit inside a shadow
// root. Builds the demo and those two fixtures first. WebKit is relaunched every 50 pages (browser-gate.mjs).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserName, browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';
import { drawn, settle } from './ui-basics-page.mjs';
import { EXTRA, SCENARIOS } from './ui-basics-scenarios.mjs';

const skip = browserSkip();
const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'];

let server, browser, base, dist;
const fixtures = new Map();
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await relaunching(launch);
  for (const { fixture } of EXTRA) {
    const own = await serve(fixtureDist(fixture));
    fixtures.set(fixture, { server: own, base: `http://127.0.0.1:${own.address().port}` });
  }
});
after(async () => {
  await browser?.close();
  server?.close();
  for (const { server: own } of fixtures.values()) own.close();
});

/** A fresh page on `url`, drawn once, that only talks to the test server. */
async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(drawn, null, { timeout: 8000 });
  await settle(page);
  return { page, errors };
}

for (const fw of FRAMEWORKS)
  describe(fw, () => {
    for (const [name, run] of Object.entries(SCENARIOS))
      test(name, { skip }, async (t) => {
        const { page, errors } = await open(`${base}/ui-basics-${fw}.html`);
        try {
          const why = await run(page, { browser, browserName: browserName(), base, dist, fw });
          assert.deepEqual(errors, [], 'the page threw');
          if (why) t.skip(why);
        } finally {
          await page.close();
        }
      });
  });

describe('one page of its own', () => {
  for (const { name, fixture, run } of EXTRA)
    test(name, { skip }, async () => {
      const { page, errors } = await open(`${fixtures.get(fixture).base}/index.html`);
      try {
        await run(page);
        assert.deepEqual(errors, [], 'the page threw');
      } finally {
        await page.close();
      }
    });
});
