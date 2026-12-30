// The layered layout page graph-layered.html. `pnpm check:demo` measures its layout time against fs-budget-ms; this file
// checks the page's TypeScript fixture equals the probe fixture the crossing bounds name, and that the page draws
// every node and edge of the layout with the one reversed edge. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixture as probeFixture } from '../../../tools/pert-layout-probe.mjs';
import { fixture } from '../src/graph-layered-data.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

test('the page fixture equals the probe fixture', () => {
  for (const cyclic of [false, true]) assert.deepEqual(fixture({ seed: 1, cyclic }), probeFixture({ seed: 1, cyclic }));
});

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

test('graph-layered draws every node and edge of the layout, the reversed edge dashed', { skip }, async () => {
  for (const [query, reversed] of [['', 1], ['?acyclic', 0]]) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/graph-layered.html${query}`);
    await tab.waitForFunction(() => document.querySelector('svg'));
    const drawn = await tab.evaluate(() => ({
      nodes: document.querySelectorAll('rect[data-node]').length,
      edges: document.querySelectorAll('polyline[data-edge]').length,
      dashed: document.querySelectorAll('polyline[stroke-dasharray]').length,
      layout: [window.layout.nodes.size, window.layout.edges.size],
    }));
    const f = probeFixture({ seed: 1, cyclic: !query });
    assert.deepEqual(drawn, { nodes: 1000, edges: f.edges.length, dashed: reversed, layout: [1000, f.edges.length] }, query || 'cyclic');
    assert.deepEqual(errors, []);
    await tab.close();
  }
});
