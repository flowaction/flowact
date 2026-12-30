// Finger and screen reader input on the Grid: a swipe scrolls and changes nothing, a press the browser takes over for
// a scroll leaves no listener and no frame loop behind, a checkbox reads what it is, a second press opens the editor,
// and the expand control is a named button outside the Tab order. Touch is real touch through the Chrome DevTools
// Protocol (Input.dispatchTouchEvent); a screen reader's press is the event order each engine's source sends for it,
// Firefox's without a pointerdown.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

/**
 * Page-side helpers. `pointOf([row, col])` is the viewport centre of the body cell at 0-based display row and column
 * (header and filter rows put body row i at aria-rowindex i + 3); `recordRows()` the display rows on screen that hold
 * a record, group rows left out. On screen is measured, not assumed: the body also holds the overscan rows above and
 * below the window, and they are in the page in screen order (WCAG 1.3.2), so they come first.
 */
const HELPERS = `
window.pointOf = ([row, col]) => {
  const c = document.querySelector('.fs-grid-body [aria-rowindex="' + (row + 3) + '"] [aria-colindex="' + (col + 1) + '"]');
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
window.recordRows = () => {
  const port = window.scroller().getBoundingClientRect();
  return [...document.querySelectorAll('.fs-grid-body [role=row]')]
    .filter((r) => !r.querySelector('.fs-grid-group') && r.querySelector('[aria-colindex="2"]'))
    .filter((r) => { const b = r.getBoundingClientRect(); return b.top >= port.top && b.bottom <= port.bottom; })
    .map((r) => Number(r.getAttribute('aria-rowindex')) - 3);
};
window.scroller = () => document.querySelector('.fs-grid');
window.heads = () =>
  [...document.querySelectorAll('.fs-grid-head [role=columnheader]:not([data-pin])')].map((c) => {
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
`;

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

/**
 * Polls `fn` in the page. Not `waitForFunction`: after Playwright's own page script runs, Chrome sends a touch's first
 * touchmove as cancelable, as if a non-passive listener were under it, and the page's own handling could not be read.
 */
async function until(tab, fn) {
  while (!(await tab.evaluate(fn))) await new Promise((r) => setTimeout(r, 10));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Opens a grid page. `touch` turns on Chrome touch emulation, which also makes the page's `(pointer: coarse)` match. */
async function open(page, { touch = false } = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.addInitScript(HELPERS);
  await tab.goto(`${base}/${page}`);
  await until(tab, () => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  if (touch) {
    tab.cdp = await tab.context().newCDPSession(tab);
    await tab.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  }
  await frames(tab);
  return tab;
}

/** A finger pressed at `from`, moved to `to` in `steps`, and lifted. */
async function swipe(tab, from, to, steps = 6) {
  await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let k = 1; k <= steps; k++) {
    await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps }] });
  }
  await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** A finger pressed and lifted at `at`, with nothing in between. */
async function tap(tab, at) {
  await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(tab);
}

/**
 * The events a screen reader's "press" makes the browser send, from each engine's source: Chrome, Edge and Safari from
 * 27.3 send a mouse-shaped pointer sequence, Firefox sends no pointerdown at all. Neither sends dblclick or a key.
 */
const AT_ORDER = {
  chrome: ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'],
  firefox: ['touchstart', 'mousedown', 'touchend', 'mouseup', 'click'],
};

/** Sends `order` at the element `selector` picks, the way a screen reader's press arrives: no click count, no dblclick. */
function atPress(tab, selector, order) {
  return tab.evaluate(
    ([selector, order]) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`no ${selector}`);
      for (const type of order) {
        const down = type === 'pointerdown' || type === 'mousedown';
        const init = { bubbles: true, cancelable: true, composed: true, view: window, detail: 0, button: 0, buttons: down ? 1 : 0 };
        if (type.startsWith('touch')) el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
        // A screen reader press reports itself as a mouse, with no click count and no contact area.
        else if (type.startsWith('pointer')) el.dispatchEvent(new PointerEvent(type, { ...init, pointerId: 1, pointerType: 'mouse', width: 0, height: 0 }));
        else el.dispatchEvent(new MouseEvent(type, init));
      }
    },
    [selector, order],
  );
}

