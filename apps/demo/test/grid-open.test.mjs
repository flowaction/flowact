// The Grid's opening on test/grid-open-fixture: the shared open rules of selection-open.mjs run on its one part, the
// record row. The Grid's own actions a `preventDefault` has to stop are the cell editor a double click opens and the
// branch Ctrl/Cmd+Enter folds. The Grid's selection has a shape of its own (`GridSelection`, and a query selection),
// so the selection rules stay in grid-selection.test.mjs and grid-select-query.test.mjs. This file also checks that a
// gesture inside a control the app drew in a cell opens nothing. Real mouse and keyboard input. Builds the fixture
// into a temp dir. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-open-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForFunction(() => window.grid !== undefined && document.querySelector('[role=gridcell][data-row-id]'));
  tab.errors = errors;
  return tab;
}

/** Rows the grid shows now, so a folded branch is one row and an open one is three. */
const rows = () => document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])').length;

selectionAndOpen({
  test,
  skip,
  open,
  selection: false,
  view: {
    name: 'Grid',
    engine: 'grid',
    ids: { a: 'A', b: 'B', missing: 'none-of-these' },
    // One part: a record row. The gesture lands on the Id cell, which has no editor of its own, so what the shared
    // rules count is the open alone; `builtIn` below takes the cells that do act on the gesture.
    parts: [{ part: 'row', at: (id) => `[role=gridcell][data-row-id="${id}"]` }],
    builtIn: [
      {
        why: 'a double click on a cell opens the cell editor',
        at: '[role=gridcell][data-row-id="A"] ~ [role=gridcell][aria-colindex="2"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('.fs-grid-editor').length,
        without: 1,
        prevented: 0,
      },
      {
        why: 'Ctrl/Cmd+Enter on the tree column of a branch folds it',
        at: '[role=gridcell][data-row-id="P"] ~ [role=gridcell][aria-colindex="2"]',
        gesture: 'key',
        shows: rows,
        without: 1,
        prevented: 3,
      },
    ],
  },
});

test('Grid open: a gesture inside a control the app drew in a cell opens nothing', { skip }, async () => {
  const tab = await open('?open');
  for (const control of ['.owner-button', '.page-link']) {
    const at = `[role=gridcell][data-row-id="A"] ~ [role=gridcell] ${control}`;
    await tab.dblclick(at);
    await frames(tab);
    assert.deepEqual(await tab.evaluate(() => window.opens), [], `a double click on ${control} opens nothing`);
    await tab.focus(at);
    await tab.keyboard.press('ControlOrMeta+Enter');
    await frames(tab);
    assert.deepEqual(await tab.evaluate(() => window.opens), [], `nor Ctrl/Cmd+Enter in ${control}`);
  }
  // The same gesture one cell over still opens, so the rule above is the control and not a dead page.
  await tab.dblclick('[role=gridcell][data-row-id="A"]');
  await frames(tab);
  assert.equal((await tab.evaluate(() => window.opens)).length, 1, 'the cell beside it opens');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
