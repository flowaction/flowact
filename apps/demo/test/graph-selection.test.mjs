// The graph view's selecting and opening on graph.html?layered: the shared rules of selection-open.mjs run on its one
// part, the node box. The scenario is read-only, since the graph's own action on a double click is its node editor in a
// modal dialog, which would make every element behind it inert for the key gesture of the same check; the `builtIn`
// entry opens the editable page for itself. Real mouse and keyboard input. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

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

/** `query` is what the shared rules ask for; `page` the scenario, the read-only layered one unless a check names another. */
async function open(query = '', page = 'layered&readonly', options = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...options });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/graph.html?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'));
  tab.errors = errors;
  return tab;
}

selectionAndOpen({
  test,
  skip,
  open,
  view: {
    name: 'Graph',
    engine: 'graph',
    // Nodes 1 and 2 are the second and third of the first chain, which `layered` places one under the other at the
    // start of the layout, so both are drawn whatever the scrollport shows of the rest.
    ids: { a: 1, b: 2, missing: 'none-of-these' },
    parts: [
      {
        part: 'node',
        at: (id) => `.fs-graph-node[data-id="${id}"]`,
        pick: 'Space',
        shown: () => [...document.querySelectorAll('.fs-graph-node[data-selected]')].map((n) => n.dataset.id),
      },
    ],
    builtIn: [
      {
        why: 'a double click on a node opens its editor',
        page: 'layered',
        at: '.fs-graph-node[data-id="1"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('dialog.fs-graph-editor[open]').length,
        without: 1,
        prevented: 0,
      },
    ],
  },
});

test('Graph selection: a finger picks on the tap, and a swipe that starts on another node keeps the pick', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('', 'layered&readonly', { hasTouch: true });
  const center = (id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const selected = () => tab.$$eval('.fs-graph-node[data-selected]', (l) => l.map((n) => n.dataset.id));
  const reported = () => tab.evaluate(() => window.selections.map((s) => s.map(String)));
  const tap = await center(1);
  await tab.touchscreen.tap(tap.x, tap.y);
  await frames(tab);
  assert.deepEqual(await reported(), [['1']], 'the tap reports the node once');
  assert.deepEqual(await selected(), ['1'], 'and draws it');

  // A finger that pans away from another node: the view sees the press on it, and the browser's pan sends no click.
  const cdp = await tab.context().newCDPSession(tab);
  const from = await center(2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 0 }] });
  for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x - 20 * i, y: from.y - 10 * i, id: 0 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(tab);
  assert.deepEqual(await reported(), [['1']], 'the swipe reports nothing of its own');
  assert.deepEqual(await selected(), ['1'], 'and leaves the pick where it was');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Graph: a control the app drew in a node keeps its own keys and double click', { skip }, async () => {
  // The editable page, so a key that reached the node would open its editor or start a move and take the press with it.
  const tab = await open('?node=controls&open', 'layered');
  const at = '.fs-graph-node[data-id="1"]';
  const probe = () => tab.evaluate(() => window.probe.join(','));
  const state = () =>
    tab.evaluate(() => ({
      opens: window.opens.length,
      selections: window.selections.length,
      dialogs: document.querySelectorAll('dialog[open]').length,
      moving: document.querySelectorAll('.fs-graph-node[data-moving]').length,
      focus: `${document.activeElement.tagName}.${document.activeElement.className}`,
    }));
  const quiet = { opens: 0, selections: 0, dialogs: 0, moving: 0, focus: 'BUTTON.probe' };

  await tab.focus(`${at} button.probe`);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await probe(), 'click', 'Enter presses the button itself');
  assert.deepEqual(await state(), quiet, 'Enter on the button starts no move and opens nothing');

  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await probe(), 'click,click', 'Space presses the button itself');
  assert.deepEqual(await state(), quiet, 'Space on the button picks nothing');

  await tab.keyboard.press('ControlOrMeta+Enter');
  await tab.keyboard.press('F2');
  await frames(tab);
  assert.deepEqual(await state(), quiet, 'the open and editor keys are the button\'s as well');

  await tab.focus(`${at} input.probe`);
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  assert.deepEqual(await state(), { ...quiet, focus: 'INPUT.probe' }, 'the arrows in a field stay in it');

  await tab.dblclick(`${at} button.probe`);
  await frames(tab);
  assert.match(await probe(), /,dblclick$/, 'the double click is the button\'s');
  // The press under it picks the node, as a press anywhere on it does; what the double click must not do is open.
  const pressed = await state();
  assert.deepEqual([pressed.opens, pressed.dialogs, pressed.moving], [0, 0, 0], 'a double click on the button opens nothing');

  // A drag that starts on a control is the control's own: it picks the node, as the press does, but moves nothing.
  // From the node itself means its left strip: the template's own 134px wide controls and the connect handle on the
  // other side leave it free.
  const drag = async (sel) => {
    const box = await tab.locator(sel ? `${at} ${sel}` : at).boundingBox();
    const b = sel ? box : { ...box, width: 0 };
    await tab.mouse.move(b.x + 3, b.y + b.height / 2);
    await tab.mouse.down();
    const moving = [];
    for (let k = 1; k <= 6; k++) {
      await tab.mouse.move(b.x + 3 + 10 * k, b.y + b.height / 2 + 5 * k);
      moving.push((await state()).moving);
    }
    await tab.mouse.up();
    await frames(tab);
    return moving;
  };
  const was = await tab.evaluate(() => JSON.stringify(window.store.get(1)));
  for (const sel of ['button.probe', 'input.probe']) {
    assert.deepEqual(await drag(sel), [0, 0, 0, 0, 0, 0], `a drag from ${sel} moves no node`);
    assert.equal(await tab.evaluate(() => JSON.stringify(window.store.get(1))), was, `and ${sel} writes no position`);
  }
  assert.ok((await state()).selections > 0, 'the press under the control still picked the node');

  // The same gestures on the node itself still move and open it, so the checks above are the control and not the page.
  assert.ok((await drag()).includes(1), 'a drag on the node itself moves it');
  assert.notEqual(await tab.evaluate(() => JSON.stringify(window.store.get(1))), was, 'and saves where it is let go');
  await tab.dblclick(`${at} span`);
  await frames(tab);
  const after = await state();
  assert.deepEqual([after.opens, after.dialogs], [1, 1], 'a double click on the node opens it');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
