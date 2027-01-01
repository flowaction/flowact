// The Graph's collapsed groups as data, on graph.html?layered&groups of every framework: 300 nodes in chains of ten, the
// fourth to seventh node of each chain inside its third one, so nodes 2, 12, ... 292 are the 30 groups. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'));
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const drawn = (tab, ids) => tab.evaluate((l) => l.map((id) => document.querySelector(`.fs-graph-node[data-id="${id}"]`) !== null), ids);
const state = (tab) => tab.evaluate(() => window.graph.getCollapsed().ids);
const reports = (tab) => tab.evaluate(() => window.collapses.map((c) => c.ids));

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html']) {
  test(`${page}: collapsed groups start as given, are reported after a gesture only, and are set as data`, { skip }, async () => {
    const tab = await open(`${page}?layered&groups&collapsed=2,999`);
    assert.deepEqual(await drawn(tab, [2, 3, 6, 13]), [true, false, false, true]);
    assert.deepEqual(await state(tab), [2, 999], 'an id the graph does not hold is kept');
    assert.deepEqual(await reports(tab), []);

    // Space reports every collapsed group; handing the report back changes nothing.
    await tab.focus('.fs-graph-node[data-id="12"]');
    await tab.keyboard.press('Space');
    assert.deepEqual(await reports(tab), [[2, 999, 12]]);
    await tab.evaluate(() => window.demo.set({ collapsed: { ids: [...window.collapses.at(-1).ids] } }));
    await frames(tab);
    assert.deepEqual(await drawn(tab, [3, 13]), [false, false]);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '12');

    // The methods draw and report nothing.
    await tab.evaluate(() => window.graph.setCollapsed(2, false));
    await frames(tab);
    assert.deepEqual(await drawn(tab, [3, 13]), [true, false]);
    assert.deepEqual(await tab.evaluate(() => [window.graph.isCollapsed(2), window.graph.isCollapsed(12)]), [false, true]);
    await tab.evaluate(() => window.demo.set({ collapsed: { ids: [22] } }));
    await frames(tab);
    assert.deepEqual(await drawn(tab, [3, 13, 23]), [true, true, false]);
    await tab.evaluate(() => window.graph.collapseAll());
    assert.equal((await state(tab)).length, 30);
    await tab.evaluate(() => window.graph.expandAll());
    assert.deepEqual(await state(tab), []);
    assert.equal((await reports(tab)).length, 1);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('setCollapsed around the focused node leaves focus on its group, and a press on the button reports', { skip }, async () => {
  const tab = await open('graph.html?layered&groups');
  await tab.focus('.fs-graph-node[data-id="4"]');
  await tab.evaluate(() => window.graph.setCollapsed(2, true));
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '2');
  await tab.click('.fs-graph-toggle[data-collapsed]');
  assert.deepEqual(await reports(tab), [[]]);
  assert.equal(await tab.$eval('.fs-graph-live', (e) => e.textContent), 'Expanded Node 2');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