async function axeClean(tab, why) {
  await tab.addScriptTag({ content: axeSource });
  const bad = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`));
  assert.deepEqual(bad, [], `axe serious or critical, ${why}`);
}

const scrollTop = (tab) => tab.evaluate(() => window.scroller().scrollTop);

test('cell ranges: a finger swipe near the bottom edge scrolls, keeps the range, and leaves no scroll running', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid-selection.html', { touch: true });
  try {
    await tab.evaluate(() => void (window.scroller().scrollTop = 2000));
    await frames(tab);
    // A mouse drag over two cells, so the swipe has a range to lose.
    const [a, b] = await tab.evaluate(() => [window.pointOf([window.recordRows()[2], 2]), window.pointOf([window.recordRows()[4], 3])]);
    await tab.mouse.move(a.x, a.y);
    await tab.mouse.down();
    await tab.mouse.move(b.x, b.y);
    await tab.mouse.up();
    await frames(tab);
    const before = await tab.evaluate(() => JSON.stringify(window.grid.getSelection()));
    assert.equal(JSON.parse(before).ranges.length, 1, `precondition: the mouse drag made one range, got ${before}`);

    const from = await tab.evaluate(() => {
      const box = window.scroller().getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.bottom - 16 };
    });
    const top0 = await scrollTop(tab);
    await swipe(tab, from, { x: from.x, y: from.y - 60 });
    // Past any fling, then two samples far enough apart that a frame loop scrolling 24px a frame would show.
    await sleep(900);
    const settled = await scrollTop(tab);
    await sleep(400);
    assert.notEqual(settled, top0, `the swipe scrolls: scrollTop ${top0} to ${settled}`);
    assert.equal(await scrollTop(tab), settled, 'the grid stops where the finger left it');
    assert.equal(await tab.evaluate(() => JSON.stringify(window.grid.getSelection())), before, 'the swipe leaves the range alone');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('column move: a finger swipe on a header leaves no listener, so a later mouse move moves no column', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid-selection.html', { touch: true });
  try {
    const order = () => window.grid.getColumnState().columns.map((c) => c.id);
    const before = await tab.evaluate(order);
    const from = await tab.evaluate(() => window.heads()[1]);
    await swipe(tab, from, { x: from.x - 200, y: from.y });
    await sleep(300);
    // The browser took the swipe for a horizontal pan, so no pointerup is coming for that finger.
    assert.notEqual(await tab.evaluate(() => window.scroller().scrollLeft), 0, 'the swipe scrolls the columns');
    // These moves and this release belong to nobody: a gesture the browser took over has ended.
    const over = await tab.evaluate(() => window.heads().slice(1, 3));
    await tab.mouse.move(over[0].x, over[0].y);
    await tab.mouse.move(over[1].x, over[1].y);
    const cell = await tab.evaluate(() => window.pointOf([window.recordRows()[2], 2]));
    await tab.mouse.move(cell.x, cell.y);
    await tab.mouse.down();
    await tab.mouse.up();
    await frames(tab);
    assert.deepEqual(await tab.evaluate(order), before, 'no column moved');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('column resize: a cancelled finger drag puts the width back and leaves no listener', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid-selection.html', { touch: true });
  try {
    const widthOf = () => window.grid.getColumnState().columns.find((c) => c.id === 'region').width;
    const before = await tab.evaluate(widthOf);
    const grip = await tab.evaluate(() => {
      const cell = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].find((c) => c.textContent.startsWith('Region'));
      const r = cell.querySelector('.fs-grid-resizer').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [grip] });
    for (const dx of [20, 40, 60]) await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grip.x + dx, y: grip.y }] });
    await frames(tab);
    assert.notEqual(await tab.evaluate(widthOf), before, 'a finger drag on the grip resizes, so the browser did not take it for a pan');
    await tab.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await frames(tab);
    assert.equal(await tab.evaluate(widthOf), before, 'a cancelled resize puts the width back');
    await tab.mouse.move(grip.x + 200, grip.y);
    await tab.mouse.move(grip.x + 300, grip.y);
    await frames(tab);
    assert.equal(await tab.evaluate(widthOf), before, 'a later mouse move resizes nothing');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

for (const [engine, order] of Object.entries(AT_ORDER)) {
  test(`checkbox column: a ${engine} screen reader press selects the row and the box shows it`, { skip }, async () => {
    const tab = await open('grid-selection.html');
    try {
      const row = await tab.evaluate(() => window.recordRows()[2]);
      const box = `.fs-grid-body [aria-rowindex="${row + 3}"] .fs-grid-check`;
      const state = () => tab.evaluate((box) => ({ checked: document.querySelector(box).checked, rows: window.grid.getSelection().rows.length, said: document.querySelector('.fs-grid-live').textContent }), box);
      await atPress(tab, box, order);
      await frames(tab);
      assert.deepEqual(await state(), { checked: true, rows: 1, said: '1 row selected' }, 'the first press selects the row and checks the box');
      await atPress(tab, box, order);
      await frames(tab);
      assert.deepEqual(await state(), { checked: false, rows: 0, said: '0 rows selected' }, 'the second press clears both');
      assert.deepEqual(tab.errors, []);
    } finally {
      await tab.close();
    }
  });
}

test('row selection: a finger swipe scrolls and selects nothing, and a tap selects one row', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid-selection.html?select=rows', { touch: true });
  try {
    await tab.evaluate(() => void (window.scroller().scrollTop = 2000));
    await frames(tab);
    await tap(tab, await tab.evaluate(() => window.pointOf([window.recordRows()[2], 2])));
    assert.equal(await tab.evaluate(() => window.grid.getSelection().rows.length), 1, 'precondition: a tap selects the row it lands on');

    const from = await tab.evaluate(() => {
      const box = window.scroller().getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.bottom - 120 };
    });
    const before = await tab.evaluate(() => JSON.stringify(window.grid.getSelection().rows));
    const top0 = await scrollTop(tab);
    await swipe(tab, from, { x: from.x, y: from.y - 200 }, 8);
    await sleep(900);
    assert.notEqual(await scrollTop(tab), top0, 'the swipe scrolls');
    assert.equal(await tab.evaluate(() => JSON.stringify(window.grid.getSelection().rows)), before, 'the swipe selects nothing');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

const editing = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-editor') !== null);

test('editing: a second finger tap on the same cell opens the editor, the first does not', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid.html', { touch: true });
  try {
    const at = await tab.evaluate(() => window.pointOf([window.recordRows()[2], 2]));
    await tap(tab, at);
    assert.equal(await editing(tab), false, 'the first tap only moves the active cell');
    // Far enough apart that no browser calls the two taps a double tap and sends `dblclick` of its own.
    await sleep(700);
    await tap(tab, at);
    assert.equal(await editing(tab), true, 'the second tap opens the editor');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('editing: two mouse clicks on the same cell open no editor, a double click does', { skip }, async () => {
  const tab = await open('grid.html');
  try {
    const at = await tab.evaluate(() => window.pointOf([window.recordRows()[2], 2]));
    await tab.mouse.click(at.x, at.y);
    await sleep(600);
    await tab.mouse.click(at.x, at.y);
    await sleep(600);
    assert.equal(await editing(tab), false, 'a mouse needs a double click');
    await tab.mouse.dblclick(at.x, at.y);
    await frames(tab);
    assert.equal(await editing(tab), true, 'the double click opens the editor');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

for (const [engine, order] of Object.entries(AT_ORDER)) {
  test(`editing: a ${engine} screen reader press on the cell it is on opens the editor`, { skip }, async () => {
    const tab = await open('grid.html');
    try {
      await tab.evaluate(() => {
        const cell = document.querySelector(`.fs-grid-body [aria-rowindex="${window.recordRows()[2] + 3}"] [aria-colindex="3"]`);
        cell.id = 'at-cell';
        cell.focus();
      });
      await atPress(tab, '#at-cell', order);
      await frames(tab);
      assert.equal(await editing(tab), true, 'the press opens the editor');
      assert.deepEqual(tab.errors, []);
    } finally {
      await tab.close();
    }
  });
}

test('tree rows: the expand control reads as a named button outside the Tab order, and a screen reader press works', { skip }, async (t) => {
  const tab = await open('grid.html');
  try {
    const shape = await tab.evaluate(() => {
      const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((r) => r.getAttribute('aria-expanded') === 'true' && !r.querySelector('.fs-grid-group'));
      const t = row.querySelector('.fs-grid-toggle');
      t.id = 'at-toggle';
      row.id = 'at-row';
      return { role: t.role, name: t.getAttribute('aria-label'), tabIndex: t.tabIndex, hidden: t.getAttribute('aria-hidden') };
    });
    assert.equal(shape.role, 'button', 'the expand control reads as a button');
    assert.ok(shape.name, `the expand control has a name, got ${JSON.stringify(shape.name)}`);
    assert.equal(shape.hidden, null, 'the expand control is not hidden from assistive technology');
    assert.equal(shape.tabIndex, -1, 'the expand control is out of the Tab order');
    await atPress(tab, '#at-toggle', AT_ORDER.chrome);
    await frames(tab);
    assert.equal(await tab.evaluate(() => document.getElementById('at-row')?.getAttribute('aria-expanded')), 'false', 'the press collapsed the row');
    assert.deepEqual(tab.errors, []);
    await axeClean(tab, 'with the expand buttons shown');
    if (!cdpGate(t)) return;
    // What the browser itself computes, not the attributes above: the control has to reach the reader as a button.
    // The id again: the row was redrawn by the press, and a redraw can hand the cell a different element.
    const named = await tab.evaluate(() => {
      const t = document.getElementById('at-row').querySelector('.fs-grid-toggle');
      t.id = 'at-toggle-now';
      return t.getAttribute('aria-label');
    });
    assert.equal(named, 'Expand', 'a shut row offers to open');
    const cdp = await tab.context().newCDPSession(tab);
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#at-toggle-now' });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    const node = nodes.find((n) => n.backendDOMNodeId !== undefined && n.role?.value === 'button');
    assert.equal(node?.name?.value, 'Expand', `the control reads as a button named Expand, got ${JSON.stringify(nodes.map((n) => [n.role?.value, n.name?.value]))}`);
  } finally {
    await tab.close();
  }
});

test('tree rows: Tab out of the grid never stops on an expand control', { skip }, async () => {
  const tab = await open('grid.html');
  try {
    await tab.evaluate(() => document.querySelector('.fs-grid-body [role=row] .fs-grid-cell').focus());
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement?.classList.contains('fs-grid-toggle') === true), false, 'Tab does not stop on an expand control');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('column headers: the name a screen reader reads is the header, without the menu button', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('grid.html');
  try {
    const cdp = await tab.context().newCDPSession(tab);
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.fs-grid-head [role=columnheader][aria-colindex="3"]' });
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    const name = nodes.find((n) => n.role?.value === 'columnheader')?.name?.value;
    assert.equal(name, 'Region', `the header reads as its own name, got ${JSON.stringify(name)}`);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

/**
 * Read from the source, not the page: Chrome and current WebKit treat `-webkit-user-select` as an alias of
 * `user-select`, so a computed style cannot tell the two apart, and the engine the prefix is for (Safari before 27.3,
 * which reads the prefixed one alone) is not one a test can launch. A missing prefix is caught here instead.
 */
test('grid CSS: every user-select in the grid is written with the WebKit prefix beside it', () => {
  const source = readFileSync(new URL('../../../packages/grid/src/grid.ts', import.meta.url), 'utf8');
  const bare = source
    .split('\n')
    .filter((l) => /(^|[;{])\s*user-select\s*:/.test(l) && !/-webkit-user-select\s*:/.test(l))
    .map((l) => l.trim());
  assert.deepEqual(bare, []);
});

test('grid CSS: a coarse pointer gets 16px fields and a 24px grip', { skip }, async (t) => {
  const read = async (touch) => {
    const tab = await open('grid-selection.html', { touch });
    try {
      const out = await tab.evaluate(() => {
        const px = (el, prop) => (el ? parseFloat(getComputedStyle(el)[prop]) : null);
        return {
          coarse: matchMedia('(pointer: coarse)').matches,
          filterFont: px(document.querySelector('.fs-grid-fcell input'), 'fontSize'),
          grip: px(document.querySelector('.fs-grid-resizer'), 'width'),
          // The widened grip must not sit over the column menu button, which a finger has no other way to reach.
          menu: (() => {
            const b = document.querySelector('.fs-grid-head .fs-grid-menu').getBoundingClientRect();
            return !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.fs-grid-menu');
          })(),
        };
      });
      assert.deepEqual(tab.errors, []);
      return out;
    } finally {
      await tab.close();
    }
  };
  const fine = await read(false);
  assert.deepEqual({ coarse: fine.coarse, grip: fine.grip, menu: fine.menu }, { coarse: false, grip: 6, menu: true }, 'a mouse keeps the 6px grip');
  if (!cdpGate(t)) return;
  const touch = await read(true);
  assert.equal(touch.coarse, true, 'touch emulation makes the pointer coarse');
  assert.ok(touch.filterFont >= 16, `a coarse filter field is at least 16px, got ${touch.filterFont}`);
  assert.equal(touch.grip, 24, 'a coarse resize grip is 24px');
  assert.equal(touch.menu, true, 'the column menu button is still what a finger hits');
});

/**
 * Defect 14 held that Chrome drops a repeated announcement, because writing `textContent` the text already there
 * changes no DOM. It does not: every engine puts a new text node there, repeat or not. A reader that compares the
 * text with what it last read does drop it, so `announce` of @flowact/dom gives the repeat one zero-width space
 * at its end. This keeps both measurements: the write reaches the DOM, and the two texts are not the same string.
 */
test('live region: the same announcement twice reaches the DOM twice', { skip }, async () => {
  const tab = await open('grid-selection.html?select=rows');
  try {
    await tab.evaluate(() => {
      window.said = [];
      const live = document.querySelector('.fs-grid-live');
      new MutationObserver(() => window.said.push(live.textContent)).observe(live, { childList: true, characterData: true, subtree: true });
    });
    const rows = await tab.evaluate(() => window.recordRows().slice(2, 4).map((r) => window.pointOf([r, 2])));
    for (const p of rows) {
      await tab.mouse.click(p.x, p.y);
      await sleep(300);
    }
    const said = (await tab.evaluate(() => window.said)).filter((s) => s.replaceAll('\u200B', '') === '1 row selected');
    assert.deepEqual(said, ['1 row selected', '1 row selected\u200B'], 'each row selected says so, the second time as a text of its own');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});
